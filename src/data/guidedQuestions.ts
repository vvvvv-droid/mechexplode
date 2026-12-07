import type { DirectorCommand, ModelId } from '../engine/models/types';

export interface GuidedQuestion {
  id: string;
  modelId: ModelId;
  question: string;
  answer: string;
  command: DirectorCommand;
}

export const GUIDED_QUESTIONS: GuidedQuestion[] = [
  {
    id: 'tf-bypass',
    modelId: 'turbofan',
    question: '为什么大涵道比既省油推力又大？',
    answer:
      '现代民航涡扇发动机 80% 以上的推力来自前端大风扇推动的外涵道冷空气，而非中心喷气。推动更大质量的低速冷气流比少量超高速热气流推进效率更高、油耗与噪音大幅降低。',
    command: {
      explode: 0,
      cutaway: 0.68,
      airflowVisible: true,
      xray: false,
      selectedPartId: 'fan-blades',
      rpm: 1.2,
    },
  },
  {
    id: 'tf-combustor',
    modelId: 'turbofan',
    question: '燃烧室 2000°C 为何不会熔化？',
    answer:
      '火焰筒采用高温镍基单晶合金并覆盖热障涂层，表面布满精密气膜冷却孔，利用高压压气机引出的相对低温空气在金属内壁形成保护气膜，将炽热火焰隔离在中心区域。',
    command: {
      explode: 0.65,
      cutaway: 0.4,
      xray: false,
      selectedPartId: 'combustor',
      rpm: 1.4,
    },
  },
  {
    id: 'tf-shaft',
    modelId: 'turbofan',
    question: '压气机和涡轮是如何联动做功的？',
    answer:
      '燃烧室喷出的高温高压燃气冲动后部涡轮高速旋转，涡轮通过贯穿引擎的中心主传动轴将巨大扭矩传回前端，直接驱动压气机与大风扇持续吸气压缩，形成自持布雷顿循环。',
    command: {
      explode: 0.8,
      cutaway: 0,
      xray: true,
      selectedPartId: 'main-shaft',
      rpm: 1.0,
    },
  },
  {
    id: 'tf-chevron',
    modelId: 'turbofan',
    question: '尾喷口的锯齿造型有什么作用？',
    answer:
      '波音 787/747-8 等现代客机采用的锯齿形喷管（Chevron Nozzle）能在喷口边缘制造温和涡流，加速高温核心气流与外涵冷空气平滑混合，显著降低起飞时的低频喷流噪声。',
    command: {
      explode: 0.25,
      cutaway: 0,
      xray: false,
      selectedPartId: 'exhaust-nozzle',
      rpm: 1.1,
    },
  },
  {
    id: 'pg-ring-fixed',
    modelId: 'planetary',
    question: '固定外齿圈时为何能 4 倍增扭？',
    answer:
      '本模型太阳轮 12 齿、内齿圈 36 齿。当外齿圈锁死、太阳轮输入动力时，行星架输出转速降至输入的 1/4（传动比 4:1），在忽略摩擦损耗时输出扭矩相应放大 4 倍，广泛用于轮边减速与自动变速箱。',
    command: {
      gearboxMode: 'ring-fixed',
      explode: 0.2,
      xray: false,
      selectedPartId: 'planet-carrier',
      rpm: 1.0,
    },
  },
  {
    id: 'pg-carrier-fixed',
    modelId: 'planetary',
    question: '锁死行星架如何实现反向传动？',
    answer:
      '当行星架固定不动时，行星轮退化为定轴惰轮，太阳轮顺时针旋转会驱动行星轮逆时针旋转，进而带动内齿圈以 3:1 的减速比反向输出，这是行星变速箱实现倒挡的经典原理。',
    command: {
      gearboxMode: 'carrier-fixed',
      explode: 0.35,
      xray: false,
      selectedPartId: 'ring-gear',
      rpm: 1.0,
    },
  },
];
