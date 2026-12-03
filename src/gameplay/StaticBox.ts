import { BoxGeometry, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { BaseEntity, type EntityDeps } from './Entity';
import {
  hashString,
  makeCeilingNormal,
  makeCeilingTexture,
  makePanelTexture,
  makeWallNormal,
  makeWallRoughness,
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
    // Mapa de rugosidad procedural (solo paredes): varía el brillo entre panel
    // (algo liso) y juntas/poros (mate). El techo usa rugosidad uniforme.
    const roughnessMap = isCeiling ? null : makeWallRoughness(def.portalable, 256, seed);
    // Repetición para paneles CUADRADOS (un tile = un panel de ~`tile` u). En una
    // BoxGeometry, el eje fino es el grosor de la pared (su normal) y la cara
    // visible la forman los otros dos ejes. En three.js, las UV de cada cara
    // mapean a ejes del mundo concretos, así que elegimos repeat según qué eje
    // es U y cuál V en la cara visible, evitando que los paneles se estiren en
    // bandas en paredes largas y bajas. El techo usa un tile mayor.
    const tile = isCeiling ? 10 : 2.5;
    const rep = (worldLen: number): number => Math.max(1, Math.round(worldLen / tile));
    // Eje fino = normal de la pared/suelo. U/V por cara (convención BoxGeometry):
    //  - fino Z (pared frontal/trasera): cara ±Z → U=X, V=Y
    //  - fino X (pared lateral):        cara ±X → U=Z, V=Y
    //  - fino Y (suelo/techo):          cara ±Y → U=X, V=Z
    let rx: number;
    let ry: number;
    if (d <= w && d <= h) {
      rx = rep(w);
      ry = rep(h);
    } else if (w <= h && w <= d) {
      rx = rep(d);
      ry = rep(h);
    } else {
      rx = rep(w);
      ry = rep(d);
    }
    for (const t of [map, normalMap, roughnessMap]) {
      if (t !== null) t.repeat.set(rx, ry);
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
      // El roughnessMap (si existe) modula la rugosidad base por píxel.
      roughnessMap,
      normalScale: new Vector2(isCeiling ? 0.8 : 1.2, isCeiling ? 0.8 : 1.2),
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
