import * as THREE from 'three';

export type ModelId = 'turbofan' | 'planetary';
export type GearboxMode = 'ring-fixed' | 'carrier-fixed';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface PartMetadata {
  id: string;
  nameZh: string;
  nameEn: string;
  materialLabel: string;
  operatingSpec: string;      // e.g. "1,850°C | 28:1 压比"
  summary: string;            // 2–3 concise sentences explaining engineering role
  explodeOffset: [number, number, number];
  explodeDelay: number;       // 0.0 to 0.35 staggered delay factor
  focusCamera: CameraPose;    // Optimal close-up camera pose when part is selected
}

export interface PartBinding {
  metadata: PartMetadata;
  group: THREE.Group;
  basePosition: THREE.Vector3;
}

export interface DirectorCommand {
  modelId?: ModelId;
  explode?: number;           // 0 to 1
  cutaway?: number;           // 0 to 1
  rpm?: number;               // 0 to 2 (1.0 = nominal)
  isPlaying?: boolean;
  xray?: boolean;
  airflowVisible?: boolean;
  selectedPartId?: string | null;
  gearboxMode?: GearboxMode;
  cameraPose?: CameraPose;
}

export interface EngineStateSnapshot {
  modelId: ModelId;
  explode: number;
  cutaway: number;
  rpm: number;
  isPlaying: boolean;
  xray: boolean;
  airflowVisible: boolean;
  audioEnabled: boolean;
  autoTourActive: boolean;
  gearboxMode: GearboxMode;
  selectedPart: PartMetadata | null;
  hoveredPartId: string | null;
}

export interface MechanicalModel {
  readonly id: ModelId;
  readonly root: THREE.Group;
  readonly defaultCamera: CameraPose;
  readonly supportsCutaway: boolean;
  readonly supportsAirflow: boolean;
  readonly parts: PartBinding[];
  update(delta: number, state: {
    explode: number;
    cutaway: number;
    rpm: number;
    isPlaying: boolean;
    gearboxMode: GearboxMode;
    elapsed: number;
  }): void;
  setClippingPlanes(planes: THREE.Plane[]): void;
  dispose(): void;
}
