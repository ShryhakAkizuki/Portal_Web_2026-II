import type { IEventBus, PortalColor } from '../types/contracts';
import { UI_COLORS } from './theme';

export interface HudEnv {
  parent?: HTMLElement;
  doc?: Document;
}

/**
 * HUD del juego (no bloqueante, convive con el render): mira central,
 * indicadores de portal azul/naranja que se encienden al colocarse, y una línea
 * de mensaje contextual. Escucha el bus (`portal:placed`, `level:completed`) y
 * expone `setMessage` para avisos puntuales.
 */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly dotBlue: HTMLDivElement;
  private readonly dotOrange: HTMLDivElement;
  private readonly message: HTMLDivElement;
  private readonly parent: HTMLElement;
  private readonly offBus: Array<() => void> = [];
  private messageTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly bus: IEventBus,
    env: HudEnv = {},
  ) {
    const doc = env.doc ?? document;
    this.parent = env.parent ?? doc.body;

    this.root = doc.createElement('div');
    this.root.style.cssText =
      'position:fixed;inset:0;z-index:50;pointer-events:none;' +
      `font:600 14px/1.4 system-ui,sans-serif;color:${UI_COLORS.text};`;

    // Mira (crosshair) central.
    const cross = doc.createElement('div');
    cross.style.cssText =
      'position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;' +
      'border-radius:50%;background:rgba(255,255,255,0.85);' +
      'box-shadow:0 0 0 2px rgba(0,0,0,0.4);';
    this.root.appendChild(cross);

    // Indicadores de portal (abajo al centro).
    const bar = doc.createElement('div');
    bar.style.cssText =
      'position:absolute;left:50%;bottom:18px;transform:translateX(-50%);' +
      'display:flex;gap:16px;align-items:center;';
    this.dotBlue = this.makeDot(doc, UI_COLORS.blue);
    this.dotOrange = this.makeDot(doc, UI_COLORS.orange);
    bar.appendChild(this.labelled(doc, 'Azul', this.dotBlue));
    bar.appendChild(this.labelled(doc, 'Naranja', this.dotOrange));
    this.root.appendChild(bar);

    // Mensaje contextual (arriba al centro).
    this.message = doc.createElement('div');
    this.message.style.cssText =
      'position:absolute;left:50%;top:24px;transform:translateX(-50%);' +
      'padding:6px 12px;border-radius:6px;background:rgba(0,0,0,0.55);' +
      'opacity:0;transition:opacity 0.2s;';
    this.root.appendChild(this.message);
  }

  mount(): void {
    this.parent.appendChild(this.root);
    this.offBus.push(this.bus.on('portal:placed', (d) => this.setPortal(d.color, true)));
    this.offBus.push(
      this.bus.on('level:completed', () => this.setMessage('¡Nivel completado!', 1500)),
    );
  }

  /** Enciende/apaga el indicador de un portal. */
  setPortal(color: PortalColor, on: boolean): void {
    const dot = color === 'blue' ? this.dotBlue : this.dotOrange;
    dot.style.opacity = on ? '1' : '0.25';
  }

  /** Muestra un mensaje; si `ms` > 0 se oculta solo tras ese tiempo. */
  setMessage(text: string, ms = 0): void {
    this.message.textContent = text;
    this.message.style.opacity = text ? '1' : '0';
    if (this.messageTimer !== null) {
      clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
    if (text && ms > 0) {
      this.messageTimer = setTimeout(() => {
        this.message.style.opacity = '0';
      }, ms);
    }
  }

  dispose(): void {
    for (const off of this.offBus) {
      off();
    }
    this.offBus.length = 0;
    if (this.messageTimer !== null) {
      clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
    this.root.remove();
  }

  private makeDot(doc: Document, color: string): HTMLDivElement {
    const dot = doc.createElement('div');
    dot.style.cssText =
      `width:12px;height:12px;border-radius:50%;background:${color};opacity:0.25;` +
      `box-shadow:0 0 8px ${color};transition:opacity 0.15s;`;
    return dot;
  }

  private labelled(doc: Document, text: string, dot: HTMLDivElement): HTMLDivElement {
    const wrap = doc.createElement('div');
    wrap.style.cssText = 'display:flex;gap:6px;align-items:center;opacity:0.9;';
    const label = doc.createElement('span');
    label.textContent = text;
    wrap.appendChild(dot);
    wrap.appendChild(label);
    return wrap;
  }
}
