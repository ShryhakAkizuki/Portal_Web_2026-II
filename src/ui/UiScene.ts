import type { Scene } from '../types/contracts';
import { Overlay, type OverlayOptions } from './Overlay';

/** Entorno DOM inyectable para las escenas de UI (pruebas sin navegador). */
export interface UiEnv {
  parent?: HTMLElement;
  doc?: Document;
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

/**
 * Escena de UI (menú, créditos, pausa, victoria): muestra un `Overlay` DOM al
 * entrar y lo retira al salir. No dibuja nada en el canvas por fotograma; el
 * `Renderer` conserva lo último pintado detrás del overlay (útil para la pausa,
 * que se ve sobre el juego congelado).
 *
 * `build()` se evalúa en `enter()` para que los botones capturen el estado
 * actual (p. ej. el router) en el momento de mostrarse.
 */
export abstract class UiScene implements Scene {
  private overlay: Overlay | null = null;

  constructor(protected readonly env: UiEnv = {}) {}

  protected abstract build(): OverlayOptions;

  /** Documento efectivo (inyectado o global), para construir cuerpos propios. */
  protected get doc(): Document {
    return this.env.doc ?? document;
  }

  enter(): void {
    this.overlay = new Overlay({ ...this.env, ...this.build() });
    this.overlay.mount();
  }

  update(_dt: number): void {}

  render(_alpha: number): void {}

  exit(): void {
    this.overlay?.unmount();
    this.overlay = null;
  }

  /** Expuesto para pruebas: el overlay montado (o null si no está activo). */
  get activeOverlay(): Overlay | null {
    return this.overlay;
  }
}
