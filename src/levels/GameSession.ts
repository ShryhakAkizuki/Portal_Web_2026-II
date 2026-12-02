import { Level } from './Level';
import { PortalGun } from '../gameplay/PortalGun';
import { PropHolder } from '../gameplay/PropHolder';
import { FootstepController } from '../gameplay/FootstepController';
import { unlockLevel } from '../core/Storage';
import { quoteForLevel } from './levelQuotes';
import type {
  IEventBus,
  IInput,
  IPhysicsWorld,
  IPlayer,
  IPortalSystem,
  IRenderer,
  LevelData,
  Scene,
} from '../types/contracts';
import type { AudioSystem } from '../systems/AudioSystem';
import type { Router } from '../ui/Router';

export interface GameSessionDeps {
  physics: IPhysicsWorld;
  renderer: IRenderer;
  bus: IEventBus;
  input: IInput;
  portals: IPortalSystem;
  audio: AudioSystem;
  router: Router;
  /**
   * Transición visual entre niveles (cortina que cierra/abre con una frase y un
   * diálogo de carga). Recibe el cambio de nivel como callback a ejecutar con la
   * pantalla ya cerrada, la frase del nivel destino y su índice (0-based, para
   * el audio de diálogo). Opcional: sin ella (p. ej. en tests) el cambio es
   * inmediato, sin animación.
   */
  transition?: (onClosed: () => void, caption: string, levelIndex: number) => void;
}

/**
 * Orquesta una partida como una cadena de niveles. Es la `Scene` activa durante
 * el juego: construye el `Level` actual, le inyecta los controladores del
 * jugador (pistola, agarre, pasos) y, al recibir `level:completed`, avanza al
 * siguiente nivel; tras el último, pide la pantalla de victoria al router.
 *
 * Los niveles se recrean al avanzar (carga/descarga limpias de `Level`), de
 * modo que no hay estado residual entre uno y otro.
 */
export class GameSession implements Scene {
  private readonly levels: readonly LevelData[];
  private current: Level | null = null;
  private player: IPlayer | null = null;
  private index = 0;
  private offCompleted: (() => void) | null = null;
  private offDied: (() => void) | null = null;
  private advancing = false;
  private resetting = false;

  constructor(
    private readonly deps: GameSessionDeps,
    levels: readonly LevelData[],
    private readonly startIndex = 0,
  ) {
    if (levels.length === 0) {
      throw new Error('GameSession necesita al menos un nivel');
    }
    this.levels = levels;
  }

  /** Índice del nivel actual (0-based), para HUD/tests. */
  get levelIndex(): number {
    return this.index;
  }

  get levelCount(): number {
    return this.levels.length;
  }

  enter(): void {
    this.index = Math.min(Math.max(0, this.startIndex), this.levels.length - 1);
    unlockLevel(this.index);
    this.offCompleted = this.deps.bus.on('level:completed', () => this.onLevelCompleted());
    this.offDied = this.deps.bus.on('player:died', () => this.onPlayerDied());
    this.loadLevel(this.index);
  }

  update(dt: number): void {
    this.current?.update(dt);
    this.checkFall();
  }

  /**
   * Plano de muerte: si el jugador cae bajo `killY`, muere. Además, si un cubo
   * cae al vacío, se reubica en su spawn para no bloquear el puzle (robustez).
   */
  private checkFall(): void {
    const killY = this.levels[this.index].killY;
    if (killY === undefined || this.current === null) {
      return;
    }

    // Reubicar props caídos (antes de comprobar al jugador).
    for (const e of this.current.entities) {
      if (e.kind === 'prop' && e.body !== undefined) {
        const y = this.deps.physics.getPose(e.body).position[1];
        if (y < killY && isRespawnable(e)) {
          e.respawn();
        }
      }
    }

    if (this.resetting || this.player === null || this.player.body === undefined) {
      return;
    }
    const y = this.deps.physics.getPose(this.player.body).position[1];
    if (y < killY) {
      this.onPlayerDied();
    }
  }

  render(alpha: number): void {
    this.current?.render(alpha);
  }

  exit(): void {
    this.offCompleted?.();
    this.offCompleted = null;
    this.offDied?.();
    this.offDied = null;
    // Limpiar portales ANTES de descargar (cuerpos anfitriones aún vivos), para
    // no dejar huecos/estado residual que afecten a la siguiente partida.
    this.deps.portals.clear();
    this.current?.exit();
    this.current = null;
    this.player = null;
    // Reinicia banderas para que una nueva partida empiece de cero.
    this.advancing = false;
    this.resetting = false;
  }

  /** Reinicia el nivel actual desde cero (lo usa la pantalla de muerte). */
  restartLevel(): void {
    this.resetting = false;
    this.loadLevel(this.index);
  }

  private onPlayerDied(): void {
    if (this.resetting || this.advancing) {
      return;
    }
    this.resetting = true;
    // Muestra la pantalla de muerte; el reinicio lo decide el jugador
    // (Reintentar) a través del router. Posponer para no tocar la escena
    // mientras se está iterando el update del nivel.
    queueMicrotask(() => this.deps.router.showDeath());
  }

  private onLevelCompleted(): void {
    // El evento puede llegar durante el update del nivel; posponemos el cambio
    // para no destruir entidades que aún se están iterando.
    if (this.advancing) {
      return;
    }
    this.advancing = true;
    queueMicrotask(() => this.advance());
  }

  private advance(): void {
    this.advancing = false;
    const next = this.index + 1;
    if (next >= this.levels.length) {
      // Limpiar portales/huecos ANTES de descargar (cuerpos anfitriones vivos),
      // igual que en exit()/loadLevel(), para no dejar referencias colgantes.
      this.deps.portals.clear();
      this.current?.exit();
      this.current = null;
      this.deps.router.showVictory();
      return;
    }
    // Carga del siguiente nivel oculta tras la cortina: el intercambio ocurre
    // con la pantalla cerrada. Sin `transition` (tests) el cambio es inmediato.
    const swap = (): void => {
      this.index = next;
      unlockLevel(this.index); // guarda el progreso al llegar a un nivel nuevo
      this.loadLevel(this.index);
    };
    if (this.deps.transition !== undefined) {
      this.deps.transition(swap, quoteForLevel(this.levels[next].id), next);
    } else {
      swap();
    }
  }

  private loadLevel(i: number): void {
    // Limpiar portales ANTES de descargar el nivel (cuerpos anfitriones vivos).
    this.deps.portals.clear();
    this.current?.exit();
    const level = new Level(
      {
        physics: this.deps.physics,
        renderer: this.deps.renderer,
        bus: this.deps.bus,
        input: this.deps.input,
        portals: this.deps.portals,
      },
      this.levels[i],
    );
    level.enter();

    const player = level.getEntity('player') as IPlayer | undefined;
    this.player = player ?? null;
    if (player) {
      level.addController(
        new PortalGun({
          physics: this.deps.physics,
          input: this.deps.input,
          portals: this.deps.portals,
          player,
          renderer: this.deps.renderer,
          bus: this.deps.bus,
        }),
      );
      level.addController(new FootstepController({ player, audio: this.deps.audio }));
      level.addController(
        new PropHolder({
          physics: this.deps.physics,
          input: this.deps.input,
          player,
          bus: this.deps.bus,
          getEntity: (id) => level.getEntity(id),
        }),
      );
    }

    this.current = level;
  }
}

/** Entidad con `respawn()` (p. ej. el cubo), para reubicarla si cae al vacío. */
function isRespawnable(e: unknown): e is { respawn: () => void } {
  return typeof (e as { respawn?: unknown }).respawn === 'function';
}
