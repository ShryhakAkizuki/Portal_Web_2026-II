import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';

/** Pantalla de victoria tras completar el último nivel. */
export class VictoryScene extends UiScene {
  constructor(
    private readonly router: Router,
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    return {
      title: '¡Completado!',
      subtitle: 'Has superado todas las cámaras de prueba.',
      buttons: [
        { label: 'Menú principal', onClick: () => this.router.showMenu() },
        { label: 'Créditos', onClick: () => this.router.showCredits() },
      ],
    };
  }
}
