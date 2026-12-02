/**
 * Frase que se muestra en la pantalla de carga (cortina de transición) de cada
 * nivel. Se indexa por `id` de nivel para ser robusta a reordenamientos; si un
 * nivel no tiene frase, se usa `DEFAULT_QUOTE`. Tono de "cámara de pruebas"
 * con un guiño de humor seco tipo laboratorio.
 */
export const LEVEL_QUOTES: Readonly<Record<string, string>> = {
  'level-1': 'Bienvenido al centro de pruebas. Cámara 01: tu primer portal.',
  'level-2': 'Cámara 02 — Un cubo es tu mejor amigo. No confíes en los botones.',
  'level-3': 'Cámara 03 — Dos portales, mil atajos. Reubica con criterio.',
  'level-4': 'Cámara 04 — La velocidad se conserva. La paciencia, no.',
  'level-5': 'Cámara 05 — Cae con estilo: el impulso hará el resto.',
};

export const DEFAULT_QUOTE = 'Calibrando la siguiente cámara de pruebas…';

/** Devuelve la frase de carga del nivel `id` (o la frase por defecto). */
export function quoteForLevel(id: string): string {
  return LEVEL_QUOTES[id] ?? DEFAULT_QUOTE;
}
