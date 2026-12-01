/**
 * Paleta y estilos compartidos de la UI (estética "Aperture": limpio, claro,
 * con acentos azul/naranja de los portales). Centralizado para mantener
 * coherencia entre menú, pausa, créditos, victoria y HUD.
 */
export const UI_COLORS = {
  bg: 'rgba(14, 17, 23, 0.92)',
  panel: 'rgba(24, 28, 36, 0.96)',
  text: '#e9edf2',
  textDim: '#aab3c0',
  blue: '#3aa0ff',
  orange: '#ff8a2a',
  accent: '#e9edf2',
} as const;

export const UI_FONT =
  "600 16px/1.5 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif";

/** Estilo base de un botón de UI. Se usa en todas las pantallas. */
export function styleButton(btn: HTMLButtonElement): void {
  btn.style.cssText = [
    'display:block',
    'width:260px',
    'margin:10px auto',
    'padding:12px 18px',
    'font:' + UI_FONT,
    'color:' + UI_COLORS.text,
    'background:rgba(58,160,255,0.14)',
    'border:1px solid ' + UI_COLORS.blue,
    'border-radius:8px',
    'cursor:pointer',
    'letter-spacing:0.04em',
    'transition:background 0.15s, transform 0.05s',
  ].join(';');
  btn.addEventListener('mouseenter', () => {
    btn.style.background = 'rgba(58,160,255,0.28)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'rgba(58,160,255,0.14)';
  });
  btn.addEventListener('mousedown', () => {
    btn.style.transform = 'scale(0.98)';
  });
  btn.addEventListener('mouseup', () => {
    btn.style.transform = 'scale(1)';
  });
}
