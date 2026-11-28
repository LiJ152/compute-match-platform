import test from "node:test";
import assert from "node:assert/strict";
import { computeSpreadHint, evaluateMatch } from "../data.js";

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

test("P2-1 & P2-2: 64卡需求对比8台无单机卡数判待补，空串cardsPerMachine判待补，8台×8卡判符合", () => {
  const d = { ...demand, totalCards: 64, cardsPerMachine: "" };
  const resNoCpm = { supplierName: "无单机卡数", modelText: "4090 8卡整机", rentableMachines: 8, cardsPerMachine: "" };
  const r1 = evaluateMatch(d, resNoCpm);
  assert.equal(r1.dimensions.find((x) => x.dimension === "数量").conclusion, "待补");
  assert.equal(r1.dimensions.find((x) => x.dimension === "单机卡数").conclusion, "待补");
  assert.ok(!r1.hardReasons.includes("数量不足"));

  const resWithCpm = { supplierName: "有单机卡数", modelText: "4090 8卡整机", rentableMachines: 8, cardsPerMachine: 8 };
  const r2 = evaluateMatch(d, resWithCpm);
  assert.equal(r2.dimensions.find((x) => x.dimension === "数量").conclusion, "符合");
});

test("P2-3: 租期区间 3-6个月 与 1年半 正确解析", () => {
  const resRange = { supplierName: "区间租期", modelText: "4090 8卡整机", rentTerm: "3-6个月", cardsPerMachine: 8, rentableMachines: 2 };
  assert.equal(evaluateMatch({ ...demand, rentMonths: 4 }, resRange).dimensions.find((x) => x.dimension === "租期").conclusion, "符合");
  assert.equal(evaluateMatch({ ...demand, rentMonths: 8 }, resRange).dimensions.find((x) => x.dimension === "租期").conclusion, "部分符合");

  const resHalfYear = { supplierName: "年半租期", modelText: "4090 8卡整机", rentTerm: "1年半起", cardsPerMachine: 8, rentableMachines: 2 };
  assert.equal(evaluateMatch({ ...demand, rentMonths: 18 }, resHalfYear).dimensions.find((x) => x.dimension === "租期").conclusion, "符合");
  assert.equal(evaluateMatch({ ...demand, rentMonths: 12 }, resHalfYear).dimensions.find((x) => x.dimension === "租期").conclusion, "部分符合");
});

test("P2-4: 地域后缀归一化互配，城市规则优先于省份规则，同级最严优先", () => {
  const d = {
    ...demand,
    regionAcceptance: {
      rules: [
        { province: "北京市", attitude: "接受" },
        { province: "广东省", attitude: "拒绝", reason: "省份拒绝" },
        { province: "广东省", city: "深圳市", attitude: "接受" },
        { province: "四川省", attitude: "有条件", reason: "看时延" },
        { province: "四川省", attitude: "拒绝", reason: "明确拒绝" }
      ]
    }
  };
  const bj = evaluateMatch(d, { supplierName: "BJ", modelText: "4090 8卡整机", region: { province: "北京", city: "北京" }, cardsPerMachine: 8, rentableMachines: 2 });
  assert.equal(bj.dimensions.find((x) => x.dimension === "地域").conclusion, "符合");

  const sz = evaluateMatch(d, { supplierName: "SZ", modelText: "4090 8卡整机", region: { province: "广东省", city: "深圳市" }, cardsPerMachine: 8, rentableMachines: 2 });
  assert.equal(sz.dimensions.find((x) => x.dimension === "地域").conclusion, "符合");
  assert.ok(!sz.hardReasons.includes("客户拒绝该地域"));

  const sc = evaluateMatch(d, { supplierName: "SC", modelText: "4090 8卡整机", region: { province: "四川省", city: "成都市" }, cardsPerMachine: 8, rentableMachines: 2 });
  assert.equal(sc.dimensions.find((x) => x.dimension === "地域").conclusion, "不符合");
  assert.ok(sc.hardReasons.includes("客户拒绝该地域"));
});

test("P2-5: 已下架/已租出资源在库存维度判不符合", () => {
  const r = evaluateMatch(demand, { supplierName: "下架资源", modelText: "4090 8卡整机", listingStatus: "已下架", cardsPerMachine: 8, rentableMachines: 2 });
  assert.equal(r.dimensions.find((x) => x.dimension === "库存").conclusion, "不符合");
  assert.equal(r.conclusion, "不符合");
});

test("P2-8: computeSpreadHint 兼容无空格单位、忽略已作废报价并支持总额预算", () => {
  const d = { ...demand, machineCount: 2, rentMonths: 3, budget: 300000, budgetPeriod: "月" };
  const res = {
    quotes: [
      { id: "q1", amount: 120000, unit: "元/台/月", status: "有效" },
      { id: "q2", amount: 90000, unit: "元/台/月", status: "已被新版本取代", supersededAt: "2026-11-28T00:00:00Z" }
    ]
  };
  const hint = computeSpreadHint(d, res);
  assert.match(hint, /60,000/); // 300000 - 120000*2 = 60000, ignores superseded 90000

  const totalHint = computeSpreadHint({ ...d, budget: 800000, budgetPeriod: "总额" }, res);
  assert.match(totalHint, /80,000/); // 800000 - 120000*2*3 = 80000
});