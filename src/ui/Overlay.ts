import { UI_COLORS, UI_FONT, styleButton } from './theme';

export interface OverlayButton {
  label: string;
  onClick: () => void;
}

export interface OverlayOptions {
  title: string;
  subtitle?: string;
  buttons?: OverlayButton[];
  /** Nodo extra (p. ej. tabla de créditos) insertado entre subtítulo y botones. */
  body?: HTMLElement;
  /** Si es true, el fondo es semitransparente (para pausa sobre el juego). */
  translucent?: boolean;
  /** Contenedor donde montar el overlay (por defecto document.body). */
  parent?: HTMLElement;
  /** Callback al pulsar Escape mientras el overlay está montado. */
  onEscape?: () => void;
  /** Documento a usar (inyectable para pruebas; por defecto `document`). */
  doc?: Document;
  /** Ventana a usar para el listener de teclado (por defecto `window`). */
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

/**
 * Pantalla de UI superpuesta al canvas (DOM). Es un helper reutilizable para
 * menú, pausa, créditos y victoria: construye un overlay a pantalla completa
 * con título, cuerpo opcional y botones, y se monta/desmonta sin dejar nodos ni
 * listeners sueltos (clave para el ciclo de vida de las escenas).
 *
 * Inyecta el elemento raíz (`parent`) por constructor — por defecto
 * `document.body` — para poder probarlo con un contenedor de test.
 */
export class Overlay {
  readonly root: HTMLDivElement;
  private mounted = false;
  private readonly parent: HTMLElement;
  private readonly win: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  private readonly keyHandler: ((ev: KeyboardEvent) => void) | null;

  constructor(opts: OverlayOptions) {
    const doc = opts.doc ?? document;
    this.win = opts.win ?? window;
    this.parent = opts.parent ?? doc.body;
    this.root = doc.createElement('div');
    this.root.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:100',
      'display:flex',
      'flex-direction:column',
      'align-items:center',
      'justify-content:center',
      'gap:6px',
      'background:' + (opts.translucent ? 'rgba(10,13,18,0.72)' : UI_COLORS.bg),
      'color:' + UI_COLORS.text,
      'font:' + UI_FONT,
      'text-align:center',
    ].join(';');

    const title = doc.createElement('h1');
    title.textContent = opts.title;
    title.style.cssText =
      'margin:0 0 4px;font-size:42px;font-weight:800;letter-spacing:0.08em;' +
      `background:linear-gradient(90deg,${UI_COLORS.blue},${UI_COLORS.orange});` +
      '-webkit-background-clip:text;background-clip:text;color:transparent;';
    this.root.appendChild(title);

    if (opts.subtitle !== undefined) {
      const sub = doc.createElement('p');
      sub.textContent = opts.subtitle;
      sub.style.cssText = `margin:0 0 18px;color:${UI_COLORS.textDim};font-weight:400;`;
      this.root.appendChild(sub);
    }

    if (opts.body !== undefined) {
      this.root.appendChild(opts.body);
    }

    for (const b of opts.buttons ?? []) {
      const btn = doc.createElement('button');
      btn.textContent = b.label;
      styleButton(btn);
      btn.addEventListener('click', b.onClick);
      this.root.appendChild(btn);
    }

    if (opts.onEscape) {
      const esc = opts.onEscape;
      this.keyHandler = (ev: KeyboardEvent): void => {
        if (ev.key === 'Escape') {
          esc();
        }
      };
    } else {
      this.keyHandler = null;
    }
  }

  mount(): void {
    if (this.mounted) {
      return;
    }
    this.parent.appendChild(this.root);
    if (this.keyHandler) {
      this.win.addEventListener('keydown', this.keyHandler as EventListener);
    }
    this.mounted = true;
  }

  unmount(): void {
    if (!this.mounted) {
      return;
    }
    if (this.keyHandler) {
      this.win.removeEventListener('keydown', this.keyHandler as EventListener);
    }
    this.root.remove();
    this.mounted = false;
  }

  get isMounted(): boolean {
    return this.mounted;
  }
}
