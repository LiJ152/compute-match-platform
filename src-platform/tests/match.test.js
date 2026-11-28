import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMatch } from "../data.js";

const demand = { customerName: "测试客户", customerBrand: "技嘉", modelText: "4090 八卡整机", serviceType: "服务器租赁" };

test("回归：资源无精确型号时不得仅凭品牌把 4090 需求判成 H200 符合", () => {
  const resource = { supplierName: "测试供应方", machineBrand: "技嘉", modelText: "H200 8卡整机", model: "", brand: "", cardsPerMachine: 8, rentableMachines: 2 };
  const r = evaluateMatch(demand, resource);
  assert.ok(r.hardReasons.includes("型号不匹配"));
  assert.equal(r.dimensions.find((d) => d.dimension === "型号").conclusion, "不符合");
});

test("同品牌同型号原话仍判符合", () => {
  const resource = { supplierName: "测试供应方", machineBrand: "技嘉", modelText: "4090 8卡整机", model: "", brand: "", cardsPerMachine: 8, rentableMachines: 2 };
  const r = evaluateMatch(demand, resource);
  assert.equal(r.dimensions.find((d) => d.dimension === "型号").conclusion, "符合");
  assert.ok(!r.hardReasons.includes("型号不匹配"));
});

test("精确型号命中优先于原话差异", () => {
  const d = { ...demand, model: "RTX 4090 24G", modelText: "4090 八卡" };
  const resource = { supplierName: "测试供应方", machineBrand: "技嘉", modelText: "", model: "RTX 4090 24G", brand: "NVIDIA", cardsPerMachine: 8, rentableMachines: 2 };
  const r = evaluateMatch(d, resource);
  assert.equal(r.dimensions.find((d2) => d2.dimension === "型号").conclusion, "符合");
});