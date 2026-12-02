import { describe, expect, it } from 'vitest';
import {
  hashString,
  makeCeilingNormal,
  makeCeilingTexture,
  makePanelTexture,
  makeWallNormal,
  makeWaterTexture,
} from '../../src/systems/textures';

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
    expect(makeCeilingNormal(256, 1)).toBeNull();
  });

  it('hashString es determinista y distingue cadenas', () => {
    expect(hashString('ceiling')).toBe(hashString('ceiling'));
    expect(hashString('ceiling')).not.toBe(hashString('water'));
    expect(hashString('level-1-ceiling')).not.toBe(hashString('level-2-ceiling'));
  });
});
