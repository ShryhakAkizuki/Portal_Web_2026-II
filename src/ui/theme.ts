import { makePanelTexture } from '../systems/textures';

/**
 * Estética de la UI tomada del propio juego (cámara de pruebas de hormigón, con
 * acentos azul/naranja de los portales). Para que no parezca "una web" usa la
 * misma textura procedural de hormigón de fondo, tipografía monoespaciada tipo
 * terminal y placas metálicas en vez de tarjetas redondeadas.
 */
export const UI_COLORS = {
  text: '#e9edf2',
  textDim: '#9aa3b0',
  blue: '#3aa0ff',
  orange: '#ff8a2a',
  plate: 'rgba(18, 21, 27, 0.78)',
  plateBorder: 'rgba(120, 132, 150, 0.5)',
} as const;

// Monoespaciada: da el aire de panel técnico / terminal de laboratorio.
export const UI_FONT =
  "600 15px/1.5 'Consolas', 'SFMono-Regular', 'Menlo', 'DejaVu Sans Mono', monospace";

/**
 * Crea un `<canvas>` de fondo a pantalla completa pintado con la textura de
 * hormigón procedural del juego (repetida), oscurecida con una viñeta y un
 * tinte de portal. Devuelve el elemento listo para insertar detrás del panel.
 */
export function createBackgroundCanvas(doc: Document, translucent: boolean): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;';

  const canvas = doc.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
  // Sin DOM-canvas real (tests) esto simplemente queda vacío.
  const tex = makePanelTexture(false, 256, 7);
  const img = (tex?.image as HTMLCanvasElement | undefined) ?? null;
  const ctx = canvas.getContext?.('2d') ?? null;
  if (ctx !== null && img !== null) {
    canvas.width = 1024;
    canvas.height = 1024;
    const pat = ctx.createPattern(img, 'repeat');
    if (pat !== null) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    // Oscurecer + viñeta para que el texto resalte y se vea "en penumbra".
    const vg = ctx.createRadialGradient(512, 460, 120, 512, 512, 760);
    vg.addColorStop(0, translucent ? 'rgba(8,10,14,0.55)' : 'rgba(8,10,14,0.45)');
    vg.addColorStop(1, 'rgba(4,5,8,0.92)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  wrap.appendChild(canvas);

  // Luz tenue de portal filtrándose (dos halos azul/naranja).
  const glow = doc.createElement('div');
  glow.style.cssText = [
    'position:absolute;inset:0;pointer-events:none',
    'background:radial-gradient(circle at 20% 25%, rgba(58,160,255,0.18), transparent 40%),' +
      'radial-gradient(circle at 82% 78%, rgba(255,138,42,0.14), transparent 42%)',
  ].join(';');
  wrap.appendChild(glow);
  return wrap;
}

/** Placa metálica que agrupa el contenido (borde biselado, sin aire "web"). */
export function stylePanel(el: HTMLElement): void {
  el.style.cssText = [
    'position:relative',
    'z-index:2',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'gap:4px',
    'padding:34px 54px',
    'background:' + UI_COLORS.plate,
    'border:1px solid ' + UI_COLORS.plateBorder,
    'box-shadow:0 0 0 1px rgba(0,0,0,0.6), 0 0 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)',
    'clip-path:polygon(0 10px, 10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%)',
  ].join(';');
}

/** Botón tipo placa de laboratorio con barra de acento y glow (combina con bloom). */
export function styleButton(btn: HTMLButtonElement, variant: 'blue' | 'orange' = 'blue'): void {
  const accent = variant === 'orange' ? UI_COLORS.orange : UI_COLORS.blue;
  const rgb = variant === 'orange' ? '255,138,42' : '58,160,255';
  btn.style.cssText = [
    'display:block',
    'width:300px',
    'margin:6px auto',
    'padding:12px 18px',
    'font:' + UI_FONT,
    'color:' + UI_COLORS.text,
    'background:linear-gradient(180deg, rgba(40,46,56,0.9), rgba(24,28,36,0.9))',
    `border:1px solid ${accent}`,
    `border-left:4px solid ${accent}`,
    'border-radius:2px',
    'cursor:pointer',
    'letter-spacing:0.18em',
    'text-transform:uppercase',
    'text-align:left',
    `box-shadow:0 0 0 rgba(${rgb},0)`,
    'transition:background 0.12s, box-shadow 0.2s, transform 0.05s',
  ].join(';');
  btn.addEventListener('mouseenter', () => {
    btn.style.background = `linear-gradient(180deg, rgba(${rgb},0.3), rgba(24,28,36,0.95))`;
    btn.style.boxShadow = `0 0 16px rgba(${rgb},0.5)`;
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'linear-gradient(180deg, rgba(40,46,56,0.9), rgba(24,28,36,0.9))';
    btn.style.boxShadow = `0 0 0 rgba(${rgb},0)`;
  });
  btn.addEventListener('mousedown', () => {
    btn.style.transform = 'scale(0.98)';
  });
  btn.addEventListener('mouseup', () => {
    btn.style.transform = 'scale(1)';
  });
}

/** Estilo de botón "bloqueado": oscuro, sin acento, no interactivo. */
export function styleLockedButton(btn: HTMLButtonElement): void {
  btn.style.cssText = [
    'display:block',
    'width:300px',
    'margin:6px auto',
    'padding:12px 18px',
    'font:' + UI_FONT,
    'color:#4a4f58',
    'background:rgba(12,14,18,0.85)',
    'border:1px solid rgba(60,66,76,0.6)',
    'border-left:4px solid #2a2e36',
    'border-radius:2px',
    'cursor:not-allowed',
    'letter-spacing:0.18em',
    'text-transform:uppercase',
    'text-align:left',
  ].join(';');
}
