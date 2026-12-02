import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { BaseEntity, type EntityDeps } from './Entity';
import { makeCrateTexture } from '../systems/textures';
import { ALL_GROUPS, GROUPS, PROP_IMPACT } from '../config';
import type { IEventBus, IPlayer, IProp, Vec3 } from '../types/contracts';

// Mientras se sostiene, el cubo colisiona con todo MENOS con el jugador, para que
// no se detecte como suelo (ni permita saltar sobre él para "volar").
const PROP_FILTER_HELD = ALL_GROUPS & ~GROUPS.PLAYER;

const RELEASE_SPEED_LIMIT = 10;

export class Prop extends BaseEntity implements IProp {
  readonly canCross = true;
  held = false;

  private readonly bus: IEventBus;
  private readonly spawn: Vec3;
  private readonly prevVel: Vec3 = [0, 0, 0];
  private impactCooldown = 0;

  constructor(deps: EntityDeps, bus: IEventBus, id: string, position: Vec3) {
    super(id, 'prop', deps);
    this.bus = bus;
    this.spawn = [position[0], position[1], position[2]];
    this.body = deps.physics.createBody({
      type: 'dynamic',
      position,
      shape: { kind: 'box', halfExtents: [0.3, 0.3, 0.3] },
      friction: 0.6,
      ccd: true,
      userData: { entityId: id, kind: 'prop' },
    });

    const crate = makeCrateTexture();
    const mesh = new Mesh(
      new BoxGeometry(0.6, 0.6, 0.6),
      new MeshStandardMaterial({
        color: crate !== null ? 0xffffff : 0xf2a03d,
        map: crate,
        roughness: 0.5,
        metalness: 0.35,
        emissive: 0x0a2240,
        emissiveIntensity: crate !== null ? 0.5 : 0,
      }),
    );
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.attachMesh(mesh);

    // Sincroniza la velocidad de referencia con el estado inicial del cuerpo
    // (evita un impacto fantasma en el primer paso si nace con velocidad).
    const { linear } = deps.physics.getVelocity(this.body);
    this.prevVel[0] = linear[0];
    this.prevVel[1] = linear[1];
    this.prevVel[2] = linear[2];
  }

  override update(dt: number): void {
    if (this.impactCooldown > 0) {
      this.impactCooldown -= dt;
    }
    if (!this.body || this.held) {
      // Mientras se sostiene, el seguimiento mueve el cubo: no son golpes.
      if (this.body) {
        const { linear } = this.deps.physics.getVelocity(this.body);
        this.prevVel[0] = linear[0];
        this.prevVel[1] = linear[1];
        this.prevVel[2] = linear[2];
      }
      return;
    }
    const { linear } = this.deps.physics.getVelocity(this.body);
    // Un golpe/rebote frena el cubo de golpe: medimos la desaceleración del paso.
    const delta = Math.hypot(
      linear[0] - this.prevVel[0],
      linear[1] - this.prevVel[1],
      linear[2] - this.prevVel[2],
    );
    this.prevVel[0] = linear[0];
    this.prevVel[1] = linear[1];
    this.prevVel[2] = linear[2];

    if (this.impactCooldown <= 0 && delta >= PROP_IMPACT.minDelta) {
      const span = PROP_IMPACT.maxDelta - PROP_IMPACT.minDelta;
      const strength = Math.min(1, (delta - PROP_IMPACT.minDelta) / span + 0.25);
      this.impactCooldown = PROP_IMPACT.cooldown;
      this.bus.emit('prop:impact', { id: this.id, strength });
    }
  }

  /** Devuelve el cubo a su posición inicial (si cayó al vacío). */
  respawn(): void {
    if (!this.body) {
      return;
    }
    if (this.held) {
      this.release();
    }
    this.deps.physics.setPose(this.body, this.spawn);
    this.deps.physics.setVelocity(this.body, [0, 0, 0], [0, 0, 0]);
    this.prevVel[0] = 0;
    this.prevVel[1] = 0;
    this.prevVel[2] = 0;
    this.resetInterpolation();
  }

  onTeleport(): void {
    // Tras cruzar un portal la velocidad cambia de golpe: sincronizamos la
    // referencia y aplicamos cooldown para no disparar un impacto fantasma.
    if (this.body) {
      const { linear } = this.deps.physics.getVelocity(this.body);
      this.prevVel[0] = linear[0];
      this.prevVel[1] = linear[1];
      this.prevVel[2] = linear[2];
    }
    this.impactCooldown = PROP_IMPACT.cooldown;
  }

  grab(_by: IPlayer): void {
    this.held = true;
    if (this.body) {
      this.deps.physics.setGravityScale(this.body, 0);
      // El cubo sostenido deja de colisionar con el jugador (no es "suelo").
      this.deps.physics.setCollisionFilter(this.body, GROUPS.PROP, PROP_FILTER_HELD);
    }
    this.bus.emit('prop:grabbed', { id: this.id });
  }

  release(): void {
    this.held = false;
    if (this.body) {
      this.deps.physics.setGravityScale(this.body, 1);
      // Restaura la colisión completa (vuelve a ser sólido para el jugador).
      this.deps.physics.setCollisionFilter(this.body, GROUPS.PROP, ALL_GROUPS);
      const { linear } = this.deps.physics.getVelocity(this.body);
      const speed = Math.hypot(linear[0], linear[1], linear[2]);
      if (speed > RELEASE_SPEED_LIMIT) {
        const k = RELEASE_SPEED_LIMIT / speed;
        this.deps.physics.setVelocity(this.body, [
          linear[0] * k,
          linear[1] * k,
          linear[2] * k,
        ]);
      }
    }
    this.bus.emit('prop:released', { id: this.id });
  }
}
