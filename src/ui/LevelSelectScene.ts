import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';
import { loadMaxLevel } from '../core/Storage';

/**
 * Selector de niveles: lista los niveles por nombre; los que superan el máximo
 * desbloqueado aparecen bloqueados. Elegir uno inicia la partida en ese nivel.
 */
export class LevelSelectScene extends UiScene {
  constructor(
    private readonly router: Router,
    private readonly levelNames: readonly string[],
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    const maxUnlocked = loadMaxLevel();
    const buttons = this.levelNames.map((name, i) => {
      const locked = i > maxUnlocked;
      return {
        label: name,
        locked,
        onClick: () => this.router.startGame(i),
      };
    });
    buttons.push({ label: 'Volver', locked: false, onClick: () => this.router.showMenu() });
    return {
      title: 'Niveles',
      subtitle: 'Selecciona una cámara de pruebas',
      buttons,
    };
  }
}
