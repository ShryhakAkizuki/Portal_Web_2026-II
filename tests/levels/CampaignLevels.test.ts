import { describe, expect, it } from 'vitest';
import { validateLevel } from '../../src/levels/levelSchema';
import level1 from '../../src/levels/data/level-1.json';
import level2 from '../../src/levels/data/level-2.json';
import level3 from '../../src/levels/data/level-3.json';
import level4 from '../../src/levels/data/level-4.json';
import level5 from '../../src/levels/data/level-5.json';
import type { DoorDef, EntityDef, LevelData } from '../../src/types/contracts';

const LEVELS: Array<{ name: string; data: unknown }> = [
  { name: 'level-1', data: level1 },
  { name: 'level-2', data: level2 },
  { name: 'level-3', data: level3 },
  { name: 'level-4', data: level4 },
  { name: 'level-5', data: level5 },
];

describe('Niveles de la campaña', () => {
  it('los 4 niveles pasan la validación del schema', () => {
    for (const { name, data } of LEVELS) {
      expect(() => validateLevel(data), `${name} debe validar`).not.toThrow();
    }
  });

  it('cada nivel tiene exactamente una salida', () => {
    for (const { name, data } of LEVELS) {
      const lvl = data as LevelData;
      const exits = lvl.entities.filter((e: EntityDef) => e.type === 'exit');
      expect(exits.length, `${name}`).toBe(1);
    }
  });

  it('cada puerta abre con botones que existen en el nivel', () => {
    for (const { name, data } of LEVELS) {
      const lvl = data as LevelData;
      const ids = new Set(lvl.entities.map((e: EntityDef) => e.id));
      for (const e of lvl.entities) {
        if (e.type === 'door') {
          for (const ref of (e as DoorDef).opensOn) {
            expect(ids.has(ref), `${name}: puerta refiere a "${ref}"`).toBe(true);
          }
        }
      }
    }
  });

  it('tienen ids únicos de campaña y nombres no vacíos', () => {
    const seen = new Set<string>();
    for (const { data } of LEVELS) {
      const lvl = data as LevelData;
      expect(lvl.name.length).toBeGreaterThan(0);
      expect(seen.has(lvl.id)).toBe(false);
      seen.add(lvl.id);
    }
  });
});
