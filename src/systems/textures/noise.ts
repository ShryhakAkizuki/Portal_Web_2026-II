import { CanvasTexture, LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';

/**
 * Utilidades compartidas para las texturas procedurales (canvas 2D, ruido fBm
 * tileable, semillas). Sin archivos ni licencias.
 *
 * Generar textura requiere un canvas 2D; en entornos sin DOM (tests) `makeCanvas`
 * devuelve null y cada generador degrada a null (el llamador usa color sólido).
 */

export function makeCanvas(
  size: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    return null;
  }
  return { canvas, ctx };
}

export function finalize(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Mapa de normales tileable a partir de un campo de altura (`height`, [0,1]).
 * Usa diferencias centrales (envolviendo las coordenadas para que casen los
 * bordes) y codifica la normal en RGB. `strength` controla el relieve.
 *
 * Importante: un normal map NO va en espacio sRGB; se etiqueta como lineal.
 * Devuelve null sin DOM.
 */
export function makeNormalMap(
  height: (x: number, y: number) => number,
  size = 256,
  strength = 1.5,
): CanvasTexture | null {
  const made = makeCanvas(size);
  if (made === null) {
    return null;
  }
  const { canvas, ctx } = made;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const step = 1 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Pendiente por diferencias centrales (dominio tileable [0,1)).
      const hl = height((u - step + 1) % 1, v);
      const hr = height((u + step) % 1, v);
      const hd = height(u, (v - step + 1) % 1);
      const hu = height(u, (v + step) % 1);
      const dx = (hl - hr) * strength;
      const dy = (hd - hu) * strength;
      // Normal = normalize(dx, dy, 1) → [0,1] en RGB.
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const nx = dx * inv;
      const ny = dy * inv;
      const nz = inv;
      const idx = (y * size + x) * 4;
      data[idx] = (nx * 0.5 + 0.5) * 255;
      data[idx + 1] = (ny * 0.5 + 0.5) * 255;
      data[idx + 2] = (nz * 0.5 + 0.5) * 255;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = LinearSRGBColorSpace; // los normal maps son datos, no color
  tex.anisotropy = 4;
  return tex;
}

/** Hash estable de una cadena → entero, para derivar semillas por entidad. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- Ruido procedural (valor-ruido tileable con octavas / fBm) ----------

/** PRNG determinista (mulberry32): mismo `seed` → misma textura. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Valor-ruido 2D tileable en un dominio de `period` celdas (bordes que casan).
 * Devuelve [0,1].
 */
export function makeTileableValueNoise(
  period: number,
  seed: number,
): (x: number, y: number) => number {
  const rand = rng(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  const at = (ix: number, iy: number): number =>
    grid[(((iy % period) + period) % period) * period + (((ix % period) + period) % period)];

  return (x: number, y: number): number => {
    const fx = x * period;
    const fy = y * period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const sx = smooth(fx - x0);
    const sy = smooth(fy - y0);
    const n00 = at(x0, y0);
    const n10 = at(x0 + 1, y0);
    const n01 = at(x0, y0 + 1);
    const n11 = at(x0 + 1, y0 + 1);
    const top = n00 + (n10 - n00) * sx;
    const bot = n01 + (n11 - n01) * sx;
    return top + (bot - top) * sy;
  };
}

/**
 * fBm tileable: suma de octavas de valor-ruido (más detalle y menos peso cada
 * una). Campo orgánico sin repetición visible. Devuelve [0,1].
 */
export function makeFbm(
  seed: number,
  octaves = 4,
  basePeriod = 4,
): (x: number, y: number) => number {
  const layers: Array<{ noise: (x: number, y: number) => number; amp: number }> = [];
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const period = basePeriod * 2 ** o;
    layers.push({ noise: makeTileableValueNoise(period, seed + o * 1013), amp });
    total += amp;
    amp *= 0.5;
  }
  return (x: number, y: number): number => {
    let sum = 0;
    for (const l of layers) {
      sum += l.noise(x, y) * l.amp;
    }
    return sum / total;
  };
}
