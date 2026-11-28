import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); }
};

// 模拟 v1 旧字典 + 旧记录（含裸名型号、昇腾旧系列、未知型号、老板自定义品牌）
const oldState = {
  settings: {
    modelCatalog: {
      GPU: { NVIDIA: { Ampere: ["A100", "A800"], Ada: ["RTX 5090"] }, TestBrand: { TestSeries: ["Test Model 1G"] } },
      NPU: { 华为昇腾: { 昇腾: ["910B", "910C", "310P"] }, 天数智芯: { 智铠: ["天垓"] }, 燧原: { 邃思: ["云燧"] } }
    }
  },
  resources: [
    { id: "r1", category: "GPU", brand: "NVIDIA", productLine: "Ampere", model: "A100", replacementModels: ["A800"] },
    { id: "r2", category: "GPU", brand: "NVIDIA", productLine: "Ada", model: "RTX 5090" },
    { id: "r3", category: "GPU", brand: "NVIDIA", productLine: "Hopper", model: "H999" }
  ],
  demands: [
    { id: "d1", category: "NPU", brand: "华为昇腾", productLine: "昇腾", model: "910B", modelSubstitutable: ["910C"] },
    { id: "d2", category: "NPU", brand: "天数智芯", productLine: "智铠", model: "天垓" },
    { id: "d3", category: "NPU", brand: "燧原", productLine: "邃思", model: "云燧" }
  ]
};
values.set("算力整合平台-v2.2", JSON.stringify(oldState));

const data = await import("../data.js?catalog-test=20261128");

test("catalog v2 upgrade renames legacy models and fixes series placement", () => {
  const catalog = data.state.settings.modelCatalog;
  assert.equal(data.state.settings.catalogVersion, 3);
  assert.ok(catalog.GPU.AMD.Instinct.includes("MI300X 192G"));
  assert.ok(catalog.GPU.景嘉微.JM11.includes("JY1032 64G"));
  assert.ok(catalog.NPU.平头哥.含光.includes("含光 800"));
  assert.ok(catalog.NPU.昆仑芯.昆仑.includes("P800 96G"));
  assert.ok(catalog.GPU.NVIDIA.Blackwell.includes("RTX 5090"));
  assert.ok(!catalog.GPU.NVIDIA.Ada.includes("RTX 5090"));
  assert.ok(catalog.NPU.华为昇腾["Atlas A2（910B）"].includes("Atlas 800T A2 训练服务器"));
  assert.ok(catalog.NPU.海光.深算.includes("K100-AI 64G"));
  assert.ok(catalog.NPU.寒武纪.思元.includes("思元 370-S4 24G"));
  // 老板自定义品牌保留
  assert.deepEqual(catalog.GPU.TestBrand.TestSeries, ["Test Model 1G"]);
});

test("existing records are remapped without losing unknown model text", () => {
  const [r1, r2, r3] = data.state.resources;
  assert.equal(r1.model, "A100 80G SXM");
  assert.deepEqual(r1.replacementModels, ["A800 80G"]);
  assert.equal(r2.productLine, "Blackwell");
  assert.equal(r3.model, "其他");
  assert.equal(r3.customModel, "H999");
  const [d1, d2, d3] = data.state.demands;
  assert.equal(d1.productLine, "Atlas A2（910B）");
  assert.equal(d1.model, "910B 64G");
  assert.deepEqual(d1.modelSubstitutable, ["910C"]);
  assert.equal(d2.productLine, "天垓");
  assert.equal(d2.model, "天垓 100");
  assert.equal(d3.productLine, "云燧");
  assert.equal(d3.model, "T20");
});