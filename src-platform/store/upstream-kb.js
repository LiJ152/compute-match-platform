// 算力租赁上游实战知识库引擎（版本化数据 + 纯函数校验，0 外部依赖，0 违禁词）
// 数据基线：2026-12-03（仅内部决策与核验参考，行情数据严禁对外展示）

export const UPSTREAM_KB_META = {
  version: "1.0.0",
  queriedAt: "2026-12-03",
  scope: "8卡整机/台/月（含13%专票+电+IB+基础运维）",
  disclaimer: "参考行情仅限内部核验与议价使用；防坑条款模板仅供参考，对外签约前须经法务/律师审核。"
};

// ==================== 1. 硬件配置自洽排雷规则库（16 条实战拆穿规则） ====================
export const UPSTREAM_SPEC_RULES = [
  {
    id: "h200_80g",
    level: "red",
    test: (t) => /\bH200\b/i.test(t) && /\b80\s*G(?:B)?\b/i.test(t) && !/141\s*G/i.test(t),
    message: "配置矛盾：H200 标配为 141GB HBM3e 显存，写 80G 实为 H100 或三手抄错单（查 nvidia-smi 显存栏）"
  },
  {
    id: "h100_141g",
    level: "red",
    test: (t) => /\b(?:H100|H800|A100|A800)\b/i.test(t) && /\b141\s*G(?:B)?\b/i.test(t) && !/\b(?:H200|H20)\b/i.test(t),
    message: "配置矛盾：H100/H800/A100/A800 标配为 80G 显存，非 141G"
  },
  {
    id: "hopper_sxm_ver",
    level: "red",
    test: (t) => (/\b(?:H100|H200|H800)\b/i.test(t) && /\bSXM[24]\b/i.test(t)),
    message: "配置矛盾：H100/H200/H800 应为 SXM5（SXM4 是 A100），版本号写错疑似外行抄表"
  },
  {
    id: "h800_900gb",
    level: "red",
    test: (t) => /\bH800\b/i.test(t) && /900\s*GB\/s/i.test(t),
    message: "配置矛盾：H800 的 NVLink 带宽已限为 400 GB/s，宣称 900 GB/s 属虚假宣传"
  },
  {
    id: "h20_1600t",
    level: "yellow",
    test: (t) => /\bH20\b/i.test(t) && /(?:1600\s*T|对标\s*H100)/i.test(t),
    message: "配置存疑：H20 FP16 稠密约 148 TFLOPS，写 1600T 属稀疏/INT8 混写，仅适合推理不适合重训练"
  },
  {
    id: "h100_nvl_as_sxm",
    level: "yellow",
    test: (t) => /\bH100\b/i.test(t) && /\b94\s*G(?:B)?\b/i.test(t) && /\b(?:SXM|HGX)\b/i.test(t),
    message: "配置矛盾：94G 是 H100 NVL（PCIe 400W），并非 SXM 80G 700W 版本，训练性能与价差显著"
  },
  {
    id: "b200_288g",
    level: "red",
    test: (t) => /\bB200\b/i.test(t) && /\b288\s*G(?:B)?\b/i.test(t) && !/\bB300\b/i.test(t),
    message: "配置矛盾：B200 单卡显存为 192GB HBM3e，288GB 是 B300"
  },
  {
    id: "gb200_as_8gpu",
    level: "red",
    test: (t) => /\bGB200\b/i.test(t) && /(?:8\s*卡|八卡)\s*(?:整机|HGX)/i.test(t),
    message: "配置矛盾：GB200 是 Grace+2×B200 超节点模组，不是常规 8 卡 HGX 整机"
  },
  {
    id: "cpu8558_ddr5600_32",
    level: "red",
    test: (t) => /\b8558\b/.test(t) && /5600/.test(t) && /(?:32\s*[×xX*条根]|[×xX*]\s*32\b)/.test(t),
    message: "配置矛盾：8558 最高 DDR5-5200（1DPC），32 条满插（2DPC）实际降频至 4800，写 5600 自相矛盾"
  },
  {
    id: "hgx_single_cpu_low_mem",
    level: "yellow",
    test: (t) => /\b(?:H100|H200|H800)\b/i.test(t) && /(?:单\s*CPU|1\s*[×xX*颗]\s*CPU|512\s*G(?:B)?\s*内存)/i.test(t),
    message: "配置阉割预警：标准 8 卡 HGX 应配双 CPU 与 ≥1.5TB 内存，单 CPU/512G 内存训练吞吐严重受损"
  },
  {
    id: "sxm_single_dismantle",
    level: "red",
    test: (t) => /(?:拆机|单卡散卖|散出).{0,8}SXM|SXM.{0,8}(?:拆机|单卡)/i.test(t),
    message: "高危假货预警：H100/H200 SXM 模组无法脱离 HGX 基板单卡拆用，拆机 SXM 必假"
  },
  {
    id: "rtx4050_nvlink",
    level: "red",
    test: (t) => /(?:4090|5090)/i.test(t) && /(?:NVLink|400G\s*IB|IB\s*400G)/i.test(t) && !/(?:H200|H100|H800|A100|A800|B200)/i.test(t),
    message: "配置矛盾：RTX 4090/5090 消费级卡已取消原厂 NVLink，且通常不配 400G IB 互联"
  },
  {
    id: "rtx4090_48g_official",
    level: "yellow",
    test: (t) => /4090/i.test(t) && /48\s*G(?:B)?/i.test(t) && /(?:原厂|官方|全新原装)/.test(t),
    message: "魔改卡预警：4090 原厂仅 24G，48G 均为第三方改显存无原厂保修，需压测 24h 且仅宜推理"
  },
  {
    id: "ascend_910b_24g",
    level: "red",
    test: (t) => /910B/i.test(t) && /\b24\s*G(?:B)?\b/i.test(t) && !/(?:32\s*G|64\s*G)/i.test(t),
    message: "型号冒充预警：24G 显存为昇腾 310P（Atlas 800I A2 推理卡），并非 910B 训练卡"
  },
  {
    id: "ascend_910b_640t_fp16",
    level: "yellow",
    test: (t) => /910B/i.test(t) && /640\s*T/i.test(t) && /FP16/i.test(t),
    message: "口径混写预警：910B 的 FP16 算力约 320–376T，640T 是 INT8 算力，需查 npu-smi 核对 B1/B2/B3/B4"
  },
  {
    id: "ascend_910c_8gpu",
    level: "yellow",
    test: (t) => /910C/i.test(t) && /(?:8\s*卡|八卡)\s*整机/.test(t),
    message: "稀缺型号预警：910C 多随超节点部署极少单卖 8 卡整机，须索要 npu-smi 芯片名核实防 910B 冒充"
  }
];

export function runUpstreamSpecAudit(text = "") {
  const raw = String(text || "");
  if (!raw.trim()) return { redFlags: [], yellowFlags: [], allFlags: [] };
  const redFlags = [];
  const yellowFlags = [];
  for (const rule of UPSTREAM_SPEC_RULES) {
    if (rule.test(raw)) {
      if (rule.level === "red") redFlags.push(rule.message);
      else yellowFlags.push(rule.message);
    }
  }
  return {
    redFlags,
    yellowFlags,
    allFlags: [...redFlags, ...yellowFlags]
  };
}

// ==================== 2. 工商规模与宣称卡数偏差校验（>10 倍亮红灯） ====================
export function checkCorpScaleMismatch({ insuredCount = null, claimedCards = null, claimedMachines = null } = {}) {
  const staff = Number(insuredCount);
  const cards = Number(claimedCards) || (Number(claimedMachines) > 0 ? Number(claimedMachines) * 8 : 0);
  if (!Number.isFinite(staff) || staff <= 0 || !Number.isFinite(cards) || cards <= 0) {
    return { mismatched: false, ratio: null, warning: "" };
  }
  // 行业经验：正常算力机房运维+商务人均支撑约 50~64 卡以内；超过 500 卡/人（即较合理规模偏差 >10 倍）直接亮红灯
  const cardsPerPerson = Math.round(cards / staff);
  if (cardsPerPerson >= 500 || (staff <= 20 && cards >= 4000)) {
    return {
      mismatched: true,
      ratio: cardsPerPerson,
      warning: `工商规模偏差 >10 倍（红灯）：参保仅 ${staff} 人却宣称 ${cards.toLocaleString("zh-CN")} 卡（人均 ${cardsPerPerson} 卡），高度疑似空壳或远期转售`
    };
  }
  return { mismatched: false, ratio: cardsPerPerson, warning: "" };
}

// ==================== 3. 2026 下半年主流八卡整机内部行情锚点 & 全包月价折算器 ====================
const WEST_REGION_RE = /(新疆|乌鲁木齐|昌吉|克拉玛依|哈密|甘肃|庆阳|宁夏|中卫|内蒙古|呼和浩特|和林格尔|乌兰察布|贵州|贵安|贵阳|青海|西宁|四川|雅安|成都|重庆)/;

export const UPSTREAM_ALLIN_BENCHMARKS = {
  H200: {
    label: "H200 141G HGX（8卡）",
    westRange: [75000, 85000],
    eastRange: [74000, 85000],
    westPower: 2500,
    eastPower: 5500,
    ibMonthly: 4500,
    opsMonthly: 1000,
    highWarnAbove: 85000,
    lowWarnBelow: 62000,
    westListingRef: 80000,
    sourceNote: "新拓/哈密挂牌 & 中科院深圳先进院成交 7.41万（2026-12-03）"
  },
  H100: {
    label: "H100 80G HGX（8卡）",
    westRange: [78000, 84000],
    eastRange: [74000, 82000],
    westPower: 2500,
    eastPower: 5500,
    ibMonthly: 4500,
    opsMonthly: 1000,
    highWarnAbove: 90000,
    lowWarnBelow: 55000,
    westListingRef: 81000,
    sourceNote: "SMM 西部指数均价 8.1万（2026-12-03）"
  },
  H800: {
    label: "H800 80G（8卡）",
    westRange: [65000, 75000],
    eastRange: [68000, 76000],
    westPower: 2500,
    eastPower: 5500,
    ibMonthly: 4500,
    opsMonthly: 1000,
    highWarnAbove: 80000,
    lowWarnBelow: 52000,
    westListingRef: 70000,
    sourceNote: "SMM 12-01 成交 7.0万 / 华中年签 7.6万（2026-12-03）"
  },
  H20: {
    label: "H20 96G/141G（8卡）",
    westRange: [36000, 46000],
    eastRange: [39000, 45500],
    westPower: 1600,
    eastPower: 3450,
    ibMonthly: 3500,
    opsMonthly: 800,
    highWarnAbove: 50000,
    lowWarnBelow: 28000,
    westListingRef: 40000,
    sourceNote: "SMM 成交 3.9万 / 141G 成渝 4.55万（2026-12-03）"
  },
  B200: {
    label: "B200 192G（8卡）",
    westRange: [90000, 110000],
    eastRange: [95000, 120000],
    westPower: 4200,
    eastPower: 8200,
    ibMonthly: 5500,
    opsMonthly: 1500,
    highWarnAbove: 130000,
    lowWarnBelow: 78000,
    westListingRef: 95000,
    sourceNote: "西部挂牌约 9.5万起（口径待核，2026-12-03）"
  },
  "4090": {
    label: "RTX 4090 24G（8卡）",
    westRange: [8000, 12000],
    eastRange: [12000, 18000],
    westPower: 1400,
    eastPower: 3000,
    ibMonthly: 0,
    opsMonthly: 600,
    highWarnAbove: 20000,
    lowWarnBelow: 6000,
    westListingRef: 11500,
    sourceNote: "四川挂牌 0.79–1.15万 / 东部估 1.2–1.8万（2026-12-03）"
  },
  "5090": {
    label: "RTX 5090D（8卡）",
    westRange: [15000, 25000],
    eastRange: [20000, 30000],
    westPower: 1800,
    eastPower: 3800,
    ibMonthly: 0,
    opsMonthly: 800,
    highWarnAbove: 33000,
    lowWarnBelow: 12000,
    westListingRef: 21000,
    sourceNote: "8×5090 挂牌参考约 2.1万（2026-12-03）"
  },
  "910B": {
    label: "昇腾 910B 64G（8卡）",
    westRange: [14000, 18000],
    eastRange: [19000, 22000],
    westPower: 1500,
    eastPower: 3150,
    ibMonthly: 3000,
    opsMonthly: 800,
    highWarnAbove: 22000,
    lowWarnBelow: 10000,
    westListingRef: 16500,
    sourceNote: "SMM 西部 1.375万 / 京津冀 1.95万（2026-12-03）"
  },
  A800: {
    label: "A800 80G（8卡）",
    westRange: [32000, 35000],
    eastRange: [32000, 35000],
    westPower: 2200,
    eastPower: 4800,
    ibMonthly: 3500,
    opsMonthly: 800,
    highWarnAbove: 40000,
    lowWarnBelow: 24000,
    westListingRef: 33000,
    sourceNote: "SMM 成交约 3.3万（2026-12-03）"
  },
  A100: {
    label: "A100 80G（8卡）",
    westRange: [32500, 37000],
    eastRange: [29000, 36000],
    westPower: 2200,
    eastPower: 4800,
    ibMonthly: 3500,
    opsMonthly: 800,
    highWarnAbove: 42000,
    lowWarnBelow: 24000,
    westListingRef: 35000,
    sourceNote: "SMM 西部 3.25–3.7万（2026-12-03）"
  }
};

function resolveBenchmarkKey(modelText = "") {
  const s = String(modelText || "").toUpperCase();
  if (/B200/.test(s)) return "B200";
  if (/H200/.test(s)) return "H200";
  if (/H100/.test(s)) return "H100";
  if (/H800/.test(s)) return "H800";
  if (/\bH20\b/.test(s)) return "H20";
  if (/A800/.test(s)) return "A800";
  if (/A100/.test(s)) return "A100";
  if (/5090/.test(s)) return "5090";
  if (/4090/.test(s)) return "4090";
  if (/910B|昇腾|ATLAS/.test(s)) return "910B";
  return "";
}

/**
 * 跨计费单位归一化：把 元/台/月、元/卡/月、元/卡/小时、元/台/小时 统一折算为单台整机月价
 */
export function normalizeQuoteToMonthlyMachine({
  quoteAmount = null,
  quoteUnit = "元/台/月",
  cardsPerMachine = 8,
  hoursPerMonth = 720
} = {}) {
  const raw = Number(quoteAmount);
  if (!Number.isFinite(raw) || raw <= 0) {
    return {
      valid: false,
      baseMonthly: null,
      unitKind: "invalid",
      unitConverted: false,
      unitConversionNote: "",
      cardsPerMachine: Math.max(1, Number(cardsPerMachine) || 8)
    };
  }
  const cpm = Math.max(1, Number(cardsPerMachine) || 8);
  const hours = Math.max(1, Number(hoursPerMonth) || 720);
  const unitClean = String(quoteUnit || "元/台/月").replace(/\s+/g, "").toLowerCase();

  // 元/卡/小时 或 元/卡/时 或 卡/h
  if (/卡/.test(unitClean) && /(?:小时|时|h)/.test(unitClean)) {
    const baseMonthly = Math.round(raw * cpm * hours);
    return {
      valid: true,
      baseMonthly,
      unitKind: "card_hour",
      unitConverted: true,
      unitConversionNote: `¥${raw}/卡/时 × ${cpm}卡 × ${hours}h = ¥${baseMonthly.toLocaleString("zh-CN")}/台/月`,
      cardsPerMachine: cpm
    };
  }
  // 元/台/小时 或 台/时
  if (/台/.test(unitClean) && /(?:小时|时|h)/.test(unitClean)) {
    const baseMonthly = Math.round(raw * hours);
    return {
      valid: true,
      baseMonthly,
      unitKind: "machine_hour",
      unitConverted: true,
      unitConversionNote: `¥${raw}/台/时 × ${hours}h = ¥${baseMonthly.toLocaleString("zh-CN")}/台/月`,
      cardsPerMachine: cpm
    };
  }
  // 元/卡/月（不含台）
  if (/卡/.test(unitClean) && /月/.test(unitClean) && !/台/.test(unitClean)) {
    const baseMonthly = Math.round(raw * cpm);
    return {
      valid: true,
      baseMonthly,
      unitKind: "card_month",
      unitConverted: true,
      unitConversionNote: `¥${raw.toLocaleString("zh-CN")}/卡/月 × ${cpm}卡 = ¥${baseMonthly.toLocaleString("zh-CN")}/台/月`,
      cardsPerMachine: cpm
    };
  }
  // 元/台/年 或 整机年租
  if (/年/.test(unitClean) && !/月/.test(unitClean)) {
    const baseMonthly = Math.round(raw / 12);
    return {
      valid: true,
      baseMonthly,
      unitKind: "machine_year",
      unitConverted: true,
      unitConversionNote: `¥${raw.toLocaleString("zh-CN")}/年 ÷ 12 = ¥${baseMonthly.toLocaleString("zh-CN")}/台/月`,
      cardsPerMachine: cpm
    };
  }
  // 无法识别的纯小时/机柜单位兜底拒绝
  if (/(?:机柜|kw|度|p\/月)/i.test(unitClean)) {
    return {
      valid: false,
      baseMonthly: null,
      unitKind: "unsupported",
      unitConverted: false,
      unitConversionNote: "",
      cardsPerMachine: cpm
    };
  }
  // 默认按 元/台/月
  return {
    valid: true,
    baseMonthly: Math.round(raw),
    unitKind: "machine_month",
    unitConverted: false,
    unitConversionNote: "",
    cardsPerMachine: cpm
  };
}

/**
 * 裸价 / 半包价 / 跨单位报价 → 真实全包月价（8卡整机/台/月）折算与异常报价排雷（仅内部使用）
 */
export function calculateUpstreamAllInMonthly({
  quoteAmount = null,
  quoteUnit = "元/台/月",
  priceMode = "",
  allInFlags = {},
  modelText = "",
  regionHint = "",
  deliveryType = "现货",
  cardsPerMachine = 8
} = {}) {
  const normUnit = normalizeQuoteToMonthlyMachine({ quoteAmount, quoteUnit, cardsPerMachine });
  const benchKey = resolveBenchmarkKey(modelText);
  const bench = benchKey ? UPSTREAM_ALLIN_BENCHMARKS[benchKey] : null;
  const isWest = WEST_REGION_RE.test(String(regionHint || ""));
  const regionZone = isWest ? "西部低电价节点" : "东部/常规节点";

  if (!normUnit.valid) {
    return {
      valid: false,
      benchKey,
      bench,
      regionZone,
      baseMonthly: null,
      allInMonthly: null,
      unitConverted: false,
      unitConversionNote: "",
      additions: [],
      priceAlerts: [],
      queriedAt: UPSTREAM_KB_META.queriedAt
    };
  }

  const base = normUnit.baseMonthly;
  const taxIncluded = Boolean(allInFlags?.tax || priceMode === "含税");
  const powerIncluded = Boolean(allInFlags?.power);
  const ibIncluded = Boolean(allInFlags?.ib);
  const opsIncluded = Boolean(allInFlags?.ops);

  const additions = [];
  let total = base;

  if (!taxIncluded) {
    const taxAdd = Math.round(base * 0.13);
    total += taxAdd;
    additions.push({ key: "tax", label: "补13%专票", amount: taxAdd });
  }
  const powerEst = bench ? (isWest ? bench.westPower : bench.eastPower) : (isWest ? 2200 : 4500);
  if (!powerIncluded && powerEst > 0) {
    total += powerEst;
    additions.push({ key: "power", label: `补${isWest ? "西部" : "东部"}电费`, amount: powerEst });
  }
  const ibEst = bench ? bench.ibMonthly : 0;
  if (!ibIncluded && ibEst > 0) {
    total += ibEst;
    additions.push({ key: "ib", label: "补IB互联分摊", amount: ibEst });
  }
  const opsEst = bench ? bench.opsMonthly : 800;
  if (!opsIncluded && opsEst > 0) {
    total += opsEst;
    additions.push({ key: "ops", label: "补基础运维", amount: opsEst });
  }

  const priceAlerts = [];
  if (bench) {
    if (deliveryType === "远期期货" && total >= bench.westListingRef) {
      priceAlerts.push({
        level: "red",
        text: `远期溢价红灯：远期/期货折合全包约 ¥${total.toLocaleString("zh-CN")}/台/月，高于${benchKey}西部现货挂牌参考 ¥${bench.westListingRef.toLocaleString("zh-CN")}`
      });
    } else if (total > bench.highWarnAbove) {
      priceAlerts.push({
        level: "yellow",
        text: `报价偏高提醒：折合全包 ¥${total.toLocaleString("zh-CN")} 高于 ${benchKey} 常规上限 ¥${bench.highWarnAbove.toLocaleString("zh-CN")}，须核实溢价项`
      });
    } else if (total < bench.lowWarnBelow) {
      priceAlerts.push({
        level: "yellow",
        text: `异常低价排雷：折合 ¥${total.toLocaleString("zh-CN")} 低于 ${benchKey} 行业底线 ¥${bench.lowWarnBelow.toLocaleString("zh-CN")}，谨防 PCIe/阉割/魔改/期货`
      });
    }
  }

  return {
    valid: true,
    benchKey,
    bench,
    regionZone,
    baseMonthly: Math.round(base),
    allInMonthly: Math.round(total),
    unitKind: normUnit.unitKind,
    unitConverted: normUnit.unitConverted,
    unitConversionNote: normUnit.unitConversionNote,
    additions,
    priceAlerts,
    refRange: bench ? (isWest ? bench.westRange : bench.eastRange) : null,
    queriedAt: UPSTREAM_KB_META.queriedAt
  };
}

/**
 * 正式货源库 / 撮合大厅专用：按同口径将正式资源报价折算为单台全包月价
 * 仅对明确标注为「未税」或 feeInclusions 明确为 false 的项补齐隐性成本，避免误伤未填写明细的旧数据
 */
export function evaluateResourceAllInMonthly(resource = {}, quote = null) {
  if (!quote || !(Number(quote.amount) > 0)) {
    return { valid: false, baseMonthly: null, allInMonthly: null, hasAllInAdjustment: false, unitConverted: false, unitConversionNote: "", additions: [] };
  }
  const cpm = Math.max(1, Number(resource?.cardsPerMachine) || 8);
  const normUnit = normalizeQuoteToMonthlyMachine({
    quoteAmount: quote.amount,
    quoteUnit: quote.unit || "元/台/月",
    cardsPerMachine: cpm
  });
  if (!normUnit.valid) {
    return { valid: false, baseMonthly: null, allInMonthly: null, hasAllInAdjustment: false, unitConverted: false, unitConversionNote: "", additions: [] };
  }

  const regionText = typeof resource?.region === "string"
    ? resource.region
    : [resource?.region?.province, resource?.region?.city, resource?.region?.county, resource?.region?.customTag].filter(Boolean).join(" ");
  const modelText = [resource?.modelText, resource?.model, resource?.customModel].filter(Boolean).join(" ");
  const benchKey = resolveBenchmarkKey(modelText);
  const bench = benchKey ? UPSTREAM_ALLIN_BENCHMARKS[benchKey] : null;
  const isWest = WEST_REGION_RE.test(regionText);

  const base = normUnit.baseMonthly;
  let total = base;
  const additions = [];

  const isUntaxed = quote.priceMode === "未税" || quote.taxIncluded === false;
  if (isUntaxed) {
    const taxAdd = Math.round(base * 0.13);
    total += taxAdd;
    additions.push({ key: "tax", label: "补13%专票", amount: taxAdd });
  }

  const inc = resource?.feeInclusions;
  if (inc && typeof inc === "object") {
    const powerEst = bench ? (isWest ? bench.westPower : bench.eastPower) : (isWest ? 2200 : 4500);
    if (inc.electricityIncluded === false && powerEst > 0) {
      total += powerEst;
      additions.push({ key: "power", label: `补${isWest ? "西部" : "东部"}电费`, amount: powerEst });
    }
    const ibEst = bench ? bench.ibMonthly : 0;
    if (inc.ibIncluded === false && ibEst > 0) {
      total += ibEst;
      additions.push({ key: "ib", label: "补IB互联", amount: ibEst });
    }
    const opsEst = bench ? bench.opsMonthly : 800;
    if (inc.opsIncluded === false && opsEst > 0) {
      total += opsEst;
      additions.push({ key: "ops", label: "补基础运维", amount: opsEst });
    }
  }

  return {
    valid: true,
    benchKey,
    regionZone: isWest ? "西部低电价节点" : "东部/常规节点",
    baseMonthly: Math.round(base),
    allInMonthly: Math.round(total),
    hasAllInAdjustment: additions.length > 0,
    unitKind: normUnit.unitKind,
    unitConverted: normUnit.unitConverted,
    unitConversionNote: normUnit.unitConversionNote,
    additions
  };
}

// ==================== 4. 重点算力枢纽官方公开名录入口（10 枢纽直达） ====================
export const UPSTREAM_HUB_DIRECTORY_LINKS = [
  { id: "hub_sh", platform: "上海数据局", label: "上海 · 算力生态合作伙伴（38家）", url: "https://sdb.sh.gov.cn/gsgg/" },
  { id: "hub_zj", platform: "浙江发改委", label: "浙江/杭州 · 算力券供给方公示", url: "https://fzggw.zj.gov.cn/" },
  { id: "hub_bj", platform: "北京经信局", label: "北京 · 通用AI算力伙伴名单", url: "https://jxj.beijing.gov.cn/" },
  { id: "hub_sz", platform: "深圳科创局", label: "深圳 · 训力券入库服务机构", url: "https://cn.bing.com/search?q=%E6%B7%B1%E5%9C%B3%20%E8%AE%AD%E5%8A%9B%E5%88%B8%20%E6%9C%8D%E5%8A%A1%E6%9C%BA%E6%9E%84%20%E5%85%A5%E5%BA%93" },
  { id: "hub_qy", platform: "庆阳市政府", label: "甘肃庆阳 · 中国算谷落地企业", url: "https://www.zgqingyang.gov.cn/zt/zgsgzhqy/" },
  { id: "hub_zw", platform: "中卫市政府", label: "宁夏中卫 · 40家数据中心名录", url: "https://www.nxzw.gov.cn/" },
  { id: "hub_hlge", platform: "和林格尔新区", label: "内蒙古和林格尔 · 算力中心动态", url: "http://hlgena.huhhot.gov.cn/" },
  { id: "hub_ga", platform: "贵州大数据局", label: "贵州贵安 · 算力券3.0与智算运营方", url: "https://dsj.guizhou.gov.cn/" },
  { id: "hub_klmy", platform: "克拉玛依政府", label: "新疆克拉玛依 · 云计算产业园", url: "https://www.klmy.gov.cn/" },
  { id: "hub_xj", platform: "乌鲁木齐经开区", label: "新疆乌鲁木齐/昌吉 · 智算项目动态", url: "https://cn.bing.com/search?q=%E4%B9%8C%E9%B2%81%E6%9C%A8%E9%BD%90%20%E6%98%8C%E5%90%89%20%E5%93%88%E5%AF%86%20%E6%99%BA%E7%AE%97%E4%B8%AD%E5%BF%83%20%E6%9C%BA%E6%88%BF" }
];

// ==================== 5. 纯居间防跳单 & 机房履约 5 大核验 + 必写防坑条款模板 ====================
export const BROKERAGE_ANTI_PITFALL_PLAYBOOK = [
  {
    id: "pit_bypass",
    title: "防报备无效被跳单",
    checkAction: "拿上游《客户报备确认函》（盖章或企业邮箱回复）+ 留存首次推荐时间戳",
    clause: "甲方确认客户【客户全称】及其关联方系由乙方首次推荐，自确认之日起 12 个月内甲方与前述主体就同类算力租赁达成的任何交易，均按合同金额的【X%】向乙方支付居间服务费；本约定不因甲方人员变动而失效。（参考模板，签约前请律师审核）"
  },
  {
    id: "pit_finance_lease",
    title: "防金租机器被断电收回",
    checkAction: "查采购发票或金租合同，上中登网（zhongdengwang.org.cn）查动产抵押并要《转租同意函》",
    clause: "出租方保证对设备享有合法转租权并已取得融资租赁出租人书面同意；如因权属争议或出租人主张权利导致设备被收回、停用，出租方应于 3 日内退还全部已付款项并赔偿承租方损失，居间方不承担任何担保责任。（参考模板，签约前请律师审核）"
  },
  {
    id: "pit_sublease",
    title: "防二房东无转租权与三主体不一致",
    checkAction: "核对业主机柜租期 + 查 IDC 牌照，确保签约、收款、开票必须同一家一般纳税人主体",
    clause: "出租方保证已取得机房业主的转租许可且剩余租期不短于本合同租期；本合同的签约、收款、开票主体须一致，均为【机房主体全称】；否则承租方有权解除合同并要求全额退款。（参考模板，签约前请律师审核）"
  },
  {
    id: "pit_tax_addon",
    title: "防未税改含税与电费临时加价",
    checkAction: "报价单写死含 13% 专票、包干电费与 IB 运维，索要纳税人识别号核验一般纳税人",
    clause: "本合同租金为含税包干价，已包含 13% 增值税专用发票、电费、机柜、网络及基础运维费用，出租方不得以开票、电费、带宽等任何名义另行加价。（参考模板，签约前请律师审核）"
  },
  {
    id: "pit_fee_trigger",
    title: "防验收扯皮不结居间费与远期延期",
    checkAction: "居间费触发仅绑定「主合同生效 + 首期款到账」，与验收脱钩；远期交付写死违约金",
    clause: "居间服务费于供需双方主合同生效且首期租金支付之日起 5 个工作日内由【付费方】支付，与设备验收结果无关；主合同解除但首期租金已付的，居间费不予退还。出租方逾期交付超 7 日按日【X%】支付违约金，超 30 日承租方有权解除并全额退还定金。（参考模板，签约前请律师审核）"
  }
];

export const UPSTREAM_VERIFY_TRIO = [
  "索要 nvidia-smi -q / npu-smi info 完整截图（核对显存、型号与序列号）",
  "索要带当天日期的整机铭牌 + 卡条码照片（防三手盗图）",
  "核对中登网动产抵押登记 + 工商参保人数与宣称卡数是否匹配"
];
