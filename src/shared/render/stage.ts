import { N8AOPostPass } from 'n8ao';
import {
  BlendFunction,
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import type { Vec3 } from '../math';
import { defineService } from '../slice';
import { CameraBlurEffect } from './camera-blur';
import { HeatShimmerEffect } from './heat-shimmer';

export type Quality = 'low' | 'medium' | 'high';

/** Where a picture stands in the window, as shares of its width and height from the top left. */
export interface Frame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** One picture of the scene. */
export interface View {
  readonly camera: THREE.PerspectiveCamera;
  readonly frame: Frame;
  /** Keeps shadows and focus on this point. */
  focus(point: Readonly<Vec3>): void;
  /** Call on a camera cut, so motion blur does not smear across it. */
  cut(): void;
}

/** The one renderer, scene and camera, plus light and post-processing that all slices share. */
export interface Stage extends View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  /** The second picture, for a second driver. Only drawn while the window is split. */
  readonly guest: View;
  /** Draws two pictures: side by side, or one above the other in a tall window. */
  setSplit(on: boolean): void;
  /** Which picture is being drawn, for `onBeforeRender`: 0 the main one, 1 the guest's. */
  readonly drawing: 0 | 1;
  /** Key light. Direction, colour and intensity belong to whoever dresses the scene. */
  readonly sun: THREE.DirectionalLight;
  readonly quality: Quality;
  setQuality(q: Quality): void;
  /** Rebuilds textures or counts that depend on quality. Returns the unsubscribe function. */
  onQuality(handler: (q: Quality) => void): () => void;
  /** Light from the sky: renders `sky` into an environment map for all materials. */
  setEnvironment(sky: THREE.Scene, intensity: number): void;
  setExposure(value: number): void;
  setBloom(intensity: number): void;
  /** Shimmering air over the ground, 0..1. Left out on low quality. */
  setHeat(value: number): void;
  /** Unit vector from the scene towards the sun. */
  readonly sunDirection: THREE.Vector3;
  setDepthOfField(on: boolean): void;
  setMotionBlur(on: boolean): void;
  /**
   * Blur of a photographer's lens around what is in focus, 0..1, whatever the settings say. Null goes back to them.
   * `frame` is the share of the window's height the picture will have. */
  setLens(blur: number | null, frame?: number): void;
  /** One picture of the main camera in a size of its own, with this angle of view in degrees. Null if the browser cannot make it. */
  picture(width: number, height: number, fov: number): Promise<Blob | null>;
  /** Draws hidden things once in the next frame, so that none of them compiles a shader in the middle of a race. */
  warmUp(): void;
  render(dt: number): void;
}

export const StageService = defineService<Stage>('stage');

/** Blur far from the focus in pixels of a picture 1080 high, and the metres around it that stay sharp. */
const BOKEH = 1.6;
const IN_FOCUS = 2.6;

const SHADOW_SPAN = 9;
const WHOLE: Frame = { left: 0, top: 0, width: 1, height: 1 };
const LEFT: Frame = { left: 0, top: 0, width: 0.5, height: 1 };
const RIGHT: Frame = { left: 0.5, top: 0, width: 0.5, height: 1 };
const UPPER: Frame = { left: 0, top: 0, width: 1, height: 0.5 };
const LOWER: Frame = { left: 0, top: 0.5, width: 1, height: 0.5 };

/** Passes are remade when the chain changes, the effects inside them stay alive. */
class ChainPass extends EffectPass {
  release(): void {
    // Without its effects the pass stops listening to them and leaves them alone when it goes.
    this.setEffects([]);
    this.dispose();
  }
}

/** Shows everything, in view or not, except parts with lamps: those would change every shader. Returns the way back. */
const revealAll = (scene: THREE.Scene): (() => void) => {
  const hidden: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D): void => {
    if (!o.visible) {
      let lamp = false;
      o.traverse((part) => {
        lamp ||= part instanceof THREE.Light;
      });
      if (lamp) return;
      hidden.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      culled.push(o);
      o.frustumCulled = false;
    }
    o.children.forEach(visit);
  };
  visit(scene);
  return () => {
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
  };
};

export const createStage = (canvas: HTMLCanvasElement): Stage => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.03, 160);
  const guestCamera = camera.clone();
  /** The effects hold on to one camera, so the guest's picture is drawn with it, and it is put back afterwards. */
  const kept = camera.clone();
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const sunDirection = new THREE.Vector3(0.5, 0.6, 0.4).normalize();
  sun.castShadow = true;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.006;
  sun.shadow.radius = 2.5;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -SHADOW_SPAN;
  cam.right = cam.top = SHADOW_SPAN;
  cam.near = 1;
  cam.far = 60;
  scene.add(sun, sun.target);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let environment: THREE.WebGLRenderTarget | null = null;

  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  const renderPass = new RenderPass(scene, camera);
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  ao.configuration.aoRadius = 0.22;
  ao.configuration.distanceFalloff = 0.6;
  ao.configuration.intensity = 2.6;
  ao.configuration.gammaCorrection = false;
  ao.configuration.color = new THREE.Color(0.02, 0.012, 0.01);
  const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.25, intensity: 0.35, radius: 0.65 });
  const dof = new DepthOfFieldEffect(camera, { focusDistance: 1, focusRange: IN_FOCUS, bokehScale: BOKEH, resolutionScale: 0.5 });
  const blur = new CameraBlurEffect(camera);
  const shimmer = new HeatShimmerEffect(camera);
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const vignette = new VignetteEffect({ darkness: 0.38, offset: 0.32 });
  const smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });

  let quality: Quality = 'medium';
  let wantsDof = false;
  let wantsBlur = false;
  let lens: number | null = null;
  let framed = 1;
  /** What the canvas measures, in pixels of the page. */
  const area = { width: 1, height: 1 };
  let cold = false;
  let hot = false;
  const handlers = new Set<(q: Quality) => void>();
  const focusPoint = new THREE.Vector3();
  const guestPoint = new THREE.Vector3();
  let split = false;
  let drawing: 0 | 1 = 0;
  let frames: readonly [Frame, Frame] = [WHOLE, WHOLE];

  let passes: ChainPass[] = [];
  const rebuild = (): void => {
    composer.removeAllPasses();
    for (const p of passes) p.release();
    passes = [];
    composer.addPass(renderPass);
    if (quality !== 'low') composer.addPass(ao);
    ao.configuration.halfRes = quality === 'medium';
    ao.setQualityMode(quality === 'high' ? 'Medium' : 'Performance');
    const add = (...effects: ConstructorParameters<typeof EffectPass>[1][]): void => {
      const pass = new ChainPass(camera, ...effects);
      passes.push(pass);
      composer.addPass(pass);
    };
    if (lens === null ? wantsDof && quality !== 'low' : lens > 0) add(dof);
    if (wantsBlur && quality !== 'low') add(blur);
    if (quality === 'low') add(tone, vignette);
    else if (hot) add(shimmer, bloom, tone, vignette);
    else add(bloom, tone, vignette);
    add(smaa);
    fit();
  };

  /** Gives the passes the size of one picture and the canvas that of the window. */
  const fit = (): void => {
    if (!split) return;
    const { width: w, height: h } = area;
    composer.setSize(w * frames[0].width, h * frames[0].height);
    renderer.setSize(w, h);
  };

  /** Sets the blur of the lens. A photograph has the same however many pixels it is drawn with. */
  const open = (share = framed): void => {
    dof.bokehScale = lens === null ? BOKEH : (lens * 5 * share * area.height * renderer.getPixelRatio()) / 1080;
    dof.cocMaterial.focusRange = lens === null ? IN_FOCUS : IN_FOCUS - 2 * lens;
  };

  const resize = (): void => {
    const cap = { low: 1, medium: 1.25, high: 1.6 }[quality];
    const w = window.innerWidth;
    const h = window.innerHeight;
    area.width = w;
    area.height = h;
    // Never draw more than the tier's share of a 1440p frame, whatever the screen's density.
    const budget = { low: 1.6e6, medium: 2.6e6, high: 4e6 }[quality];
    const ratio = Math.min(window.devicePixelRatio, cap, Math.sqrt(budget / (w * h)));
    renderer.setPixelRatio(ratio);
    composer.setSize(w, h);
    frames = !split ? [WHOLE, WHOLE] : w >= h ? [LEFT, RIGHT] : [UPPER, LOWER];
    fit();
    for (const c of [camera, guestCamera]) {
      c.aspect = (w * frames[0].width) / (h * frames[0].height);
      c.updateProjectionMatrix();
    }
    open();
  };
  window.addEventListener('resize', resize);

  const setQuality = (q: Quality): void => {
    quality = q;
    const size = { low: 1024, medium: 2048, high: 4096 }[q];
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    rebuild();
    resize();
    for (const h of [...handlers]) h(q);
  };
  setQuality('medium');

  const take = (to: THREE.PerspectiveCamera, from: THREE.PerspectiveCamera): void => {
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    if (to.fov === from.fov) return;
    to.fov = from.fov;
    to.updateProjectionMatrix();
  };

  const draw = (which: 0 | 1, point: THREE.Vector3, dt: number): void => {
    drawing = which;
    // Snap to shadow texels so edges do not crawl as the car moves.
    const g = ((SHADOW_SPAN * 2) / sun.shadow.mapSize.x) * 16;
    sun.target.position.set(Math.round(point.x / g) * g, 0, Math.round(point.z / g) * g);
    sun.position.copy(sun.target.position).addScaledVector(sunDirection, 30);
    camera.updateMatrixWorld();
    const focusDistance = camera.position.distanceTo(point);
    dof.cocMaterial.focusDistance = focusDistance;
    blur.track(which, dt, focusDistance);
    if (hot) shimmer.track();
    const { left, top, width, height } = frames[which];
    const { width: w, height: h } = area;
    renderer.setViewport(left * w, (1 - top - height) * h, width * w, height * h);
    composer.render(dt);
  };

  const render = (dt: number): void => {
    const restore = cold ? revealAll(scene) : null;
    cold = false;
    renderer.info.reset();
    draw(0, focusPoint, dt);
    restore?.();
    if (!split) return;
    take(kept, camera);
    take(camera, guestCamera);
    guestCamera.updateMatrixWorld();
    draw(1, guestPoint, dt);
    take(camera, kept);
    drawing = 0;
  };

  return {
    renderer,
    scene,
    camera,
    get frame() {
      return frames[0];
    },
    guest: {
      camera: guestCamera,
      get frame() {
        return frames[1];
      },
      focus: (p) => guestPoint.set(p.x, p.y, p.z),
      cut: () => blur.cut(1),
    },
    setSplit: (on) => {
      if (split === on) return;
      split = on;
      blur.cut(0);
      blur.cut(1);
      resize();
    },
    get drawing() {
      return drawing;
    },
    sun,
    sunDirection,
    get quality() {
      return quality;
    },
    setQuality,
    onQuality: (h) => {
      handlers.add(h);
      return () => handlers.delete(h);
    },
    setEnvironment: (sky, intensity) => {
      environment?.dispose();
      environment = pmrem.fromScene(sky, 0, 0.1, 200);
      scene.environment = environment.texture;
      scene.environmentIntensity = intensity;
    },
    setExposure: (v) => {
      renderer.toneMappingExposure = v;
    },
    setBloom: (v) => {
      bloom.intensity = v;
    },
    setHeat: (v) => {
      shimmer.strength = v;
      if (hot === v > 0) return;
      hot = v > 0;
      rebuild();
    },
    focus: (p) => focusPoint.set(p.x, p.y, p.z),
    setDepthOfField: (on) => {
      if (wantsDof === on) return;
      wantsDof = on;
      rebuild();
    },
    setMotionBlur: (on) => {
      if (wantsBlur === on) return;
      wantsBlur = on;
      rebuild();
    },
    setLens: (to, frame = 1) => {
      if (lens === to && framed === frame) return;
      const same = lens !== null && to !== null && lens > 0 === to > 0;
      lens = to;
      framed = frame;
      if (!same) rebuild();
      open();
    },
    picture: (width, height, fov) => {
      const { fov: before, view } = camera;
      const cut = view?.enabled === true ? { ...view } : null;
      camera.clearViewOffset();
      camera.fov = fov;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      area.width = width;
      area.height = height;
      const shown = frames;
      frames = [WHOLE, WHOLE];
      renderer.setPixelRatio(1);
      composer.setSize(width, height, false);
      open(1);
      blur.cut(0);
      draw(0, focusPoint, 0);
      // The browser takes its copy here and now, so the canvas can go back to the window before anybody sees it.
      const file = new Promise<Blob | null>((done) => renderer.domElement.toBlob(done, 'image/png'));
      frames = shown;
      camera.fov = before;
      if (cut) camera.setViewOffset(cut.fullWidth, cut.fullHeight, cut.offsetX, cut.offsetY, cut.width, cut.height);
      resize();
      blur.cut(0);
      render(0);
      return file;
    },
    cut: () => blur.cut(0),
    warmUp: () => {
      cold = true;
    },
    render,
  };
};
