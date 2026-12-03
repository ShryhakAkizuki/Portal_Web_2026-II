import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';

export interface PauseHandlers {
  onResume(): void;
  onMenu(): void;
}

/**
 * Pantalla de pausa superpuesta al juego (fondo translúcido: se ve el nivel
 * congelado detrás). Reanudar con el botón o con Escape; también permite volver
 * al menú. No gestiona la pausa de la simulación en sí (eso lo hace quien la
 * muestra, con `Game.paused`); aquí solo es la UI.
 */
export class PauseScene extends UiScene {
  constructor(
    private readonly handlers: PauseHandlers,
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    return {
      title: 'Pausa',
      translucent: true,
      buttons: [
        { label: 'Reanudar', onClick: () => this.handlers.onResume() },
        { label: 'Menú principal', onClick: () => this.handlers.onMenu() },
      ],
    };
  }
}
