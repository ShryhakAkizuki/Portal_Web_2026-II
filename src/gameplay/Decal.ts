import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { PORTAL_STENCIL_REF } from '../config';
import { BaseEntity, type EntityDeps } from './Entity';
import type { DecalDef } from '../types/contracts';

// Separación del grafiti respecto a la pared (hacia la sala) para evitar
// z-fighting con la pared. El solape con el portal NO se resuelve por profundidad
// sino por stencil (ver abajo), así que este valor solo tiene que despegar el
// plano de la pared lo justo.
const DECAL_WALL_GAP = 0.02; // 2 cm

/**
 * Calcomanía plana (p. ej. un grafiti) pegada a una pared. Es un `PlaneGeometry`
 * con la imagen PNG (con alfa), orientado según la `normal` de la pared y
 * separado unos milímetros para evitar z-fighting. Solo es visual (sin física).
 * La textura se carga de forma asíncrona; si falla, el plano queda invisible.
 *
 * Interacción con portales: el disco/borde del portal escriben PORTAL_STENCIL_REF
 * en el stencil. Este material usa stencilFunc NotEqual con ese mismo ref, de modo
 * que el grafiti se descarta exactamente donde hay un portal. Así el hueco del
 * portal siempre se ve por encima del grafiti, sin depender de la precisión del
 * buffer de profundidad (que a media distancia no basta para unos pocos mm).
 */
export class Decal extends BaseEntity {
  constructor(def: DecalDef, deps: EntityDeps) {
    super(def.id, 'decal', deps);

    const [w, h] = def.size;
    const material = new MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
      // Solo pinta donde el stencil NO contiene el valor del portal: recorta el
      // grafiti allí donde hay un portal, dejando ver el hueco.
      stencilWrite: true,
      stencilRef: PORTAL_STENCIL_REF,
      stencilFunc: NotEqualStencilFunc,
    });

    new TextureLoader().load(
      import.meta.env.BASE_URL + def.image,
      (tex) => {
        tex.colorSpace = SRGBColorSpace;
        material.map = tex;
        material.opacity = 1;
        material.needsUpdate = true;
      },
      undefined,
      () => {
        /* imagen no disponible: el decal queda invisible, sin romper el nivel */
      },
    );

    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    const n = new Vector3(def.normal[0], def.normal[1], def.normal[2]).normalize();
    // Orientar el plano (mira a +Z por defecto) hacia la normal de la pared.
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), n);
    // Posición = sobre la pared, desplazada un poco hacia la sala.
    mesh.position.set(
      def.position[0] + n.x * DECAL_WALL_GAP,
      def.position[1] + n.y * DECAL_WALL_GAP,
      def.position[2] + n.z * DECAL_WALL_GAP,
    );
    this.attachMesh(mesh);
  }
}
