import { App } from './core/App';
import { EventBus } from './core/EventBus';
import { Renderer } from './systems/Renderer';
import { PhysicsWorld } from './systems/PhysicsWorld';
import { InputManager } from './systems/InputManager';
import { PortalSystem } from './systems/PortalSystem';
import { AudioSystem } from './systems/AudioSystem';
import { registerAll } from './levels/registerAll';
import level1 from './levels/data/level-1.json';
import level2 from './levels/data/level-2.json';
import level3 from './levels/data/level-3.json';
import level4 from './levels/data/level-4.json';
import level5 from './levels/data/level-5.json';
import type { LevelData } from './types/contracts';

const LEVELS = [level1, level2, level3, level4, level5] as unknown as LevelData[];

async function main(): Promise<void> {
  const el = document.getElementById('game');
  if (!(el instanceof HTMLCanvasElement)) {
    throw new Error('Canvas #game no encontrado en index.html');
  }
  const canvas = el;

  const renderer = new Renderer(canvas);
  const physics = await PhysicsWorld.create();
  const input = new InputManager({ target: window, canvas, doc: document });
  const bus = new EventBus();
  const portals = new PortalSystem({ physics, bus, renderer });
  const audio = new AudioSystem(bus);
  void audio.load().catch((err) => console.warn('Audio no disponible:', err));

  registerAll();

  function resize(): void {
    renderer.resize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();

  // Reanuda el audio y captura el puntero con el primer gesto del usuario.
  canvas.addEventListener('click', () => {
    input.lockPointer();
    audio.unlock();
  });

  const app = new App({ renderer, physics, input, bus, portals, audio, levels: LEVELS });
  app.start();
}

void main();
