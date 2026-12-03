import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  PCFSoftShadowMap,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene as ThreeScene,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BLOOM, LAYER_AVATAR, LAYER_VIEWMODEL, LIGHTING } from '../config';
import type { IRenderer } from '../types/contracts';

export function clampPixelRatio(dpr: number, max = 2): number {
  return Math.min(Math.max(dpr, 1), max);
}

export class Renderer implements IRenderer {
  readonly gl: WebGLRenderer;
  readonly scene: ThreeScene;
  readonly camera: PerspectiveCamera;

  private readonly composer: EffectComposer | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true });
    this.gl.setPixelRatio(clampPixelRatio(window.devicePixelRatio));
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.gl.localClippingEnabled = true;
    // Sombras dinámicas suaves.
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFSoftShadowMap;

    this.scene = new ThreeScene();
    this.scene.background = new Color(0x1b1e26);

    const ambient = new AmbientLight(0xffffff, LIGHTING.ambient);
    const dir = new DirectionalLight(0xffffff, LIGHTING.directional);
    dir.position.set(...LIGHTING.dirPosition);
    dir.castShadow = true;
    dir.shadow.mapSize.set(LIGHTING.shadowMapSize, LIGHTING.shadowMapSize);
    const span = LIGHTING.shadowCamSpan;
    dir.shadow.camera.left = -span;
    dir.shadow.camera.right = span;
    dir.shadow.camera.top = span;
    dir.shadow.camera.bottom = -span;
    dir.shadow.camera.near = LIGHTING.shadowCamNear;
    dir.shadow.camera.far = LIGHTING.shadowCamFar;
    dir.shadow.bias = LIGHTING.shadowBias;
    dir.shadow.normalBias = LIGHTING.shadowNormalBias;
    this.scene.add(ambient, dir);

    const aspect = canvas.width / canvas.height || 1;
    this.camera = new PerspectiveCamera(75, aspect, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    // La cámara principal ve la escena (capa 0) + el viewmodel (pistola en
    // primera persona), pero NO el avatar del jugador (estás en primera persona).
    this.camera.layers.enable(LAYER_VIEWMODEL);
    this.camera.layers.disable(LAYER_AVATAR);

    // La cámara se añade a la escena para que sus hijos (el viewmodel de la
    // pistola) se recorran al renderizar: WebGLRenderer.render(scene, camera)
    // solo dibuja lo que cuelga de `scene`, no de la cámara por sí sola.
    this.scene.add(this.camera);

    // Post-procesado (bloom) solo en el pase final a pantalla. El render a
    // textura de los portales usa `renderTo` (gl.render directo), sin bloom.
    if (BLOOM.enabled) {
      const size = this.gl.getSize(new Vector2());
      // El render target por defecto de EffectComposer NO tiene stencil. Los
      // grafitis (decals) usan el stencil para recortarse donde hay un portal,
      // así que creamos el target con stencilBuffer activo y se lo pasamos.
      const composerTarget = new WebGLRenderTarget(
        Math.max(1, size.x),
        Math.max(1, size.y),
        { stencilBuffer: true },
      );
      this.composer = new EffectComposer(this.gl, composerTarget);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(
        new UnrealBloomPass(
          new Vector2(size.x, size.y),
          BLOOM.strength,
          BLOOM.radius,
          BLOOM.threshold,
        ),
      );
      this.composer.setPixelRatio(clampPixelRatio(window.devicePixelRatio));
    }
  }

  resize(width: number, height: number): void {
    this.gl.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(width, height);
  }

  render(): void {
    if (this.composer !== null) {
      this.composer.render();
    } else {
      this.gl.render(this.scene, this.camera);
    }
  }

  renderTo(target: WebGLRenderTarget, camera: PerspectiveCamera): void {
    const previous = this.gl.getRenderTarget();
    this.gl.setRenderTarget(target);
    this.gl.render(this.scene, camera);
    this.gl.setRenderTarget(previous);
  }

  dispose(): void {
    this.composer?.dispose();
    this.gl.dispose();
  }
}
