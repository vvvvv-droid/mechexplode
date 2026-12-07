import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import type {
  CameraPose,
  GearboxMode,
  MechanicalModel,
  PartBinding,
  PartMetadata,
} from './types';

interface RotatingGroupSpec {
  group: THREE.Group;
  multiplier: number;
}

/**
 * Procedural High-Bypass Turbofan Jet Engine (8 interactive explodable sub-assemblies).
 * Longitudinal axis along X: air intake at -X, exhaust at +X, center at (0, 0, 0).
 */
export class TurbofanEngine implements MechanicalModel {
  public readonly id = 'turbofan' as const;
  public readonly root = new THREE.Group();
  public readonly defaultCamera: CameraPose = {
    position: [-5.4, 2.2, 5.8],
    target: [0, 0, 0],
  };
  public readonly supportsCutaway = true;
  public readonly supportsAirflow = true;
  public readonly parts: PartBinding[] = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly ownMaterials: THREE.Material[] = [];
  private readonly ownTextures: THREE.Texture[] = [];
  private readonly rotatingParts: RotatingGroupSpec[] = [];
  private readonly clippableMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly cutawayPlane = new THREE.Plane(
    new THREE.Vector3(0, -0.45, -0.89).normalize(),
    2.2,
  );
  private readonly flameMaterial: THREE.MeshStandardMaterial;

  constructor(materialLib: MaterialLibrary) {
    // Dedicated flame material clone so pulse intensity never leaks
    this.flameMaterial = materialLib.materials.combustorFlame.clone();
    this.ownMaterials.push(this.flameMaterial);

    // Clippable shell materials (DoubleSide enforced per spec)
    const clipCasingDark = materialLib.createClippableMaterial('casingDark');
    const clipTitanium = materialLib.createClippableMaterial('titaniumSilver');
    const clipOrange = materialLib.createClippableMaterial('aerospaceOrange');
    const clipGold = materialLib.createClippableMaterial('nickelAlloyGold');
    this.clippableMaterials.push(clipCasingDark, clipTitanium, clipOrange, clipGold);
    this.ownMaterials.push(clipCasingDark, clipTitanium, clipOrange, clipGold);

    const spinnerTex = this.createSpinnerSpiralTexture(512);
    this.ownTextures.push(spinnerTex);
    const spinnerMat = new THREE.MeshStandardMaterial({
      map: spinnerTex,
      metalness: 0.45,
      roughness: 0.38,
      envMapIntensity: 1.0,
    });
    this.ownMaterials.push(spinnerMat);

    // 1. Bypass Casing
    const bypassGroup = this.buildBypassCasing(clipCasingDark, clipTitanium, clipOrange);
    this.registerPart(
      {
        id: 'bypass-casing',
        nameZh: '外涵道机匣',
        nameEn: 'Bypass Casing',
        materialLabel: '碳纤维复合材料 / 钛合金加强环',
        operatingSpec: '-55°C ~ 120°C | 涵道比 9.6:1',
        summary:
          '构成大涵道比涡扇发动机的气动短舱外壳与冷气流通道。外部加强筋与传感器管路在承受强气动载荷的同时显著降低整体结构重量。',
        explodeOffset: [0, 1.45, 0],
        explodeDelay: 0.0,
        focusCamera: { position: [-4.6, 2.5, 5.2], target: [-0.4, 0.5, 0] },
      },
      bypassGroup,
      new THREE.Vector3(0, 0, 0),
      0,
    );

    // 2. Intake Spinner Cone
    const spinnerGroup = this.buildSpinnerCone(spinnerMat, materialLib.materials.titaniumSilver);
    this.registerPart(
      {
        id: 'spinner-cone',
        nameZh: '进气整流锥',
        nameEn: 'Intake Spinner',
        materialLabel: '航空铝合金 / 防冰涂层',
        operatingSpec: '0.85 Mach | 气动防冰',
        summary:
          '位于发动机最前端的流线型锥体，引导来流空气平稳进入风扇叶片根部。表面的白色螺旋警示线用于在机坪高速运转时提示地面人员保持安全距离。',
        explodeOffset: [-2.3, 0, 0],
        explodeDelay: 0.05,
        focusCamera: { position: [-5.1, 0.9, 2.5], target: [-2.4, 0, 0] },
      },
      spinnerGroup,
      new THREE.Vector3(-2.15, 0, 0),
      1.0,
    );

    // 3. Front Fan Stage (20 wide-chord twisted blades)
    const fanGroup = this.buildFrontFan(
      materialLib.materials.titaniumSilver,
      materialLib.materials.carbonSteel,
    );
    this.registerPart(
      {
        id: 'fan-blades',
        nameZh: '前端大风扇组件',
        nameEn: 'Front Fan Stage',
        materialLabel: 'TC4 钛合金空心宽弦叶片',
        operatingSpec: '3,200 RPM | 贡献 >80% 总推力',
        summary:
          '20 片宽弦扭转钛合金叶片组成第一级强力增压单元，沿径向呈现 28° 气动扭转角。它吸入海量冷空气并主要推向外涵道，是高效率与低噪声的核心来源。',
        explodeOffset: [-1.55, 0, 0],
        explodeDelay: 0.08,
        focusCamera: { position: [-4.6, 1.1, 3.2], target: [-1.7, 0, 0] },
      },
      fanGroup,
      new THREE.Vector3(-1.6, 0, 0),
      1.0,
    );

    // 4. HP Compressor (3 axial stages, 24 blades/stage)
    const compressorGroup = this.buildHpCompressor(
      materialLib.materials.titaniumSilver,
      materialLib.materials.carbonSteel,
    );
    this.registerPart(
      {
        id: 'hp-compressor',
        nameZh: '多级高压压气机',
        nameEn: 'HP Compressor',
        materialLabel: 'Ti-6Al-4V / 镍基高温合金盘鼓',
        operatingSpec: '14,500 RPM | 总压比 28:1',
        summary:
          '三级轴流压气机通过逐级缩小的通道截面积对核心气流进行连续绝热压缩。空气在进入燃烧室前被压缩至高压高温状态，为高效燃烧提供充沛氧气密度。',
        explodeOffset: [-0.55, 0, 0],
        explodeDelay: 0.14,
        focusCamera: { position: [-2.2, 1.1, 2.9], target: [-0.5, 0, 0] },
      },
      compressorGroup,
      new THREE.Vector3(-0.45, 0, 0),
      2.3,
    );

    // 5. Annular Combustor
    const combustorGroup = this.buildCombustor(
      clipCasingDark,
      materialLib.materials.carbonSteel,
      materialLib.materials.aerospaceOrange,
    );
    this.registerPart(
      {
        id: 'combustor',
        nameZh: '环形燃烧室',
        nameEn: 'Annular Combustor',
        materialLabel: '镍基单晶合金 / 陶瓷热障涂层',
        operatingSpec: '1,850°C ~ 2,000°C | 气膜冷却',
        summary:
          '12 组燃油喷嘴将雾化航煤与高压空气充分混合并持续点燃，形成环形高温燃气核心。火焰筒壁面的气膜冷却结构将炽热火焰与金属基体安全隔离。',
        explodeOffset: [0.55, 0, 0],
        explodeDelay: 0.2,
        focusCamera: { position: [-0.9, 1.0, 2.8], target: [0.85, 0, 0] },
      },
      combustorGroup,
      new THREE.Vector3(0.65, 0, 0),
      0,
    );

    // 6. HP & LP Turbines (2 axial stages, 22 angled blades/stage)
    const turbineGroup = this.buildTurbineStage(
      materialLib.materials.nickelAlloyGold,
      materialLib.materials.carbonSteel,
    );
    this.registerPart(
      {
        id: 'turbine-stage',
        nameZh: '高低压涡轮级',
        nameEn: 'HP & LP Turbines',
        materialLabel: '定向凝固镍基超合金',
        operatingSpec: '1,420°C | 热功转换 >65 MW',
        summary:
          '高温高压燃气膨胀冲动两级涡轮叶片高速旋转，逐级扩张的流道充分提取燃气焓降。涡轮回收的能量经中心主轴传回前端，持续驱动压气机与大风扇运转。',
        explodeOffset: [1.55, 0, 0],
        explodeDelay: 0.25,
        focusCamera: { position: [0.4, 1.0, 3.0], target: [1.85, 0, 0] },
      },
      turbineGroup,
      new THREE.Vector3(1.65, 0, 0),
      2.3,
    );

    // 7. Core Drive Shaft
    const shaftGroup = this.buildMainShaft(
      materialLib.materials.titaniumSilver,
      materialLib.materials.carbonSteel,
    );
    this.registerPart(
      {
        id: 'main-shaft',
        nameZh: '中心主传动轴',
        nameEn: 'Core Drive Shaft',
        materialLabel: '超高强马氏体时效钢 / 空心花键轴',
        operatingSpec: '10,800 RPM | 扭矩 48,000 N·m',
        summary:
          '贯穿发动机核心的空心高刚度传动轴，在极端温差与离心载荷下保持精密同轴度。通过轴端花键与法兰盘，将后部涡轮输出的巨大机械功直接传递至前端转子。',
        explodeOffset: [0, -1.25, 0],
        explodeDelay: 0.12,
        focusCamera: { position: [-3.4, -0.2, 4.4], target: [0.1, -0.5, 0] },
      },
      shaftGroup,
      new THREE.Vector3(0.1, 0, 0),
      1.6,
    );

    // 8. Chevron Exhaust Nozzle
    const nozzleGroup = this.buildExhaustNozzle(
      clipCasingDark,
      clipTitanium,
      materialLib.materials.carbonSteel,
    );
    this.registerPart(
      {
        id: 'exhaust-nozzle',
        nameZh: '锯齿形尾喷管',
        nameEn: 'Chevron Exhaust Nozzle',
        materialLabel: 'Inconel 718 高温耐蚀合金',
        operatingSpec: '680°C | 降噪 4~6 dB',
        summary:
          '收敛型尾喷管与中心尾锥加速核心燃气喷出产生直接推力。尾缘 10 片三角形锯齿结构（Chevron）可在射流边界诱导温和涡流，显著削弱起飞阶段的低频喷流噪声。',
        explodeOffset: [2.65, 0, 0],
        explodeDelay: 0.3,
        focusCamera: { position: [5.2, 1.1, 3.3], target: [2.8, 0, 0] },
      },
      nozzleGroup,
      new THREE.Vector3(2.6, 0, 0),
      0,
    );

    materialLib.cacheOriginalMaterials(this.root);
  }

  private registerPart(
    metadata: PartMetadata,
    group: THREE.Group,
    basePosition: THREE.Vector3,
    rotationMultiplier: number,
  ): void {
    group.userData.partId = metadata.id;
    group.position.copy(basePosition);
    this.root.add(group);
    this.parts.push({ metadata, group, basePosition });

    if (rotationMultiplier !== 0) {
      this.rotatingParts.push({ group, multiplier: rotationMultiplier });
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private buildBypassCasing(
    casingMat: THREE.MeshStandardMaterial,
    ringMat: THREE.MeshStandardMaterial,
    conduitMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    // Closed hollow aerodynamic nacelle profile: x in [-2.4, +1.2]
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(1.38, -2.1),
      new THREE.Vector2(1.37, -2.32),
      new THREE.Vector2(1.42, -2.4),
      new THREE.Vector2(1.49, -2.35),
      new THREE.Vector2(1.54, -1.9),
      new THREE.Vector2(1.55, -0.7),
      new THREE.Vector2(1.51, 0.45),
      new THREE.Vector2(1.45, 1.2),
      new THREE.Vector2(1.38, 1.2),
      new THREE.Vector2(1.38, -2.1),
    ];

    const nacelleGeo = this.trackGeo(new THREE.LatheGeometry(profile, 64));
    const nacelle = new THREE.Mesh(nacelleGeo, casingMat);
    // Lathe revolves around Y; -90deg Z maps +Y -> +X
    nacelle.rotation.z = -Math.PI / 2;
    group.add(nacelle);

    // Intake metallic lip ring
    const lipGeo = this.trackGeo(new THREE.TorusGeometry(1.43, 0.045, 16, 64));
    const lip = new THREE.Mesh(lipGeo, ringMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = -2.36;
    group.add(lip);

    // 3 external stiffening rings
    const ringXs = [-1.6, -0.3, 0.9];
    const ringRadii = [1.55, 1.54, 1.47];
    for (let i = 0; i < ringXs.length; i++) {
      const rGeo = this.trackGeo(new THREE.TorusGeometry(ringRadii[i], 0.032, 12, 64));
      const ring = new THREE.Mesh(rGeo, ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = ringXs[i];
      group.add(ring);
    }

    // 2 orange sensor conduits along outer casing
    const conduitGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 2.75, 12));
    const conduitAngles = [Math.PI * 0.2, -Math.PI * 0.25];
    for (const angle of conduitAngles) {
      const conduit = new THREE.Mesh(conduitGeo, conduitMat);
      conduit.rotation.z = Math.PI / 2;
      conduit.position.set(
        -0.55,
        Math.sin(angle) * 1.56,
        Math.cos(angle) * 1.56,
      );
      group.add(conduit);
    }

    return group;
  }

  private createSpinnerSpiralTexture(size: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, size, size);

      // Draw diagonal white safety band wrapping cleanly in U-space
      ctx.fillStyle = '#f8fafc';
      for (let shift = -size; shift <= size; shift += size) {
        ctx.beginPath();
        ctx.moveTo(shift, 0);
        ctx.lineTo(shift + size * 0.22, 0);
        ctx.lineTo(shift + size * 1.22, size);
        ctx.lineTo(shift + size * 1.0, size);
        ctx.closePath();
        ctx.fill();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  private buildSpinnerCone(
    spinnerMat: THREE.MeshStandardMaterial,
    collarMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    const coneGeo = this.trackGeo(new THREE.ConeGeometry(0.42, 0.85, 48, 8));
    const cone = new THREE.Mesh(coneGeo, spinnerMat);
    // +90deg Z maps +Y tip -> -X (facing incoming airflow)
    cone.rotation.z = Math.PI / 2;
    group.add(cone);

    const collarGeo = this.trackGeo(new THREE.TorusGeometry(0.415, 0.02, 12, 48));
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.y = Math.PI / 2;
    collar.position.x = 0.41;
    group.add(collar);

    return group;
  }

  private createTwistedFanBladeGeometry(): THREE.BufferGeometry {
    // Tapered airfoil cross-section in XY
    const shape = new THREE.Shape();
    shape.moveTo(-0.14, 0.0);
    shape.quadraticCurveTo(-0.02, 0.032, 0.15, 0.005);
    shape.quadraticCurveTo(0.02, -0.014, -0.14, 0.0);

    const bladeLength = 0.92;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: bladeLength,
      steps: 14,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.004,
      bevelSegments: 2,
    });

    const pos = geo.getAttribute('position');
    const twistTotal = THREE.MathUtils.degToRad(28);
    const rootPitch = THREE.MathUtils.degToRad(-24);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = THREE.MathUtils.clamp(pos.getZ(i), 0, bladeLength);
      const t = z / bladeLength;

      // Subtle wide-chord flare at mid-span and thickness taper toward tip
      const chordScale = 0.92 + 0.25 * Math.sin(t * Math.PI * 0.85);
      const thickScale = 1.0 - 0.35 * t;
      const sx = x * chordScale;
      const sy = y * thickScale;

      const angle = rootPitch + t * twistTotal;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      pos.setXYZ(i, sx * cos - sy * sin, sx * sin + sy * cos, z);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return this.trackGeo(geo);
  }

  private buildFrontFan(
    bladeMat: THREE.MeshStandardMaterial,
    hubMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.44, 48));
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.z = Math.PI / 2;
    group.add(hub);

    const bladeGeo = this.createTwistedFanBladeGeometry();
    const bladeCount = 20;

    for (let i = 0; i < bladeCount; i++) {
      const theta = (i / bladeCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.x = theta;

      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      // Orient +Z extrusion radially outward along +Y (radius 0.40 -> 1.32)
      blade.rotation.x = -Math.PI / 2;
      blade.position.y = 0.4;

      pivot.add(blade);
      group.add(pivot);
    }

    return group;
  }

  private buildHpCompressor(
    bladeMat: THREE.MeshStandardMaterial,
    drumMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();
    const stages = [
      { x: -0.4, outerR: 0.95, drumR: 0.48 },
      { x: 0.0, outerR: 0.84, drumR: 0.46 },
      { x: 0.4, outerR: 0.74, drumR: 0.44 },
    ];

    const bladesPerStage = 24;

    for (const stage of stages) {
      const drumGeo = this.trackGeo(
        new THREE.CylinderGeometry(stage.drumR, stage.drumR, 0.24, 40),
      );
      const drum = new THREE.Mesh(drumGeo, drumMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.x = stage.x;
      group.add(drum);

      const span = stage.outerR - stage.drumR;
      const bladeGeo = this.trackGeo(
        new THREE.BoxGeometry(0.11, span, 0.016),
      );

      for (let i = 0; i < bladesPerStage; i++) {
        const theta = (i / bladesPerStage) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.position.x = stage.x;
        pivot.rotation.x = theta;

        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = stage.drumR + span * 0.5;
        blade.rotation.y = THREE.MathUtils.degToRad(30);
        pivot.add(blade);
        group.add(pivot);
      }
    }

    // Core spacer sleeve connecting compressor stages
    const coreGeo = this.trackGeo(new THREE.CylinderGeometry(0.43, 0.43, 1.0, 36));
    const core = new THREE.Mesh(coreGeo, drumMat);
    core.rotation.z = Math.PI / 2;
    group.add(core);

    return group;
  }

  private buildCombustor(
    outerLinerMat: THREE.MeshStandardMaterial,
    innerLinerMat: THREE.MeshStandardMaterial,
    injectorMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    // Clippable outer perforated-style alloy liner
    const outerGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.82, 0.8, 0.72, 48, 1, true),
    );
    const outerLiner = new THREE.Mesh(outerGeo, outerLinerMat);
    outerLiner.rotation.z = Math.PI / 2;
    group.add(outerLiner);

    // Front & rear annular liner flanges (clippable)
    const rimGeo = this.trackGeo(new THREE.TorusGeometry(0.81, 0.025, 12, 48));
    for (const rx of [-0.35, 0.35]) {
      const rim = new THREE.Mesh(rimGeo, outerLinerMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = rx;
      group.add(rim);
    }

    // Inner annular shaft tunnel wall
    const innerGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.35, 0.35, 0.72, 36, 1, true),
    );
    const innerLiner = new THREE.Mesh(innerGeo, innerLinerMat);
    innerLiner.rotation.z = Math.PI / 2;
    group.add(innerLiner);

    // Inner toroidal glowing flame core
    const flameGeo = this.trackGeo(new THREE.TorusGeometry(0.58, 0.16, 16, 48));
    const flameCore = new THREE.Mesh(flameGeo, this.flameMaterial);
    flameCore.rotation.y = Math.PI / 2;
    group.add(flameCore);

    // 12 orange fuel injector nozzles around front rim
    const nozzleGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 0.16, 14));
    const nozzleCount = 12;
    for (let i = 0; i < nozzleCount; i++) {
      const theta = (i / nozzleCount) * Math.PI * 2;
      const nozzle = new THREE.Mesh(nozzleGeo, injectorMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(-0.36, Math.sin(theta) * 0.58, Math.cos(theta) * 0.58);
      group.add(nozzle);
    }

    return group;
  }

  private buildTurbineStage(
    turbineMat: THREE.MeshStandardMaterial,
    hubMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();
    const stages = [
      { x: -0.22, outerR: 0.78, drumR: 0.4 },
      { x: 0.22, outerR: 0.92, drumR: 0.42 },
    ];
    const bladesPerStage = 22;

    for (const stage of stages) {
      const drumGeo = this.trackGeo(
        new THREE.CylinderGeometry(stage.drumR, stage.drumR, 0.24, 40),
      );
      const drum = new THREE.Mesh(drumGeo, hubMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.x = stage.x;
      group.add(drum);

      const span = stage.outerR - stage.drumR;
      const bladeGeo = this.trackGeo(new THREE.BoxGeometry(0.13, span, 0.02));

      for (let i = 0; i < bladesPerStage; i++) {
        const theta = (i / bladesPerStage) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.position.x = stage.x;
        pivot.rotation.x = theta;

        const blade = new THREE.Mesh(bladeGeo, turbineMat);
        blade.position.y = stage.drumR + span * 0.5;
        blade.rotation.y = THREE.MathUtils.degToRad(-34);
        pivot.add(blade);
        group.add(pivot);
      }
    }

    const coreGeo = this.trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.68, 36));
    const core = new THREE.Mesh(coreGeo, turbineMat);
    core.rotation.z = Math.PI / 2;
    group.add(core);

    return group;
  }

  private buildMainShaft(
    titaniumMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    const shaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 3.8, 32));
    const shaft = new THREE.Mesh(shaftGeo, titaniumMat);
    shaft.rotation.z = Math.PI / 2;
    group.add(shaft);

    // Dark recessed end bores for hollow-shaft appearance
    const boreGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 3.82, 24));
    const bore = new THREE.Mesh(boreGeo, steelMat);
    bore.rotation.z = Math.PI / 2;
    group.add(bore);

    // Machined flange collars along shaft
    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 32));
    for (const cx of [-1.45, -0.55, 0.55, 1.45]) {
      const collar = new THREE.Mesh(collarGeo, steelMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.x = cx;
      group.add(collar);
    }

    // Spline grooves / ribs along shaft
    const splineGeo = this.trackGeo(new THREE.BoxGeometry(3.4, 0.022, 0.022));
    const splineCount = 12;
    for (let i = 0; i < splineCount; i++) {
      const theta = (i / splineCount) * Math.PI * 2;
      const spline = new THREE.Mesh(splineGeo, steelMat);
      spline.position.set(0, Math.sin(theta) * 0.18, Math.cos(theta) * 0.18);
      spline.rotation.x = theta;
      group.add(spline);
    }

    return group;
  }

  private buildExhaustNozzle(
    nozzleMat: THREE.MeshStandardMaterial,
    chevronMat: THREE.MeshStandardMaterial,
    plugMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const group = new THREE.Group();

    // Converging truncated cone: r1=0.98 at -X, r2=0.68 at +X, len=1.25
    const nozzleGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.68, 0.98, 1.25, 48, 1, true),
    );
    const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzle.rotation.z = -Math.PI / 2;
    group.add(nozzle);

    // Front mounting collar
    const collarGeo = this.trackGeo(new THREE.TorusGeometry(0.98, 0.028, 12, 48));
    const collar = new THREE.Mesh(collarGeo, chevronMat);
    collar.rotation.y = Math.PI / 2;
    collar.position.x = -0.62;
    group.add(collar);

    // 10 triangular serrated chevron tabs around trailing edge
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, -0.17);
    chevronShape.lineTo(0.28, 0);
    chevronShape.lineTo(0, 0.17);
    chevronShape.closePath();

    const chevronGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(chevronShape, {
        depth: 0.022,
        bevelEnabled: false,
      }),
    );

    const chevronCount = 10;
    for (let i = 0; i < chevronCount; i++) {
      const theta = (i / chevronCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.x = 0.61;
      pivot.rotation.x = theta;

      const tab = new THREE.Mesh(chevronGeo, nozzleMat);
      tab.position.y = 0.675;
      // Rotate extruded Z thickness radially outward and pitch inward along nozzle taper
      tab.rotation.x = -Math.PI / 2;
      tab.rotation.y = THREE.MathUtils.degToRad(14);
      pivot.add(tab);
      group.add(pivot);
    }

    // Central exhaust plug cone pointing +X
    const plugGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 0.95, 36));
    const plug = new THREE.Mesh(plugGeo, plugMat);
    plug.rotation.z = -Math.PI / 2;
    plug.position.x = 0.3;
    group.add(plug);

    return group;
  }

  public setClippingPlanes(planes: THREE.Plane[]): void {
    for (const mat of this.clippableMaterials) {
      const prevLen = mat.clippingPlanes?.length ?? 0;
      mat.clippingPlanes = planes;
      if (prevLen !== planes.length) {
        mat.needsUpdate = true;
      }
    }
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
    // Staggered assembly explosion along X / Y offsets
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

    // Laser cutaway plane: cutaway in [0, 1] -> constant in [2.2, -0.15]
    if (state.cutaway > 0.005) {
      this.cutawayPlane.constant = 2.2 - state.cutaway * 2.35;
      if ((this.clippableMaterials[0]?.clippingPlanes?.length ?? 0) === 0) {
        this.setClippingPlanes([this.cutawayPlane]);
      }
    } else if ((this.clippableMaterials[0]?.clippingPlanes?.length ?? 0) > 0) {
      this.setClippingPlanes([]);
    }

    // Differential axial rotation around X
    if (state.isPlaying && state.rpm > 0) {
      const baseOmega = state.rpm * 3.2;
      for (const item of this.rotatingParts) {
        item.group.rotation.x += baseOmega * item.multiplier * delta;
      }
    }

    // Combustor flame pulse
    const activeRpm = state.isPlaying ? state.rpm : 0;
    this.flameMaterial.emissiveIntensity =
      1.8 + 0.6 * activeRpm + 0.25 * Math.sin(state.elapsed * 12);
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
    for (const tex of this.ownTextures) {
      tex.dispose();
    }
    this.ownTextures.length = 0;
    this.rotatingParts.length = 0;
    this.clippableMaterials.length = 0;
    this.parts.length = 0;
    this.root.clear();
  }
}
