import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';
import { MenuBackground3D } from './MenuBackground3D';

/**
 * Menú principal: sobre un fondo 3D (el personaje disparando su pistola de
 * portales) se superpone el panel con los botones.
 */
export class MenuScene extends UiScene {
  private bg: MenuBackground3D | null = null;

  constructor(
    private readonly router: Router,
    env?: UiEnv,
  ) {
    super(env);
  }

  override enter(): void {
    super.enter();
    // Monta la escena 3D detrás del panel del overlay (solo si hay WebGL/DOM).
    const overlay = this.activeOverlay;
    if (overlay && typeof document !== 'undefined' && this.env.doc === undefined) {
      try {
        this.bg = new MenuBackground3D(document);
        overlay.root.insertBefore(this.bg.canvas, overlay.root.firstChild);
        this.bg.mount(overlay.root);
      } catch {
        this.bg = null; // sin WebGL: queda el fondo de textura normal
      }
    }
  }

  override exit(): void {
    this.bg?.dispose();
    this.bg = null;
    super.exit();
  }

  protected build(): OverlayOptions {
    return {
      title: 'PORTAL WEB',
      buttons: [
        { label: 'Jugar', onClick: () => this.router.startGame() },
        { label: 'Niveles', onClick: () => this.router.showLevelSelect() },
        { label: 'Ajustes', onClick: () => this.router.showSettings() },
        { label: 'Créditos', onClick: () => this.router.showCredits() },
      ],
    };
  }
}
