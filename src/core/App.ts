import { Game } from './Game';
import { SceneManager } from './SceneManager';
import type { EventBus } from './EventBus';
import type { Renderer } from '../systems/Renderer';
import type { PhysicsWorld } from '../systems/PhysicsWorld';
import type { InputManager } from '../systems/InputManager';
import type { PortalSystem } from '../systems/PortalSystem';
import type { AudioSystem } from '../systems/AudioSystem';
import { GameSession } from '../levels/GameSession';
import { MenuScene } from '../ui/MenuScene';
import { CreditsScene } from '../ui/CreditsScene';
import { VictoryScene } from '../ui/VictoryScene';
import { PauseScene } from '../ui/PauseScene';
import { Hud } from '../ui/Hud';
import type { Router } from '../ui/Router';
import type { LevelData } from '../types/contracts';

export interface AppDeps {
  renderer: Renderer;
  physics: PhysicsWorld;
  input: InputManager;
  bus: EventBus;
  portals: PortalSystem;
  audio: AudioSystem;
  levels: readonly LevelData[];
}

/**
 * Orquestador de la aplicación: implementa el `Router`, posee el `SceneManager`
 * y el `Game` loop, y conmuta entre menú, créditos, juego (GameSession) y
 * victoria. Gestiona también la pausa como un overlay encima del juego (no un
 * cambio de escena) para no destruir el nivel en curso.
 */
export class App implements Router {
  private readonly scenes = new SceneManager();
  private readonly game: Game;
  private hud: Hud | null = null;
  private pause: PauseScene | null = null;
  private inGame = false;

  constructor(private readonly deps: AppDeps) {
    this.game = new Game({
      update: (dt) => this.scenes.update(dt),
      render: (alpha) => this.scenes.render(alpha),
    });
  }

  start(): void {
    this.game.start();
    window.addEventListener('keydown', this.onKeyDown);
    // Salir del pointer-lock durante el juego (Esc o clic fuera) = pausar.
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.showMenu();
  }

  showMenu(): void {
    this.leaveGame();
    void this.scenes.change(new MenuScene(this));
  }

  showCredits(): void {
    this.leaveGame();
    void this.scenes.change(new CreditsScene(this));
  }

  showVictory(): void {
    this.leaveGame();
    void this.scenes.change(new VictoryScene(this));
  }

  startGame(): void {
    this.leaveGame();
    this.inGame = true;
    this.hud = new Hud(this.deps.bus);
    this.hud.mount();
    const session = new GameSession(
      {
        physics: this.deps.physics,
        renderer: this.deps.renderer,
        bus: this.deps.bus,
        input: this.deps.input,
        portals: this.deps.portals,
        audio: this.deps.audio,
        router: this,
      },
      this.deps.levels,
    );
    void this.scenes.change(session);
    this.deps.input.lockPointer();
  }

  /** Limpia el estado de juego (HUD, pausa) al salir hacia una pantalla. */
  private leaveGame(): void {
    if (this.pause) {
      this.pause.exit();
      this.pause = null;
    }
    this.game.paused = false;
    if (this.hud) {
      this.hud.dispose();
      this.hud = null;
    }
    this.inGame = false;
  }

  private readonly onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Escape' || !this.inGame) {
      return;
    }
    // Si ya está pausado, Esc reanuda. Si no, el navegador saldrá del
    // pointer-lock y `onPointerLockChange` abrirá la pausa.
    if (this.pause) {
      this.resume();
    }
  };

  private readonly onPointerLockChange = (): void => {
    if (!this.inGame) {
      return;
    }
    const locked = document.pointerLockElement !== null;
    if (!locked && !this.pause) {
      this.openPause();
    }
  };

  private openPause(): void {
    this.game.paused = true;
    this.pause = new PauseScene({
      onResume: () => this.resume(),
      onMenu: () => this.showMenu(),
    });
    this.pause.enter();
  }

  private resume(): void {
    if (this.pause) {
      this.pause.exit();
      this.pause = null;
    }
    this.game.paused = false;
    this.deps.input.lockPointer();
  }
}
