import { describe, expect, it } from 'vitest';
import {
  hashString,
  makeCeilingNormal,
  makeCeilingTexture,
  makePanelTexture,
  makeWallNormal,
  makeWallRoughness,
  makeWaterTexture,
} from '../../src/systems/textures';
import { panelSeamDistance, makeWallHeight } from '../../src/systems/textures/noise';

describe('texturas procedurales', () => {
  it('devuelve null sin DOM (entorno node) para no romper el render headless', () => {
    // En el entorno de test no hay `document`; el generador debe degradar a
    // null para que StaticBox use color sólido.
    expect(typeof document).toBe('undefined');
    expect(makePanelTexture(true)).toBeNull();
    expect(makePanelTexture(false)).toBeNull();
    expect(makeCeilingTexture(256, 1)).toBeNull();
    expect(makeWaterTexture(256, 1)).toBeNull();
    expect(makeWallNormal(256, 1)).toBeNull();
    expect(makeWallRoughness(true, 256, 1)).toBeNull();
    expect(makeWallRoughness(false, 256, 1)).toBeNull();
    expect(makeCeilingNormal(256, 1)).toBeNull();
  });

  it('hashString es determinista y distingue cadenas', () => {
    expect(hashString('ceiling')).toBe(hashString('ceiling'));
    expect(hashString('ceiling')).not.toBe(hashString('water'));
    expect(hashString('level-1-ceiling')).not.toBe(hashString('level-2-ceiling'));
  });

  it('panelSeamDistance: ~0 en el borde del tile (junta), máximo en el centro', () => {
    // La junta del panel está en el borde del tile (x=0/1, y=0/1).
    expect(panelSeamDistance(0, 0.5)).toBeCloseTo(0, 5);
    expect(panelSeamDistance(1, 0.5)).toBeCloseTo(0, 5);
    expect(panelSeamDistance(0.5, 0)).toBeCloseTo(0, 5);
    // El centro del tile es el punto más lejano de cualquier junta (0.5).
    expect(panelSeamDistance(0.5, 0.5)).toBeCloseTo(0.5, 5);
  });

  it('makeWallHeight: determinista por semilla y hunde la superficie en la junta', () => {
    const h = makeWallHeight(42);
    // Determinista: misma entrada → misma altura.
    expect(h(0.5, 0.5)).toBe(h(0.5, 0.5));
    // El interior del panel (centro) es más alto que la junta del borde.
    const interior = h(0.5, 0.5);
    const seam = h(0.5, 0.005);
    expect(interior).toBeGreaterThan(seam);
    // Rango acotado a [0,1].
    expect(interior).toBeGreaterThanOrEqual(0);
    expect(interior).toBeLessThanOrEqual(1);
  });
});
