import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); }
};

// 空存储（无 STORAGE_KEY 且无 LEGACY_KEY）初始化，应加载内置标准演示种子
const data = await import("../data.js?stage1-test=20261128");

test("1. 空存储初始化自动加载内置演示种子且黄金算例净收入精确为 4439.7 元", () => {
  assert.ok(data.state.resources.length >= 3);
  assert.ok(data.state.demands.length >= 3);
  assert.equal(data.state.deals.length, 1);
  assert.equal(data.state.deals[0].profit.netIncome, 4439.7);
  assert.ok(data.state.resources.every((r) => r.isDemo === true));
});

test("2. exportBackupData 可剥离演示数据，importBackupData 可恢复真实业务记录", () => {
  const realDemand = data.saveDemand({ customerName: "真实测试客户", budget: 180000, rentMonths: 6, isDemo: false });
  const realOnly = data.exportBackupData({ includeDemo: false });
  assert.equal(realOnly.state.demands.length, 1);
  assert.equal(realOnly.state.demands[0].customerName, "真实测试客户");
  assert.equal(realOnly.state.resources.length, 0);

  data.resetDemo();
  assert.ok(data.state.demands.every((d) => d.id !== realDemand.id));

  const summary = data.importBackupData(JSON.stringify(realOnly));
  assert.equal(summary.demands, 1);
  assert.equal(data.state.demands[0].customerName, "真实测试客户");
  data.resetDemo();
});

test("3. evaluateMatch 支持卡数/台数双向折算及 '6 个月起' 租期解析", () => {
  const demand = {
    customerName: "测试客户",
    serviceType: "服务器租赁",
    customerBrand: "NVIDIA",
    modelText: "H200 8卡",
    totalCards: 16,
    rentMonths: 12,
    invoiceRequirement: "专票"
  };
  const resource = {
    supplierName: "新疆算力中心",
    serviceType: "服务器租赁",
    machineBrand: "技嘉",
    brand: "NVIDIA",
    model: "H200 SXM 141G",
    cardsPerMachine: 8,
    rentableMachines: 2,
    rentTerm: "6 个月起",
    invoiceType: "专票"
  };
  const res = data.evaluateMatch(demand, resource);
  assert.ok(!res.hardReasons.includes("数量不足"), "2台×8卡=16卡应满足16卡需求");
  const qtyDim = res.dimensions.find((d) => d.dimension === "数量");
  const termDim = res.dimensions.find((d) => d.dimension === "租期");
  assert.equal(qtyDim.conclusion, "符合");
  assert.equal(termDim.conclusion, "符合");
});

test("4. saveMatch 同供需对去重更新，attachResourceToDeal 支持并入已有撮合单", () => {
  const demand = data.state.demands[0];
  const r1 = data.state.resources[0];
  const r2 = data.state.resources[1];
  const m1 = data.saveMatch({ demandId: demand.id, resourceId: r1.id, conclusion: "待补资料" });
  const m2 = data.saveMatch({ demandId: demand.id, resourceId: r1.id, conclusion: "符合" });
  assert.equal(m1.id, m2.id);
  assert.equal(data.state.matches.filter((m) => m.demandId === demand.id && m.resourceId === r1.id).length, 1);

  const deal = data.state.deals[0];
  data.attachResourceToDeal(deal.id, r2.id, m2.id);
  assert.ok(deal.candidateResourceIds.includes(r2.id));
  assert.equal(m2.dealId, deal.id);
});

test("5. saveIntentEvent 可在需求与撮合单上登记并更新意向状态", () => {
  const demand = data.state.demands[1];
  const ev = data.saveIntentEvent("demand", demand.id, { type: "看机房", status: "提出", note: "想看新疆机房" });
  assert.equal(ev.type, "看机房");
  const updated = data.saveIntentEvent("demand", demand.id, { id: ev.id, status: "预约", scheduledAt: "2026-12-05" });
  assert.equal(updated.status, "预约");
  assert.equal(demand.intentEvents.find((x) => x.id === ev.id).scheduledAt, "2026-12-05");
});

test("6. saveDemand 切为 '无效·暂停' 未填原因时拦截，填原因后成功保存", () => {
  assert.throws(() => data.saveDemand({ customerName: "无效单", status: "无效·暂停", invalidReason: "   " }), /必须填写原因/);
  const saved = data.saveDemand({ customerName: "无效单", status: "无效·暂停", invalidReason: "预算不匹配已放弃" });
  assert.equal(saved.status, "无效·暂停");
  assert.equal(saved.invalidReason, "预算不匹配已放弃");
});

test("7. saveSettings 持久化 hideDemo、lowBudgetThreshold 与 lowBudgetBasis", () => {
  data.saveSettings({ hideDemo: true, lowBudgetThreshold: 80000, lowBudgetBasis: "total", netIncomeTarget: 2000000 });
  assert.equal(data.state.settings.hideDemo, true);
  assert.equal(data.state.settings.lowBudgetThreshold, 80000);
  assert.equal(data.state.settings.lowBudgetBasis, "total");
  assert.equal(data.state.settings.netIncomeTarget, 2000000);
});
