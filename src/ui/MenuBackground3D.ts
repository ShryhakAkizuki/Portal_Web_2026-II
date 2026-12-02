import {
  AmbientLight,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { loadCharacter } from '../gameplay/models/characterGltf';
import { buildPortalGunModel } from '../gameplay/models/portalGunModel';
import { PORTAL_COLORS } from '../config';

const CYCLE = 1.9; // s entre disparos (más dinámico)
const AIM_TIME = 0.7; // s que tarda la pistola en girar hacia el objetivo
const BEAM_LIFE = 0.16; // s que dura el haz tras terminar de apuntar
const AIM_SPEED = 9; // rapidez del giro (slerp por segundo)

/**
 * Fondo 3D del menú: una escena propia (canvas + renderer aislados) con el
 * personaje girando lentamente y disparando su pistola de portales hacia una
 * pared, con haz de plasma, destello y un anillo de portal que aparece en el
 * impacto alternando azul/naranja. Vive solo mientras el menú está montado.
 */
export class MenuBackground3D {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly rig = new Group();
  private readonly beam: Mesh;
  private readonly flash: PointLight;
  private readonly portalRing: Mesh;
  private readonly portalFrame: Mesh;
  private readonly gun: Group;
  private readonly beamBaseLen: number;
  // El conjunto vive desplazado a +X; el personaje aparece en la mitad
  // IZQUIERDA de la pantalla (lejos del panel) y dispara hacia +X, es decir
  // hacia su derecha / el borde libre.
  private static readonly OFFSET_X = 2.4;
  // La pistola va pegada al borde derecho y dispara hacia −X; el portal aparece
  // junto al personaje (a su lado, lejos del panel).
  private readonly gunTip = new Vector3(7.4, 1.3, 0.5);
  private readonly hit = new Vector3(2.9, 1.25, 0.5);
  private raf = 0;
  private last = 0;
  private t = 0;
  private shotIndex = -1;
  private running = false;
  // Orientación objetivo de la pistola (se interpola hacia ella) y si ya disparó.
  private readonly gunTarget = new Quaternion();
  private fired = false;

  constructor(doc: Document) {
    this.canvas = doc.createElement('canvas');
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;';

    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;

    // La cámara encuadra la mitad IZQUIERDA del panel: el personaje queda a la
    // izquierda de la pantalla, libre del panel (centrado/derecha).
    this.camera = new PerspectiveCamera(46, 1, 0.1, 100);
    this.camera.position.set(3.7, 1.3, 6.6);
    this.camera.lookAt(3.7, 1.1, 0);

    this.scene.add(new AmbientLight(0xffffff, 0.5));
    const key = new DirectionalLight(0x9ec7ff, 1.3);
    key.position.set(-3, 5, 4);
    const rim = new DirectionalLight(0xff8a2a, 0.7);
    rim.position.set(4, 2, -3);
    this.scene.add(key, rim);

    // Soporte que gira (personaje + pistola), desplazado a la izquierda.
    this.rig.position.x = MenuBackground3D.OFFSET_X;
    this.scene.add(this.rig);

    // Pistola de portales (reusa el modelo del juego). Va suelta en la escena
    // (no en el rig) para quedar fija en el hueco derecho, junto al portal.
    this.gun = buildPortalGunModel().group;
    this.gun.scale.setScalar(1.8);
    this.gun.position.copy(this.gunTip);
    this.scene.add(this.gun);

    // Personaje (glTF con respaldo de cápsula si no carga).
    this.addCharacter();

    // Haz de plasma (cilindro de longitud unidad; se escala por disparo).
    this.beamBaseLen = 1;
    this.beam = new Mesh(
      new CylinderGeometry(0.03, 0.03, this.beamBaseLen, 8),
      new MeshBasicMaterial({ color: PORTAL_COLORS.blue, transparent: true, opacity: 0 }),
    );
    this.scene.add(this.beam);

    // Destello en la punta del cañón.
    this.flash = new PointLight(PORTAL_COLORS.blue, 0, 4, 2);
    this.flash.position.copy(this.gunTip);
    this.scene.add(this.flash);

    // Anillo de portal en el punto de impacto (pared implícita).
    this.portalRing = new Mesh(
      new RingGeometry(0.35, 0.5, 32),
      new MeshBasicMaterial({ color: PORTAL_COLORS.blue, transparent: true, opacity: 0 }),
    );
    this.portalRing.position.copy(this.hit);
    // De cara a la cámara (que mira a lo largo de −Z).
    this.scene.add(this.portalRing);

    // Marco toroidal sutil del portal (sigue al punto de impacto).
    this.portalFrame = new Mesh(
      new TorusGeometry(0.46, 0.03, 10, 32),
      new MeshStandardMaterial({ color: 0x1b1e26, roughness: 0.6 }),
    );
    this.portalFrame.position.copy(this.hit);
    this.scene.add(this.portalFrame);

    this.pickTarget(); // primer objetivo
  }

  /**
   * Elige un nuevo punto de impacto aleatorio cerca del personaje y calcula la
   * orientación objetivo de la pistola. La pistola girará suavemente hacia ahí
   * (en el tick) y solo entonces se disparará.
   */
  private pickTarget(): void {
    // Área de impacto amplia alrededor del personaje: más ancho, alto y con
    // profundidad, para que cada disparo vaya a un lugar bien distinto.
    this.hit.set(
      1.0 + Math.random() * 3.2, // X: desde cerca del personaje hasta el centro
      0.2 + Math.random() * 2.6, // Y: del suelo a lo alto
      -0.8 + Math.random() * 2.2, // Z: adelante/atrás (más tridimensional)
    );
    // Cuaternión que alinea el cañón (−Z del modelo) con la dirección al
    // impacto. `Matrix4.lookAt` usa convención de cámara (−Z mira al objetivo),
    // que coincide con el frente del modelo: apuntamos directo al impacto.
    const m = new Matrix4().lookAt(this.gunTip, this.hit, new Vector3(0, 1, 0));
    this.gunTarget.setFromRotationMatrix(m);
    this.fired = false;
  }

  /** Coloca haz, anillo y marco hacia el impacto actual (al disparar). */
  private placePortal(): void {
    this.portalRing.position.copy(this.hit);
    this.portalFrame.position.copy(this.hit);
    this.positionBeam();
  }

  private async addCharacter(): Promise<void> {
    const model = await loadCharacter(1.9);
    if (model === null) {
      return;
    }
    model.rotation.y = Math.PI / 2 + 0.25; // mirando hacia +X (a la derecha)
    this.rig.add(model);
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.canvas);
    this.resize();
    window.addEventListener('resize', this.resize);
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.canvas.remove();
    this.renderer.dispose();
  }

  private readonly resize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private readonly tick = (): void => {
    if (!this.running) {
      return;
    }
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;

    // Vaivén suave del personaje (no una vuelta completa, para que mire al frente).
    this.rig.rotation.y = Math.sin(this.t * 0.4) * 0.35;

    const beamMat = this.beam.material as MeshBasicMaterial;
    const ringMat = this.portalRing.material as MeshBasicMaterial;

    // Nuevo ciclo: elige objetivo y color; aún no dispara (primero apunta).
    const cycleNow = Math.floor(this.t / CYCLE);
    if (cycleNow !== this.shotIndex) {
      this.shotIndex = cycleNow;
      const color = cycleNow % 2 === 0 ? PORTAL_COLORS.blue : PORTAL_COLORS.orange;
      beamMat.color.setHex(color);
      ringMat.color.setHex(color);
      this.flash.color.setHex(color);
      this.pickTarget();
    }

    // Giro continuo y suave de la pistola hacia la orientación objetivo.
    this.gun.quaternion.slerp(this.gunTarget, Math.min(1, AIM_SPEED * dt));

    const phase = this.t % CYCLE;
    if (phase < AIM_TIME) {
      // Fase de apuntado: sin haz ni portal, solo la pistola girando.
      beamMat.opacity = 0;
      this.flash.intensity = 0;
      ringMat.opacity = Math.max(0, 1 - phase / (AIM_TIME * 0.8)); // desvanece el portal previo
    } else {
      // Ya está apuntando: dispara una vez y luego desvanece.
      if (!this.fired) {
        this.fired = true;
        this.placePortal();
      }
      const since = phase - AIM_TIME;
      if (since < BEAM_LIFE) {
        const k = 1 - since / BEAM_LIFE;
        beamMat.opacity = k;
        this.flash.intensity = 6 * k;
        ringMat.opacity = 1;
      } else {
        beamMat.opacity = 0;
        this.flash.intensity = 0;
        ringMat.opacity = 1; // el portal queda colocado hasta el próximo apuntado
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.tick);
  };

  private positionBeam(): void {
    // Coloca y escala el cilindro entre la punta del cañón y el punto de impacto.
    const mid = this.gunTip.clone().add(this.hit).multiplyScalar(0.5);
    this.beam.position.copy(mid);
    const delta = this.hit.clone().sub(this.gunTip);
    const dir = delta.clone().normalize();
    // El cilindro apunta en +Y por defecto; alinearlo con `dir` y estirarlo.
    const up = new Vector3(0, 1, 0);
    this.beam.quaternion.setFromUnitVectors(up, dir);
    this.beam.scale.set(1, delta.length() / this.beamBaseLen, 1);
  }
}
