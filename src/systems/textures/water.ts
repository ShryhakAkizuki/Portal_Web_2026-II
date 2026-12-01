import { type Texture } from 'three';
import { finalize, makeCanvas, makeFbm, rng } from './noise';

/**
 * Agua tóxica procedural: el limo se genera con fBm (manchas orgánicas, sin
 * rejilla) y las burbujas se esparcen con ruido en posición y tamaño, con
 * degradado radial para que parezcan reales. Tileable. `seed` varía el patrón.
 * Devuelve null sin DOM.
 */
export function makeWaterTexture(size = 256, seed = 1): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;

  const slime = makeFbm(seed, 4, 3);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = slime(x / size, y / size);
      const r = 95 * (1 - t) + 40 * t;
      const g = 224 * (1 - t) + 110 * t;
      const b = 58 * (1 - t) + 18 * t;
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const rand = rng(seed + 4242);
  const bubbles = 70;
  for (let i = 0; i < bubbles; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    const r = 1.2 + rand() * rand() * 6; // sesgo a burbujas pequeñas
    const alpha = 0.35 + rand() * 0.45;
    const grad = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    grad.addColorStop(0, `rgba(210,255,150,${alpha})`);
    grad.addColorStop(0.7, `rgba(170,240,110,${alpha * 0.5})`);
    grad.addColorStop(1, 'rgba(170,240,110,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    if (r > 3.5) {
      ctx.fillStyle = `rgba(240,255,210,${alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalize(canvas);
}
