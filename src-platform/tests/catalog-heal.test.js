import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); }
};

// 模拟热更新造成的脏状态：版本号已是最新，但字典内容仍是旧版（缺 AMD/平头哥）
values.set("算力整合平台-v2.2", JSON.stringify({
  settings: {
    catalogVersion: 3,
    modelCatalog: { GPU: { NVIDIA: { Hopper: ["H200 SXM 141G"] } }, NPU: { 华为昇腾: { "Atlas A2（910B）": ["910B 64G"] } } }
  },
  resources: [{ id: "r1", category: "GPU", brand: "NVIDIA", productLine: "Ampere", model: "A100" }]
}));

const data = await import("../data.js?heal-test=20261128");

test("catalog upgrade heals stale content even when version stamp is already current", () => {
  const catalog = data.state.settings.modelCatalog;
  assert.ok(catalog.GPU.AMD.Instinct.includes("MI300X 192G"));
  assert.ok(catalog.GPU.景嘉微.JM11.includes("JY1032 64G"));
  assert.ok(catalog.NPU.平头哥.含光.includes("含光 800"));
  assert.ok(catalog.NPU.华为昇腾["Atlas A2（910B）"].includes("910B 64G"));
  assert.equal(data.state.resources[0].model, "A100 80G SXM");
});