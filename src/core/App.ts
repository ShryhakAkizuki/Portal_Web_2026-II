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
import { DeathScene } from '../ui/DeathScene';
import { LevelSelectScene } from '../ui/LevelSelectScene';
import { SettingsScene } from '../ui/SettingsScene';
import { Hud } from '../ui/Hud';
import type { Router } from '../ui/Router';
import { loadSettings, type Settings } from './Storage';
import { setUiClickSound } from '../ui/uiSound';
import { runtimeSettings } from '../config';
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
  private death: DeathScene | null = null;
  private session: GameSession | null = null;
  private inGame = false;

  constructor(private readonly deps: AppDeps) {
    this.game = new Game({
      update: (dt) => this.scenes.update(dt),
      render: (alpha) => this.scenes.render(alpha),
    });
  }

  start(): void {
    this.applySettings(loadSettings()); // aplica ajustes guardados al arrancar
    setUiClickSound(() => this.deps.audio.playUiClick()); // clic en botones de UI
    this.game.start();
    window.addEventListener('keydown', this.onKeyDown);
    // Salir del pointer-lock durante el juego (Esc o clic fuera) = pausar.
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.showMenu();
  }

  showMenu(): void {
    this.leaveGame();
    this.deps.audio.startMenuMusic();
    void this.scenes.change(new MenuScene(this));
  }

  showCredits(): void {
    this.leaveGame();
    this.deps.audio.startMenuMusic();
    void this.scenes.change(new CreditsScene(this));
  }

  showLevelSelect(): void {
    this.leaveGame();
    this.deps.audio.startMenuMusic();
    const names = this.deps.levels.map((l) => l.name);
    void this.scenes.change(new LevelSelectScene(this, names));
  }

  showSettings(): void {
    this.leaveGame();
    this.deps.audio.startMenuMusic();
    void this.scenes.change(
      new SettingsScene(this, { onChange: (s) => this.applySettings(s) }),
    );
  }

  showVictory(): void {
    this.leaveGame();
    this.deps.audio.startMenuMusic();
    void this.scenes.change(new VictoryScene(this));
  }

  startGame(levelIndex = 0): void {
    this.leaveGame();
    this.deps.audio.stopMenuMusic(); // la música de menú no suena en el juego
    this.inGame = true;
    this.hud = new Hud(this.deps.bus);
    this.hud.mount();
    this.session = new GameSession(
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
      levelIndex,
    );
    void this.scenes.change(this.session);
    this.deps.audio.startLevelMusic();
    this.deps.input.lockPointer();
  }

  /** Aplica ajustes (sensibilidad, FOV, volumen) de forma inmediata. */
  private applySettings(s: Settings): void {
    runtimeSettings.sensitivity = s.sensitivity;
    this.deps.renderer.camera.fov = s.fov;
    this.deps.renderer.camera.updateProjectionMatrix();
    this.deps.audio.setMasterVolume(s.volume);
  }

  showDeath(): void {
    if (!this.inGame || this.death) {
      return;
    }
    this.game.paused = true;
    // Montar la pantalla ANTES de soltar el puntero: así el handler de
    // pointerlockchange ve `this.death` y no abre además la pausa.
    this.death = new DeathScene({
      onRetry: () => this.retryLevel(),
      onMenu: () => this.showMenu(),
    });
    this.death.enter();
    // Liberar el puntero: aparece el cursor para el menú y, al no estar
    // capturado, la cámara deja de rotar con el ratón.
    document.exitPointerLock();
  }

  private retryLevel(): void {
    if (this.death) {
      this.death.exit();
      this.death = null;
    }
    this.session?.restartLevel();
    this.game.paused = false;
    this.deps.input.lockPointer();
  }

  /** Limpia el estado de juego (HUD, pausa) al salir hacia una pantalla. */
  private leaveGame(): void {
    if (this.pause) {
      this.pause.exit();
      this.pause = null;
    }
    if (this.death) {
      this.death.exit();
      this.death = null;
    }
    this.game.paused = false;
    if (this.hud) {
      this.hud.dispose();
      this.hud = null;
    }
    this.deps.audio.stopLevelMusic();
    this.session = null;
    this.inGame = false;
    // Liberar el puntero al salir del juego (victoria, menú…): reaparece el
    // cursor para la UI. Es idempotente si ya estaba suelto.
    if (typeof document !== 'undefined') {
      document.exitPointerLock();
    }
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
    // No abrir pausa si hay pantalla de muerte activa (ya está detenido).
    if (!locked && !this.pause && !this.death) {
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
