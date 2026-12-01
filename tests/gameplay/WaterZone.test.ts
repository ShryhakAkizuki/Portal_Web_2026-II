import { beforeEach, describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { EventBus } from '../../src/core/EventBus';
import { PhysicsWorld } from '../../src/systems/PhysicsWorld';
import { WaterZone } from '../../src/gameplay/WaterZone';
import type { MechanismDeps } from '../../src/gameplay/Mechanism';
import type { IRenderer, WaterDef } from '../../src/types/contracts';

describe('WaterZone', () => {
  let pw: PhysicsWorld;
  let bus: EventBus;
  let deps: MechanismDeps;

  beforeEach(async () => {
    pw = await PhysicsWorld.create();
    bus = new EventBus();
    deps = { physics: pw, renderer: { scene: new Scene() } as unknown as IRenderer, bus };
  });

  const def: WaterDef = { type: 'water', id: 'water', position: [0, 0, 0], size: [4, 2, 4] };

  it('es un sensor y no colisiona (kind sensor)', () => {
    const water = new WaterZone(def, deps, 'lvl');
    expect(water.kind).toBe('water');
    expect(water.body!.userData.kind).toBe('sensor');
  });

  it('emite player:died una sola vez cuando el jugador la toca', () => {
    const water = new WaterZone(def, deps, 'lvl');
    // Jugador (cuerpo kinemático) dentro del volumen de agua.
    pw.createBody({
      type: 'kinematic',
      position: [0, 0, 0],
      shape: { kind: 'capsule', halfHeight: 0.6, radius: 0.3 },
      userData: { entityId: 'player', kind: 'player' },
    });
    pw.step(1 / 60);

    const deaths: string[] = [];
    bus.on('player:died', (d) => deaths.push(d.levelId));

    water.update(1 / 60);
    water.update(1 / 60);
    expect(deaths).toEqual(['lvl']); // solo una vez
  });

  it('no mata si no hay jugador dentro', () => {
    const water = new WaterZone(def, deps, 'lvl');
    pw.step(1 / 60);
    const deaths: string[] = [];
    bus.on('player:died', (d) => deaths.push(d.levelId));
    water.update(1 / 60);
    expect(deaths).toEqual([]);
  });
});
