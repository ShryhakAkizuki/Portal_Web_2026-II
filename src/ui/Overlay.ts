import {
  UI_COLORS,
  UI_FONT,
  createBackgroundCanvas,
  stylePanel,
  styleButton,
  styleLockedButton,
} from './theme';
import { playUiClick } from './uiSound';

export interface OverlayButton {
  label: string;
  onClick: () => void;
  /** Botón deshabilitado (p. ej. nivel bloqueado): se ve oscuro e inactivo. */
  locked?: boolean;
  /** Fuerza el color de acento; por defecto alterna azul/naranja. */
  variant?: 'blue' | 'orange';
}

export interface OverlayOptions {
  title: string;
  subtitle?: string;
  buttons?: OverlayButton[];
  /** Nodo extra (p. ej. tabla de créditos) insertado entre subtítulo y botones. */
  body?: HTMLElement;
  /** Si es true, el fondo es semitransparente (para pausa sobre el juego). */
  translucent?: boolean;
  /** Contenedor donde montar el overlay (por defecto document.body). */
  parent?: HTMLElement;
  /** Callback al pulsar Escape mientras el overlay está montado. */
  onEscape?: () => void;
  /** Documento a usar (inyectable para pruebas; por defecto `document`). */
  doc?: Document;
  /** Ventana a usar para el listener de teclado (por defecto `window`). */
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

/**
 * Pantalla de UI superpuesta al canvas (DOM). Es un helper reutilizable para
 * menú, pausa, créditos y victoria: construye un overlay a pantalla completa
 * con título, cuerpo opcional y botones, y se monta/desmonta sin dejar nodos ni
 * listeners sueltos (clave para el ciclo de vida de las escenas).
 *
 * Inyecta el elemento raíz (`parent`) por constructor — por defecto
 * `document.body` — para poder probarlo con un contenedor de test.
 */
export class Overlay {
  readonly root: HTMLDivElement;
  private mounted = false;
  private readonly parent: HTMLElement;
  private readonly win: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  private readonly keyHandler: ((ev: KeyboardEvent) => void) | null;

  constructor(opts: OverlayOptions) {
    const doc = opts.doc ?? document;
    this.win = opts.win ?? window;
    this.parent = opts.parent ?? doc.body;
    this.root = doc.createElement('div');
    this.root.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:100',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      // Base oscura; encima va el canvas de hormigón (o translúcido en pausa).
      'background:' + (opts.translucent === true ? 'rgba(6,8,11,0.55)' : '#06080b'),
      'color:' + UI_COLORS.text,
      'font:' + UI_FONT,
      'text-align:center',
    ].join(';');

    // Fondo con la textura de hormigón del juego (detrás del panel).
    this.root.appendChild(createBackgroundCanvas(doc, opts.translucent === true));

    // Placa metálica que agrupa el contenido (estética de cámara de pruebas).
    const panel = doc.createElement('div');
    stylePanel(panel);
    this.root.appendChild(panel);

    const title = doc.createElement('h1');
    title.textContent = opts.title;
    title.style.cssText =
      'margin:0 0 4px;font-size:40px;font-weight:800;letter-spacing:0.22em;text-transform:uppercase;' +
      `background:linear-gradient(90deg,${UI_COLORS.blue},${UI_COLORS.orange});` +
      '-webkit-background-clip:text;background-clip:text;color:transparent;' +
      'filter:drop-shadow(0 0 16px rgba(58,160,255,0.45));';
    panel.appendChild(title);

    if (opts.subtitle !== undefined) {
      const sub = doc.createElement('p');
      sub.textContent = opts.subtitle;
      sub.style.cssText =
        `margin:0 0 18px;color:${UI_COLORS.textDim};font-weight:400;letter-spacing:0.14em;font-size:12px;text-transform:uppercase;`;
      panel.appendChild(sub);
    }

    if (opts.body !== undefined) {
      panel.appendChild(opts.body);
    }

    opts.buttons?.forEach((b, i) => {
      const btn = doc.createElement('button');
      btn.textContent = b.label;
      if (b.locked === true) {
        styleLockedButton(btn);
        btn.disabled = true;
      } else {
        // Alterna acentos azul/naranja como los dos portales si no se fuerza.
        styleButton(btn, b.variant ?? (i % 2 === 0 ? 'blue' : 'orange'));
        btn.addEventListener('click', () => {
          playUiClick();
          b.onClick();
        });
      }
      panel.appendChild(btn);
    });

    if (opts.onEscape) {
      const esc = opts.onEscape;
      this.keyHandler = (ev: KeyboardEvent): void => {
        if (ev.key === 'Escape') {
          esc();
        }
      };
    } else {
      this.keyHandler = null;
    }
  }

  mount(): void {
    if (this.mounted) {
      return;
    }
    this.parent.appendChild(this.root);
    if (this.keyHandler) {
      this.win.addEventListener('keydown', this.keyHandler as EventListener);
    }
    this.mounted = true;
  }

  unmount(): void {
    if (!this.mounted) {
      return;
    }
    if (this.keyHandler) {
      this.win.removeEventListener('keydown', this.keyHandler as EventListener);
    }
    this.root.remove();
    this.mounted = false;
  }

  get isMounted(): boolean {
    return this.mounted;
  }
}
