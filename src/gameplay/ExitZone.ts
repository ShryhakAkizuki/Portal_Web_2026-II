import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { ExitDef, IEventBus } from '../types/contracts';
import { BaseEntity } from './Entity';
import type { MechanismDeps } from './Mechanism';

export class ExitZone extends BaseEntity {
  completed = false;

  private readonly bus: IEventBus;
  private readonly levelId: string;
  private readonly glow: Mesh;
  private readonly frame: LineSegments;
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

    // Núcleo luminoso translúcido.
    const geom = new BoxGeometry(def.size[0], def.size[1], def.size[2]);
    this.glow = new Mesh(
      geom,
      new MeshBasicMaterial({
        color: 0x57c46b,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    );
    group.add(this.glow);

    // Marco de aristas brillante que gira, para señalizar la salida.
    this.frame = new LineSegments(
      new EdgesGeometry(geom),
      new LineBasicMaterial({ color: 0x9dffb0, transparent: true, opacity: 0.9 }),
    );
    group.add(this.frame);

    group.position.set(x, y, z);
    this.attachMesh(group);
  }

  override update(dt: number): void {
    // Animación de la salida: pulso de opacidad/escala, giro del marco y
    // flotación vertical suave (llama la atención como objetivo del nivel).
    this.t += dt;
    const pulse = 0.3 + 0.18 * (0.5 + 0.5 * Math.sin(this.t * 2.5));
    (this.glow.material as MeshBasicMaterial).opacity = pulse;
    const s = 1 + 0.06 * Math.sin(this.t * 2.5);
    this.glow.scale.setScalar(s);
    this.frame.rotation.y = this.t * 0.8;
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
