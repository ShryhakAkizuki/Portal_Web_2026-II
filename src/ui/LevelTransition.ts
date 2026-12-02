import { UI_COLORS, UI_FONT } from './theme';

export interface LevelTransitionOptions {
  /** Documento a usar (inyectable para pruebas; por defecto `document`). */
  doc?: Document;
  /** Contenedor donde montar (por defecto `document.body`). */
  parent?: HTMLElement;
  /** Duración de cada mitad (cerrar / abrir) en ms. */
  halfMs?: number;
  /** Tiempo que permanece cerrada antes de abrir, en ms. */
  holdMs?: number;
  /** Reloj inyectable (para pruebas). Por defecto `performance.now`. */
  now?: () => number;
  /** Programador de frames inyectable (para pruebas). Por defecto rAF. */
  raf?: (cb: (t: number) => void) => void;
}

export interface LevelTransitionRunOptions {
  /** Frase de carga mostrada mientras la pantalla está cerrada. */
  caption?: string;
  /**
   * Se invoca una sola vez en el instante en que la cortina queda cerrada y la
   * frase empieza a escribirse. Pensado para arrancar la voz/diálogo en sincronía
   * con el texto (NO para la carga pesada; eso es `onClosed`).
   *
   * Puede devolver una duración en ms (p. ej. la del audio del diálogo): la
   * cortina no se abrirá hasta que haya pasado ese tiempo desde el `onReveal`,
   * de modo que la voz termine antes de abrir y devolver el foco al juego.
   */
  onReveal?: () => number | void;
}

/**
 * Transición de cierre entre niveles: dos hojas metálicas entran deslizándose
 * horizontalmente desde los lados hasta juntarse en el centro (cerrar) y, tras
 * una breve pausa, se retiran (abrir). En el punto de cierre total se invoca el
 * callback que intercambia el nivel, de modo que la carga queda oculta. Si se da
 * una `caption`, se muestra centrada mientras la pantalla está cerrada.
 *
 * Es un overlay DOM autónomo (sin dependencias de escena). Sin DOM real (tests)
 * degrada a ejecutar el callback de inmediato y resolver sin animar.
 */
export class LevelTransition {
  private readonly doc: Document | null;
  private readonly parent: HTMLElement | null;
  private readonly halfMs: number;
  private readonly holdMs: number;
  private readonly now: () => number;
  private readonly raf: (cb: (t: number) => void) => void;

  private root: HTMLDivElement | null = null;
  private leftLeaf: HTMLDivElement | null = null;
  private rightLeaf: HTMLDivElement | null = null;
  private caption: HTMLDivElement | null = null;
  // Máquina de escribir: texto completo, nodo donde se revela y velocidad.
  private captionText = '';
  private captionLine: HTMLSpanElement | null = null;
  private captionCaret: HTMLSpanElement | null = null;
  private typeCps = 36; // caracteres por segundo

  constructor(opts: LevelTransitionOptions = {}) {
    const hasDom = typeof document !== 'undefined';
    this.doc = opts.doc ?? (hasDom ? document : null);
    this.parent = opts.parent ?? this.doc?.body ?? null;
    // Más pausado: cierre/apertura lentos. `holdMs` es la pausa de LECTURA tras
    // terminar de escribir la frase (la ventana cerrada se alarga sola con el
    // largo del texto, ver `run`).
    this.halfMs = opts.halfMs ?? 700;
    this.holdMs = opts.holdMs ?? 1100;
    this.now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.raf =
      opts.raf ??
      ((cb) =>
        typeof requestAnimationFrame !== 'undefined'
          ? requestAnimationFrame(cb)
          : setTimeout(() => cb(this.now()), 16));
  }

  /**
   * Reproduce cerrar → (pausa, con la frase) → abrir. `onClosed` se llama una
   * sola vez en el instante de cierre total (para cambiar de nivel). La promesa
   * resuelve cuando termina de abrir y el overlay ya se ha desmontado.
   */
  run(onClosed: () => void, opts: LevelTransitionRunOptions = {}): Promise<void> {
    if (this.doc === null || this.parent === null) {
      // Sin DOM: intercambio inmediato, sin animación.
      onClosed();
      return Promise.resolve();
    }
    this.build(this.doc, opts.caption);
    this.parent.appendChild(this.root as HTMLDivElement);

    // Fases (en ms, relativas al inicio):
    //   [0, halfMs)                 cerrar la cortina
    //   [halfMs, closeEnd)          escribir la frase + pausa de lectura (hold)
    //   onClosed() en closeEnd      cambiar el nivel (carga pesada, puede bloquear
    //                               el hilo; por eso va DESPUÉS de escribir)
    //   [closeEnd, closeEnd+halfMs) abrir la cortina
    // La duración de escritura depende de la longitud de la frase, para que SIEMPRE
    // termine de escribirse antes de disparar la carga.
    const typeMs = this.captionText.length > 0
      ? (this.captionText.length / this.typeCps) * 1000
      : 0;
    const closedWindow = typeMs + this.holdMs; // tiempo cerrada antes de abrir
    // `closeEnd` puede ampliarse en `onReveal` si el diálogo dura más: la cortina
    // no abre (ni devuelve el foco) hasta que la voz termina.
    let closeEnd = this.halfMs + closedWindow;

    return new Promise<void>((resolve) => {
      let closedFired = false;
      let revealFired = false;
      const start = this.now();
      // Momento (en el reloj) en que arranca la apertura. Se fija JUSTO DESPUÉS de
      // `onClosed()` (que puede bloquear el hilo al cargar el nivel): así el tiempo
      // consumido por la carga no "se come" la animación de apertura y la cortina
      // se abre de forma suave en vez de desaparecer de golpe.
      let openStart = closeEnd;

      const tick = (t: number): void => {
        const elapsed = t - start;

        // La carga del nivel se dispara al final de la ventana cerrada, ya con la
        // frase escrita. Tras ejecutarla, re-anclamos el inicio de la apertura al
        // reloj real para que el bloqueo de la carga no salte la animación.
        if (!closedFired && elapsed >= closeEnd) {
          closedFired = true;
          onClosed();
          openStart = this.now() - start;
        }

        let cover: number;
        if (!closedFired) {
          // Fase de cierre + ventana cerrada (escritura/lectura).
          cover = elapsed <= this.halfMs ? ease(clamp01(elapsed / this.halfMs)) : 1;
        } else {
          // Fase de apertura, medida desde `openStart` (tras la carga).
          cover = 1 - ease(clamp01((elapsed - openStart) / this.halfMs));
        }
        this.setCover(cover);
        this.setCaption(elapsed, cover);

        // Al quedar cerrada la cortina (empieza a escribirse la frase) arranca la
        // voz, en sincronía con el texto. Si el diálogo dura más que la ventana
        // cerrada prevista, ampliamos `closeEnd` para esperar a que termine antes
        // de abrir (y de devolver el foco al juego).
        if (!revealFired && elapsed >= this.halfMs) {
          revealFired = true;
          const audioMs = opts.onReveal?.() ?? 0;
          if (audioMs > 0) {
            closeEnd = Math.max(closeEnd, elapsed + audioMs);
          }
        }
        if (closedFired && elapsed >= openStart + this.halfMs) {
          this.destroy();
          resolve();
          return;
        }
        this.raf(tick);
      };
      this.setCover(0);
      this.raf(tick);
    });
  }

  /** Coloca las hojas: `cover` ∈ [0,1], 0 = fuera de pantalla, 1 = juntas. */
  private setCover(cover: number): void {
    if (this.leftLeaf === null || this.rightLeaf === null) {
      return;
    }
    const off = (1 - cover) * 100; // % que falta por entrar
    this.leftLeaf.style.transform = `translateX(${-off}%)`;
    this.rightLeaf.style.transform = `translateX(${off}%)`;
  }

  /**
   * Visibilidad y escritura de la frase. El contenedor aparece/desaparece con la
   * cobertura de la cortina; el texto se revela carácter a carácter (máquina de
   * escribir) desde que la pantalla queda cerrada, con un cursor parpadeante.
   */
  private setCaption(elapsed: number, cover: number): void {
    if (this.caption === null || this.captionLine === null) {
      return;
    }
    // Visible en cuanto la cortina cubre buena parte de la pantalla; se mantiene
    // a plena opacidad durante la pausa y solo se desvanece al abrir del todo.
    this.caption.style.opacity = cover >= 0.5 ? '1' : '0';

    // Empieza a escribir al cerrarse del todo; avanza por tiempo.
    const typingElapsed = Math.max(0, elapsed - this.halfMs);
    const shown = Math.min(
      this.captionText.length,
      Math.floor((typingElapsed / 1000) * this.typeCps),
    );
    const revealed = this.captionText.slice(0, shown);
    if (this.captionLine.textContent !== revealed) {
      this.captionLine.textContent = revealed;
    }
    // Cursor parpadeante mientras hay frase visible.
    if (this.captionCaret !== null) {
      const blinkOn = Math.floor(elapsed / 450) % 2 === 0;
      this.captionCaret.style.opacity = blinkOn ? '1' : '0';
    }
  }

  private build(doc: Document, caption?: string): void {
    const root = doc.createElement('div');
    root.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:200', // por encima de HUD/overlays
      'pointer-events:none',
      'overflow:hidden',
    ].join(';');

    this.leftLeaf = makeLeaf(doc, 'left');
    this.rightLeaf = makeLeaf(doc, 'right');
    root.appendChild(this.leftLeaf);
    root.appendChild(this.rightLeaf);

    if (caption !== undefined && caption.length > 0) {
      this.captionText = caption;
      // Velocidad de máquina de escribir fija y cómoda (la ventana cerrada se
      // ajusta al largo del texto en `run`, así que no hace falta calcularla).
      this.typeCps = 34;
      const built = makeCaption(doc, caption);
      this.caption = built.wrap;
      this.captionLine = built.line;
      this.captionCaret = built.caret;
      root.appendChild(this.caption);
    }
    this.root = root;
  }

  private destroy(): void {
    this.root?.remove();
    this.root = null;
    this.leftLeaf = null;
    this.rightLeaf = null;
    this.caption = null;
    this.captionLine = null;
    this.captionCaret = null;
  }
}

/** Una hoja (mitad de la cortina) con borde de acento de portal en el canto. */
function makeLeaf(doc: Document, side: 'left' | 'right'): HTMLDivElement {
  const leaf = doc.createElement('div');
  const accent = side === 'left' ? UI_COLORS.blue : UI_COLORS.orange;
  const rgb = side === 'left' ? '58,160,255' : '255,138,42';
  // El canto interior (hacia el centro) lleva el acento y un glow (combina con bloom).
  const edge = side === 'left' ? 'right' : 'left';
  leaf.style.cssText = [
    'position:absolute',
    'top:0',
    'bottom:0',
    side + ':0',
    'width:50.5%', // leve solape para que no quede costura al cerrar
    'z-index:1', // las hojas, por debajo de la frase (z-index:3)
    'background:linear-gradient(90deg, #06080b, #0d1016 70%, #11151c)',
    `border-${edge}:3px solid ${accent}`,
    `box-shadow:${side === 'left' ? '' : '-'}0 0 24px rgba(${rgb},0.5)`,
    'will-change:transform',
  ].join(';');
  return leaf;
}

interface CaptionParts {
  wrap: HTMLDivElement;
  line: HTMLSpanElement; // donde se revela el texto (máquina de escribir)
  caret: HTMLSpanElement; // cursor parpadeante
}

/**
 * Frase de carga centrada con efecto de máquina de escribir. El `<p>` reserva el
 * ancho; dentro, un `<span>` se rellena carácter a carácter y un segundo `<span>`
 * hace de cursor. Aparece/desaparece con la cobertura de la cortina.
 */
function makeCaption(doc: Document, text: string): CaptionParts {
  const wrap = doc.createElement('div');
  wrap.style.cssText = [
    'position:absolute',
    'inset:0',
    'z-index:3', // por encima de las hojas (z-index:1)
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:0 8%',
    'opacity:0',
  ].join(';');

  // Placa semitransparente detrás del texto: garantiza contraste y que sea
  // visible sobre la costura de las dos hojas.
  const plate = doc.createElement('div');
  plate.style.cssText = [
    'max-width:760px',
    'padding:22px 30px',
    'background:rgba(6,8,11,0.72)',
    `border:1px solid ${UI_COLORS.blue}`,
    'border-left:4px solid ' + UI_COLORS.blue,
    'box-shadow:0 0 40px rgba(0,0,0,0.6), inset 0 0 24px rgba(58,160,255,0.08)',
  ].join(';');

  const p = doc.createElement('p');
  p.style.cssText = [
    'margin:0',
    'font:' + UI_FONT,
    'font-size:24px',
    'line-height:1.5',
    'letter-spacing:0.1em',
    'text-align:center',
    'color:' + UI_COLORS.text,
    'text-transform:uppercase',
    'text-shadow:0 0 18px rgba(58,160,255,0.6)',
  ].join(';');

  const line = doc.createElement('span');
  line.textContent = '';
  const caret = doc.createElement('span');
  caret.textContent = '▋';
  caret.style.cssText = `color:${UI_COLORS.blue};margin-left:2px;`;

  p.appendChild(line);
  p.appendChild(caret);
  plate.appendChild(p);
  wrap.appendChild(plate);
  // Guardamos el texto completo en un atributo accesible para pruebas.
  wrap.dataset.fullText = text;
  return { wrap, line, caret };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
// easing suave (easeInOutQuad) para un cierre con inercia.
const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
