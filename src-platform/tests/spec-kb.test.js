import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SPEC_BENCHMARKS,
  RIG_SCENARIO_PRESETS,
  RIG_QUOTE_DISCLAIMER,
  getMergedBenchmarks,
  evaluateLlmCapability,
  estimateRigPrice,
  buildRigShareText,
  buildRigCompareText
} from "../store/spec-kb.js";
import { convertComputeUnitPrices } from "../store/templates.js";

const FORBIDDEN_WORDS = ["锁货", "锁库存", "锁量", "锁定", "保证现货"];

test("1. 默认知识库应覆盖 17 款主力机型且字段完整", () => {
  assert.equal(DEFAULT_SPEC_BENCHMARKS.length, 17);

  const expectedModels = [
    "H200 SXM 141G",
    "B200 180G",
    "H800 SXM 80G",
    "H100 SXM 80G",
    "H100 PCIe 80G",
    "A800 80G",
    "A100 80G SXM",
    "H20 141G",
    "H20 96G",
    "RTX 5090",
    "L40S",
    "L20 48G",
    "RTX 4090 24G",
    "Atlas 800T A2 / 910B 64G",
    "寒武纪思元 590",
    "沐曦 C500",
    "昆仑芯 P800 96G"
  ];
  const models = DEFAULT_SPEC_BENCHMARKS.map((item) => item.model);
  assert.deepEqual(models, expectedModels);

  const keys = new Set();
  for (const item of DEFAULT_SPEC_BENCHMARKS) {
    assert.ok(item.key && !keys.has(item.key), `重复或缺失 key: ${item.key}`);
    keys.add(item.key);
    assert.ok(["GPU", "NPU"].includes(item.category));
    assert.ok(["SXM", "PCIe", "HCCS"].includes(item.interconnect));
    assert.equal(typeof item.strictEightCard, "boolean");
    assert.ok(item.vramGb > 0);
    assert.equal(item.defaultCards, 8);
    assert.ok(item.cpuSpec && item.ramGb > 0 && item.sysDisk && item.dataNvmeTb > 0);
    assert.ok(item.nicSpec && item.chassisSpec && item.powerKw > 0 && item.sceneHint);
    assert.ok(item.baseMonthly8Card > 0);
    assert.ok(item.networkDelta && typeof item.networkDelta.ib === "number");
    if (item.interconnect === "SXM" || item.model.includes("Atlas 800T A2")) {
      assert.equal(item.strictEightCard, true);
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
  }
});

test("3. 各档选配与长租折扣测算正确", () => {
  const base = estimateRigPrice({
    modelKey: "rtx_4090_24g",
    machineCount: 2,
    cardsPerMachine: 8,
    networkMode: "eth",
    rentMonths: 1,
    enableTermDiscount: false
  });
  assert.equal(base.termDiscountRate, 1);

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
  // 浪潮 +2% (280), IB +2000, RAM +800, NVMe +600
  assert.equal(firstTier.unitMonthly, base.unitMonthly + 280 + 2000 + 800 + 600);

  const barebone = estimateRigPrice({
    modelKey: "rtx_4090_24g",
    serverBrand: "超微",
    machineCount: 1,
    cardsPerMachine: 8
  });
  assert.equal(barebone.unitMonthly, base.unitMonthly - 280);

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

  assert.equal(vat6.unitMonthly, 74000);
  assert.equal(untaxed.unitMonthly, Math.round((74000 / 1.06) * 100) / 100);
  assert.equal(vat13.unitMonthly, Math.round(((74000 / 1.06) * 1.13) * 100) / 100);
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
  assert.equal(merged.length, 18);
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
