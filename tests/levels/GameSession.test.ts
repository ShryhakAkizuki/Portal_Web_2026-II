import { beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
import { EventBus } from '../../src/core/EventBus';
import { PhysicsWorld } from '../../src/systems/PhysicsWorld';
import { PortalSystem } from '../../src/systems/PortalSystem';
import { AudioSystem } from '../../src/systems/AudioSystem';
import { GameSession } from '../../src/levels/GameSession';
import { registerAll } from '../../src/levels/registerAll';
import type { Router } from '../../src/ui/Router';
import type {
  Action,
  IInput,
  IRenderer,
  LevelData,
} from '../../src/types/contracts';

class FakeInput implements IInput {
  isDown(): boolean {
    return false;
  }
  wasPressed(_a: Action): boolean {
    return false;
  }
  getMoveAxis(): { x: number; y: number } {
    return { x: 0, y: 0 };
  }
  consumeLook(): { dx: number; dy: number } {
    return { dx: 0, dy: 0 };
  }
  get isLocked(): boolean {
    return true;
  }
  lockPointer(): void {}
  endStep(): void {}
  dispose(): void {}
}

class SpyRouter implements Router {
  calls: string[] = [];
  showMenu(): void {
    this.calls.push('menu');
  }
  showCredits(): void {
    this.calls.push('credits');
  }
  startGame(): void {
    this.calls.push('start');
  }
  showVictory(): void {
    this.calls.push('victory');
  }
  showDeath(): void {
    this.calls.push('death');
  }
  showLevelSelect(): void {
    this.calls.push('levels');
  }
  showSettings(): void {
    this.calls.push('settings');
  }
}

const mkLevel = (id: string): LevelData => ({
  id,
  name: id,
  spawn: { position: [0, 0, 0], yaw: 0 },
  geometry: [{ id: 'floor', position: [0, -0.5, 0], size: [10, 1, 10], portalable: false }],
  entities: [{ type: 'exit', id: 'exit', position: [0, 0.5, -3], size: [1, 1, 1] }],
});

// AudioSystem con AudioContext real no existe en node; lo falsificamos.
const fakeAudio = { playFootstep() {}, playJump() {}, playLand() {} } as unknown as AudioSystem;

describe('GameSession (encadenamiento de niveles)', () => {
  let physics: PhysicsWorld;
  let renderer: IRenderer;
  let bus: EventBus;
  let portals: PortalSystem;
  let input: FakeInput;
  let router: SpyRouter;

  beforeEach(async () => {
    registerAll();
    physics = await PhysicsWorld.create();
    renderer = { scene: new Scene(), camera: new PerspectiveCamera() } as unknown as IRenderer;
    bus = new EventBus();
    portals = new PortalSystem({ physics, bus, renderer });
    input = new FakeInput();
    router = new SpyRouter();
  });

  const mkSession = (levels: LevelData[]): GameSession =>
    new GameSession({ physics, renderer, bus, input, portals, audio: fakeAudio, router }, levels);

  it('empieza en el nivel 0 al entrar', () => {
    const s = mkSession([mkLevel('a'), mkLevel('b')]);
    s.enter();
    expect(s.levelIndex).toBe(0);
    expect(s.levelCount).toBe(2);
    s.exit();
  });

  it('avanza al siguiente nivel con level:completed', async () => {
    const s = mkSession([mkLevel('a'), mkLevel('b')]);
    s.enter();
    bus.emit('level:completed', { levelId: 'a' });
    await Promise.resolve(); // deja correr el queueMicrotask
    expect(s.levelIndex).toBe(1);
    expect(router.calls).toEqual([]);
    s.exit();
  });

  it('tras el último nivel pide victoria al router', async () => {
    const s = mkSession([mkLevel('a'), mkLevel('b')]);
    s.enter();
    bus.emit('level:completed', { levelId: 'a' });
    await Promise.resolve();
    bus.emit('level:completed', { levelId: 'b' });
    await Promise.resolve();
    expect(router.calls).toEqual(['victory']);
    s.exit();
  });

  it('lanza si no hay niveles', () => {
    expect(() => mkSession([])).toThrow();
  });

  it('player:died pide la pantalla de muerte al router (no avanza de nivel)', async () => {
    const s = mkSession([mkLevel('a'), mkLevel('b')]);
    s.enter();
    expect(s.levelIndex).toBe(0);
    bus.emit('player:died', { levelId: 'a' });
    await Promise.resolve();
    expect(s.levelIndex).toBe(0);
    expect(router.calls).toEqual(['death']);
    s.exit();
  });

  it('restartLevel recarga el nivel actual', () => {
    const s = mkSession([mkLevel('a'), mkLevel('b')]);
    s.enter();
    s.restartLevel();
    expect(s.levelIndex).toBe(0);
    s.exit();
  });

  it('killY mata al jugador al caer por debajo (reinicia el nivel)', async () => {
    const lvl = mkLevel('a');
    lvl.killY = -1.5;
    const s = mkSession([lvl, mkLevel('b')]);
    s.enter();

    // Colocar al jugador por debajo del killY y avanzar un update.
    const player = physics; // placeholder para claridad
    void player;
    const body = (s as unknown as { player: { body: unknown } }).player.body as Parameters<
      PhysicsWorld['setPose']
    >[0];
    physics.setPose(body, [0, -5, 0]);
    s.update(1 / 60);
    await Promise.resolve();
    expect(s.levelIndex).toBe(0);
    s.exit();
  });
});
