import { type Texture } from 'three';
import { finalize, makeCanvas, makeFbm, makeNormalMap } from './noise';

/** Mapa de normales del hormigón de pared (relieve del grano fBm, más marcado). */
export function makeWallNormal(size = 256, seed = 1): Texture | null {
  return makeNormalMap(makeFbm(seed, 5, 4), size, 1.8);
}

/**
 * Pared tipo instalación: hormigón con grano fBm y juntas de panel. Las
 * superficies portables llevan un panel claro con junta azul tenue (señal de
 * que admiten portal); las no portables son hormigón gris cálido, a juego con
 * el techo. Devuelve null sin DOM.
 */
export function makePanelTexture(portalable: boolean, size = 256, seed = 1): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;

  // Base de hormigón con grano (fBm) pintada píxel a píxel.
  const grain = makeFbm(seed, 4, 4);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const base = portalable ? 212 : 120;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = grain(x / size, y / size);
      const v = base + (n - 0.5) * (portalable ? 36 : 54);
      const idx = (y * size + x) * 4;
      // Hormigón ligeramente cálido (R≈G>B).
      data[idx] = v + 6;
      data[idx + 1] = v + 3;
      data[idx + 2] = v - 6;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Paneles 2x2 con bisel.
  const cell = size / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      ctx.strokeRect(gx * cell + 5, gy * cell + 5, cell - 10, cell - 10);
    }
  }

  // Juntas de la rejilla (azul tenue si es portable, oscura si no).
  ctx.strokeStyle = portalable ? 'rgba(58,160,255,0.30)' : 'rgba(0,0,0,0.40)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(cell, 0);
  ctx.lineTo(cell, size);
  ctx.moveTo(0, cell);
  ctx.lineTo(size, cell);
  ctx.stroke();

  return finalize(canvas);
}
