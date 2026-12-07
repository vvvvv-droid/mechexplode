import * as THREE from 'three';
import type { PartBinding } from '../models/types';

interface GuideLineEntry {
  binding: PartBinding;
  line: THREE.Line;
  geometry: THREE.BufferGeometry;
  material: THREE.LineDashedMaterial;
}

/**
 * Renders dashed cyan assembly guide lines connecting each part's base position
 * to its exploded position whenever explosion > 0.
 */
export class GuideLines {
  public readonly group = new THREE.Group();
  private readonly entries: GuideLineEntry[] = [];

  constructor(parts: PartBinding[]) {
    for (const binding of parts) {
      const offset = binding.metadata.explodeOffset;
      const offsetLen = Math.hypot(offset[0], offset[1], offset[2]);
      if (offsetLen <= 0.01) continue;

      const positions = new Float32Array([
        binding.basePosition.x,
        binding.basePosition.y,
        binding.basePosition.z,
        binding.group.position.x,
        binding.group.position.y,
        binding.group.position.z,
      ]);

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const line = new THREE.Line(geometry, material);
      line.userData.ignoreMaterialOverride = true;
      // Ensure guide lines never intercept part picking
      line.raycast = () => {};
      line.visible = false;

      this.group.add(line);
      this.entries.push({ binding, line, geometry, material });
    }
  }

  public update(explode: number): void {
    const opacity = THREE.MathUtils.clamp((explode - 0.03) * 1.4, 0, 0.55);
    const active = explode > 0.02 && opacity > 0.005;

    for (const entry of this.entries) {
      entry.line.visible = active;
      if (!active) continue;

      const posAttr = entry.geometry.getAttribute('position') as THREE.BufferAttribute;
      const base = entry.binding.basePosition;
      const curr = entry.binding.group.position;

      posAttr.setXYZ(0, base.x, base.y, base.z);
      posAttr.setXYZ(1, curr.x, curr.y, curr.z);
      posAttr.needsUpdate = true;

      entry.line.computeLineDistances();
      entry.material.opacity = opacity;
    }
  }

  public dispose(): void {
    for (const entry of this.entries) {
      entry.geometry.dispose();
      entry.material.dispose();
    }
    this.entries.length = 0;
    this.group.clear();
  }
}
