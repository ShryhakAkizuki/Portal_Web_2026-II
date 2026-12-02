import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';

export interface DeathHandlers {
  onRetry(): void;
  onMenu(): void;
}

/**
 * Pantalla de muerte superpuesta al juego (fondo translúcido: se ve el nivel
 * detrás). Permite reintentar el nivel actual o volver al menú. La pausa de la
 * simulación la gestiona quien la muestra (App), con `Game.paused`.
 */
export class DeathScene extends UiScene {
  constructor(
    private readonly handlers: DeathHandlers,
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    return {
      title: 'Has caído',
      subtitle: 'El sujeto de pruebas no sobrevivió.',
      translucent: true,
      buttons: [
        { label: 'Reintentar', onClick: () => this.handlers.onRetry() },
        { label: 'Menú principal', onClick: () => this.handlers.onMenu() },
      ],
    };
  }
}
