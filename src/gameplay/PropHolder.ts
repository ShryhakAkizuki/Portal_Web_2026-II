import { HOLD_DISTANCE, INTERACT_RANGE, PLAYER } from '../config';
import type {
  Controller,
  Entity,
  IEventBus,
  IInput,
  IPhysicsWorld,
  IPlayer,
  IProp,
  RayHit,
  Vec3,
} from '../types/contracts';

const FOLLOW_STIFFNESS = 15;
const MAX_HOLD_SPEED = 20;
const STUCK_DISTANCE = 3;
// Al mirar muy hacia abajo, no dejamos que el cubo apunte casi en vertical: así
// nunca queda metido bajo los pies del jugador empujándolo (y sacándolo del
// mapa). Limitamos la componente vertical de la dirección de agarre.
const HOLD_MIN_DIR_Y = -0.45;
// Altura mínima del cubo por encima de los pies del jugador (medio cubo + aire).
const HOLD_MIN_FOOT_CLEARANCE = 0.5;

export interface PropHolderDeps {
  physics: IPhysicsWorld;
  input: IInput;
  player: IPlayer;
  bus: IEventBus;
  getEntity: (id: string) => Entity | undefined;
}

export class PropHolder implements Controller {
  private readonly physics: IPhysicsWorld;
  private readonly input: IInput;
  private readonly player: IPlayer;
  private readonly bus: IEventBus;
  private readonly getEntity: (id: string) => Entity | undefined;
  private readonly offBus: () => void;

  private held: IProp | null = null;
  private canGrabValue = false;
  // Cuando el jugador o el cubo sostenido cruza un portal, su posición salta de
  // golpe: hay que resincronizar el agarre (no soltar por "distancia excesiva").
  private resyncHold = false;

  constructor(deps: PropHolderDeps) {
    this.physics = deps.physics;
    this.input = deps.input;
    this.player = deps.player;
    this.bus = deps.bus;
    this.getEntity = deps.getEntity;
    this.offBus = this.bus.on('portal:crossed', (d) => {
      if (this.held && (d.entityId === 'player' || d.entityId === this.held.id)) {
        this.resyncHold = true;
      }
    });
  }

  get canGrab(): boolean {
    return this.canGrabValue;
  }

  update(_dt: number): void {
    if (this.held && this.held.body === undefined) {
      this.held = null;
    }

    let grabRaycast: RayHit | null | undefined;

    if (this.input.wasPressed('interact')) {
      if (this.held) {
        this.releaseHeld();
      } else {
        grabRaycast = this.raycastProp();
        const id = grabRaycast?.userData.entityId;
        if (id !== undefined) {
          const e = this.getEntity(id);
          if (e && e.kind === 'prop') {
            const prop = e as IProp;
            if (!prop.held) {
              prop.grab(this.player);
              this.held = prop;
            }
          }
        }
      }
    }

    if (this.held && this.held.body !== undefined) {
      const body = this.held.body;
      const eye = this.player.eyePosition;
      const dir = this.holdDirection();
      const target = this.holdTarget(eye, dir);

      // Tras cruzar un portal, recolocar el cubo delante de la cámara en vez de
      // soltarlo por el salto de posición.
      if (this.resyncHold) {
        this.resyncHold = false;
        this.physics.setPose(body, target);
        this.physics.setVelocity(body, [0, 0, 0], [0, 0, 0]);
        this.held.resetInterpolation();
      }

      const pos = this.physics.getPose(body).position;
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];

      if (Math.hypot(dx, dy, dz) > STUCK_DISTANCE) {
        this.releaseHeld();
      } else {
        let vx = dx * FOLLOW_STIFFNESS;
        let vy = dy * FOLLOW_STIFFNESS;
        let vz = dz * FOLLOW_STIFFNESS;
        const speed = Math.hypot(vx, vy, vz);
        if (speed > MAX_HOLD_SPEED) {
          const k = MAX_HOLD_SPEED / speed;
          vx *= k;
          vy *= k;
          vz *= k;
        }
        this.physics.setVelocity(body, [vx, vy, vz], [0, 0, 0]);
      }
    }

    if (this.held !== null) {
      this.canGrabValue = false;
    } else if (grabRaycast !== undefined) {
      this.canGrabValue = grabRaycast !== null;
    } else {
      this.canGrabValue = this.raycastProp() !== null;
    }
  }

  dispose(): void {
    this.offBus();
    this.releaseHeld();
  }

  private releaseHeld(): void {
    const prop = this.held;
    if (!prop) {
      return;
    }
    this.held = null;
    prop.release();
  }

  /**
   * Dirección de agarre con la componente vertical limitada hacia abajo: al
   * mirar al suelo, el cubo no se mete bajo los pies (donde empujaría al jugador
   * y lo sacaría del mapa). Renormaliza para conservar la dirección horizontal.
   */
  private holdDirection(): [number, number, number] {
    const d = this.player.lookDirection();
    let [x, y, z] = d;
    if (y < HOLD_MIN_DIR_Y) {
      y = HOLD_MIN_DIR_Y;
      const horiz = Math.hypot(d[0], d[2]);
      if (horiz > 1e-6) {
        // Escala el componente horizontal para que el vector siga normalizado.
        const targetHoriz = Math.sqrt(Math.max(0, 1 - y * y));
        const k = targetHoriz / horiz;
        x = d[0] * k;
        z = d[2] * k;
      }
    }
    return [x, y, z];
  }

  /**
   * Punto donde debe flotar el cubo sostenido: delante de la cámara a
   * HOLD_DISTANCE, pero nunca por debajo de los pies del jugador (evita que el
   * cubo quede atrapado contra el suelo y empuje al jugador).
   */
  private holdTarget(eye: Vec3, dir: [number, number, number]): Vec3 {
    const tx = eye[0] + dir[0] * HOLD_DISTANCE;
    let ty = eye[1] + dir[1] * HOLD_DISTANCE;
    const tz = eye[2] + dir[2] * HOLD_DISTANCE;
    const feetY = this.playerFeetY();
    const minY = feetY + HOLD_MIN_FOOT_CLEARANCE;
    if (ty < minY) {
      ty = minY;
    }
    return [tx, ty, tz];
  }

  /** Altura (Y) de los pies del jugador a partir de su pose actual. */
  private playerFeetY(): number {
    const body = this.player.body;
    if (body === undefined) {
      return this.player.eyePosition[1];
    }
    const centerY = this.physics.getPose(body).position[1];
    return centerY - (PLAYER.halfHeight + PLAYER.radius);
  }

  private raycastProp(): RayHit | null {
    const hit = this.physics.raycast(
      this.player.eyePosition,
      this.player.lookDirection(),
      INTERACT_RANGE,
      { excludeBody: this.player.body },
    );
    return hit !== null && hit.userData.kind === 'prop' ? hit : null;
  }
}
