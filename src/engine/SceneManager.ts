import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AudioEngine } from './AudioEngine';
import { CameraRig } from './CameraRig';
import { AirflowParticles } from './effects/AirflowParticles';
import { GuideLines } from './effects/GuideLines';
import { MaterialLibrary } from './MaterialLibrary';
import { PlanetaryGearbox } from './models/PlanetaryGearbox';
import { TurbofanEngine } from './models/TurbofanEngine';
import type {
  CameraPose,
  DirectorCommand,
  EngineStateSnapshot,
  GearboxMode,
  MechanicalModel,
  ModelId,
  PartBinding,
  PartMetadata,
} from './models/types';

const DEFAULT_POSE: CameraPose = {
  position: [-5.4, 2.2, 5.8],
  target: [0, 0, 0],
};

/**
 * Manages the Three.js WebGLRenderer, studio lighting, IBL RoomEnvironment,
 * post-processing pipeline, camera rig, raycasting, audio, and active mechanical model lifecycle.
 */
export class SceneManager {
  private readonly container: HTMLElement;
  private readonly onStateChange?: (snapshot: EngineStateSnapshot) => void;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;

  private readonly materials: MaterialLibrary;
  private readonly cameraRig: CameraRig;
  private readonly audioEngine: AudioEngine;
  private readonly airflowParticles: AirflowParticles;
  private readonly studioGroup = new THREE.Group();
  private readonly studioDisposables: Array<{ dispose: () => void }> = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos: { x: number; y: number } | null = null;

  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;
  private disposed = false;

  private activeModel: MechanicalModel | null = null;
  private guideLines: GuideLines | null = null;

  // Intro & 28s Auto-Tour director timelines
  private introActive = true;
  private introTimer = 0;
  private tourTimer = 0;
  private tourStage = -1;

  // Engine state
  private modelId: ModelId = 'turbofan';
  private explode = 0;
  private targetExplode = 0;
  private cutaway = 0;
  private targetCutaway = 0;
  private rpm = 1.0;
  private isPlaying = true;
  private xray = false;
  private airflowVisible = true;
  private audioEnabled = false;
  private autoTourActive = false;
  private gearboxMode: GearboxMode = 'ring-fixed';
  private selectedPart: PartMetadata | null = null;
  private hoveredPartId: string | null = null;

  constructor(
    container: HTMLElement,
    onStateChange?: (snapshot: EngineStateSnapshot) => void,
  ) {
    this.container = container;
    this.onStateChange = onStateChange;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    this.camera.position.set(...DEFAULT_POSE.position);

    // IBL Studio Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting setup
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(6, 8, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.4);
    rimLight.position.set(-7, 4, -6);
    this.scene.add(rimLight);

    const underFill = new THREE.PointLight('#f97316', 0.8, 18);
    underFill.position.set(0, -4, 3);
    this.scene.add(underFill);

    // Studio floor & technical concentric rings
    this.buildStudioFloor();
    this.scene.add(this.studioGroup);

    // Post-processing composer
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: this.renderer.capabilities.isWebGL2 ? 4 : 0,
      },
    );
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.42,
      0.35,
      0.88,
    );
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    this.materials = new MaterialLibrary();
    this.audioEngine = new AudioEngine();
    this.airflowParticles = new AirflowParticles();
    this.scene.add(this.airflowParticles.points);

    this.cameraRig = new CameraRig(this.camera, this.renderer.domElement, () => {
      let changed = false;
      if (this.introActive) {
        this.introActive = false;
        changed = true;
      }
      if (this.autoTourActive) {
        this.autoTourActive = false;
        this.tourStage = -1;
        changed = true;
      }
      if (changed) {
        this.emitState();
      }
    });
    this.cameraRig.flyTo(DEFAULT_POSE, true);

    // Event bindings
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('keydown', this.handleKeyDown);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    this.loadModel('turbofan', true);
    this.emitState();
    this.lastTime = performance.now();
    this.loop();
  }

  private buildStudioFloor(): void {
    const polarGrid = new THREE.PolarGridHelper(8, 12, 6, 64, 0x1e293b, 0x0f172a);
    polarGrid.position.y = -2.35;
    const gridMats = Array.isArray(polarGrid.material)
      ? polarGrid.material
      : [polarGrid.material];
    for (const mat of gridMats) {
      mat.transparent = true;
      mat.opacity = 0.35;
      mat.depthWrite = false;
      this.studioDisposables.push(mat);
    }
    this.studioDisposables.push(polarGrid.geometry);
    this.studioGroup.add(polarGrid);

    const ringRadii: Array<[number, number, number, number]> = [
      [1.8, 1.83, 0x38bdf8, 0.16],
      [3.6, 3.63, 0x38bdf8, 0.12],
      [5.8, 5.84, 0x475569, 0.18],
    ];

    for (const [innerR, outerR, color, opacity] of ringRadii) {
      const geo = new THREE.RingGeometry(innerR, outerR, 96);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = -2.345;
      this.studioGroup.add(mesh);
      this.studioDisposables.push(geo, mat);
    }
  }

  private loadModel(id: ModelId, instantCamera = false): void {
    if (this.guideLines) {
      this.scene.remove(this.guideLines.group);
      this.guideLines.dispose();
      this.guideLines = null;
    }

    if (this.activeModel) {
      this.scene.remove(this.activeModel.root);
      this.activeModel.dispose();
      this.activeModel = null;
    }

    this.materials.clearHoverVariants();

    if (id === 'turbofan') {
      this.activeModel = new TurbofanEngine(this.materials);
    } else if (id === 'planetary') {
      this.activeModel = new PlanetaryGearbox(this.materials);
    }

    if (this.activeModel) {
      this.modelId = this.activeModel.id;
      this.studioGroup.position.y = this.modelId === 'planetary' ? -0.55 : 0;
      this.scene.add(this.activeModel.root);
      this.guideLines = new GuideLines(this.activeModel.parts);
      this.scene.add(this.guideLines.group);
      this.cameraRig.flyTo(this.activeModel.defaultCamera, instantCamera);
      this.syncAirflowVisibility();
      this.syncVisualMode();
    }
  }

  private syncAirflowVisibility(): void {
    const show = Boolean(this.activeModel?.supportsAirflow && this.airflowVisible);
    this.airflowParticles.setVisible(show);
  }

  private syncVisualMode(): void {
    if (!this.activeModel) return;
    this.materials.applyVisualMode(this.activeModel.root, {
      xray: this.xray,
      selectedPartId: this.selectedPart?.id ?? null,
      hoveredPartId: this.hoveredPartId,
    });
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickPartAtPointer(e: PointerEvent): string | null {
    if (!this.activeModel) return null;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.activeModel.root.children, true);

    for (const hit of hits) {
      let curr: THREE.Object3D | null = hit.object;
      while (curr) {
        if (typeof curr.userData.partId === 'string') {
          return curr.userData.partId;
        }
        curr = curr.parent;
      }
    }
    return null;
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    const hitPartId = this.pickPartAtPointer(e);
    this.renderer.domElement.style.cursor = hitPartId ? 'pointer' : 'grab';

    if (hitPartId !== this.hoveredPartId) {
      this.hoveredPartId = hitPartId;
      this.syncVisualMode();
      this.emitState();
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.pointerDownPos) return;
    const travel = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    this.pointerDownPos = null;

    if (travel >= 5) return;

    this.cancelAutomation();
    const hitPartId = this.pickPartAtPointer(e);
    if (hitPartId) {
      this.selectPart(hitPartId);
    } else if (this.selectedPart !== null) {
      this.selectPart(null);
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerDownPos = null;
    if (this.hoveredPartId !== null) {
      this.hoveredPartId = null;
      this.syncVisualMode();
      this.emitState();
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.selectedPart !== null) {
      this.selectPart(null);
    }
  };

  private computeExplodedFocusPose(binding: PartBinding, explodeFactor: number): CameraPose {
    const delay = binding.metadata.explodeDelay;
    const rawT = THREE.MathUtils.clamp(
      (explodeFactor - delay) / Math.max(1 - delay, 0.01),
      0,
      1,
    );
    const easedT = rawT * rawT * (3 - 2 * rawT);
    const [ox, oy, oz] = binding.metadata.explodeOffset;
    const dx = ox * easedT;
    const dy = oy * easedT;
    const dz = oz * easedT;

    const base = binding.metadata.focusCamera;
    return {
      position: [base.position[0] + dx, base.position[1] + dy, base.position[2] + dz],
      target: [base.target[0] + dx, base.target[1] + dy, base.target[2] + dz],
    };
  }

  public selectPart(partId: string | null, flyCamera = true): void {
    if (!this.activeModel) return;

    if (!partId) {
      if (this.selectedPart === null) return;
      this.selectedPart = null;
      this.syncVisualMode();
      this.emitState();
      return;
    }

    const binding = this.activeModel.parts.find((p) => p.metadata.id === partId);
    if (!binding) return;

    this.selectedPart = binding.metadata;
    this.syncVisualMode();
    this.audioEngine.playSelectBlip();

    if (flyCamera) {
      const pose = this.computeExplodedFocusPose(binding, this.targetExplode);
      this.cameraRig.flyTo(pose);
    }
    this.emitState();
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  };

  private readonly loop = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const rawDelta = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const delta = Math.min(Math.max(rawDelta, 0), 0.05);
    this.elapsed += delta;

    this.updateDirectorTimelines(delta);

    // Framerate-independent damping for explode & cutaway transitions
    if (this.introActive) {
      this.explode = this.targetExplode;
      this.cutaway += (this.targetCutaway - this.cutaway) * (1 - Math.exp(-8.5 * delta));
    } else {
      const alpha = 1 - Math.exp(-8.5 * delta);
      this.explode += (this.targetExplode - this.explode) * alpha;
      this.cutaway += (this.targetCutaway - this.cutaway) * alpha;
    }

    if (this.activeModel) {
      this.activeModel.update(delta, {
        explode: this.explode,
        cutaway: this.cutaway,
        rpm: this.rpm,
        isPlaying: this.isPlaying,
        gearboxMode: this.gearboxMode,
        elapsed: this.elapsed,
      });
      this.guideLines?.update(this.explode);
      this.airflowParticles.update(delta, this.rpm, this.isPlaying);
      this.audioEngine.update(this.rpm, this.isPlaying, this.activeModel.supportsAirflow);
    }

    this.cameraRig.update(delta);
    this.composer.render(delta);
  };

  public getSnapshot(): EngineStateSnapshot {
    return {
      modelId: this.modelId,
      explode: this.targetExplode,
      cutaway: this.targetCutaway,
      rpm: this.rpm,
      isPlaying: this.isPlaying,
      xray: this.xray,
      airflowVisible: this.airflowVisible,
      audioEnabled: this.audioEnabled,
      autoTourActive: this.autoTourActive,
      gearboxMode: this.gearboxMode,
      selectedPart: this.selectedPart,
      hoveredPartId: this.hoveredPartId,
    };
  }

  private emitState(): void {
    this.onStateChange?.(this.getSnapshot());
  }

  private cancelAutomation(): void {
    this.introActive = false;
    if (this.autoTourActive) {
      this.autoTourActive = false;
      this.tourStage = -1;
    }
  }

  private updateDirectorTimelines(delta: number): void {
    // 2.2s initial mount breathing intro
    if (this.introActive) {
      this.introTimer += delta;
      const progress = Math.min(this.introTimer / 2.2, 1);
      const breath = 0.18 * Math.sin(progress * Math.PI);
      this.targetExplode = breath;
      if (progress >= 1) {
        this.introActive = false;
        this.targetExplode = 0;
        this.explode = 0;
        this.emitState();
      }
      return;
    }

    // 28s 5-stage showcase Auto-Tour
    if (!this.autoTourActive) return;

    this.tourTimer += delta;
    const t = this.tourTimer;

    if (t < 5 && this.tourStage !== 0) {
      this.tourStage = 0;
      this.applyDirectorInternal({
        modelId: 'turbofan',
        explode: 0,
        cutaway: 0,
        rpm: 1.2,
        isPlaying: true,
        airflowVisible: true,
        xray: false,
        selectedPartId: null,
        cameraPose: { position: [-4.6, 2.0, 5.9], target: [0, 0, 0] },
      });
    } else if (t >= 5 && t < 11 && this.tourStage !== 1) {
      this.tourStage = 1;
      this.applyDirectorInternal({
        cutaway: 0.85,
        explode: 0,
        rpm: 1.2,
        airflowVisible: true,
        xray: false,
        selectedPartId: null,
        cameraPose: { position: [-2.6, 1.25, 3.6], target: [0.15, 0, 0] },
      });
    } else if (t >= 11 && t < 17 && this.tourStage !== 2) {
      this.tourStage = 2;
      this.applyDirectorInternal({
        cutaway: 0,
        explode: 0.92,
        rpm: 1.0,
        airflowVisible: true,
        xray: false,
        selectedPartId: null,
        cameraPose: { position: [-6.6, 2.7, 7.6], target: [0.25, 0, 0] },
      });
    } else if (t >= 17 && t < 23 && this.tourStage !== 3) {
      this.tourStage = 3;
      this.applyDirectorInternal({
        explode: 0.65,
        cutaway: 0,
        rpm: 1.3,
        airflowVisible: true,
        xray: false,
        selectedPartId: 'combustor',
      });
    } else if (t >= 23 && t < 28 && this.tourStage !== 4) {
      this.tourStage = 4;
      this.applyDirectorInternal({
        selectedPartId: null,
        xray: true,
        explode: 0.35,
        cutaway: 0,
        rpm: 1.0,
        cameraPose: { position: [4.6, 2.0, 5.5], target: [0, 0, 0] },
      });
    } else if (t >= 28) {
      this.autoTourActive = false;
      this.tourStage = -1;
      this.applyDirectorInternal({
        xray: false,
        explode: 0,
        cutaway: 0,
        rpm: 1.0,
        selectedPartId: null,
        cameraPose: DEFAULT_POSE,
      });
    }
  }

  public setExplode(value: number, playSfx = false): void {
    this.cancelAutomation();
    const next = THREE.MathUtils.clamp(value, 0, 1);
    if (playSfx && Math.abs(next - this.targetExplode) > 0.25) {
      this.audioEngine.playPneumaticWhoosh(next > this.targetExplode);
    }
    this.targetExplode = next;
    this.emitState();
  }

  public setCutaway(value: number): void {
    this.cancelAutomation();
    this.targetCutaway = THREE.MathUtils.clamp(value, 0, 1);
    this.emitState();
  }

  public setRpm(value: number): void {
    this.cancelAutomation();
    this.rpm = THREE.MathUtils.clamp(value, 0, 2);
    this.emitState();
  }

  public setPlaying(playing: boolean): void {
    this.cancelAutomation();
    this.isPlaying = playing;
    this.emitState();
  }

  public setXray(xray: boolean): void {
    this.cancelAutomation();
    this.xray = xray;
    this.syncVisualMode();
    this.emitState();
  }

  public setAirflowVisible(visible: boolean): void {
    this.cancelAutomation();
    this.airflowVisible = visible;
    this.syncAirflowVisibility();
    this.emitState();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    this.audioEngine.setEnabled(enabled);
    this.emitState();
  }

  public setGearboxMode(mode: GearboxMode): void {
    this.cancelAutomation();
    this.gearboxMode = mode;
    this.emitState();
  }

  public setModel(id: ModelId): void {
    this.cancelAutomation();
    if (id === this.modelId && this.activeModel) return;
    this.selectedPart = null;
    this.hoveredPartId = null;
    this.targetExplode = 0;
    this.explode = 0;
    this.targetCutaway = 0;
    this.cutaway = 0;
    this.xray = false;
    this.loadModel(id);
    this.emitState();
  }

  public toggleAutoTour(): void {
    this.introActive = false;
    if (this.autoTourActive) {
      this.autoTourActive = false;
      this.tourStage = -1;
      this.emitState();
      return;
    }

    this.autoTourActive = true;
    this.tourTimer = 0;
    this.tourStage = -1;
    this.emitState();
  }

  public resetCamera(): void {
    this.cancelAutomation();
    const pose = this.activeModel?.defaultCamera ?? DEFAULT_POSE;
    this.cameraRig.flyTo(pose);
    this.emitState();
  }

  public applyDirectorCommand(cmd: DirectorCommand): void {
    this.cancelAutomation();
    this.applyDirectorInternal(cmd);
  }

  private applyDirectorInternal(cmd: DirectorCommand): void {
    if (cmd.modelId && cmd.modelId !== this.modelId) {
      this.selectedPart = null;
      this.hoveredPartId = null;
      this.targetExplode = 0;
      this.explode = 0;
      this.targetCutaway = 0;
      this.cutaway = 0;
      this.loadModel(cmd.modelId);
    }
    if (cmd.explode !== undefined) {
      const next = THREE.MathUtils.clamp(cmd.explode, 0, 1);
      if (Math.abs(next - this.targetExplode) > 0.25) {
        this.audioEngine.playPneumaticWhoosh(next > this.targetExplode);
      }
      this.targetExplode = next;
    }
    if (cmd.cutaway !== undefined) {
      this.targetCutaway = THREE.MathUtils.clamp(cmd.cutaway, 0, 1);
    }
    if (cmd.rpm !== undefined) this.rpm = THREE.MathUtils.clamp(cmd.rpm, 0, 2);
    if (cmd.isPlaying !== undefined) this.isPlaying = cmd.isPlaying;
    if (cmd.xray !== undefined) this.xray = cmd.xray;
    if (cmd.airflowVisible !== undefined) {
      this.airflowVisible = cmd.airflowVisible;
      this.syncAirflowVisibility();
    }
    if (cmd.gearboxMode !== undefined) this.gearboxMode = cmd.gearboxMode;

    if (cmd.selectedPartId !== undefined) {
      this.selectPart(cmd.selectedPartId, !cmd.cameraPose);
    } else {
      this.syncVisualMode();
    }

    if (cmd.cameraPose) {
      this.cameraRig.flyTo(cmd.cameraPose);
    }
    this.emitState();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('keydown', this.handleKeyDown);

    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);

    if (this.guideLines) {
      this.scene.remove(this.guideLines.group);
      this.guideLines.dispose();
      this.guideLines = null;
    }

    if (this.activeModel) {
      this.scene.remove(this.activeModel.root);
      this.activeModel.dispose();
      this.activeModel = null;
    }

    this.scene.remove(this.airflowParticles.points);
    this.airflowParticles.dispose();
    this.audioEngine.dispose();

    for (const item of this.studioDisposables) {
      item.dispose();
    }
    this.studioDisposables.length = 0;

    this.cameraRig.dispose();
    this.materials.dispose();

    this.renderPass.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.envRenderTarget.dispose();
    this.renderer.dispose();

    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}
