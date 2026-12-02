import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';
import { UI_COLORS } from './theme';
import { playUiClick } from './uiSound';
import { loadSettings, saveSettings, type Settings } from '../core/Storage';

export interface SettingsHandlers {
  /** Se llama con los ajustes actuales cada vez que cambian (aplicar en vivo). */
  onChange(s: Settings): void;
}

/**
 * Pantalla de ajustes: sensibilidad del ratón, FOV y volumen, con deslizadores.
 * Persiste en `localStorage` y notifica los cambios para aplicarlos en vivo.
 */
export class SettingsScene extends UiScene {
  private settings: Settings;

  constructor(
    private readonly router: Router,
    private readonly handlers: SettingsHandlers,
    env?: UiEnv,
  ) {
    super(env);
    this.settings = loadSettings();
  }

  protected build(): OverlayOptions {
    return {
      title: 'Ajustes',
      body: this.buildBody(),
      buttons: [{ label: 'Volver', onClick: () => this.router.showMenu() }],
    };
  }

  private buildBody(): HTMLElement {
    const doc = this.doc;
    const wrap = doc.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:14px;margin:0 0 18px;min-width:320px;';

    wrap.appendChild(
      this.slider(doc, 'Sensibilidad', 'sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2) + '×'),
    );
    wrap.appendChild(this.slider(doc, 'Campo de visión', 'fov', 60, 110, 1, (v) => `${Math.round(v)}°`));
    wrap.appendChild(
      this.slider(doc, 'Volumen', 'volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
    );
    return wrap;
  }

  private slider(
    doc: Document,
    label: string,
    key: keyof Settings,
    min: number,
    max: number,
    step: number,
    fmt: (v: number) => string,
  ): HTMLElement {
    const row = doc.createElement('div');
    row.style.cssText = 'display:flex;flex-direction:column;gap:4px;text-align:left;';

    const head = doc.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;font-size:14px;';
    const name = doc.createElement('span');
    name.textContent = label;
    const value = doc.createElement('span');
    value.style.color = UI_COLORS.blue;
    value.textContent = fmt(this.settings[key]);
    head.appendChild(name);
    head.appendChild(value);

    const input = doc.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(this.settings[key]);
    input.style.cssText = 'width:100%;accent-color:' + UI_COLORS.blue;
    input.addEventListener('input', () => {
      const v = Number.parseFloat(input.value);
      this.settings = { ...this.settings, [key]: v };
      value.textContent = fmt(v);
      saveSettings(this.settings);
      this.handlers.onChange(this.settings);
    });
    // Un clic al soltar el deslizador (no por cada input, para no saturar).
    input.addEventListener('change', () => playUiClick());

    row.appendChild(head);
    row.appendChild(input);
    return row;
  }
}
