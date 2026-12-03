import { type Texture } from 'three';
import {
  clamp01,
  finalize,
  makeCanvas,
  makeDataMap,
  makeFbm,
  makeNormalMap,
  makePitting,
  makeWallHeight,
  panelSeamDistance,
} from './noise';

// Media anchura de la junta del panel (en unidades de tile). Un tile = un panel,
// con la junta en el borde del tile; al repetir, los paneles casan y son
// cuadrados en cualquier pared (no se estiran en bandas).
const SEAM_HALF = 0.03;

/**
 * Mapa de normales del hormigón de pared. El relieve combina mottling tonal,
 * grano fino, micro-poros y la junta del panel hundida (ver `makeWallHeight`).
 * Devuelve null sin DOM.
 */
export function makeWallNormal(size = 256, seed = 1): Texture | null {
  return makeNormalMap(makeWallHeight(seed), size, 2.0);
}

/**
 * Mapa de rugosidad del hormigón de pared: el panel es algo más liso y las
 * juntas y los poros son más rugosos (mate). Da variación de brillo bajo la luz.
 * `portalable` ajusta el nivel base (panel limpio algo más liso). Null sin DOM.
 */
export function makeWallRoughness(portalable: boolean, size = 256, seed = 1): Texture | null {
  const pores = makePitting(seed, 0.14, 1);
  const micro = makeFbm(seed + 313, 5, 16); // micro-variación fina
  const base = portalable ? 0.52 : 0.8;
  return makeDataMap((x, y) => {
    const d = panelSeamDistance(x, y);
    const seamRough = d < SEAM_HALF ? (1 - d / SEAM_HALF) * 0.2 : 0;
    const poreRough = (1 - pores(x, y)) * 0.25; // poro → más rugoso
    const microRough = (micro(x, y) - 0.5) * 0.1;
    return clamp01(base + seamRough + poreRough + microRough);
  }, size);
}

/**
 * Pared tipo instalación: un panel de hormigón por tile (mottling tonal + grano
 * fino + micro-poros + junta en el borde). Las superficies portables llevan la
 * junta azul tenue (admiten portal); las no portables, junta oscura y tono gris.
 * Devuelve null sin DOM.
 */
export function makePanelTexture(portalable: boolean, size = 256, seed = 1): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;

  // Mottling tonal a gran escala + grano fino + micro-poros por ruido (no un
  // círculo dibujado: decenas de poros diminutos repartidos naturalmente).
  const blotch = makeFbm(seed + 701, 3, 2);
  const grain = makeFbm(seed, 5, 8);
  const pit = makePitting(seed, 0.14, 1);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const base = portalable ? 206 : 120;
  const grainAmp = portalable ? 26 : 40;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n = blotch(u, v) * 0.45 + grain(u, v) * 0.55;
      let val = base + (n - 0.5) * grainAmp;
      // Poros: oscurecen puntualmente (micro air-pockets).
      val -= (1 - pit(u, v)) * 46;
      // Junta en el borde del tile: sombra de la ranura.
      const d = panelSeamDistance(u, v);
      if (d < SEAM_HALF) val -= (1 - d / SEAM_HALF) * 30;
      const idx = (y * size + x) * 4;
      // Hormigón ligeramente cálido (R≈G>B).
      data[idx] = clamp01((val + 6) / 255) * 255;
      data[idx + 1] = clamp01((val + 3) / 255) * 255;
      data[idx + 2] = clamp01((val - 6) / 255) * 255;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Bisel tenue del borde interior del panel.
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  const inset = Math.max(3, size * 0.03);
  ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);

  // Junta del panel (borde del tile): azul tenue si es portable, oscura si no.
  ctx.strokeStyle = portalable ? 'rgba(58,160,255,0.28)' : 'rgba(0,0,0,0.38)';
  ctx.lineWidth = Math.max(3, size * 0.02);
  ctx.strokeRect(0, 0, size, size);

  return finalize(canvas);
}
