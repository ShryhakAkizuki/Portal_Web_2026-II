import { BoxGeometry, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { BaseEntity, type EntityDeps } from './Entity';
import {
  hashString,
  makeCeilingNormal,
  makeCeilingTexture,
  makePanelTexture,
  makeWallNormal,
} from '../systems/textures';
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
    // Albedo + mapa de normales procedurales (null sin DOM → color sólido).
    const map = isCeiling
      ? makeCeilingTexture(256, seed)
      : makePanelTexture(def.portalable, 256, seed);
    const normalMap = isCeiling ? makeCeilingNormal(256, seed) : makeWallNormal(256, seed);
    // Repetición: techo grueso (1 tile ~10 u), paredes ~1 cada 3 u. El normal
    // map comparte la misma repetición que el albedo.
    const rx = isCeiling ? Math.max(1, Math.round(w / 10)) : Math.max(1, Math.round(w / 3));
    const ry = isCeiling
      ? Math.max(1, Math.round(d / 10))
      : Math.max(1, Math.round(Math.max(h, d) / 3));
    if (map !== null) {
      map.repeat.set(rx, ry);
    }
    if (normalMap !== null) {
      normalMap.repeat.set(rx, ry);
    }
    // Color de respaldo (sin textura): hormigón gris para pared no portable y
    // techo, panel claro para portable.
    const fallback = isCeiling ? 0x8f928b : def.color ?? (def.portalable ? 0xd9dde6 : 0x787c82);
    // PBR por superficie: el techo es mate y nada metálico; las paredes
    // portables algo más lisas (panel limpio), el hormigón más rugoso.
    const roughness = isCeiling ? 0.95 : def.portalable ? 0.55 : 0.82;
    const metalness = isCeiling ? 0.0 : def.portalable ? 0.15 : 0.05;
    const material = new MeshStandardMaterial({
      color: map !== null ? 0xffffff : fallback,
      map,
      normalMap,
      normalScale: new Vector2(isCeiling ? 0.8 : 1.0, isCeiling ? 0.8 : 1.0),
      roughness,
      metalness,
    });
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(def.position[0], def.position[1], def.position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.attachMesh(mesh);
  }
}
