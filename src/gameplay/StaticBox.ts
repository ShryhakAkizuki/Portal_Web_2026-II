import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { BaseEntity, type EntityDeps } from './Entity';
import { hashString, makeCeilingTexture, makePanelTexture } from '../systems/textures';
import type { BoxDef } from '../types/contracts';

export class StaticBox extends BaseEntity {
  constructor(id: string, def: BoxDef, deps: EntityDeps) {
    super(id, 'static', deps);
    this.body = deps.physics.createBody({
      type: 'fixed',
      position: def.position,
      shape: {
        kind: 'box',
        halfExtents: [def.size[0] / 2, def.size[1] / 2, def.size[2] / 2],
      },
      userData: { kind: 'world', portalable: def.portalable, surfaceId: id },
    });

    const [w, h, d] = def.size;
    const isCeiling = def.surface === 'ceiling';
    // Semilla a partir del id para que cada techo tenga un patrón distinto.
    const seed = hashString(id);
    // Textura procedural (null en entornos sin DOM: se usa color sólido).
    const map = isCeiling
      ? makeCeilingTexture(256, seed)
      : makePanelTexture(def.portalable, 256, seed);
    if (map !== null) {
      if (isCeiling) {
        // Techo: repetición gruesa (1 tile cada ~10 u) para que las tuberías y
        // el hormigón no se vean como una rejilla repetida.
        map.repeat.set(Math.max(1, Math.round(w / 10)), Math.max(1, Math.round(d / 10)));
      } else {
        // Paneles/paredes: ~1 por cada 3 unidades (hormigón a juego con el techo).
        map.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(Math.max(h, d) / 3)));
      }
    }
    // Color de respaldo (sin textura): hormigón gris para pared no portable y
    // techo, panel claro para portable.
    const fallback = isCeiling ? 0x8f928b : def.color ?? (def.portalable ? 0xd9dde6 : 0x787c82);
    const material = new MeshStandardMaterial({
      color: map !== null ? 0xffffff : fallback,
      map,
      roughness: isCeiling ? 0.92 : 0.7,
      metalness: isCeiling ? 0.05 : 0.1,
    });
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(def.position[0], def.position[1], def.position[2]);
    this.attachMesh(mesh);
  }
}
