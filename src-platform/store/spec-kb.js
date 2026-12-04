import { convertComputeUnitPrices } from "./templates.js";

const round2 = (n) => Math.round(Number(n) * 100) / 100;

const OEM_NVIDIA_BRAND = "NVIDIA 原厂 (DGX / HGX)";
const FIRST_TIER_SERVER_BRANDS = new Set(["浪潮", "新华三", "超聚变", "华为", "中兴", "联想", "中科曙光"]);
const BAREBONE_SERVER_BRANDS = new Set(["技嘉", "超微", "华硕", "微星", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台"]);

const STRICT_FORBIDDEN_WORDS = ["锁货", "锁库存", "锁量", "锁定", "保证现货"];
export const RIG_QUOTE_DISCLAIMER = "注：以上为市场公开行情测算参考，具体交付配置与价格以机房实时排期及书面报价为准";
const DEFAULT_PRICE_SOURCE_LABEL = "内置 2026 行情参考";

/**
 * 38 款全品牌主力算力整机与加速卡硬件基线与市场参考月租知识库
 * 默认报价口径：机房全包价（含电含柜含基础带宽）+ 含 6% 算力服务专票
 */
export const DEFAULT_SPEC_BENCHMARKS = [
  // ==================== 1. 英伟达 NVIDIA（共 20 款） ====================
  {
    key: "h200_sxm_141g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H200 SXM 141G",
    oemModels: "NVIDIA HGX H200 / 浪潮 NF5688G7 / 新华三 R5500 G6 / 超聚变 2288H V7",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 141,
    vramType: "HBM3e",
    memBandwidth: "4.8 TB/s",
    peakCompute: "FP8 3958 TFLOPS / FP16 1979 TFLOPS",
    interconnectBw: "NVLink 900 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥12kW 高密风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h200_nvl_141g", "h800_sxm_80g", "amd_mi325x_256g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8568Y+ (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "单机 1128GB HBM3e 显存，单台直跑满血 DeepSeek 671B FP8 推理与高并发训练",
    baseMonthly8Card: 72000,
    networkDelta: { ib: 6000, roce: 3000, eth: 0 }
  },
  {
    key: "b200_180g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "B200 192G",
    oemModels: "NVIDIA DGX B200 / HGX B200 / 浪潮 NF5698G8 / 超微 SYS-821GE",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 192,
    vramType: "HBM3e",
    memBandwidth: "8.0 TB/s",
    peakCompute: "FP4 18000 TFLOPS / FP8 9000 TFLOPS",
    interconnectBw: "NVLink 1800 GB/s",
    coolingType: "冷板液冷",
    rackDensity: "需 ≥16kW 液冷或超高密风冷机柜",
    softwareStack: "CUDA 12.8+ 原生全兼容",
    alternatives: ["gb200_nvl72", "h200_sxm_141g", "amd_mi325x_256g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8592+ (128核256线程)",
    ramGb: 2048,
    sysDisk: "2×1.92TB NVMe RAID1",
    dataNvmeTb: 61.44,
    nicSpec: "8×400G NDR IB / 800G RoCE + 双口100G业务网",
    chassisSpec: "8U 机架式 · 4+4 3200W 冗余电源",
    powerKw: 12.5,
    sceneHint: "旗舰 Blackwell 架构，单机 1536GB HBM3e 显存，面向万亿参数预训练与超高吞吐推理",
    baseMonthly8Card: 135000,
    networkDelta: { ib: 7500, roce: 3800, eth: 0 }
  },
  {
    key: "gb200_nvl72",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "GB200 NVL72 整柜",
    oemModels: "NVIDIA GB200 NVL72 / 浪潮元脑液冷整机柜 / 超聚变 FusionPoD",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 192,
    vramType: "HBM3e",
    memBandwidth: "8.0 TB/s",
    peakCompute: "单卡 FP4 20000 TFLOPS / 整柜 1.44 EFLOPS",
    interconnectBw: "NVLink 1800 GB/s（72卡全互联 130 TB/s）",
    coolingType: "全液冷整柜",
    rackDensity: "需 120kW~140kW 全液冷整柜及 CDU 配套",
    softwareStack: "CUDA + Grace ARM64 全栈生态",
    alternatives: ["b200_180g", "atlas_800t_a3", "h200_sxm_141g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 72,
    cpuSpec: "36×NVIDIA Grace CPU (2592核 ARM Neoverse V2)",
    ramGb: 17280,
    sysDisk: "36×1.92TB NVMe RAID1",
    dataNvmeTb: 276.48,
    nicSpec: "72×ConnectX-7 400G IB/RoCE + BlueField-3 DPU",
    chassisSpec: "42U 全液冷整机柜 · 72卡 NVLink 域",
    powerKw: 120.0,
    sceneHint: "72 卡全液冷整柜（13824GB 总显存），万亿参数 MoE 超大规模预训练与超低延迟推理",
    baseMonthly8Card: 1180000,
    networkDelta: { ib: 24000, roce: 12000, eth: 0 }
  },
  {
    key: "h200_nvl_141g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H200 NVL 141G",
    oemModels: "戴尔 PowerEdge XE9680 / 慧与 DL380a Gen11 / 浪潮 NF5468G7",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 141,
    vramType: "HBM3e",
    memBandwidth: "4.8 TB/s",
    peakCompute: "FP8 3341 TFLOPS / FP16 1671 TFLOPS",
    interconnectBw: "NVLink Bridge 900 GB/s (成对桥接)",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h200_sxm_141g", "h100_nvl_94g", "h20_141g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8568Y+ (96核192线程)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G/400G IB/RoCE + 双口25G管理网",
    chassisSpec: "4U/5U 机架式 · 2+2 3000W 冗余电源",
    powerKw: 7.2,
    sceneHint: "支持 2/4/8 卡灵活配置与 NVLink 桥接，单机 1128GB 大显存兼顾企业级风冷机房部署",
    baseMonthly8Card: 64000,
    networkDelta: { ib: 4800, roce: 2400, eth: 0 }
  },
  {
    key: "h800_sxm_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H800 SXM 80G",
    oemModels: "NVIDIA HGX H800 / 浪潮 NF5688G7 / 超聚变 2288H V7 / 宁畅 X660 G50",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    vramType: "HBM3",
    memBandwidth: "3.35 TB/s",
    peakCompute: "FP8 3958 TFLOPS / FP16 1979 TFLOPS",
    interconnectBw: "NVLink 400 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥12kW 高密风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h100_sxm_80g", "h200_sxm_141g", "atlas_800t_a2"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "国内主力大模型训练集群机型，2 台起可组网跑满血 671B FP8 及 70B 全参微调",
    baseMonthly8Card: 76000,
    networkDelta: { ib: 5500, roce: 2800, eth: 0 }
  },
  {
    key: "h800_pcie_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H800 PCIe 80G",
    oemModels: "浪潮 NF5468M6 / 新华三 R5300 G6 / 超微 SYS-421GE",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 80,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP8 3026 TFLOPS / FP16 1513 TFLOPS",
    interconnectBw: "NVLink Bridge 400 GB/s / PCIe 5.0 128 GB/s",
    coolingType: "风冷",
    rackDensity: "需 7kW~9kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h100_pcie_80g", "h20_96g", "a800_80g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G IB/RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 6.4,
    sceneHint: "支持 1/2/4/8 卡灵活切分，适配标准风冷机房推理与中小规模微调任务",
    baseMonthly8Card: 58000,
    networkDelta: { ib: 4500, roce: 2200, eth: 0 }
  },
  {
    key: "h100_sxm_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H100 SXM 80G",
    oemModels: "NVIDIA DGX H100 / HGX H100 / 技嘉 G593-SD0 / 超微 SYS-821GE",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    vramType: "HBM3",
    memBandwidth: "3.35 TB/s",
    peakCompute: "FP8 3958 TFLOPS / FP16 1979 TFLOPS",
    interconnectBw: "NVLink 900 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥12kW 高密风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h800_sxm_80g", "h200_sxm_141g", "amd_mi300x_192g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 10.2,
    sceneHint: "900GB/s NVLink 全互联，适合大规模分布式训练与多机高并发推理",
    baseMonthly8Card: 66000,
    networkDelta: { ib: 5500, roce: 2800, eth: 0 }
  },
  {
    key: "h100_pcie_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H100 PCIe 80G",
    oemModels: "戴尔 PowerEdge R760xa / 慧与 DL380a / 浪潮 NF5468G7",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 80,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP8 3026 TFLOPS / FP16 1513 TFLOPS",
    interconnectBw: "NVLink Bridge 600 GB/s / PCIe 5.0 128 GB/s",
    coolingType: "风冷",
    rackDensity: "需 7kW~9kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h100_nvl_94g", "h800_pcie_80g", "a100_80g_pcie"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G IB/RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 6.4,
    sceneHint: "支持 1/2/4/8 卡灵活切分，兼顾 70B 推理、QLoRA 微调与中规模多模态推理",
    baseMonthly8Card: 54000,
    networkDelta: { ib: 4500, roce: 2200, eth: 0 }
  },
  {
    key: "h100_nvl_94g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H100 NVL 94G",
    oemModels: "戴尔 PowerEdge XE9640 / 超微 SYS-421GE / 技嘉 G493-ZB0",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 94,
    vramType: "HBM3",
    memBandwidth: "3.9 TB/s",
    peakCompute: "FP8 3341 TFLOPS / FP16 1671 TFLOPS",
    interconnectBw: "NVLink Bridge 600 GB/s",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h200_nvl_141g", "h100_pcie_80g", "h20_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G IB/RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 3000W 冗余电源",
    powerKw: 6.8,
    sceneHint: "单卡 94GB HBM3 大显存，单机 752GB 显存面向高吞吐 LLM 推理与微调",
    baseMonthly8Card: 58000,
    networkDelta: { ib: 4500, roce: 2200, eth: 0 }
  },
  {
    key: "a800_80g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ampere",
    model: "A800 80G",
    oemModels: "浪潮 NF5488A5 / 超聚变 5288 V6 / 宁畅 X640 G40",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP16 312 TFLOPS / TF32 156 TFLOPS",
    interconnectBw: "NVLink 400 GB/s",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["a100_80g_sxm", "h20_96g", "atlas_800t_a2"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G HDR IB + 双口25G管理网",
    chassisSpec: "4U/6U 机架式 · 3+1 3000W 冗余电源",
    powerKw: 6.5,
    sceneHint: "成熟稳定的高性价比训练主力，单机 640GB 显存适合 70B 推理及多机微调",
    baseMonthly8Card: 31000,
    networkDelta: { ib: 3200, roce: 1600, eth: 0 }
  },
  {
    key: "a100_80g_sxm",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ampere",
    model: "A100 80G SXM",
    oemModels: "NVIDIA DGX A100 / HGX A100 / 浪潮 NF5488A5 / 超微 AS-4124GO",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 80,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP16 312 TFLOPS / TF32 156 TFLOPS",
    interconnectBw: "NVLink 600 GB/s",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["a800_80g", "a100_80g_pcie", "h100_sxm_80g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 7763 (128核256线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G HDR IB + 双口25G管理网",
    chassisSpec: "6U 机架式 · 3+3 3000W 冗余电源",
    powerKw: 6.8,
    sceneHint: "600GB/s NVLink 互联，多机生态成熟，适合大模型微调与科学计算",
    baseMonthly8Card: 33000,
    networkDelta: { ib: 3400, roce: 1700, eth: 0 }
  },
  {
    key: "a100_80g_pcie",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ampere",
    model: "A100 80G PCIe",
    oemModels: "戴尔 PowerEdge R750xa / 浪潮 NF5468M6 / 新华三 R5300 G5",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 80,
    vramType: "HBM2e",
    memBandwidth: "1.94 TB/s",
    peakCompute: "FP16 312 TFLOPS / TF32 156 TFLOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["a800_80g", "a100_80g_sxm", "h20_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×100G/200G RoCE/IB + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 5.2,
    sceneHint: "支持 1/2/4/8 卡灵活切分与 MIG 实例切分，高性价比企业推理与轻量微调",
    baseMonthly8Card: 27000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "h20_141g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H20 141G",
    oemModels: "浪潮 NF5688G7 / 新华三 R5500 G6 / 超聚变 2288H V7",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 141,
    vramType: "HBM3e",
    memBandwidth: "4.8 TB/s",
    peakCompute: "FP8 296 TFLOPS / FP16 148 TFLOPS",
    interconnectBw: "NVLink 900 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥10kW 高密风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h20_96g", "h200_sxm_141g", "kunlunxin_p800_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G NDR IB/RoCE + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 8.8,
    sceneHint: "大显存升级款，单机 1128GB HBM3e 显存可单机直跑满血 DeepSeek 671B FP8",
    baseMonthly8Card: 32000,
    networkDelta: { ib: 3600, roce: 1800, eth: 0 }
  },
  {
    key: "h20_96g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H20 96G",
    oemModels: "浪潮 NF5688G7 / 超聚变 2288H V7 / 联想问天 WA7780 G3",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 96,
    vramType: "HBM3",
    memBandwidth: "4.0 TB/s",
    peakCompute: "FP8 296 TFLOPS / FP16 148 TFLOPS",
    interconnectBw: "NVLink 900 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥10kW 高密风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["h20_141g", "a800_80g", "kunlunxin_p800_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 (96核192线程)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×400G RoCE/IB + 双口25G管理网",
    chassisSpec: "8U 机架式 · 4+4 3000W 冗余电源",
    powerKw: 8.2,
    sceneHint: "国内合规推理主力，单机 768GB 显存，高带宽大并发推理性价比突出",
    baseMonthly8Card: 26000,
    networkDelta: { ib: 3200, roce: 1600, eth: 0 }
  },
  {
    key: "rtx_pro_6000_96g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "RTX PRO 6000 Blackwell 96G",
    oemModels: "戴尔 PowerEdge R760xa / 浪潮 NF5468G7 / 超微 SYS-421GE",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 96,
    vramType: "GDDR7 ECC",
    memBandwidth: "1.8 TB/s",
    peakCompute: "FP4 4000 TFLOPS / FP8 2000 TFLOPS",
    interconnectBw: "PCIe 5.0 x16 128 GB/s",
    coolingType: "风冷",
    rackDensity: "需 7kW~9kW 标准风冷机柜",
    softwareStack: "CUDA 12.8+ 原生全兼容",
    alternatives: ["l40s", "rtx_5090", "h20_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 9554 (128核256线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "双口200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 6.2,
    sceneHint: "单卡 96GB GDDR7 ECC 显存，单机 768GB 可跑 671B INT4 量化推理与专业渲染",
    baseMonthly8Card: 29000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "rtx_5090",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Blackwell",
    model: "RTX 5090",
    oemModels: "超微 AS-4125GS / 技嘉 G493-SB0 / 浪潮 NF5468M6",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 32,
    vramType: "GDDR7",
    memBandwidth: "1.79 TB/s",
    peakCompute: "FP4 3352 TFLOPS / FP8 1676 TFLOPS",
    interconnectBw: "PCIe 5.0 x16 128 GB/s",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "CUDA 12.8+ 原生全兼容",
    alternatives: ["rtx_4090_48g", "l40s", "rtx_pro_6000_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 9554 (128核256线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 5.8,
    sceneHint: "单卡 32GB GDDR7 高带宽显存，单机 256GB 适合 70B 推理、图像生成与轻量微调",
    baseMonthly8Card: 18500,
    networkDelta: { ib: 2200, roce: 1100, eth: 0 }
  },
  {
    key: "l40s",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "L40S",
    oemModels: "浪潮 NF5468G7 / 新华三 R5300 G6 / 戴尔 PowerEdge R760xa",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    vramType: "GDDR6 ECC",
    memBandwidth: "864 GB/s",
    peakCompute: "FP8 1466 TFLOPS / FP16 733 TFLOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 5kW~7kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["l20_48g", "rtx_pro_6000_96g", "rtx_4090_48g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 6430 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "通用推理与多模态渲染全能卡，支持 FP8，适合中大型模型推理与图形工作负载",
    baseMonthly8Card: 22000,
    networkDelta: { ib: 2200, roce: 1100, eth: 0 }
  },
  {
    key: "l20_48g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "L20 48G",
    oemModels: "浪潮 NF5468M6 / 超聚变 2288H V6 / 新华三 R4900 G5",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    vramType: "GDDR6 ECC",
    memBandwidth: "864 GB/s",
    peakCompute: "FP8 239 TFLOPS / FP16 119.5 TFLOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 5kW~6kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["l40s", "rtx_4090_48g", "rtx_4090_24g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 6430 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口25G/100G 以太网 + 管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.2,
    sceneHint: "高显存容量推理经济型，单机 384GB 显存，适合 70B 量化推理与视频生成",
    baseMonthly8Card: 16500,
    networkDelta: { ib: 1800, roce: 900, eth: 0 }
  },
  {
    key: "rtx_4090_48g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "RTX 4090 48G 涡轮增容版",
    oemModels: "定制双槽涡轮 4U 8卡算力机箱 / 超微 SYS-420GP",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    vramType: "GDDR6X",
    memBandwidth: "1.0 TB/s",
    peakCompute: "FP8 660 TFLOPS / FP16 330 TFLOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 5kW~6kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["rtx_4090_24g", "l20_48g", "rtx_5090"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358P / EPYC 7543 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口25G 以太网 / 可选100G RoCE",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.6,
    sceneHint: "48GB 增容显存单机达 384GB，极低成本运行 70B 高并发推理与大模型微调",
    baseMonthly8Card: 13800,
    networkDelta: { ib: 1600, roce: 800, eth: 0 }
  },
  {
    key: "rtx_4090_24g",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "RTX 4090 24G",
    oemModels: "超微 SYS-420GP / 技嘉 G492-ID0 / 定制 4U 8卡算力服务器",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 24,
    vramType: "GDDR6X",
    memBandwidth: "1.0 TB/s",
    peakCompute: "FP8 660 TFLOPS / FP16 330 TFLOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 5kW~6kW 标准风冷机柜",
    softwareStack: "CUDA 原生全兼容",
    alternatives: ["rtx_4090_48g", "rtx_5090", "l20_48g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358P / EPYC 7543 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口25G 以太网 / 可选100G RoCE",
    chassisSpec: "4U 机架式 · 2+2 2000W 冗余电源",
    powerKw: 4.5,
    sceneHint: "极致性价比推理与 QLoRA 微调入门主力，单机 192GB 显存可稳定运行 70B 推理",
    baseMonthly8Card: 7800,
    networkDelta: { ib: 1400, roce: 700, eth: 0 }
  },

  // ==================== 2. 华为昇腾全系（共 6 款） ====================
  {
    key: "atlas_800t_a2",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800T A2 / 910B2 64G",
    oemModels: "华为 Atlas 800T A2 / 超聚变 FusionServer / 宝德自强 / 湘江鲲鹏",
    interconnect: "HCCS",
    strictEightCard: true,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "FP16 376 TFLOPS / INT8 752 TOPS",
    interconnectBw: "HCCS 392 GB/s",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 高密风冷机柜",
    softwareStack: "华为 CANN + MindSpore/PyTorch",
    alternatives: ["atlas_800t_a2_910b3", "atlas_800t_a3", "h800_sxm_80g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "四路 鲲鹏 920 (192核)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G RoCE v2 + 双口25G管理网",
    chassisSpec: "4U 机架式 · 4+2 3000W 冗余电源",
    powerKw: 5.6,
    sceneHint: "国产信创算力旗舰训练主力（910B2 满血版 376T），HCCS 全互联，2 台起可支持 671B 量化或全参微调",
    baseMonthly8Card: 54000,
    networkDelta: { ib: 3600, roce: 1800, eth: 0 }
  },
  {
    key: "atlas_800t_a2_910b3",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800T A2 / 910B3 64G",
    oemModels: "华为 Atlas 800T A2 (910B3) / 华鲲振宇 / 神州鲲泰",
    interconnect: "HCCS",
    strictEightCard: true,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "FP16 313 TFLOPS / INT8 626 TOPS",
    interconnectBw: "HCCS 392 GB/s",
    coolingType: "风冷",
    rackDensity: "需 8kW~10kW 高密风冷机柜",
    softwareStack: "华为 CANN + MindSpore/PyTorch",
    alternatives: ["atlas_800t_a2", "atlas_800i_a2_64g", "cambricon_mlu590"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "四路 鲲鹏 920 (192核)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×200G RoCE v2 + 双口25G管理网",
    chassisSpec: "4U 机架式 · 4+2 3000W 冗余电源",
    powerKw: 5.4,
    sceneHint: "国产信创高性价比训练款（910B3 313T），单机 512GB 显存，适合政务及行业大模型微调",
    baseMonthly8Card: 64000,
    networkDelta: { ib: 3200, roce: 1600, eth: 0 }
  },
  {
    key: "atlas_800t_a3",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A3（910C）",
    model: "Atlas 800T A3 / 910C 128G",
    oemModels: "华为 Atlas 800T A3 / Atlas 900 A3 超节点",
    interconnect: "HCCS",
    strictEightCard: true,
    vramGb: 128,
    vramType: "HBM3",
    memBandwidth: "3.2 TB/s",
    peakCompute: "FP16 750 TFLOPS / INT8 1500 TOPS",
    interconnectBw: "HCCS 784 GB/s",
    coolingType: "冷板液冷",
    rackDensity: "需 ≥16kW 液冷机柜及 CDU",
    softwareStack: "华为 CANN 8.0+ + MindSpore/PyTorch",
    alternatives: ["atlas_800t_a2", "h200_sxm_141g", "gb200_nvl72"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "四路 鲲鹏 920 (256核)",
    ramGb: 2048,
    sysDisk: "2×1.92TB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G RoCE v2 + 双口100G管理网",
    chassisSpec: "4U/8U 冷板液冷整机 · 4+4 3000W 冗余电源",
    powerKw: 11.2,
    sceneHint: "新一代 910C 国产旗舰超节点，单机 1024GB HBM3 显存直跑 671B 满血模型与万亿预训练",
    baseMonthly8Card: 115000,
    networkDelta: { ib: 5000, roce: 2500, eth: 0 }
  },
  {
    key: "atlas_800i_a2_64g",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800I A2 64G 推理",
    oemModels: "华为 Atlas 800I A2 (64G) / 宝德 PR4908P / 湘江鲲鹏",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "FP16 280 TFLOPS / INT8 560 TOPS",
    interconnectBw: "PCIe 5.0 / 机内直连",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "华为 CANN + MindIE 推理引擎",
    alternatives: ["atlas_800i_a2_32g", "atlas_800t_a2_910b3", "kunlunxin_p800_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 鲲鹏 920 (128核)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×100G/200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.6,
    sceneHint: "国产大模型推理主力（单机 512GB 显存），配合 MindIE 可单台部署 671B 量化推理",
    baseMonthly8Card: 56000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "atlas_800i_a2_32g",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800I A2 32G 推理",
    oemModels: "华为 Atlas 800I A2 (32G) / 华鲲振宇 / 广电五舟",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 32,
    vramType: "HBM2e",
    memBandwidth: "1.2 TB/s",
    peakCompute: "FP16 256 TFLOPS / INT8 512 TOPS",
    interconnectBw: "PCIe 5.0 / 机内直连",
    coolingType: "风冷",
    rackDensity: "需 5kW~7kW 标准风冷机柜",
    softwareStack: "华为 CANN + MindIE 推理引擎",
    alternatives: ["atlas_800i_a2_64g", "atlas_800_9000", "metax_c500"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 鲲鹏 920 (128核)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.2,
    sceneHint: "单机 256GB 显存面向 32B/70B 量化信创推理，支持灵活切卡与高并发服务",
    baseMonthly8Card: 36000,
    networkDelta: { ib: 2400, roce: 1200, eth: 0 }
  },
  {
    key: "atlas_800_9000",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas 训练（910）",
    model: "Atlas 800 训练服务器 9000 / 910A 32G",
    oemModels: "华为 Atlas 800 (9000) / 太行 2280",
    interconnect: "HCCS",
    strictEightCard: true,
    vramGb: 32,
    vramType: "HBM2",
    memBandwidth: "1.2 TB/s",
    peakCompute: "FP16 256 TFLOPS / INT8 512 TOPS",
    interconnectBw: "HCCS 256 GB/s",
    coolingType: "风冷",
    rackDensity: "需 7kW~9kW 标准风冷机柜",
    softwareStack: "华为 CANN + MindSpore",
    alternatives: ["atlas_800i_a2_32g", "atlas_800t_a2_910b3", "hygon_k100_ai"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "四路 鲲鹏 920 (192核)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "8×100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 4+2 2500W 冗余电源",
    powerKw: 5.2,
    sceneHint: "一代经典信创训练整机（910A 32G），存量智算中心常用机型，适合中小模型训练与推理",
    baseMonthly8Card: 24000,
    networkDelta: { ib: 2200, roce: 1100, eth: 0 }
  },

  // ==================== 3. AMD / Intel（共 3 款） ====================
  {
    key: "amd_mi325x_256g",
    category: "GPU",
    brand: "AMD",
    productLine: "Instinct",
    model: "AMD MI325X 256G",
    oemModels: "超微 AS-8125GS / 技嘉 G893-ZX1 / 戴尔 PowerEdge XE9680",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 256,
    vramType: "HBM3e",
    memBandwidth: "6.0 TB/s",
    peakCompute: "FP8 2610 TFLOPS / FP16 1307 TFLOPS",
    interconnectBw: "Infinity Fabric 896 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥12kW 高密风冷机柜",
    softwareStack: "ROCm 6.3+ 兼容 PyTorch / vLLM",
    alternatives: ["amd_mi300x_192g", "h200_sxm_141g", "b200_180g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 9654 (192核384线程)",
    ramGb: 2048,
    sysDisk: "2×1.92TB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G RoCE/IB + 双口25G管理网",
    chassisSpec: "8U OAM 整机 · 4+4 3000W 冗余电源",
    powerKw: 10.5,
    sceneHint: "单机 2048GB 超大 HBM3e 显存，单台轻松直跑满血 671B FP8/BF16 与超长上下文推理",
    baseMonthly8Card: 68000,
    networkDelta: { ib: 5500, roce: 2800, eth: 0 }
  },
  {
    key: "amd_mi300x_192g",
    category: "GPU",
    brand: "AMD",
    productLine: "Instinct",
    model: "AMD MI300X 192G",
    oemModels: "超微 AS-8125GS / 戴尔 PowerEdge XE9680 / 联想 SR685a",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 192,
    vramType: "HBM3",
    memBandwidth: "5.3 TB/s",
    peakCompute: "FP8 2610 TFLOPS / FP16 1307 TFLOPS",
    interconnectBw: "Infinity Fabric 896 GB/s",
    coolingType: "风冷",
    rackDensity: "需 ≥12kW 高密风冷机柜",
    softwareStack: "ROCm 6.2+ 兼容 PyTorch / vLLM",
    alternatives: ["amd_mi325x_256g", "h200_sxm_141g", "h100_sxm_80g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 AMD EPYC 9654 (192核384线程)",
    ramGb: 2048,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 30.72,
    nicSpec: "8×400G RoCE/IB + 双口25G管理网",
    chassisSpec: "8U OAM 整机 · 4+4 3000W 冗余电源",
    powerKw: 9.8,
    sceneHint: "单机 1536GB HBM3 显存，大显存推理与 MoE 模型高性价比替代方案",
    baseMonthly8Card: 54000,
    networkDelta: { ib: 5000, roce: 2500, eth: 0 }
  },
  {
    key: "intel_gaudi3_128g",
    category: "GPU",
    brand: "Intel",
    productLine: "Gaudi",
    model: "Intel Gaudi 3 128G",
    oemModels: "超微 SYS-821GE-TNHR / 浪潮 NF5688G7 / 戴尔 XE9680",
    interconnect: "SXM",
    strictEightCard: true,
    vramGb: 128,
    vramType: "HBM2e",
    memBandwidth: "3.7 TB/s",
    peakCompute: "FP8 1835 TFLOPS / BF16 1835 TFLOPS",
    interconnectBw: "集成 24×200G RoCE v2 (4.8 Tbps)",
    coolingType: "风冷",
    rackDensity: "需 ≥10kW 高密风冷机柜",
    softwareStack: "Intel SynapseAI + PyTorch 原生适配",
    alternatives: ["amd_mi300x_192g", "h20_141g", "a800_80g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8568Y+ (96核192线程)",
    ramGb: 1536,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "板载 24×200G RoCE v2 无需额外 IB 网卡",
    chassisSpec: "8U OAM 整机 · 4+4 3000W 冗余电源",
    powerKw: 8.6,
    sceneHint: "单机 1024GB 显存自带 RoCE 直连，适合标准以太网/RoCE 集群大模型训练与推理",
    baseMonthly8Card: 38000,
    networkDelta: { ib: 3000, roce: 1500, eth: 0 }
  },

  // ==================== 4. 其他国产主力（共 9 款） ====================
  {
    key: "cambricon_mlu590",
    category: "NPU",
    brand: "寒武纪",
    productLine: "思元",
    model: "寒武纪思元 590",
    oemModels: "中科曙光 / 浪潮 NF5468M6 / 联想问天 WA5480 G3",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "FP16 314 TFLOPS / INT8 628 TOPS",
    interconnectBw: "MLU-Link / PCIe 5.0 x16",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "Cambricon NeuWare + PyTorch 兼容",
    alternatives: ["atlas_800t_a2_910b3", "metax_c550", "hygon_bw1000_64g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ / 海光 7380 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 5.2,
    sceneHint: "国产大模型训练与推理兼容主力，PyTorch 生态适配成熟，单机 512GB 显存",
    baseMonthly8Card: 39000,
    networkDelta: { ib: 3000, roce: 1500, eth: 0 }
  },
  {
    key: "metax_c500",
    category: "NPU",
    brand: "沐曦",
    productLine: "曦云",
    model: "沐曦 C500",
    oemModels: "新华三 R5300 G6 / 超聚变 2288H V7 / 联想问天",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.8 TB/s",
    peakCompute: "FP16 240 TFLOPS / INT8 480 TOPS",
    interconnectBw: "MetaXLink / PCIe 5.0 x16",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "MXMACA 高度兼容 CUDA 生态",
    alternatives: ["metax_c550", "hygon_bw1000_64g", "iluvatar_tiangai150"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "高兼容类 CUDA 生态国产卡，单机 512GB 显存，适合政务及企业私有化推理部署",
    baseMonthly8Card: 32000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "metax_c550",
    category: "NPU",
    brand: "沐曦",
    productLine: "曦云",
    model: "沐曦曦云 C550",
    oemModels: "浪潮 NF5468G7 / 新华三 R5500 G6 / 宝德自强",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP16 320 TFLOPS / FP8 640 TFLOPS",
    interconnectBw: "MetaXLink 高速互联 / PCIe 5.0",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "MXMACA 高度兼容 CUDA 生态",
    alternatives: ["metax_c500", "cambricon_mlu590", "kunlunxin_p800_96g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8468 / 海光 7380 (96核192线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2700W 冗余电源",
    powerKw: 5.2,
    sceneHint: "曦云训推一体升级款，支持 FP8 与高速 MetaXLink 互联，兼顾微调与高并发推理",
    baseMonthly8Card: 38000,
    networkDelta: { ib: 3000, roce: 1500, eth: 0 }
  },
  {
    key: "kunlunxin_p800_96g",
    category: "NPU",
    brand: "昆仑芯",
    productLine: "昆仑",
    model: "昆仑芯 P800 96G",
    oemModels: "浪潮 NF5468G7 / 联想问天 / 中兴 R5300 G5",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 96,
    vramType: "HBM2e",
    memBandwidth: "2.0 TB/s",
    peakCompute: "FP16 300 TFLOPS / FP8 600 TFLOPS",
    interconnectBw: "XPU-Link / PCIe 5.0 x16",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "飞桨 PaddlePaddle + PyTorch CUDA 兼容",
    alternatives: ["h20_96g", "atlas_800i_a2_64g", "metax_c550"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.9,
    sceneHint: "单卡 96GB 大显存国产卡，单机 768GB 显存可跑 671B INT4 量化推理与 70B 服务",
    baseMonthly8Card: 36000,
    networkDelta: { ib: 2800, roce: 1400, eth: 0 }
  },
  {
    key: "hygon_bw1000_64g",
    category: "NPU",
    brand: "海光",
    productLine: "深算",
    model: "海光 BW1000 64G DCU",
    oemModels: "中科曙光 Nebula / 联想问天 / 浪潮信创整机",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "FP16 260 TFLOPS / INT8 520 TOPS",
    interconnectBw: "HSL 高速互联 / PCIe 5.0",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "海光 DTK 兼容 CUDA / ROCm 生态",
    alternatives: ["hygon_k100_ai", "metax_c500", "cambricon_mlu590"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 海光 7380 (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "全国产海光 CPU+DCU 组合，DTK 无缝迁移 CUDA 算子，单机 512GB 显存",
    baseMonthly8Card: 31000,
    networkDelta: { ib: 2600, roce: 1300, eth: 0 }
  },
  {
    key: "hygon_k100_ai",
    category: "NPU",
    brand: "海光",
    productLine: "深算",
    model: "海光 K100-AI 64G",
    oemModels: "中科曙光 / 紫光恒越 / 航天信息",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.2 TB/s",
    peakCompute: "FP16 196 TFLOPS / INT8 392 TOPS",
    interconnectBw: "PCIe 4.0 x16 64 GB/s",
    coolingType: "风冷",
    rackDensity: "需 5kW~7kW 标准风冷机柜",
    softwareStack: "海光 DTK 兼容 CUDA / ROCm 生态",
    alternatives: ["hygon_bw1000_64g", "iluvatar_tiangai150", "atlas_800i_a2_64g"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 海光 7360 (48核96线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.5,
    sceneHint: "成熟稳定的国产信创 DCU，单机 512GB 显存适合政企私有化大模型推理与科研计算",
    baseMonthly8Card: 26000,
    networkDelta: { ib: 2200, roce: 1100, eth: 0 }
  },
  {
    key: "moore_s4000_48g",
    category: "NPU",
    brand: "摩尔线程",
    productLine: "MTT",
    model: "摩尔线程 MTT S4000 48G",
    oemModels: "摩尔线程 KUAE 夸娥智算一体机 / 东华软件",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 48,
    vramType: "GDDR6",
    memBandwidth: "768 GB/s",
    peakCompute: "FP16 200 TFLOPS / FP8 400 TFLOPS",
    interconnectBw: "MTLink 240 GB/s / PCIe 5.0",
    coolingType: "风冷",
    rackDensity: "需 5kW~7kW 标准风冷机柜",
    softwareStack: "MUSA 生态兼容 CUDA / PyTorch",
    alternatives: ["l20_48g", "iluvatar_tiangai150", "biren_br104"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.4,
    sceneHint: "全功能国产 GPU（兼顾图形渲染与 AI 计算），单机 384GB 显存适配多模态与 70B 推理",
    baseMonthly8Card: 22000,
    networkDelta: { ib: 2000, roce: 1000, eth: 0 }
  },
  {
    key: "iluvatar_tiangai150",
    category: "NPU",
    brand: "天数智芯",
    productLine: "天垓",
    model: "天数智芯天垓 150",
    oemModels: "浪潮信创 / 宝德自强 / 新华三 R5300",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.2 TB/s",
    peakCompute: "FP16 180 TFLOPS / INT8 360 TOPS",
    interconnectBw: "IxLink / PCIe 4.0 x16",
    coolingType: "风冷",
    rackDensity: "需 5kW~7kW 标准风冷机柜",
    softwareStack: "IXUCA 兼容 CUDA 生态",
    alternatives: ["hygon_k100_ai", "metax_c500", "biren_br104"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8358 / 海光 7360 (64核128线程)",
    ramGb: 512,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 7.68,
    nicSpec: "双口100G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2200W 冗余电源",
    powerKw: 4.4,
    sceneHint: "通用 GPGPU 架构，单机 512GB 显存，高性价比国产训推一体信创方案",
    baseMonthly8Card: 24000,
    networkDelta: { ib: 2000, roce: 1000, eth: 0 }
  },
  {
    key: "biren_br104",
    category: "NPU",
    brand: "壁仞",
    productLine: "壁砺",
    model: "壁仞 BR104 64G",
    oemModels: "浪潮 / 中兴 R5300 / 软通动力智算一体机",
    interconnect: "PCIe",
    strictEightCard: false,
    vramGb: 64,
    vramType: "HBM2e",
    memBandwidth: "1.6 TB/s",
    peakCompute: "BF16 256 TFLOPS / INT8 512 TOPS",
    interconnectBw: "BLink / PCIe 5.0 x16",
    coolingType: "风冷",
    rackDensity: "需 6kW~8kW 标准风冷机柜",
    softwareStack: "BIRENSUPA 兼容 PyTorch / 异构混合训练",
    alternatives: ["metax_c500", "hygon_bw1000_64g", "iluvatar_tiangai150"],
    priceSourceLabel: DEFAULT_PRICE_SOURCE_LABEL,
    defaultCards: 8,
    cpuSpec: "双路 Intel Xeon 8462Y+ (64核128线程)",
    ramGb: 1024,
    sysDisk: "2×960GB NVMe RAID1",
    dataNvmeTb: 15.36,
    nicSpec: "4×100G/200G RoCE + 双口25G管理网",
    chassisSpec: "4U 机架式 · 2+2 2400W 冗余电源",
    powerKw: 4.8,
    sceneHint: "支持异构混训与大模型推理，单机 512GB 显存面向运营商及政企智算中心",
    baseMonthly8Card: 27000,
    networkDelta: { ib: 2400, roce: 1200, eth: 0 }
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
    description: "Atlas 800T A2 / 910B2 64G × 2 台（16 卡 · 1024GB 显存 · RoCE 组网）",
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
  if (!serverBrand) return { delta: 0, note: "未指定整机品牌（按市场基准计价）" };
  if (serverBrand === OEM_NVIDIA_BRAND || serverBrand.includes("DGX") || serverBrand.includes("HGX")) {
    return {
      delta: round2(baseAmount * 0.12),
      note: `NVIDIA 原厂整机（${serverBrand}）溢价 +12%`
    };
  }
  if (FIRST_TIER_SERVER_BRANDS.has(serverBrand)) {
    return {
      delta: 0,
      note: `一线整机品牌（${serverBrand}）基准价（0%）`
    };
  }
  if (BAREBONE_SERVER_BRANDS.has(serverBrand)) {
    return {
      delta: -round2(baseAmount * 0.04),
      note: `准系统/白牌整机（${serverBrand}）优惠 -4%`
    };
  }
  return { delta: 0, note: `整机品牌（${serverBrand}）按基准价测算` };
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
  const requestedCards = [1, 2, 4, 8, 72].includes(rawCards) ? rawCards : defaultCards;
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

  if (benchmark.strictEightCard && requestedCards < defaultCards && !allowSliceMode) {
    effectiveCardsPerMachine = defaultCards;
    guardrailNotices.push(
      `「${benchmark.model}」为 ${benchmark.interconnect} 整机架构，默认按单机 ${defaultCards} 卡整租交付，已自动校准为 ${defaultCards} 卡（如需切分请开启切分模式）`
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

  const baseMonthlyBenchmark = Number(benchmark.baseMonthly8Card) || 0;
  const cardRatio = effectiveCardsPerMachine / defaultCards;
  const cardScaledBase = round2(baseMonthlyBenchmark * cardRatio);
  const cardScaleDelta = round2(cardScaledBase - baseMonthlyBenchmark);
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

  const preDiscountUnit = round2(cardScaledBase + brandInfo.delta + networkDeltaApplied + ramDeltaCost + nvmeDeltaCost);
  const vat6AllInUnit = round2(preDiscountUnit * termDiscountRate);
  const termDiscountAmount = round2(vat6AllInUnit - preDiscountUnit);
  const taxedAllIn = applyTaxFromVat6(vat6AllInUnit, taxMode);
  const taxDeltaAmount = round2(taxedAllIn - vat6AllInUnit);

  let unitMonthly = 0;
  let bareMetalPowerDeduct = 0;
  let hostingLabel = "机房全包（含电含柜含基础带宽）";
  let powerNote = `全包口径已含标准电力及基础带宽（参考电耗按 0.75 负载率 × 720h × ${powerRatePerKwh} 元/度估算）`;

  if (hostingMode === "bare_metal") {
    const taxedWestPower = applyTaxFromVat6(westBasePowerCostVat6, taxMode);
    unitMonthly = round2(Math.max(1000, taxedAllIn - taxedWestPower));
    bareMetalPowerDeduct = round2(unitMonthly - taxedAllIn);
    hostingLabel = "裸机托管（不含电费，另行预估电费）";
    powerNote = `裸机口径已按同税率从全包价中剥离机房基准电费；另行预估电费按 0.75 负载率 × 720h × ${powerRatePerKwh} 元/度测算`;
  } else {
    unitMonthly = taxedAllIn;
  }

  const taxLabel =
    taxMode === "untaxed"
      ? "未税净价"
      : taxMode === "vat13"
        ? "含 13% 增值税专票"
        : "含 6% 算力服务专票";

  const networkLabel =
    networkMode === "ib" ? "IB 高速组网" : networkMode === "roce" ? "RoCE 高速组网" : "标准以太网";

  const priceBreakdown = [
    {
      label: "基准月租",
      amount: baseMonthlyBenchmark,
      note: `${benchmark.model} · ${defaultCards}卡整机参考（${benchmark.priceSourceLabel || DEFAULT_PRICE_SOURCE_LABEL}）`
    },
    {
      label: "卡数折算",
      amount: cardScaleDelta,
      note: effectiveCardsPerMachine === defaultCards
        ? `按整机 ${defaultCards} 卡标准配置计价`
        : `按 ${effectiveCardsPerMachine} 卡 / ${defaultCards} 卡比例折算`
    },
    {
      label: "品牌差价",
      amount: brandInfo.delta,
      note: brandInfo.note
    },
    {
      label: "跨机网络",
      amount: networkDeltaApplied,
      note: machineCount === 1 && (networkMode === "ib" || networkMode === "roce")
        ? "单机直连免收跨机交换机费用"
        : `${networkLabel}（${networkMode.toUpperCase()}）`
    },
    {
      label: "扩容",
      amount: round2(ramDeltaCost + nvmeDeltaCost),
      note: ramDeltaGb || extraNvmeTb
        ? `内存 +${ramDeltaGb}GB（¥${ramDeltaCost}）+ NVMe +${extraNvmeTb}TB（¥${nvmeDeltaCost}）`
        : "未选额外内存或 NVMe 扩容"
    },
    {
      label: "长租折扣",
      amount: termDiscountAmount,
      note: termDiscountRate < 1 ? `${rentMonths} 个月长租系数 ${termDiscountRate}` : "单月租期或未启用长租折扣"
    },
    {
      label: "税票折算",
      amount: taxDeltaAmount,
      note: taxLabel
    },
    {
      label: "裸机电费剥离",
      amount: bareMetalPowerDeduct,
      note: hostingMode === "bare_metal" ? "已按同税率剥离西部基准电费" : "机房全包口径，未剥离电费"
    }
  ];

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

  const specItems = [
    { label: "算力加速卡", value: `${effectiveCardsPerMachine} × ${benchmark.model}（单机 ${benchmark.vramGb * effectiveCardsPerMachine}GB ${benchmark.vramType || "显存"}）` },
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
    priceBreakdown,
    llmCapabilities,
    guardrailNotices,
    specItems,
    benchmark,
    isCustomBenchmark: Boolean(benchmark.isCustomBenchmark)
  };
}

function normalizeModelToken(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\s\-_/（）()]+/g, "");
}

function matchBenchmarkForResource(resource, benchmarks) {
  if (!resource || typeof resource !== "object") return null;
  if (resource.modelKey) {
    const byKey = benchmarks.find((b) => b.key === resource.modelKey);
    if (byKey) return byKey;
  }
  const candidates = [resource.model, resource.customModel, resource.modelText]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  for (const raw of candidates) {
    const exact = benchmarks.find((b) => b.model === raw || b.key === raw);
    if (exact) return exact;
  }
  for (const raw of candidates) {
    const token = normalizeModelToken(raw);
    if (!token) continue;
    // 兼容字典中的昇腾全称与老型号别名
    if (token.includes("800ta2") || (token.includes("910b") && !token.includes("800ia2"))) {
      return benchmarks.find((b) => b.key === "atlas_800t_a2") || null;
    }
    if (token.includes("800ia2") && token.includes("32g")) {
      return benchmarks.find((b) => b.key === "atlas_800i_a2_32g") || null;
    }
    if (token.includes("800ia2")) {
      return benchmarks.find((b) => b.key === "atlas_800i_a2_64g") || null;
    }
    if (token.includes("b200")) {
      return benchmarks.find((b) => b.key === "b200_180g") || null;
    }
    const fuzzy = benchmarks.find((b) => {
      const bt = normalizeModelToken(b.model);
      return bt === token || bt.includes(token) || token.includes(bt);
    });
    if (fuzzy) return fuzzy;
  }
  return null;
}

function resolveQuoteFromUnit(unitStr) {
  const u = String(unitStr || "").trim();
  if (!u || u === "machine_month" || (u.includes("台") && u.includes("月"))) return "machine_month";
  if (u === "card_month" || (u.includes("卡") && u.includes("月"))) return "card_month";
  if (u === "card_hour" || (u.includes("卡") && u.includes("时"))) return "card_hour";
  return "";
}

/**
 * 扫描自有货源表有效报价，折算为 8 卡台/月行情基线
 * 返回按 modelKey 索引的 { modelKey, model, count, minMonthly8Card, avgMonthly8Card }
 */
export function computeInternalInventoryBenchmarks(resources = [], benchmarks = DEFAULT_SPEC_BENCHMARKS) {
  if (!Array.isArray(resources) || !Array.isArray(benchmarks)) return {};
  const buckets = new Map();

  for (const res of resources) {
    if (!res || typeof res !== "object") continue;
    if (res.listingStatus === "下架" || res.listingStatus === "已下架" || res.listingStatus === "停用") continue;

    const benchmark = matchBenchmarkForResource(res, benchmarks);
    if (!benchmark) continue;

    const quotes = Array.isArray(res.quotes) ? res.quotes : [];
    const activeQuote = [...quotes]
      .reverse()
      .find(
        (q) =>
          q &&
          !q.supersededAt &&
          q.status !== "已被新版本取代" &&
          q.status !== "已过期" &&
          Number(q.amount) > 0
      );

    const amount = activeQuote ? Number(activeQuote.amount) : Number(res.unitPrice);
    const unit = activeQuote ? activeQuote.unit : res.quoteUnit || "元 / 台 / 月";
    const fromUnit = resolveQuoteFromUnit(unit);
    if (!Number.isFinite(amount) || amount <= 0 || !fromUnit) continue;

    const cards = Math.max(1, Number(res.cardsPerMachine) || Number(benchmark.defaultCards) || 8);
    const converted = convertComputeUnitPrices({
      value: amount,
      fromUnit,
      cardsPerMachine: cards
    });
    if (!converted.machineMonth) continue;

    const monthly8Card = round2((converted.machineMonth / cards) * 8);
    if (!buckets.has(benchmark.key)) {
      buckets.set(benchmark.key, {
        modelKey: benchmark.key,
        model: benchmark.model,
        prices: []
      });
    }
    buckets.get(benchmark.key).prices.push(monthly8Card);
  }

  const out = {};
  for (const [key, entry] of buckets.entries()) {
    const sum = entry.prices.reduce((acc, v) => acc + v, 0);
    out[key] = {
      modelKey: key,
      model: entry.model,
      count: entry.prices.length,
      minMonthly8Card: Math.min(...entry.prices),
      avgMonthly8Card: round2(sum / entry.prices.length)
    };
  }
  return out;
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
