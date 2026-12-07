import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraPose } from './models/types';

/**
 * Wraps OrbitControls with framerate-independent damped fly-to camera transitions
 * and automatic interruption when the user grabs or zooms the viewport.
 */
export class CameraRig {
  public readonly controls: OrbitControls;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly targetPosition = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly onUserInteract?: () => void;
  private isFlying = false;

  private readonly handleControlStart = (): void => {
    this.cancelFlyTo();
    this.onUserInteract?.();
  };

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    onUserInteract?: () => void,
  ) {
    this.camera = camera;
    this.onUserInteract = onUserInteract;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 16.0;
    this.controls.maxPolarAngle = Math.PI * 0.85;
    this.controls.enablePan = true;

    this.controls.addEventListener('start', this.handleControlStart);
  }

  public flyTo(pose: CameraPose, instant = false): void {
    this.targetPosition.set(pose.position[0], pose.position[1], pose.position[2]);
    this.targetLookAt.set(pose.target[0], pose.target[1], pose.target[2]);

    if (instant) {
      this.camera.position.copy(this.targetPosition);
      this.controls.target.copy(this.targetLookAt);
      this.controls.update();
      this.isFlying = false;
      return;
    }

    this.isFlying = true;
  }

  public cancelFlyTo(): void {
    this.isFlying = false;
  }

  public update(delta: number): void {
    if (this.isFlying) {
      const alpha = 1 - Math.exp(-6.5 * Math.min(delta, 0.05));
      this.camera.position.lerp(this.targetPosition, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);

      if (
        this.camera.position.distanceTo(this.targetPosition) < 0.015 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.015
      ) {
        this.camera.position.copy(this.targetPosition);
        this.controls.target.copy(this.targetLookAt);
        this.isFlying = false;
      }
    }

    this.controls.update();
  }

  public dispose(): void {
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.dispose();
  }
}
