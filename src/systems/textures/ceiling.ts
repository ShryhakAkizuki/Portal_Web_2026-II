import { type Texture } from 'three';
import { finalize, makeCanvas, makeFbm, makeNormalMap } from './noise';

/** Mapa de normales del hormigón de techo (relieve del grano fBm). */
export function makeCeilingNormal(size = 256, seed = 1): Texture | null {
  return makeNormalMap(makeFbm(seed, 5, 4), size, 1.3);
}

/**
 * Techo de hormigón industrial, totalmente procedural:
 *   - losa con grano y manchas de humedad generadas con fBm (natural, sin
 *     patrón repetido),
 *   - juntas tenues que dividen el panel.
 * Tileable; `seed` varía el resultado entre techos. Devuelve null sin DOM.
 */
export function makeCeilingTexture(size = 256, seed = 1): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;

  // --- Losa de hormigón (grano + manchas de humedad) ---
  const grain = makeFbm(seed, 5, 4);
  const stain = makeFbm(seed + 501, 3, 2);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const g = grain(x / size, y / size);
      const s = stain(x / size, y / size);
      // Gris hormigón frío-neutro, oscurecido por manchas.
      let v = 150 + (g - 0.5) * 44 - Math.max(0, s - 0.55) * 90;
      v = Math.max(60, Math.min(195, v));
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v + 2;
      data[idx + 2] = v + 5;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // --- Juntas de losa (líneas suaves que dividen el panel en cuatro) ---
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  return finalize(canvas);
}
