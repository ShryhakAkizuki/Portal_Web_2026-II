import { Box3, Group, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Ruta del modelo del personaje (astronauta CC0, en public/models). */
export const CHARACTER_URL = 'models/player.glb';

let cache: Object3D | null = null;

/**
 * Carga el modelo glTF del personaje (una sola vez; se cachea). Devuelve una
 * copia escalada para que mida `targetHeight` de alto y con los pies en y=0.
 * Si la carga falla (o no hay red), resuelve a null y el llamador usa un
 * respaldo procedural.
 */
export async function loadCharacter(targetHeight: number): Promise<Group | null> {
  try {
    if (cache === null) {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(import.meta.env.BASE_URL + CHARACTER_URL);
      cache = gltf.scene;
    }
    return fitToHeight(cache.clone(true), targetHeight);
  } catch {
    return null;
  }
}

/** Escala y recoloca el modelo para medir `targetHeight` con los pies en y=0. */
function fitToHeight(obj: Object3D, targetHeight: number): Group {
  const group = new Group();
  const box = new Box3().setFromObject(obj);
  const size = new Vector3();
  box.getSize(size);
  const h = size.y || 1;
  const scale = targetHeight / h;
  obj.scale.setScalar(scale);
  // Recentrar en X/Z y apoyar en y=0.
  const min = box.min.clone().multiplyScalar(scale);
  const center = box.getCenter(new Vector3()).multiplyScalar(scale);
  obj.position.set(-center.x, -min.y, -center.z);
  group.add(obj);
  return group;
}
