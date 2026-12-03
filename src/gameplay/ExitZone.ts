import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { ExitDef, IEventBus } from '../types/contracts';
import { BaseEntity } from './Entity';
import type { MechanismDeps } from './Mechanism';

/** Color base del reactor (azul energético). */
const REACTOR_COLOR = 0x37b6ff;

export class ExitZone extends BaseEntity {
  completed = false;

  private readonly bus: IEventBus;
  private readonly levelId: string;
  /** Núcleo cúbico emisivo que gira: el "reactor". */
  private readonly core: Mesh;
  private readonly coreMat: MeshStandardMaterial;
  /** Carcasa de aristas brillante alrededor del núcleo. */
  private readonly frame: LineSegments;
  /** Eje de giro (diagonal) para que el cubo rote como un reactor. */
  private readonly spinAxis = new Vector3(0.35, 1, 0.2).normalize();
  private readonly baseY: number;
  private t = 0;

  constructor(def: ExitDef, deps: MechanismDeps, levelId: string) {
    super(def.id, 'exit', deps);
    this.bus = deps.bus;
    this.levelId = levelId;

    this.body = deps.physics.createBody({
      type: 'fixed',
      position: def.position,
      shape: {
        kind: 'box',
        halfExtents: [def.size[0] / 2, def.size[1] / 2, def.size[2] / 2],
      },
      sensor: true,
      userData: { entityId: def.id, kind: 'sensor' },
    });

    const [x, y, z] = def.position;
    this.baseY = y;
    const group = new Group();

    // Núcleo cúbico del reactor: algo más pequeño que la zona, emisivo para
    // que destaque con el bloom. Gira sobre un eje diagonal.
    const side = Math.min(def.size[0], def.size[1], def.size[2]) * 0.62;
    const geom = new BoxGeometry(side, side, side);
    this.coreMat = new MeshStandardMaterial({
      color: REACTOR_COLOR,
      emissive: REACTOR_COLOR,
      emissiveIntensity: 1.4,
      metalness: 0.6,
      roughness: 0.3,
    });
    this.core = new Mesh(geom, this.coreMat);
    group.add(this.core);

    // Carcasa de aristas brillante, girando con el núcleo, para darle estructura
    // de "contenedor del reactor".
    this.frame = new LineSegments(
      new EdgesGeometry(new BoxGeometry(side * 1.18, side * 1.18, side * 1.18)),
      new LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.9 }),
    );
    group.add(this.frame);

    group.position.set(x, y, z);
    this.attachMesh(group);
  }

  override update(dt: number): void {
    // Animación del reactor: giro continuo del núcleo y la carcasa sobre un eje
    // diagonal, pulso del emisivo (realza el bloom) y flotación vertical suave.
    this.t += dt;

    this.coreMat.emissiveIntensity = 1.1 + 0.6 * (0.5 + 0.5 * Math.sin(this.t * 2.5));

    this.core.setRotationFromAxisAngle(this.spinAxis, this.t * 0.9);
    this.frame.setRotationFromAxisAngle(this.spinAxis, this.t * 0.9);

    if (this.mesh) {
      this.mesh.position.y = this.baseY + 0.08 * Math.sin(this.t * 1.6);
    }

    if (this.completed || !this.body) {
      return;
    }
    const playerInside = this.deps.physics
      .queryOverlaps(this.body)
      .some((b) => b.userData.kind === 'player');
    if (playerInside) {
      this.completed = true;
      this.bus.emit('level:completed', { levelId: this.levelId });
    }
  }
}
