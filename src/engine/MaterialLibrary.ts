import * as THREE from 'three';

export type MaterialKey =
  | 'titaniumSilver'
  | 'casingDark'
  | 'nickelAlloyGold'
  | 'aerospaceOrange'
  | 'carbonSteel'
  | 'combustorFlame'
  | 'xrayBlueprint'
  | 'ghostDimmed';

/**
 * Generates and manages all procedural brushed-metal CanvasTextures and PBR/overlay materials.
 * Supports lossless X-Ray, Ghosting, and hover tint transitions via userData.originalMaterial.
 */
export class MaterialLibrary {
  public readonly brushedTexture: THREE.CanvasTexture;
  public readonly materials: Record<MaterialKey, THREE.MeshStandardMaterial>;

  private readonly hoverVariants = new Map<THREE.Material, THREE.MeshStandardMaterial>();

  constructor() {
    this.brushedTexture = this.createBrushedMetalTexture(512);

    this.materials = {
      titaniumSilver: new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        metalness: 0.88,
        roughness: 0.28,
        envMapIntensity: 1.3,
        roughnessMap: this.brushedTexture,
        bumpMap: this.brushedTexture,
        bumpScale: 0.012,
      }),
      casingDark: new THREE.MeshStandardMaterial({
        color: '#334155',
        metalness: 0.82,
        roughness: 0.36,
        envMapIntensity: 1.1,
        roughnessMap: this.brushedTexture,
        bumpMap: this.brushedTexture,
        bumpScale: 0.012,
        side: THREE.DoubleSide,
      }),
      nickelAlloyGold: new THREE.MeshStandardMaterial({
        color: '#b48a54',
        metalness: 0.9,
        roughness: 0.26,
        envMapIntensity: 1.3,
        roughnessMap: this.brushedTexture,
        bumpMap: this.brushedTexture,
        bumpScale: 0.012,
      }),
      aerospaceOrange: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        metalness: 0.45,
        roughness: 0.34,
        envMapIntensity: 1.0,
      }),
      carbonSteel: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        metalness: 0.85,
        roughness: 0.42,
        envMapIntensity: 1.0,
        roughnessMap: this.brushedTexture,
        bumpMap: this.brushedTexture,
        bumpScale: 0.012,
      }),
      combustorFlame: new THREE.MeshStandardMaterial({
        color: '#ff5500',
        metalness: 0.0,
        roughness: 1.0,
        envMapIntensity: 0.0,
        emissive: new THREE.Color('#ff4500'),
        emissiveIntensity: 2.4,
      }),
      xrayBlueprint: new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        metalness: 0.0,
        roughness: 1.0,
        envMapIntensity: 0.0,
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      ghostDimmed: new THREE.MeshStandardMaterial({
        color: '#64748b',
        metalness: 0.3,
        roughness: 0.6,
        envMapIntensity: 0.5,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
  }

  /**
   * Creates a deterministic 512x512 horizontal brushed-metal CanvasTexture.
   */
  private createBrushedMetalTexture(size: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, size, size);

      // Deterministic pseudo-random streaks for consistent brushed finish
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      // Subtle vertical sheen bands
      for (let y = 0; y < size; y += 2) {
        const v = Math.floor(118 + Math.sin((y / size) * Math.PI * 8) * 14 + rand() * 18);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, size, 2);
      }

      // Fine horizontal brushed streaks
      for (let i = 0; i < 4200; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 24 + rand() * 110;
        const lum = Math.floor(85 + rand() * 115);
        const alpha = 0.08 + rand() * 0.18;
        ctx.fillStyle = `rgba(${lum},${lum},${lum},${alpha.toFixed(3)})`;
        ctx.fillRect(x, y, len, 1);
        if (x + len > size) {
          ctx.fillRect(x - size, y, len, 1);
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.needsUpdate = true;
    return texture;
  }

  /**
   * Disposes cached hover material clones when switching models.
   */
  public clearHoverVariants(): void {
    for (const mat of this.hoverVariants.values()) {
      mat.dispose();
    }
    this.hoverVariants.clear();
  }

  /**
   * Creates a DoubleSide clone of a library material for clippable outer shells.
   * Caller owns and disposes the returned material.
   */
  public createClippableMaterial(key: MaterialKey): THREE.MeshStandardMaterial {
    const cloned = this.materials[key].clone();
    cloned.side = THREE.DoubleSide;
    return cloned;
  }

  /**
   * Caches each mesh's exact original material reference in mesh.userData.originalMaterial.
   */
  public cacheOriginalMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.originalMaterial) {
        obj.userData.originalMaterial = obj.material;
      }
    });
  }

  private getHoverMaterial(original: THREE.Material): THREE.MeshStandardMaterial | THREE.Material {
    if (!(original instanceof THREE.MeshStandardMaterial)) {
      return original;
    }

    let hoverMat = this.hoverVariants.get(original);
    if (!hoverMat) {
      hoverMat = original.clone();
      if (original === this.materials.combustorFlame) {
        hoverMat.emissiveIntensity = 3.0;
      } else {
        hoverMat.emissive = new THREE.Color('#38bdf8');
        hoverMat.emissiveIntensity = 0.28;
      }
      this.hoverVariants.set(original, hoverMat);
    }
    // Keep clippingPlanes synchronized with the original clippable shell
    hoverMat.clippingPlanes = original.clippingPlanes;
    hoverMat.clipShadows = original.clipShadows;
    return hoverMat;
  }

  /**
   * Applies X-Ray, Ghosting (focus dimming), or hover tint losslessly over cached original materials.
   */
  public applyVisualMode(
    root: THREE.Object3D,
    options: {
      xray: boolean;
      selectedPartId: string | null;
      hoveredPartId: string | null;
    },
  ): void {
    this.cacheOriginalMaterials(root);

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData.ignoreMaterialOverride) return;

      const orig = obj.userData.originalMaterial as THREE.Material | undefined;
      if (!orig) return;

      const partId = this.findPartId(obj);

      if (options.xray) {
        obj.material = this.materials.xrayBlueprint;
        return;
      }

      if (options.selectedPartId && partId !== options.selectedPartId) {
        obj.material = this.materials.ghostDimmed;
        return;
      }

      if (
        options.hoveredPartId &&
        partId === options.hoveredPartId &&
        options.selectedPartId !== options.hoveredPartId
      ) {
        obj.material = this.getHoverMaterial(orig);
        return;
      }

      obj.material = orig;
    });
  }

  private findPartId(obj: THREE.Object3D): string | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (typeof curr.userData.partId === 'string') {
        return curr.userData.partId;
      }
      curr = curr.parent;
    }
    return null;
  }

  public dispose(): void {
    this.brushedTexture.dispose();
    for (const mat of Object.values(this.materials)) {
      mat.dispose();
    }
    this.clearHoverVariants();
  }
}
