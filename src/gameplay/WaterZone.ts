import { BoxGeometry, Mesh, MeshStandardMaterial, RepeatWrapping, type Texture } from 'three';
import type { WaterDef, IEventBus } from '../types/contracts';
import { hashString, makeWaterTexture } from '../systems/textures';
import { BaseEntity } from './Entity';
import type { MechanismDeps } from './Mechanism';

/**
 * Zona de agua: superficie semitransparente azul (visual) y sensor que mata al
 * jugador si la toca. La muerte emite `player:died`; el reinicio del nivel lo
 * gestiona el orquestador (GameSession). No es portable ni colisiona (sensor).
 */
export class WaterZone extends BaseEntity {
  private readonly bus: IEventBus;
  private readonly levelId: string;
  private readonly sensorMesh: Mesh;
  private readonly waterTex: Texture | null;
  private readonly baseY: number;
  private killed = false;
  private t = 0;

  constructor(def: WaterDef, deps: MechanismDeps, levelId: string) {
    super(def.id, 'water', deps);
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
    this.waterTex = makeWaterTexture(256, hashString(def.id));
    if (this.waterTex !== null) {
      this.waterTex.wrapS = RepeatWrapping;
      this.waterTex.wrapT = RepeatWrapping;
      this.waterTex.repeat.set(Math.max(1, Math.round(def.size[0] / 3)), Math.max(1, Math.round(def.size[2] / 3)));
    }
    this.sensorMesh = new Mesh(
      new BoxGeometry(def.size[0], def.size[1], def.size[2]),
      new MeshStandardMaterial({
        color: this.waterTex !== null ? 0xbfff6a : 0x3ad04a,
        map: this.waterTex,
        transparent: true,
        opacity: 0.7,
        roughness: 0.15,
        metalness: 0.0,
        emissive: 0x3aa814,
        emissiveIntensity: 0.6,
        depthWrite: false,
      }),
    );
    this.sensorMesh.position.set(x, y, z);
    this.attachMesh(this.sensorMesh);
  }

  override update(dt: number): void {
    // Movimiento del agua: desplaza la textura (corriente), oscila la opacidad y
    // sube/baja levemente la superficie.
    this.t += dt;
    if (this.mesh) {
      const mat = (this.mesh as Mesh).material as MeshStandardMaterial;
      mat.opacity = 0.55 + 0.08 * Math.sin(this.t * 2);
      this.mesh.position.y = this.baseY + 0.03 * Math.sin(this.t * 1.5);
      if (this.waterTex !== null) {
        this.waterTex.offset.x = (this.t * 0.04) % 1;
        this.waterTex.offset.y = (this.t * 0.02) % 1;
      }
    }

    if (this.killed || !this.body) {
      return;
    }
    const playerInside = this.deps.physics
      .queryOverlaps(this.body)
      .some((b) => b.userData.kind === 'player');
    if (playerInside) {
      this.killed = true;
      this.bus.emit('player:died', { levelId: this.levelId });
    }
  }
}
