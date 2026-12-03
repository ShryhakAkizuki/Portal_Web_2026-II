import { type Texture } from 'three';
import { finalize, makeCanvas } from './noise';

/**
 * Puerta blindada: paneles metálicos horizontales, remaches y una franja de
 * advertencia (amarillo/negro). Devuelve null sin DOM.
 */
export function makeDoorTexture(size = 256): Texture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;

  ctx.fillStyle = '#4a515f';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const h = size / rows;
  for (let i = 0; i < rows; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#565e6e' : '#434a58';
    ctx.fillRect(4, i * h + 3, size - 8, h - 6);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, i * h + 3, size - 8, h - 6);
  }

  ctx.fillStyle = '#9aa3b2';
  for (let i = 0; i < rows; i++) {
    for (const x of [size * 0.1, size * 0.9]) {
      ctx.beginPath();
      ctx.arc(x, i * h + h / 2, size * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const bandY = size * 0.44;
  const bandH = size * 0.12;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bandY, size, bandH);
  ctx.clip();
  const step = size * 0.1;
  for (let x = -size; x < size * 2; x += step * 2) {
    ctx.fillStyle = '#e8c21a';
    ctx.beginPath();
    ctx.moveTo(x, bandY);
    ctx.lineTo(x + step, bandY);
    ctx.lineTo(x + step - bandH, bandY + bandH);
    ctx.lineTo(x - bandH, bandY + bandH);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b1e26';
    ctx.beginPath();
    ctx.moveTo(x + step, bandY);
    ctx.lineTo(x + step * 2, bandY);
    ctx.lineTo(x + step * 2 - bandH, bandY + bandH);
    ctx.lineTo(x + step - bandH, bandY + bandH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return finalize(canvas);
}
