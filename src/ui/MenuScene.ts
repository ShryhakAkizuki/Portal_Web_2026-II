import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';

/** Menú principal: iniciar partida o ver créditos. */
export class MenuScene extends UiScene {
  constructor(
    private readonly router: Router,
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    return {
      title: 'PORTAL WEB',
      buttons: [
        { label: 'Jugar', onClick: () => this.router.startGame() },
        { label: 'Créditos', onClick: () => this.router.showCredits() },
      ],
    };
  }
}
