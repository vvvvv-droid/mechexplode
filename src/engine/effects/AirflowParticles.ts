import * as THREE from 'three';

interface AirflowParticle {
  t: number;
  radiusFactor: number;
  angle: number;
  speedJitter: number;
}

const PARTICLE_COUNT = 450;

const COLOR_INTAKE = new THREE.Color('#38bdf8');
const COLOR_COMPRESSED = new THREE.Color('#e0f2fe');
const COLOR_COMBUSTION = new THREE.Color('#ff5500');
const COLOR_EXHAUST = new THREE.Color('#f59e0b');
const TEMP_COLOR = new THREE.Color();

/**
 * 450-particle thermal airflow stream for the High-Bypass Turbofan Engine.
 * Visualizes intake cold air -> high-swirl compression -> combustion ignition -> accelerated exhaust.
 */
export class AirflowParticles {
  public readonly points: THREE.Points;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly texture: THREE.CanvasTexture;
  private readonly particles: AirflowParticle[] = [];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;

  constructor() {
    this.texture = this.createGlowSpriteTexture(64);
    this.positions = new Float32Array(PARTICLE_COUNT * 3);
    this.colors = new Float32Array(PARTICLE_COUNT * 3);

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        t: rand(),
        radiusFactor: 0.25 + rand() * 0.7,
        angle: rand() * Math.PI * 2,
        speedJitter: 0.8 + rand() * 0.4,
      });
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 0.14,
      map: this.texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.userData.ignoreMaterialOverride = true;
    this.points.raycast = () => {};

    // Initialize initial positions/colors
    this.update(0, 1.0, false);
  }

  private createGlowSpriteTexture(size: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      const half = size / 2;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.75)');
      grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.18)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  public setVisible(visible: boolean): void {
    this.points.visible = visible;
  }

  public update(delta: number, rpm: number, isPlaying: boolean): void {
    if (!this.points.visible) return;

    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.geometry.getAttribute('color') as THREE.BufferAttribute;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];

      if (isPlaying) {
        const exhaustAccel = p.t >= 0.75 ? 1.8 : 1.0;
        const speed = (0.28 + 0.55 * rpm) * p.speedJitter * exhaustAccel;
        p.t = (p.t + delta * speed) % 1;

        // Swirl velocity peaks in high-pressure compressor stage
        let swirlVel = 1.4;
        if (p.t >= 0.28 && p.t < 0.56) {
          swirlVel = 6.5;
        } else if (p.t >= 0.56 && p.t < 0.75) {
          swirlVel = 3.2;
        } else if (p.t >= 0.75) {
          swirlVel = 2.0;
        }
        p.angle += delta * swirlVel * (0.4 + rpm * 0.8);
      }

      const t = p.t;
      const x = -3.6 + t * 7.6;
      let radius = 1.25 * p.radiusFactor;

      if (t < 0.28) {
        radius = 1.25 * p.radiusFactor;
        TEMP_COLOR.copy(COLOR_INTAKE);
      } else if (t < 0.56) {
        const localT = (t - 0.28) / 0.28;
        radius = THREE.MathUtils.lerp(1.25, 0.62, localT) * p.radiusFactor;
        TEMP_COLOR.copy(COLOR_INTAKE).lerp(COLOR_COMPRESSED, localT);
      } else if (t < 0.75) {
        const localT = (t - 0.56) / 0.19;
        const snapT = THREE.MathUtils.smoothstep(localT, 0, 0.35);
        radius = THREE.MathUtils.lerp(0.62, 0.7, Math.sin(localT * Math.PI)) * p.radiusFactor;
        TEMP_COLOR.copy(COLOR_COMPRESSED).lerp(COLOR_COMBUSTION, snapT);
      } else {
        const localT = (t - 0.75) / 0.25;
        radius = THREE.MathUtils.lerp(0.68, 0.55, localT) * p.radiusFactor;
        TEMP_COLOR.copy(COLOR_COMBUSTION).lerp(COLOR_EXHAUST, localT);
      }

      const y = Math.sin(p.angle) * radius;
      const z = Math.cos(p.angle) * radius;

      posAttr.setXYZ(i, x, y, z);
      colAttr.setXYZ(i, TEMP_COLOR.r, TEMP_COLOR.g, TEMP_COLOR.b);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
