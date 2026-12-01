import { type Texture } from 'three';
import { finalize, makeCanvas } from './noise';

/**
 * Cara de caja futurista: panel metálico oscuro con marco, tornillos en las
 * esquinas y un núcleo luminoso central (el "ojo" de la caja de energía).
 * Devuelve null sin DOM. Pensada para las 6 caras del cubo.
 */
export function makeCrateTexture(size = 256): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;
  const c = size / 2;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#2b303b');
  grad.addColorStop(1, '#3c4250');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#1b1e26';
  ctx.lineWidth = size * 0.06;
  ctx.strokeRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(size * 0.08, size * 0.08, size * 0.84, size * 0.84);

  ctx.fillStyle = '#8a93a3';
  const s = size * 0.06;
  for (const [sx, sy] of [
    [size * 0.16, size * 0.16],
    [size * 0.84, size * 0.16],
    [size * 0.16, size * 0.84],
    [size * 0.84, size * 0.84],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(58,160,255,0.9)';
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.2, 0, Math.PI * 2);
  ctx.stroke();
  const core = ctx.createRadialGradient(c, c, 0, c, c, size * 0.14);
  core.addColorStop(0, 'rgba(160,210,255,1)');
  core.addColorStop(1, 'rgba(58,160,255,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.14, 0, Math.PI * 2);
  ctx.fill();

  return finalize(canvas);
}
