import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadMaxLevel,
  loadSettings,
  saveSettings,
  unlockLevel,
} from '../../src/core/Storage';

// localStorage falso en memoria para el entorno node de vitest.
class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  clear(): void {
    this.m.clear();
  }
}

describe('Storage (progreso y ajustes)', () => {
  let mem: MemStorage;

  beforeEach(() => {
    mem = new MemStorage();
    (globalThis as unknown as { localStorage: MemStorage }).localStorage = mem;
  });

  afterEach(() => {
    delete (globalThis as unknown as { localStorage?: MemStorage }).localStorage;
  });

  it('por defecto el nivel máximo desbloqueado es 0', () => {
    expect(loadMaxLevel()).toBe(0);
  });

  it('unlockLevel avanza pero nunca retrocede', () => {
    unlockLevel(2);
    expect(loadMaxLevel()).toBe(2);
    unlockLevel(1); // no retrocede
    expect(loadMaxLevel()).toBe(2);
    unlockLevel(3);
    expect(loadMaxLevel()).toBe(3);
  });

  it('guarda y carga ajustes dentro de rango', () => {
    saveSettings({ sensitivity: 2, fov: 90, volume: 0.5 });
    expect(loadSettings()).toEqual({ sensitivity: 2, fov: 90, volume: 0.5 });
  });

  it('recorta valores fuera de rango al cargar', () => {
    saveSettings({ sensitivity: 99, fov: 10, volume: 5 });
    const s = loadSettings();
    expect(s.sensitivity).toBeLessThanOrEqual(3);
    expect(s.fov).toBeGreaterThanOrEqual(60);
    expect(s.volume).toBeLessThanOrEqual(1);
  });

  it('sin localStorage usa los ajustes por defecto sin lanzar', () => {
    delete (globalThis as unknown as { localStorage?: MemStorage }).localStorage;
    expect(() => loadSettings()).not.toThrow();
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(loadMaxLevel()).toBe(0);
  });
});
