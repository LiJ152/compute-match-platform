import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SPEC_BENCHMARKS,
  RIG_SCENARIO_PRESETS,
  RIG_QUOTE_DISCLAIMER,
  getMergedBenchmarks,
  evaluateLlmCapability,
  estimateRigPrice,
  computeInternalInventoryBenchmarks,
  buildRigShareText,
  buildRigCompareText
} from "../store/spec-kb.js";
import { SERVER_BRANDS } from "../store/catalog.js";
import { convertComputeUnitPrices } from "../store/templates.js";

const FORBIDDEN_WORDS = ["锁货", "锁库存", "锁量", "锁定", "保证现货"];

test("1. 默认知识库应覆盖 38 款全品牌主力机型且保留原 17 个 key 及行家级字段", () => {
  assert.ok(DEFAULT_SPEC_BENCHMARKS.length >= 36, `机型数量不足: ${DEFAULT_SPEC_BENCHMARKS.length}`);
  assert.equal(DEFAULT_SPEC_BENCHMARKS.length, 38);
  assert.equal(SERVER_BRANDS[0], "NVIDIA 原厂 (DGX / HGX)");

  const original17Keys = [
    "h200_sxm_141g",
    "b200_180g",
    "h800_sxm_80g",
    "h100_sxm_80g",
    "h100_pcie_80g",
    "a800_80g",
    "a100_80g_sxm",
    "h20_141g",
    "h20_96g",
    "rtx_5090",
    "l40s",
    "l20_48g",
    "rtx_4090_24g",
    "atlas_800t_a2",
    "cambricon_mlu590",
    "metax_c500",
    "kunlunxin_p800_96g"
  ];
  const keySet = new Set(DEFAULT_SPEC_BENCHMARKS.map((item) => item.key));
  for (const k of original17Keys) {
    assert.ok(keySet.has(k), `缺失原有机型 key: ${k}`);
  }

  // 覆盖关键新品牌与机型
  for (const requiredKey of [
    "gb200_nvl72",
    "h200_nvl_141g",
    "h100_nvl_94g",
    "rtx_pro_6000_96g",
    "rtx_4090_48g",
    "atlas_800t_a2_910b3",
    "atlas_800t_a3",
    "atlas_800i_a2_64g",
    "atlas_800i_a2_32g",
    "atlas_800_9000",
    "amd_mi325x_256g",
    "amd_mi300x_192g",
    "intel_gaudi3_128g",
    "hygon_bw1000_64g",
    "hygon_k100_ai"
  ]) {
    assert.ok(keySet.has(requiredKey), `缺失新增机型 key: ${requiredKey}`);
  }

  const keys = new Set();
  for (const item of DEFAULT_SPEC_BENCHMARKS) {
    assert.ok(item.key && !keys.has(item.key), `重复或缺失 key: ${item.key}`);
    keys.add(item.key);
    assert.ok(["GPU", "NPU"].includes(item.category));
    assert.ok(["SXM", "PCIe", "HCCS"].includes(item.interconnect));
    assert.equal(typeof item.strictEightCard, "boolean");
    assert.ok(item.vramGb > 0);
    assert.ok(item.defaultCards === 8 || item.key === "gb200_nvl72");
    assert.ok(item.cpuSpec && item.ramGb > 0 && item.sysDisk && item.dataNvmeTb > 0);
    assert.ok(item.nicSpec && item.chassisSpec && item.powerKw > 0 && item.sceneHint);
    assert.ok(item.baseMonthly8Card > 0);
    assert.ok(item.networkDelta && typeof item.networkDelta.ib === "number");
    // 行家级硬核字段校验
    assert.ok(item.oemModels && item.vramType && item.memBandwidth && item.peakCompute);
    assert.ok(item.interconnectBw && item.coolingType && item.rackDensity && item.softwareStack);
    assert.ok(Array.isArray(item.alternatives) && item.alternatives.length >= 2);
    for (const altKey of item.alternatives) {
      assert.ok(keySet.has(altKey), `${item.key} 的平替机型 ${altKey} 不存在`);
    }
    assert.equal(item.priceSourceLabel, "内置 2026 行情参考");
    if (item.interconnect === "SXM" || item.model.includes("Atlas 800T A2")) {
      assert.equal(item.strictEightCard, true);
    }
    const serialized = JSON.stringify(item);
    for (const word of FORBIDDEN_WORDS) {
      assert.equal(serialized.includes(word), false, `${item.key} 出现违禁词: ${word}`);
    }
  }
});

test("2. 4 个一键谈单场景预设应能直接测算", () => {
  assert.equal(RIG_SCENARIO_PRESETS.length, 4);
  assert.deepEqual(
    RIG_SCENARIO_PRESETS.map((p) => p.id),
    ["ds_671b_fp8", "llm_70b_full", "llm_70b_qlora", "npu_atlas_a2"]
  );
  for (const preset of RIG_SCENARIO_PRESETS) {
    const res = estimateRigPrice(preset.config);
    assert.ok(res.unitMonthly > 0);
    assert.ok(res.totalVramGb > 0);
    assert.ok(res.llmCapabilities.length > 0);
    assert.ok(Array.isArray(res.priceBreakdown) && res.priceBreakdown.length >= 8);
  }
});

test("3. 各档选配、原厂/一线/准系统品牌差价与长租折扣测算正确", () => {
  const base = estimateRigPrice({
    modelKey: "rtx_4090_24g",
    machineCount: 2,
    cardsPerMachine: 8,
    networkMode: "eth",
    rentMonths: 1,
    enableTermDiscount: false
  });
  assert.equal(base.termDiscountRate, 1);

  // NVIDIA 原厂 (DGX / HGX) 溢价 +12%
  const oemH200 = estimateRigPrice({
    modelKey: "h200_sxm_141g",
    serverBrand: "NVIDIA 原厂 (DGX / HGX)",
    machineCount: 1,
    cardsPerMachine: 8
  });
  assert.equal(oemH200.unitMonthly, Math.round(72000 * 1.12 * 100) / 100);

  // 一线整机（浪潮）为基准 0%，加 IB +1400, RAM +800, NVMe +600
  const firstTier = estimateRigPrice({
    modelKey: "rtx_4090_24g",
    serverBrand: "浪潮",
    machineCount: 2,
    cardsPerMachine: 8,
    networkMode: "ib",
    ramDeltaGb: 512,
    extraNvmeTb: 15.36,
    rentMonths: 1,
    enableTermDiscount: false
  });
  assert.equal(firstTier.unitMonthly, base.unitMonthly + 0 + 1400 + 800 + 600);

  // 准系统（超微）-4%
  const barebone = estimateRigPrice({
    modelKey: "rtx_4090_24g",
    serverBrand: "超微",
    machineCount: 1,
    cardsPerMachine: 8
  });
  assert.equal(barebone.unitMonthly, Math.round(base.unitMonthly * 0.96 * 100) / 100);

  const d3 = estimateRigPrice({ modelKey: "rtx_4090_24g", rentMonths: 3, enableTermDiscount: true });
  const d6 = estimateRigPrice({ modelKey: "rtx_4090_24g", rentMonths: 6, enableTermDiscount: true });
  const d12 = estimateRigPrice({ modelKey: "rtx_4090_24g", rentMonths: 12, enableTermDiscount: true });
  assert.equal(d3.termDiscountRate, 0.98);
  assert.equal(d6.termDiscountRate, 0.95);
  assert.equal(d12.termDiscountRate, 0.9);
  assert.equal(d12.unitMonthly, Math.round(base.unitMonthly * 0.9 * 100) / 100);
  assert.equal(d12.contractTotal, Math.round(d12.totalMonthly * 12 * 100) / 100);
});

test("4. 硬件防呆：SXM 与 Atlas 800T A2 强制 8 卡及单机 IB/RoCE 不加跨机交换机费用", () => {
  const sxmLocked = estimateRigPrice({
    modelKey: "h800_sxm_80g",
    cardsPerMachine: 4,
    allowSliceMode: false,
    machineCount: 1,
    networkMode: "ib"
  });
  assert.equal(sxmLocked.effectiveCardsPerMachine, 8);
  assert.equal(sxmLocked.totalCards, 8);
  assert.ok(sxmLocked.guardrailNotices.length >= 2);

  // 单台 IB 不加价 vs 双台 IB 加价
  const twoMachinesIb = estimateRigPrice({
    modelKey: "h800_sxm_80g",
    cardsPerMachine: 8,
    machineCount: 2,
    networkMode: "ib"
  });
  assert.equal(twoMachinesIb.unitMonthly - sxmLocked.unitMonthly, 5500);

  // Atlas 800T A2 同样强制 8 卡
  const atlasLocked = estimateRigPrice({
    modelKey: "atlas_800t_a2",
    cardsPerMachine: 2,
    allowSliceMode: false
  });
  assert.equal(atlasLocked.effectiveCardsPerMachine, 8);

  // 开启切分模式后允许切卡
  const sxmSliced = estimateRigPrice({
    modelKey: "h800_sxm_80g",
    cardsPerMachine: 4,
    allowSliceMode: true
  });
  assert.equal(sxmSliced.effectiveCardsPerMachine, 4);

  // PCIe 机型默认允许切分
  const pcieSliced = estimateRigPrice({
    modelKey: "h100_pcie_80g",
    cardsPerMachine: 4,
    allowSliceMode: false
  });
  assert.equal(pcieSliced.effectiveCardsPerMachine, 4);
});

test("5. 显存门槛严格锁死（1128GB vs 640GB vs 192GB vs 1280GB）", () => {
  // 1128GB 单台（H200 8卡）
  const cap1128 = evaluateLlmCapability(1128, 1, "SXM");
  const text1128 = cap1128.join("；");
  assert.ok(text1128.includes("单台直跑满血 671B FP8"));
  assert.ok(text1128.includes("支持 70B 全参数微调"));

  // 1280GB 多台（H800 2台8卡）
  const cap1280 = evaluateLlmCapability(1280, 2, "SXM");
  const text1280 = cap1280.join("；");
  assert.ok(text1280.includes("多机直跑满血 671B FP8"));
  assert.ok(text1280.includes("支持 70B 全参数微调"));

  // 640GB 单台（H800 8卡）
  const cap640 = evaluateLlmCapability(640, 1, "SXM");
  const text640 = cap640.join("；");
  assert.ok(text640.includes("单台可跑 671B INT4 量化版，满血 FP8 需 ≥2 台组网"));
  assert.ok(text640.includes("70B 推理 / QLoRA 轻量微调"));
  assert.equal(text640.includes("全参微调"), false);
  assert.equal(text640.includes("全参数微调"), false);

  // 192GB 单台（4090 8卡）
  const cap192 = evaluateLlmCapability(192, 1, "PCIe");
  const text192 = cap192.join("；");
  assert.ok(text192.includes("70B 推理 / QLoRA 轻量微调"));
  assert.equal(text192.includes("671B"), false);
  assert.equal(text192.includes("全参微调"), false);
  assert.equal(text192.includes("全参数微调"), false);
});

test("6. 6% / 13% / 未税 整数分四舍五入精确折算", () => {
  const vat6 = estimateRigPrice({ modelKey: "h800_sxm_80g", taxMode: "vat6" });
  const untaxed = estimateRigPrice({ modelKey: "h800_sxm_80g", taxMode: "untaxed" });
  const vat13 = estimateRigPrice({ modelKey: "h800_sxm_80g", taxMode: "vat13" });

  assert.equal(vat6.unitMonthly, 76000);
  assert.equal(untaxed.unitMonthly, Math.round((76000 / 1.06) * 100) / 100);
  assert.equal(vat13.unitMonthly, Math.round(((76000 / 1.06) * 1.13) * 100) / 100);
});

test("7. 裸机托管剥离西部基准电费与东西部电费测算", () => {
  const allIn = estimateRigPrice({
    modelKey: "h200_sxm_141g",
    hostingMode: "all_in",
    powerRegion: "west",
    taxMode: "vat6"
  });
  const bareWest = estimateRigPrice({
    modelKey: "h200_sxm_141g",
    hostingMode: "bare_metal",
    powerRegion: "west",
    taxMode: "vat6"
  });
  const bareEast = estimateRigPrice({
    modelKey: "h200_sxm_141g",
    hostingMode: "bare_metal",
    powerRegion: "east",
    taxMode: "vat6"
  });

  // 10.2kW * 0.75 * 720 * 0.38 = 2093.04
  const expectedWestPower = Math.round(10.2 * 0.75 * 720 * 0.38 * 100) / 100;
  const expectedEastPower = Math.round(10.2 * 0.75 * 720 * 0.78 * 100) / 100;
  assert.equal(bareWest.powerRatePerKwh, 0.38);
  assert.equal(bareEast.powerRatePerKwh, 0.78);
  assert.equal(bareWest.estimatedPowerCostPerMachine, expectedWestPower);
  assert.equal(bareEast.estimatedPowerCostPerMachine, expectedEastPower);
  // 裸机月租从全包中剥离西部基准电费
  assert.equal(bareWest.unitMonthly, Math.round((allIn.unitMonthly - expectedWestPower) * 100) / 100);
  assert.equal(bareEast.unitMonthly, bareWest.unitMonthly);
});

test("8. 单卡月租与卡时折算和 convertComputeUnitPrices 完全一致", () => {
  const res = estimateRigPrice({
    modelKey: "h100_pcie_80g",
    cardsPerMachine: 4,
    taxMode: "vat13"
  });
  const converted = convertComputeUnitPrices({
    value: res.unitMonthly,
    fromUnit: "machine_month",
    cardsPerMachine: res.effectiveCardsPerMachine
  });
  assert.equal(res.perCardMonthly, converted.cardMonth);
  assert.equal(res.perCardHourly, converted.cardHour);
});

test("9. 分享与对比文案零违禁词且包含标准免责声明", () => {
  const p1 = estimateRigPrice(RIG_SCENARIO_PRESETS[0].config);
  const p2 = estimateRigPrice(RIG_SCENARIO_PRESETS[1].config);

  const shareText = buildRigShareText(p1, RIG_SCENARIO_PRESETS[0].config, {
    title: "测试报价单"
  });
  const compareText = buildRigCompareText([
    { title: "方案A", result: p1, config: RIG_SCENARIO_PRESETS[0].config },
    { title: "方案B", result: p2, config: RIG_SCENARIO_PRESETS[1].config }
  ]);

  for (const text of [shareText, compareText]) {
    assert.ok(text.endsWith(RIG_QUOTE_DISCLAIMER));
    for (const word of FORBIDDEN_WORDS) {
      assert.equal(text.includes(word), false, `出现违禁词: ${word}`);
    }
  }
});

test("10. getMergedBenchmarks 应正确合并自定义覆盖与新增机型", () => {
  const merged = getMergedBenchmarks({
    h200_sxm_141g: { baseMonthly8Card: 98000 },
    custom_b300: {
      category: "GPU",
      brand: "NVIDIA",
      productLine: "Blackwell",
      model: "B300 288G",
      interconnect: "SXM",
      strictEightCard: true,
      vramGb: 288,
      defaultCards: 8,
      cpuSpec: "双路 Xeon",
      ramGb: 4096,
      sysDisk: "2×1.92TB NVMe",
      dataNvmeTb: 61.44,
      nicSpec: "8×800G",
      chassisSpec: "8U",
      powerKw: 14,
      sceneHint: "自定义超算",
      baseMonthly8Card: 220000
    }
  });
  assert.equal(merged.length, DEFAULT_SPEC_BENCHMARKS.length + 1);
  const h200 = merged.find((item) => item.key === "h200_sxm_141g");
  assert.equal(h200.baseMonthly8Card, 98000);
  assert.equal(h200.isCustomBenchmark, true);

  const res = estimateRigPrice({ modelKey: "h200_sxm_141g" }, { h200_sxm_141g: { baseMonthly8Card: 98000 } });
  assert.equal(res.unitMonthly, 98000);
  assert.equal(res.isCustomBenchmark, true);
});

test("11. data.js 老板改基准价/恢复默认与非 boss 拦截", async () => {
  const dataMod = await import("../data.js");
  assert.equal(typeof dataMod.saveSpecBenchmark, "function", "data.js 需导出 saveSpecBenchmark");
  assert.equal(typeof dataMod.resetSpecBenchmark, "function", "data.js 需导出 resetSpecBenchmark");
  assert.ok(dataMod.state, "data.js 需导出 state");

  const { state, saveSpecBenchmark, resetSpecBenchmark } = dataMod;
  const prevRole = state.role;
  const prevBenchmarks = state.settings?.specBenchmarks ? { ...state.settings.specBenchmarks } : {};

  try {
    state.role = "me";
    assert.throws(() => saveSpecBenchmark("h200_sxm_141g", { baseMonthly8Card: 88888 }), /只有老板/);

    state.role = "boss";
    const saved = saveSpecBenchmark("h200_sxm_141g", { baseMonthly8Card: 95000 });
    assert.equal(saved.baseMonthly8Card, 95000);
    assert.equal(state.settings?.specBenchmarks?.h200_sxm_141g?.baseMonthly8Card, 95000);

    resetSpecBenchmark("h200_sxm_141g");
    assert.equal(state.settings?.specBenchmarks?.h200_sxm_141g, undefined);
  } finally {
    state.role = prevRole;
    if (state.settings) state.settings.specBenchmarks = prevBenchmarks;
  }
});

test("12. priceBreakdown 明细完整且各账目合计等于单台月租", () => {
  const res = estimateRigPrice({
    modelKey: "h200_sxm_141g",
    serverBrand: "NVIDIA 原厂 (DGX / HGX)",
    machineCount: 2,
    cardsPerMachine: 8,
    networkMode: "ib",
    ramDeltaGb: 512,
    extraNvmeTb: 15.36,
    rentMonths: 6,
    enableTermDiscount: true,
    taxMode: "vat13",
    hostingMode: "bare_metal",
    powerRegion: "east"
  });

  const expectedLabels = ["基准月租", "卡数折算", "品牌差价", "跨机网络", "扩容", "长租折扣", "税票折算", "裸机电费剥离"];
  assert.deepEqual(
    res.priceBreakdown.map((item) => item.label),
    expectedLabels
  );
  for (const item of res.priceBreakdown) {
    assert.equal(typeof item.amount, "number");
    assert.ok(Number.isFinite(item.amount));
    assert.ok(typeof item.note === "string" && item.note.length > 0);
  }
  const sum = res.priceBreakdown.reduce((acc, item) => acc + item.amount, 0);
  assert.ok(Math.abs(sum - res.unitMonthly) < 0.05, `明细合计 ${sum} 与单台月租 ${res.unitMonthly} 偏差过大`);
});

test("13. computeInternalInventoryBenchmarks 正确扫描并折算自有货源为 8 卡台/月", () => {
  const resources = [
    {
      id: "r1",
      model: "H200 SXM 141G",
      cardsPerMachine: 8,
      listingStatus: "上架",
      quotes: [
        { amount: 90000, unit: "元 / 台 / 月", status: "已被新版本取代", supersededAt: "2026-01-01" },
        { amount: 70000, unit: "元 / 台 / 月", status: "有效" }
      ]
    },
    {
      id: "r2",
      model: "H200 SXM 141G",
      cardsPerMachine: 8,
      listingStatus: "上架",
      quotes: [{ amount: 9500, unit: "元 / 卡 / 月", status: "有效" }] // 9500 * 8 = 76000
    },
    {
      id: "r3",
      model: "RTX 4090 24G",
      cardsPerMachine: 4,
      listingStatus: "上架",
      quotes: [{ amount: 1.25, unit: "元 / 卡 / 小时", status: "有效" }] // 1.25 * 720 * 8 = 7200
    },
    {
      id: "r4",
      model: "Atlas 800T A2 训练服务器",
      cardsPerMachine: 8,
      listingStatus: "上架",
      quotes: [{ amount: 74000, unit: "元 / 台 / 月", status: "有效" }]
    },
    {
      id: "r5_delisted",
      model: "H200 SXM 141G",
      cardsPerMachine: 8,
      listingStatus: "下架",
      quotes: [{ amount: 50000, unit: "元 / 台 / 月", status: "有效" }]
    },
    {
      id: "r6_expired",
      model: "H200 SXM 141G",
      cardsPerMachine: 8,
      listingStatus: "上架",
      quotes: [{ amount: 51000, unit: "元 / 台 / 月", status: "已过期" }]
    }
  ];

  const stats = computeInternalInventoryBenchmarks(resources);
  assert.equal(stats.h200_sxm_141g.modelKey, "h200_sxm_141g");
  assert.equal(stats.h200_sxm_141g.count, 2);
  assert.equal(stats.h200_sxm_141g.minMonthly8Card, 70000);
  assert.equal(stats.h200_sxm_141g.avgMonthly8Card, 73000);

  assert.equal(stats.rtx_4090_24g.count, 1);
  assert.equal(stats.rtx_4090_24g.minMonthly8Card, 7200);
  assert.equal(stats.rtx_4090_24g.avgMonthly8Card, 7200);

  assert.equal(stats.atlas_800t_a2.count, 1);
  assert.equal(stats.atlas_800t_a2.minMonthly8Card, 74000);
});
