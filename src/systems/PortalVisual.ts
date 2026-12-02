import {
  AlwaysStencilFunc,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  ReplaceStencilOp,
  RingGeometry,
  Scene,
} from 'three';
import type { Material } from 'three';
import { PORTAL_HEIGHT, PORTAL_WIDTH, PORTAL_STENCIL_REF } from '../config';
import { frameMatrix, makePortalFrame } from '../math/portalMath';
import type { PortalColor, PortalState } from '../types/contracts';

const SURFACE_COLOR = 0x0a0a12;

/**
 * Hace que un material del portal ESCRIBA en el stencil el valor de referencia
 * allí donde se dibuja. Los decals (grafitis) leen ese stencil y se descartan
 * en esa zona, de modo que el hueco del portal nunca queda tapado por el grafiti,
 * de forma independiente a la precisión del buffer de profundidad.
 */
function writePortalStencil<T extends Material>(material: T): T {
  material.stencilWrite = true;
  material.stencilRef = PORTAL_STENCIL_REF;
  material.stencilFunc = AlwaysStencilFunc;
  material.stencilZPass = ReplaceStencilOp;
  return material;
}
const BORDER_COLOR: Record<PortalColor, number> = {
  blue: 0x2d7ff9,
  orange: 0xff8a1f,
};

interface PortalParts {
  group: Group;
  surface: Mesh;
  border: Mesh;
  dark: MeshBasicMaterial;
}

export class PortalVisual {
  private readonly scene: Scene;
  private readonly parts = new Map<PortalColor, PortalParts>();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  show(state: PortalState): void {
    let parts = this.parts.get(state.color);
    if (parts === undefined) {
      parts = this.createParts(state.color);
      this.parts.set(state.color, parts);
    }
    if (parts.group.parent === null) this.scene.add(parts.group);
    parts.group.matrix.copy(frameMatrix(makePortalFrame(state.position, state.normal, state.up)));
    parts.group.visible = true;
  }

  hide(color: PortalColor): void {
    this.parts.get(color)?.group.removeFromParent();
  }

  setSurfaceMaterial(color: PortalColor, material: Material): void {
    const parts = this.parts.get(color);
    if (parts !== undefined) parts.surface.material = material;
  }

  getSurface(color: PortalColor): Mesh | null {
    return this.parts.get(color)?.surface ?? null;
  }

  setVisible(color: PortalColor, visible: boolean): void {
    const parts = this.parts.get(color);
    if (parts !== undefined) parts.group.visible = visible;
  }

  resetSurfaceMaterial(color: PortalColor): void {
    const parts = this.parts.get(color);
    if (parts !== undefined) parts.surface.material = parts.dark;
  }

  dispose(): void {
    for (const { group, surface, border, dark } of this.parts.values()) {
      group.removeFromParent();
      surface.geometry.dispose();
      disposeMaterial(dark);
      if (surface.material !== dark) disposeMaterial(surface.material);
      border.geometry.dispose();
      disposeMaterial(border.material);
    }
    this.parts.clear();
  }

  private createParts(color: PortalColor): PortalParts {
    const group = new Group();
    group.matrixAutoUpdate = false;

    const circle = new CircleGeometry(0.5, 48);
    const dark = writePortalStencil(new MeshBasicMaterial({ color: SURFACE_COLOR }));
    const surface = new Mesh(circle, dark);
    surface.scale.set(PORTAL_WIDTH, PORTAL_HEIGHT, 1);

    const ring = new RingGeometry(0.46, 0.5, 48);
    const border = new Mesh(ring, writePortalStencil(new MeshBasicMaterial({ color: BORDER_COLOR[color] })));
    border.scale.set(PORTAL_WIDTH, PORTAL_HEIGHT, 1);
    border.position.z = 0.001;

    group.add(surface, border);
    return { group, surface, border, dark };
  }
}

function disposeMaterial(material: Material | Material[]): void {
  if (Array.isArray(material)) {
    for (const m of material) m.dispose();
  } else {
    material.dispose();
  }
}
