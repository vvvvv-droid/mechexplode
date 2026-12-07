import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import type {
  CameraPose,
  GearboxMode,
  MechanicalModel,
  PartBinding,
  PartMetadata,
} from './types';

const MODULE = 0.12;
const Z_SUN = 12;
const Z_PLANET = 12;
const Z_RING = 36;
const R_SUN = (MODULE * Z_SUN) / 2; // 0.72
const R_PLANET = (MODULE * Z_PLANET) / 2; // 0.72
const R_CARRIER = R_SUN + R_PLANET; // 1.44
const R_RING_OUTER = 2.55;

/**
 * Generates involute-approximated spur gear geometry (external or internal ring gear).
 */
export function createGearGeometry(
  teeth: number,
  moduleSize: number,
  thickness: number,
  internal = false,
  boreRadius = 0.22,
  outerRadiusOverride?: number,
): THREE.ExtrudeGeometry {
  const pitchR = (moduleSize * teeth) / 2;
  // Compensate 2D profile for ExtrudeGeometry bevelSize (0.015) so final mesh preserves exact addendum/dedendum clearances
  const bevelSize = 0.015;
  const addendum = 0.85 * moduleSize - bevelSize;
  const dedendum = 1.05 * moduleSize + bevelSize;
  const pitchAngle = (Math.PI * 2) / teeth;

  let shape: THREE.Shape;

  if (!internal) {
    const outerR = pitchR + addendum;
    const rootR = pitchR - dedendum;
    shape = new THREE.Shape();

    for (let i = 0; i < teeth; i++) {
      const base = i * pitchAngle;
      const a0 = base - pitchAngle * 0.29;
      const a1 = base - pitchAngle * 0.11;
      const a2 = base + pitchAngle * 0.11;
      const a3 = base + pitchAngle * 0.29;
      const aNext = (i + 1) * pitchAngle - pitchAngle * 0.29;

      const p0x = Math.cos(a0) * rootR;
      const p0y = Math.sin(a0) * rootR;
      if (i === 0) {
        shape.moveTo(p0x, p0y);
      } else {
        shape.lineTo(p0x, p0y);
      }
      shape.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      shape.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
      shape.absarc(0, 0, rootR, a3, aNext, false);
    }
    shape.closePath();

    if (boreRadius > 0.01) {
      const hole = new THREE.Path();
      hole.absarc(0, 0, boreRadius + bevelSize, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  } else {
    const outerR = (outerRadiusOverride ?? pitchR + dedendum + 0.28) - bevelSize;
    const innerTipR = pitchR - addendum;
    const innerRootR = pitchR + dedendum;

    shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

    // Internal teeth traced clockwise as a hole; tooth i=0 centered at angle 0 pointing inward
    const hole = new THREE.Path();
    for (let i = teeth - 1; i >= 0; i--) {
      const base = i * pitchAngle;
      const a3 = base + pitchAngle * 0.29;
      const a2 = base + pitchAngle * 0.11;
      const a1 = base - pitchAngle * 0.11;
      const a0 = base - pitchAngle * 0.29;
      const aPrev = i * pitchAngle - pitchAngle * 0.71;

      const startX = Math.cos(a3) * innerRootR;
      const startY = Math.sin(a3) * innerRootR;
      if (i === teeth - 1) {
        hole.moveTo(startX, startY);
      } else {
        hole.lineTo(startX, startY);
      }
      hole.lineTo(Math.cos(a2) * innerTipR, Math.sin(a2) * innerTipR);
      hole.lineTo(Math.cos(a1) * innerTipR, Math.sin(a1) * innerTipR);
      hole.lineTo(Math.cos(a0) * innerRootR, Math.sin(a0) * innerRootR);
      hole.absarc(0, 0, innerRootR, a0, aPrev, true);
    }
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 32,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Precision Planetary Gearbox (5 explodable Z-axis parts, 2 exact meshing kinematic modes).
 * Rotation axis along Z; viewer faces +Z.
 */
export class PlanetaryGearbox implements MechanicalModel {
  public readonly id = 'planetary' as const;
  public readonly root = new THREE.Group();
  public readonly defaultCamera: CameraPose = {
    position: [0, 2.2, 6.2],
    target: [0, 0, 0],
  };
  public readonly supportsCutaway = false;
  public readonly supportsAirflow = false;
  public readonly parts: PartBinding[] = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly ownMaterials: THREE.Material[] = [];
  private readonly sunGroup: THREE.Group;
  private readonly carrierGroup: THREE.Group;
  private readonly planetGroups: THREE.Group[] = [];
  private readonly ringGroup: THREE.Group;

  constructor(materialLib: MaterialLibrary) {
    // 1. Protective Front Cover
    const frontCoverGroup = this.buildFrontCover(materialLib);
    this.registerPart(
      {
        id: 'front-cover',
        nameZh: '透明防护前盖',
        nameEn: 'Protective Front Cover',
        materialLabel: '高强度聚碳酸酯 / 阳极氧化法兰框',
        operatingSpec: 'IP66 防护 | 可视化油浴观察窗',
        summary:
          '高透光工业观察前盖在阻止润滑油飞溅与异物侵入的同时，便于工程师实时监测行星轮系啮合状态与表面磨损情况。',
        explodeOffset: [0, 0, 2.2],
        explodeDelay: 0.0,
        focusCamera: { position: [2.0, 1.6, 6.0], target: [0, 0, 0.5] },
      },
      frontCoverGroup,
      new THREE.Vector3(0, 0, 0.42),
    );

    // 2. Sun Gear & Input Shaft
    this.sunGroup = this.buildSunGear(materialLib);
    this.registerPart(
      {
        id: 'sun-gear',
        nameZh: '太阳轮输入轴',
        nameEn: 'Sun Gear & Input Shaft',
        materialLabel: '20CrMnTi 渗碳淬火合金钢',
        operatingSpec: '12 齿 | 模数 m=0.12 | 中心高转速输入',
        summary:
          '位于中心轴线的 12 齿太阳轮作为核心动力输入端，承受最高角速度与高频循环接触应力，其渐开线齿面经过渗碳磨齿处理以实现平稳零干涉啮合。',
        explodeOffset: [0, 0, 1.2],
        explodeDelay: 0.08,
        focusCamera: { position: [1.4, 1.1, 4.2], target: [0, 0, 0.1] },
      },
      this.sunGroup,
      new THREE.Vector3(0, 0, 0),
    );

    // 3. Planet Carrier & 3 Planet Gears
    this.carrierGroup = this.buildPlanetCarrier(materialLib);
    this.registerPart(
      {
        id: 'planet-carrier',
        nameZh: '行星架与 3 个行星轮',
        nameEn: 'Planet Carrier & 3 Planets',
        materialLabel: '锻造钛合金架体 / 铬钼钢行星轮',
        operatingSpec: '3×12 齿均载分流 | 4:1 输出端',
        summary:
          '3 个 12 齿行星轮均匀分布于 120° 相位并绕太阳轮公转与自转，将单点啮合载荷分散为三路并联传递。锁死外齿圈时，行星架以 1/4 转速输出 4 倍增扭力矩。',
        explodeOffset: [0, 0, 0],
        explodeDelay: 0.14,
        focusCamera: { position: [1.6, 1.7, 6.2], target: [0, 0, 0] },
      },
      this.carrierGroup,
      new THREE.Vector3(0, 0, 0),
    );

    // 4. Internal Ring Gear
    this.ringGroup = this.buildRingGear(materialLib);
    this.registerPart(
      {
        id: 'ring-gear',
        nameZh: '内齿圈壳体',
        nameEn: 'Internal Ring Gear',
        materialLabel: '42CrMo 高强结构合金钢',
        operatingSpec: '36 内齿 | 节圆直径 Ø4.32',
        summary:
          '36 齿精密内齿圈与三颗行星轮同时内啮合，构成封闭式扭矩反力支点或反向输出端。当行星架被制动锁死时，内齿圈以 3:1 减速比反向旋转实现倒挡输出。',
        explodeOffset: [0, 0, -1.3],
        explodeDelay: 0.22,
        focusCamera: { position: [2.5, 1.8, 6.6], target: [0, 0, -0.2] },
      },
      this.ringGroup,
      new THREE.Vector3(0, 0, 0),
    );

    // 5. Rear Output Housing
    const rearHousingGroup = this.buildRearHousing(materialLib);
    this.registerPart(
      {
        id: 'rear-housing',
        nameZh: '后部输出端盖',
        nameEn: 'Rear Output Housing',
        materialLabel: '球墨铸铁 / 精密轴承座圈',
        operatingSpec: '双列圆锥滚子支撑 | 峰值扭矩 1,800 N·m',
        summary:
          '高刚度后部端盖集成主输出轴承座与高强度紧固螺栓孔，承受行星轮系传递的径向与轴向复合反作用力，保障整套传动系统在重载工况下的几何同轴精度。',
        explodeOffset: [0, 0, -2.4],
        explodeDelay: 0.3,
        focusCamera: { position: [-2.5, 1.8, 6.2], target: [0, 0, -0.4] },
      },
      rearHousingGroup,
      new THREE.Vector3(0, 0, -0.46),
    );

    materialLib.cacheOriginalMaterials(this.root);
  }

  private registerPart(
    metadata: PartMetadata,
    group: THREE.Group,
    basePosition: THREE.Vector3,
  ): void {
    group.userData.partId = metadata.id;
    group.position.copy(basePosition);
    this.root.add(group);
    this.parts.push({ metadata, group, basePosition });
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private buildFrontCover(materialLib: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();

    // Translucent polycarbonate inspection window
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      metalness: 0.1,
      roughness: 0.12,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownMaterials.push(glassMat);
    const windowGeo = this.trackGeo(new THREE.RingGeometry(0.32, 2.25, 64));
    const windowMesh = new THREE.Mesh(windowGeo, glassMat);
    group.add(windowMesh);

    // Outer dark anodized bezel frame
    const bezelShape = new THREE.Shape();
    bezelShape.absarc(0, 0, R_RING_OUTER, 0, Math.PI * 2, false);
    const bezelHole = new THREE.Path();
    bezelHole.absarc(0, 0, 2.18, 0, Math.PI * 2, true);
    bezelShape.holes.push(bezelHole);

    const bezelGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(bezelShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        curveSegments: 48,
      }),
    );
    bezelGeo.translate(0, 0, -0.04);
    const bezel = new THREE.Mesh(bezelGeo, materialLib.materials.casingDark);
    group.add(bezel);

    // Central orange input-shaft seal collar
    const sealGeo = this.trackGeo(new THREE.TorusGeometry(0.32, 0.035, 14, 48));
    const seal = new THREE.Mesh(sealGeo, materialLib.materials.aerospaceOrange);
    group.add(seal);

    // 6 perimeter titanium hex bolts
    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, materialLib.materials.titaniumSilver);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(a) * 2.36, Math.sin(a) * 2.36, 0.03);
      group.add(bolt);
    }

    return group;
  }

  private buildSunGear(materialLib: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();

    const sunGeo = this.trackGeo(
      createGearGeometry(Z_SUN, MODULE, 0.42, false, 0.22),
    );
    const sunMesh = new THREE.Mesh(sunGeo, materialLib.materials.nickelAlloyGold);
    group.add(sunMesh);

    // Forward splined input shaft along +Z
    const shaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 1.15, 32));
    const shaft = new THREE.Mesh(shaftGeo, materialLib.materials.carbonSteel);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.25;
    group.add(shaft);

    // Input shaft flange ring
    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 32));
    const collar = new THREE.Mesh(collarGeo, materialLib.materials.titaniumSilver);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.24;
    group.add(collar);

    return group;
  }

  private buildPlanetCarrier(materialLib: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();

    const planetGeo = this.trackGeo(
      createGearGeometry(Z_PLANET, MODULE, 0.4, false, 0.18),
    );
    const pinGeo = this.trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.56, 28));
    const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 24));
    const armGeo = this.trackGeo(new THREE.BoxGeometry(R_CARRIER, 0.36, 0.1));

    // Central carrier output hub behind sun gear
    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 36));
    const hub = new THREE.Mesh(hubGeo, materialLib.materials.carbonSteel);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = -0.3;
    group.add(hub);

    for (let i = 0; i < 3; i++) {
      const orbitAngle = (i * Math.PI * 2) / 3;
      const px = Math.cos(orbitAngle) * R_CARRIER;
      const py = Math.sin(orbitAngle) * R_CARRIER;

      // Carrier spider arm
      const arm = new THREE.Mesh(armGeo, materialLib.materials.titaniumSilver);
      arm.position.set(px * 0.5, py * 0.5, -0.3);
      arm.rotation.z = orbitAngle;
      group.add(arm);

      // Orange hardened carrier journal pin
      const pin = new THREE.Mesh(pinGeo, materialLib.materials.aerospaceOrange);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(px, py, -0.04);
      group.add(pin);

      const cap = new THREE.Mesh(capGeo, materialLib.materials.carbonSteel);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(px, py, 0.24);
      group.add(cap);

      // Planet gear spinning locally around its pin, initialized with Math.PI / Z_p phase offset
      const planetPivot = new THREE.Group();
      planetPivot.position.set(px, py, 0);
      planetPivot.rotation.z = Math.PI / Z_PLANET;

      const planetMesh = new THREE.Mesh(
        planetGeo,
        materialLib.materials.titaniumSilver,
      );
      planetPivot.add(planetMesh);

      group.add(planetPivot);
      this.planetGroups.push(planetPivot);
    }

    return group;
  }

  private buildRingGear(materialLib: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();

    const ringGeo = this.trackGeo(
      createGearGeometry(Z_RING, MODULE, 0.44, true, 0, R_RING_OUTER),
    );
    const ringMesh = new THREE.Mesh(ringGeo, materialLib.materials.casingDark);
    group.add(ringMesh);

    // Orange external timing / mode accent ring
    const accentGeo = this.trackGeo(new THREE.TorusGeometry(2.56, 0.032, 12, 72));
    const accent = new THREE.Mesh(accentGeo, materialLib.materials.aerospaceOrange);
    group.add(accent);

    // 12 outer cooling ribs so ring gear rotation is clearly legible in carrier-fixed mode
    const ribGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.46));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, materialLib.materials.titaniumSilver);
      rib.position.set(Math.cos(a) * 2.57, Math.sin(a) * 2.57, 0);
      rib.rotation.z = a;
      group.add(rib);
    }

    return group;
  }

  private buildRearHousing(materialLib: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();

    const plateGeo = this.trackGeo(new THREE.CylinderGeometry(2.52, 2.38, 0.16, 64));
    const plate = new THREE.Mesh(plateGeo, materialLib.materials.carbonSteel);
    plate.rotation.x = Math.PI / 2;
    group.add(plate);

    // Output bearing boss protruding -Z
    const bossGeo = this.trackGeo(new THREE.CylinderGeometry(0.75, 0.92, 0.36, 48));
    const boss = new THREE.Mesh(bossGeo, materialLib.materials.casingDark);
    boss.rotation.x = Math.PI / 2;
    boss.position.z = -0.22;
    group.add(boss);

    // Output flange ring & 6 rear bolts
    const flangeGeo = this.trackGeo(new THREE.TorusGeometry(0.72, 0.04, 12, 48));
    const flange = new THREE.Mesh(flangeGeo, materialLib.materials.titaniumSilver);
    flange.position.z = -0.39;
    group.add(flange);

    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.1, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, materialLib.materials.titaniumSilver);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(a) * 2.32, Math.sin(a) * 2.32, -0.08);
      group.add(bolt);
    }

    return group;
  }

  public setClippingPlanes(_planes: THREE.Plane[]): void {
    // Planetary gearbox does not use laser cutaway clipping
  }

  public update(
    delta: number,
    state: {
      explode: number;
      cutaway: number;
      rpm: number;
      isPlaying: boolean;
      gearboxMode: GearboxMode;
      elapsed: number;
    },
  ): void {
    // Staggered explosion cleanly along Z
    for (const part of this.parts) {
      const delay = part.metadata.explodeDelay;
      const rawT = THREE.MathUtils.clamp(
        (state.explode - delay) / Math.max(1 - delay, 0.01),
        0,
        1,
      );
      const easedT = rawT * rawT * (3 - 2 * rawT);
      const [ox, oy, oz] = part.metadata.explodeOffset;
      part.group.position.set(
        part.basePosition.x + ox * easedT,
        part.basePosition.y + oy * easedT,
        part.basePosition.z + oz * easedT,
      );
    }

    // Exact planetary meshing kinematics
    if (state.isPlaying && state.rpm > 0) {
      const omegaS = state.rpm * 2.4;
      this.sunGroup.rotation.z += omegaS * delta;

      if (state.gearboxMode === 'ring-fixed') {
        const carrierOmega = (Z_SUN / (Z_SUN + Z_RING)) * omegaS;
        const planetLocalOmega = -(Z_SUN / Z_PLANET) * (omegaS - carrierOmega);

        this.carrierGroup.rotation.z += carrierOmega * delta;
        for (const planet of this.planetGroups) {
          planet.rotation.z += planetLocalOmega * delta;
        }
      } else {
        const planetLocalOmega = -(Z_SUN / Z_PLANET) * omegaS;
        const ringOmega = -(Z_SUN / Z_RING) * omegaS;

        for (const planet of this.planetGroups) {
          planet.rotation.z += planetLocalOmega * delta;
        }
        this.ringGroup.rotation.z += ringOmega * delta;
      }
    }
  }

  public dispose(): void {
    for (const geo of this.geometries) {
      geo.dispose();
    }
    this.geometries.length = 0;
    for (const mat of this.ownMaterials) {
      mat.dispose();
    }
    this.ownMaterials.length = 0;
    this.planetGroups.length = 0;
    this.parts.length = 0;
    this.root.clear();
  }
}
