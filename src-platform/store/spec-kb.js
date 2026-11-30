import { convertComputeUnitPrices } from "./templates.js";

const round2 = (n) => Math.round(Number(n) * 100) / 100;

const FIRST_TIER_SERVER_BRANDS = new Set(["浪潮", "新华三", "超聚变", "华为", "中兴", "联想", "中科曙光"]);
const BAREBONE_SERVER_BRANDS = new Set(["技嘉", "超微", "华硕", "微星", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台"]);

const STRICT_FORBIDDEN_WORDS = ["锁货", "锁库存", "锁量", "锁定", "保证现货"];
export const RIG_QUOTE_DISCLAIMER = "注：以上为市场公开行情测算参考，具体交付配置与价格以机房实时排期及书面报价为准";

/**
 * 17 款主力算力机型硬件基线与市场参考月租知识库
 * 默认报价口径：机房全包价（含电含柜含基础带宽）+ 含 6% 算力服务专票
 */
export const DEFAULT_SPEC_BENCHMARKS = [
  {
    key: "h200_sxm_141g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H200 SXM 141G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 141,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8568Y+ (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "单机 1128GB HBM3e 显存，单台直跑满血 DeepSeek 671B FP8 推理与高并发训练",
    baseMonthly8Card: 102000,
    networkDelta: { ib: 6500, roce: 3200, eth: 0 }
  },
  {
    key: "b200_180g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "B200 180G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 180,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8592+ (128核256线程)",
    ramGb: 2048,
    sysDisk: "2×1.92TB NVMe RAID1",
    dataNvmeTb: 61.44,
    nicSpec: "8×400G NDR IB / 800G RoCE + 双口100G业务网",
    chassisSpec: "8U 机架式 · 4+4 3200W 冗余电源",
    powerKw: 12.5,
    sceneHint: "旗舰 Blackwell 架构，单机 1440GB 显存，面向万亿参数预训练与超高吞吐推理",
    baseMonthly8Card: 148000,
    networkDelta: { ib: 8000, roce: 4000, eth: 0 }
  },
  {
    key: "h800_sxm_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H800 SXM 80G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "国内主力大模型训练集群机型，2 台起可组网跑满血 671B FP8 及 70B 全参微调",
    baseMonthly8Card: 74000,
    networkDelta: { ib: 5500, roce: 2800, eth: 0 }
  },
  {
    key: "h100_sxm_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H100 SXM 80G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "900GB/s NVLink 全互联，适合大规模分布式训练与多机高并发推理",
    baseMonthly8Card: 78000,
    networkDelta: { ib: 6000, roce: 3000, eth: 0 }
  },
  {
    key: "h100_pcie_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H100 PCIe 80G",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 80,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G IB/RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 6.4,
    sceneHint: "支持 1/2/4/8 卡灵活切分，兼顾 70B 推理、QLoRA 微调与中规模多模态推理",
    baseMonthly8Card: 62000,
    networkDelta: { ib: 4500, roce: 2200, eth: 0 }
  },
  {
    key: "a800_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ampere",
    model: "A800 80G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G HDR IB + 双口25G管理网",
    chassisSpec: "4U/6U 机架式 · 3+1 3000W 冗余电源",
    powerKw: 6.5,
    sceneHint: "成熟稳定的高性价比训练主力，单机 640GB 显存适合 70B 推理及多机微调",
    baseMonthly8Card: 42000,
    networkDelta: { ib: 3500, roce: 1800, eth: 0 }
  },
  {
    key: "a100_80g_sxm",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ampere",
    model: "A100 80G SXM",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 7763 (128核256线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G HDR IB + 双口25G管理网",
    chassisSpec: "6U 机架式 · 3+3 3000W 冗余电源",
    powerKw: 6.8,
    sceneHint: "600GB/s NVLink 互联，多机生态成熟，适合大模型微调与科学计算",
    baseMonthly8Card: 45000,
    networkDelta: { ib: 3800, roce: 1900, eth: 0 }
  },
  {
    key: "h20_141g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H20 141G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 141,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB/RoCE + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 8.8,
    sceneHint: "大显存升级款，单机 1128GB HBM3e 显存可单机直跑满血 DeepSeek 671B FP8",
    baseMonthly8Card: 68000,
    networkDelta: { ib: 5000, roce: 2500, eth: 0 }
  },
  {
    key: "h20_96g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H20 96G",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 96,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×400G RoCE/IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 8.2,
    sceneHint: "国内合规推理主力，单机 768GB 显存，高带宽大并发推理性价比突出",
    baseMonthly8Card: 56000,
    networkDelta: { ib: 4500, roce: 2200, eth: 0 }
  },
  {
    key: "rtx_5090",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "RTX 5090",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 32,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 9554 (128核256线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 5.8,
    sceneHint: "单卡 32GB GDDR7 高带宽显存，单机 256GB 适合 70B 推理、图像生成与轻量微调",
    baseMonthly8Card: 28000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "l40s",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "L40S",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 6430 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "通用推理与多模态渲染全能卡，支持 FP8，适合中大型模型推理与图形工作负载",
    baseMonthly8Card: 32000,
    networkDelta: { ib: 2600, roce: 1300, eth: 0 }
  },
  {
    key: "l20_48g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "L20 48G",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 6430 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口25G/100G 以太网 + 管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.2,
    sceneHint: "高显存容量推理经济型，单机 384GB 显存，适合 70B 量化推理与视频生成",
    baseMonthly8Card: 24000,
    networkDelta: { ib: 2400, roce: 1200, eth: 0 }
  },
  {
    key: "rtx_4090_24g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "RTX 4090 24G",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 24,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358P / EPYC 7543 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口25G 以太网 / 可选100G RoCE",
    chassisSpec: "4U 机架式 · 2+2 2000W 冗余电源",
    powerKw: 4.5,
    sceneHint: "极致性价比推理与 QLoRA 微调入门主力，单机 192GB 显存可稳定运行 70B 推理",
    baseMonthly8Card: 14000,
    networkDelta: { ib: 2000, roce: 900, eth: 0 }
  },
  {
    key: "atlas_800t_a2",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800T A2 / 910B 64G",
    interconnect: "HCCS",
    strictEightCard: true,
    vramGb: 64,
    defaultCards: 8,
    cpuSpec: "四路 鲲鹏 920 (192核)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G RoCE v2 + 双口25G管理网",
    chassisSpec: "4U 机架式 · 4+2 3000W 冗余电源",
    powerKw: 5.6,
    sceneHint: "国产信创算力主力，HCCS 全互联高速总线，2 台起可支持 671B 量化或百亿级全参微调",
    baseMonthly8Card: 46000,
    networkDelta: { ib: 3600, roce: 1800, eth: 0 }
  },
  {
    key: "cambricon_mlu590",
    category: "NPU",
    brand: "寒武纪",
    productLine: "思元",
    model: "寒武纪思元 590",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ / 海光 7380 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 5.2,
    sceneHint: "国产大模型训练与推理兼容主力，PyTorch 生态适配成熟，单机 512GB 显存",
    baseMonthly8Card: 42000,
    networkDelta: { ib: 3200, roce: 1600, eth: 0 }
  },
  {
    key: "metax_c500",
    category: "NPU",
    brand: "沐曦",
    productLine: "曦云",
    model: "沐曦 C500",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "高兼容类 CUDA 生态国产卡，单机 512GB 显存，适合政务及企业私有化推理部署",
    baseMonthly8Card: 36000,
    networkDelta: { ib: 3000, roce: 1500, eth: 0 }
  },
  {
    key: "kunlunxin_p800_96g",
    category: "NPU",
    brand: "昆仑芯",
    productLine: "昆仑",
    model: "昆仑芯 P800 96G",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 96,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.9,
    sceneHint: "单卡 96GB 大显存国产卡，单机 768GB 显存可跑 671B INT4 量化推理与 70B 服务",
    baseMonthly8Card: 38000,
    networkDelta: { ib: 3000, roce: 1500, eth: 0 }
  }
];

/**
 * 4 个一键谈单场景预设
 */
export const RIG_SCENARIO_PRESETS = [
  {
    id: "ds_671b_fp8",
    label: "满血 DeepSeek 671B FP8 单机推理",
    description: "H200 SXM 141G × 1 台（8 卡 · 1128GB 显存），单台直跑满血 FP8",
    config: {
      modelKey: "h200_sxm_141g",
      machineCount: 1,
      cardsPerMachine: 8,
      networkMode: "eth"
    }
  },
  {
    id: "llm_70b_full",
    label: "70B/72B 全参数微调集群",
    description: "H800 SXM 80G × 2 台（16 卡 · 1280GB 显存 · IB 组网）",
    config: {
      modelKey: "h800_sxm_80g",
      machineCount: 2,
      cardsPerMachine: 8,
      networkMode: "ib"
    }
  },
  {
    id: "llm_70b_qlora",
    label: "70B 推理 / QLoRA 轻量微调高性价比",
    description: "RTX 4090 24G × 1 台（8 卡 · 192GB 显存），极低门槛快速上线",
    config: {
      modelKey: "rtx_4090_24g",
      machineCount: 1,
      cardsPerMachine: 8,
      networkMode: "eth"
    }
  },
  {
    id: "npu_atlas_a2",
    label: "国产信创昇腾集群",
    description: "Atlas 800T A2 / 910B 64G × 2 台（16 卡 · 1024GB 显存 · RoCE 组网）",
    config: {
      modelKey: "atlas_800t_a2",
      machineCount: 2,
      cardsPerMachine: 8,
      networkMode: "roce"
    }
  }
];

/**
 * 合并默认基线与老板自定义/覆盖机型
 */
export function getMergedBenchmarks(customBenchmarks = {}) {
  const customMap = customBenchmarks && typeof customBenchmarks === "object" ? customBenchmarks : {};
  const merged = DEFAULT_SPEC_BENCHMARKS.map((item) => {
    const override = customMap[item.key];
    if (override && typeof override === "object") {
      return {
        ...item,
        ...override,
        networkDelta: {
          ...item.networkDelta,
          ...(override.networkDelta || {})
        },
        key: item.key,
        isCustomBenchmark: true
      };
    }
    return {
      ...item,
      networkDelta: { ...item.networkDelta },
      isCustomBenchmark: false
    };
  });

  const knownKeys = new Set(DEFAULT_SPEC_BENCHMARKS.map((item) => item.key));
  for (const [key, extra] of Object.entries(customMap)) {
    if (!knownKeys.has(key) && extra && typeof extra === "object") {
      merged.push({
        ...extra,
        key,
        networkDelta: { ib: 0, roce: 0, eth: 0, ...(extra.networkDelta || {}) },
        isCustomBenchmark: true
      });
    }
  }
  return merged;
}

/**
 * 严格按显存总量门槛评估大模型运行能力
 * 红线：< 1100GB 时严禁出现“全参微调”或“全参数微调”字样
 */
export function evaluateLlmCapability(totalVramGb, machineCount = 1, interconnect = "PCIe") {
  const vram = Number(totalVramGb) || 0;
  const count = Math.max(1, Number(machineCount) || 1);
  const capabilities = [];

  if (vram >= 900) {
    capabilities.push(count === 1 ? "单台直跑满血 671B FP8" : "多机直跑满血 671B FP8");
  } else if (vram >= 512) {
    capabilities.push("单台可跑 671B INT4 量化版，满血 FP8 需 ≥2 台组网");
  }

  if (vram >= 1100) {
    capabilities.push("支持 70B 全参数微调");
  } else if (vram >= 140) {
    capabilities.push("70B 推理 / QLoRA 轻量微调");
  } else if (vram >= 48) {
    capabilities.push("14B~32B 模型推理与轻量微调");
  } else if (vram > 0) {
    capabilities.push("7B~14B 轻量模型推理");
  }

  if (count > 1 && (interconnect === "SXM" || interconnect === "HCCS")) {
    capabilities.push(`${interconnect} 机内高速互联 + 跨机集群并行`);
  }

  return capabilities;
}

function resolveBrandDelta(serverBrand, baseAmount) {
  if (!serverBrand) return { delta: 0, note: "" };
  if (FIRST_TIER_SERVER_BRANDS.has(serverBrand)) {
    return {
      delta: round2(baseAmount * 0.02),
      note: `一线整机品牌（${serverBrand}）溢价 +2%`
    };
  }
  if (BAREBONE_SERVER_BRANDS.has(serverBrand)) {
    return {
      delta: -round2(baseAmount * 0.02),
      note: `准系统/白牌整机（${serverBrand}）优惠 -2%`
    };
  }
  return { delta: 0, note: "" };
}

function applyTaxFromVat6(vat6Amount, taxMode) {
  const base = Number(vat6Amount) || 0;
  if (taxMode === "untaxed") return round2(base / 1.06);
  if (taxMode === "vat13") return round2((base / 1.06) * 1.13);
  return round2(base);
}

/**
 * 算力整机与集群参考报价测算核心函数
 */
export function estimateRigPrice(config = {}, customBenchmarks = {}) {
  const benchmarks = getMergedBenchmarks(customBenchmarks);
  const targetKey = config.modelKey || DEFAULT_SPEC_BENCHMARKS[0].key;
  const benchmark =
    benchmarks.find((item) => item.key === targetKey || item.model === targetKey) || benchmarks[0];

  const defaultCards = Number(benchmark.defaultCards) || 8;
  const rawCards = Number(config.cardsPerMachine);
  const requestedCards = [1, 2, 4, 8].includes(rawCards) ? rawCards : defaultCards;
  const allowSliceMode = Boolean(config.allowSliceMode);
  const machineCount = Math.max(1, Math.floor(Number(config.machineCount) || 1));
  const networkMode = ["ib", "roce", "eth"].includes(config.networkMode) ? config.networkMode : "eth";
  const ramDeltaGb = [0, 512, 1024].includes(Number(config.ramDeltaGb)) ? Number(config.ramDeltaGb) : 0;
  const extraNvmeTb = [0, 15.36, 30.72, 61.44].includes(Number(config.extraNvmeTb)) ? Number(config.extraNvmeTb) : 0;
  const rentMonths = Math.min(36, Math.max(1, Math.floor(Number(config.rentMonths) || 1)));
  const enableTermDiscount = Boolean(config.enableTermDiscount);
  const taxMode = ["vat6", "vat13", "untaxed"].includes(config.taxMode) ? config.taxMode : "vat6";
  const hostingMode = ["all_in", "bare_metal"].includes(config.hostingMode) ? config.hostingMode : "all_in";
  const powerRegion = config.powerRegion === "east" ? "east" : "west";
  const serverBrand = String(config.serverBrand || "").trim();

  const guardrailNotices = [];
  let effectiveCardsPerMachine = requestedCards;

  if (benchmark.strictEightCard && requestedCards < 8 && !allowSliceMode) {
    effectiveCardsPerMachine = 8;
    guardrailNotices.push(
      `「${benchmark.model}」为 ${benchmark.interconnect} 整机架构，默认按单机 8 卡整租交付，已自动校准为 8 卡（如需切分请开启切分模式）`
    );
  }

  let networkDeltaApplied = 0;
  if (machineCount === 1 && (networkMode === "ib" || networkMode === "roce")) {
    networkDeltaApplied = 0;
    guardrailNotices.push(
      `当前仅选 1 台整机，单机内卡间已通过高速总线直连，不加收跨机 ${networkMode.toUpperCase()} 交换机组网费用`
    );
  } else {
    networkDeltaApplied = Number(benchmark.networkDelta?.[networkMode]) || 0;
  }

  const cardRatio = effectiveCardsPerMachine / defaultCards;
  const cardScaledBase = round2((Number(benchmark.baseMonthly8Card) || 0) * cardRatio);
  const brandInfo = resolveBrandDelta(serverBrand, cardScaledBase);
  const ramDeltaCost = round2((ramDeltaGb / 512) * 800);
  const nvmeDeltaCost = round2((extraNvmeTb / 15.36) * 600);

  let termDiscountRate = 1;
  if (enableTermDiscount) {
    if (rentMonths >= 12) termDiscountRate = 0.9;
    else if (rentMonths >= 6) termDiscountRate = 0.95;
    else if (rentMonths >= 3) termDiscountRate = 0.98;
  }

  const scaledPowerKw = round2((Number(benchmark.powerKw) || 0) * (0.2 + 0.8 * cardRatio));
  const powerRatePerKwh = powerRegion === "east" ? 0.78 : 0.38;
  const estimatedPowerCostPerMachine = round2(scaledPowerKw * 0.75 * 720 * powerRatePerKwh);
  const estimatedPowerCostTotal = round2(estimatedPowerCostPerMachine * machineCount);
  const westBasePowerCostVat6 = round2(scaledPowerKw * 0.75 * 720 * 0.38);

  const vat6AllInUnit = round2(
    (cardScaledBase + brandInfo.delta + networkDeltaApplied + ramDeltaCost + nvmeDeltaCost) * termDiscountRate
  );

  let unitMonthly = 0;
  let hostingLabel = "机房全包（含电含柜含基础带宽）";
  let powerNote = `全包口径已含标准电力及基础带宽（参考电耗按 0.75 负载率 × 720h × ${powerRatePerKwh} 元/度估算）`;

  if (hostingMode === "bare_metal") {
    const taxedAllIn = applyTaxFromVat6(vat6AllInUnit, taxMode);
    const taxedWestPower = applyTaxFromVat6(westBasePowerCostVat6, taxMode);
    unitMonthly = round2(Math.max(1000, taxedAllIn - taxedWestPower));
    hostingLabel = "裸机托管（不含电费，另行预估电费）";
    powerNote = `裸机口径已按同税率从全包价中剥离机房基准电费；另行预估电费按 0.75 负载率 × 720h × ${powerRatePerKwh} 元/度测算`;
  } else {
    unitMonthly = applyTaxFromVat6(vat6AllInUnit, taxMode);
  }

  const taxLabel =
    taxMode === "untaxed"
      ? "未税净价"
      : taxMode === "vat13"
        ? "含 13% 增值税专票"
        : "含 6% 算力服务专票";

  const unitMonthlyRange = [round2(unitMonthly * 0.95), round2(unitMonthly * 1.05)];
  const totalMonthly = round2(unitMonthly * machineCount);
  const contractTotal = round2(totalMonthly * rentMonths);

  const unitPrices = convertComputeUnitPrices({
    value: unitMonthly,
    fromUnit: "machine_month",
    cardsPerMachine: effectiveCardsPerMachine
  });

  const totalCards = effectiveCardsPerMachine * machineCount;
  const totalVramGb = benchmark.vramGb * totalCards;
  const totalPowerKw = round2(scaledPowerKw * machineCount);
  const llmCapabilities = evaluateLlmCapability(totalVramGb, machineCount, benchmark.interconnect);

  const finalRamGb = (Number(benchmark.ramGb) || 0) + ramDeltaGb;
  const finalNvmeTb = round2((Number(benchmark.dataNvmeTb) || 0) + extraNvmeTb);
  const networkLabel =
    networkMode === "ib" ? "IB 高速组网" : networkMode === "roce" ? "RoCE 高速组网" : "标准以太网";

  const specItems = [
    { label: "算力加速卡", value: `${effectiveCardsPerMachine} × ${benchmark.model}（单机 ${benchmark.vramGb * effectiveCardsPerMachine}GB 显存）` },
    { label: "整机品牌", value: serverBrand || "不限 / 市场主流整机" },
    { label: "处理器", value: benchmark.cpuSpec },
    { label: "系统内存", value: `${finalRamGb} GB${ramDeltaGb ? `（含扩容 +${ramDeltaGb}GB）` : ""}` },
    { label: "系统与数据盘", value: `${benchmark.sysDisk} + ${finalNvmeTb} TB NVMe` },
    { label: "网络配置", value: `${benchmark.nicSpec} · ${networkLabel}` },
    { label: "机箱与功耗", value: `${benchmark.chassisSpec}（约 ${scaledPowerKw} kW/台）` }
  ];

  return {
    unitMonthly,
    unitMonthlyRange,
    totalMonthly,
    contractTotal,
    perCardMonthly: unitPrices.cardMonth,
    perCardHourly: unitPrices.cardHour,
    effectiveCardsPerMachine,
    totalCards,
    totalVramGb,
    totalPowerKw,
    estimatedPowerCostPerMachine,
    estimatedPowerCostTotal,
    powerRatePerKwh,
    powerNote,
    taxLabel,
    hostingLabel,
    termDiscountRate,
    llmCapabilities,
    guardrailNotices,
    specItems,
    benchmark,
    isCustomBenchmark: Boolean(benchmark.isCustomBenchmark)
  };
}

function fmtMoney(n) {
  return `¥${Number(n || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function sanitizeText(text) {
  let out = String(text || "");
  for (const word of STRICT_FORBIDDEN_WORDS) {
    if (out.includes(word)) {
      out = out.split(word).join("排期确认");
    }
  }
  return out;
}

/**
 * 生成单套整机/集群对外报价测算分享文本
 */
export function buildRigShareText(result, config = {}, options = {}) {
  if (!result || !result.benchmark) return RIG_QUOTE_DISCLAIMER;
  const title = options.title || "算力整机/集群配置与行情测算参考";
  const machineCount = Math.max(1, Math.floor(Number(config.machineCount) || 1));
  const rentMonths = Math.min(36, Math.max(1, Math.floor(Number(config.rentMonths) || 1)));
  const b = result.benchmark;
  const brandText = config.serverBrand ? `${config.serverBrand} · ` : "";

  const lines = [
    `【${title}】`,
    `1. 核心配置：${brandText}${b.model} × ${machineCount} 台（单机 ${result.effectiveCardsPerMachine} 卡 · 共 ${result.totalCards} 卡 · 总显存 ${result.totalVramGb} GB）`,
    `2. 硬件明细：`,
    ...result.specItems.map((item) => `   - ${item.label}：${item.value}`),
    `3. 测算口径：${result.hostingLabel} · ${result.taxLabel} · 租期 ${rentMonths} 个月${result.termDiscountRate < 1 ? `（长租系数 ${result.termDiscountRate}）` : ""}`,
    `4. 市场参考报价：`,
    `   - 单台月租：${fmtMoney(result.unitMonthly)} / 台 / 月（参考区间 ${fmtMoney(result.unitMonthlyRange[0])} ~ ${fmtMoney(result.unitMonthlyRange[1])}）`,
    `   - 合计月租：${fmtMoney(result.totalMonthly)} / 月 · ${rentMonths} 个月合计 ${fmtMoney(result.contractTotal)}`,
    `   - 折算单卡：${fmtMoney(result.perCardMonthly)} / 卡 / 月 · ${fmtMoney(result.perCardHourly)} / 卡时`
  ];

  if (config.hostingMode === "bare_metal") {
    lines.push(
      `5. 电费预估（${config.powerRegion === "east" ? "东部" : "西部"} ${result.powerRatePerKwh} 元/度）：单台约 ${fmtMoney(result.estimatedPowerCostPerMachine)}/月，总计约 ${fmtMoney(result.estimatedPowerCostTotal)}/月`
    );
  }
  if (result.llmCapabilities?.length) {
    lines.push(`${config.hostingMode === "bare_metal" ? "6" : "5"}. 大模型适配参考：${result.llmCapabilities.join("；")}`);
  }
  if (result.guardrailNotices?.length) {
    lines.push(`提示：${result.guardrailNotices.join("；")}`);
  }
  lines.push(RIG_QUOTE_DISCLAIMER);

  return sanitizeText(lines.join("\n"));
}

/**
 * 生成多套算力方案横向对比文本
 */
export function buildRigCompareText(plans = []) {
  const list = Array.isArray(plans) ? plans.filter(Boolean) : [];
  if (!list.length) return RIG_QUOTE_DISCLAIMER;

  const lines = ["【算力整机/集群多方案横向对比参考】"];
  list.forEach((entry, index) => {
    const result = entry.result || entry;
    const config = entry.config || {};
    if (!result || !result.benchmark) return;
    const label = entry.title || `方案 ${String.fromCharCode(65 + index)}`;
    const machineCount = Math.max(1, Math.floor(Number(config.machineCount) || Math.round(result.totalCards / result.effectiveCardsPerMachine) || 1));
    const rentMonths = Math.min(36, Math.max(1, Math.floor(Number(config.rentMonths) || 1)));
    const brandText = config.serverBrand ? `${config.serverBrand} · ` : "";

    lines.push(
      `▸ ${label}：${brandText}${result.benchmark.model}（${machineCount} 台 × ${result.effectiveCardsPerMachine} 卡 = ${result.totalCards} 卡 · ${result.totalVramGb} GB 显存）`
    );
    lines.push(
      `  口径与租期：${result.hostingLabel} · ${result.taxLabel} · ${rentMonths} 个月`
    );
    lines.push(
      `  参考价格：单台 ${fmtMoney(result.unitMonthly)}/月 · 总月租 ${fmtMoney(result.totalMonthly)}/月 · 折合 ${fmtMoney(result.perCardHourly)}/卡时`
    );
    if (result.llmCapabilities?.length) {
      lines.push(`  模型能力：${result.llmCapabilities.join("；")}`);
    }
  });

  lines.push(RIG_QUOTE_DISCLAIMER);
  return sanitizeText(lines.join("\n"));
}
