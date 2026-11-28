import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  }
};

const legacySnapshot = JSON.stringify({
  role: "boss",
  up: [{ id: "old-up-1", name: "演示供应方", place: "北京", stock: "H200 八卡 2 台", price: "13.8 万/台/月" }],
  down: [{ id: "old-down-1", name: "演示客户", need: "H200 八卡 2 台长租", who: "联系人" }],
  deals: [{ id: "old-deal-1", down: "old-down-1", up: ["old-up-1"], stage: 4, buy: 13.8, sell: 14.9, unit: "万/台/月", next: "核对书面报价", due: "2026-11-30", log: [] }]
});
values.set("cuohe-test-v1", legacySnapshot);

const data = await import("../data.js?data-test=20261128");

test("migrates demo entities and role once without changing the source snapshot", () => {
  assert.equal(data.state.role, "boss");
  assert.equal(data.state.resources.length, 1);
  assert.equal(data.state.demands.length, 1);
  assert.equal(data.state.deals.length, 1);
  assert.equal(data.state.deals[0].stage, 5);
  assert.equal(data.state.demands[0].isDemo, true);
  assert.equal(values.get("cuohe-test-v1"), legacySnapshot);
  assert.equal(data.state.settings.migratedFrom, "cuohe-test-v1");
});

test("allows incomplete demands and retains immutable quote tax snapshots", () => {
  const demand = data.saveDemand({ customerName: "待补需求" });
  assert.equal(demand.status, "待核验");
  assert.ok(demand.missingFields.includes("budget"));

  const quote = data.saveQuote("old-deal-1", "upstream", {
    amount: 10000,
    priceMode: "含税",
    taxRate: 6,
    validUntil: "2027-01-01"
  });
  assert.equal(quote.version, 2);
  assert.equal(quote.taxRateSnapshot, 6);
  data.changeTaxConfig({ defaults: { serverRental: 9 } });
  assert.equal(quote.taxRateSnapshot, 6);
  assert.equal(data.state.deals[0].quotes.filter((item) => item.side === "upstream" && item.status !== "已被新版本取代").length, 1);
});

test("requires a reason for closure and writes stage changes to history", () => {
  assert.throws(() => data.updateDealStage("old-deal-1", "closed", ""), /填写原因/);
  const deal = data.updateDealStage("old-deal-1", 6);
  assert.equal(deal.stage, 6);
  assert.ok(deal.logs.some((item) => item.content.includes("推进至")));
  assert.ok(data.state.fieldHistory.some((item) => item.entityId === "old-deal-1" && item.field === "stage"));
});

test("keeps a deal tax snapshot when global defaults change and requires the boss view to edit defaults", () => {
  data.saveFee("old-deal-1", { amount: 10600, priceMode: "含税", taxRate: 6 });
  const originalSnapshot = JSON.stringify(data.state.deals[0].taxConfigSnapshot);
  data.changeTaxConfig({ incomeTaxRate: 0 });
  data.saveIntermediaryFee("old-deal-1", {
    amount: 1000,
    priceMode: "含税",
    invoiceType: "无票",
    taxRate: 0,
    taxBearer: "平台",
    pointRate: 3
  });
  assert.equal(JSON.stringify(data.state.deals[0].taxConfigSnapshot), originalSnapshot);

  data.state.role = "me";
  assert.throws(() => data.changeTaxConfig({ incomeTaxRate: 20 }), /老板或财务视角/);
  data.state.role = "boss";
});

test("an expired stock confirmation overrides a previous written-confirmation label", () => {
  const resource = data.saveResource({
    id: "expired-stock",
    supplierName: "演示供应方",
    stock: { status: "书面已确认", confirmedAt: "2026-01-01", validUntil: "2026-01-02", evidenceId: "expired" }
  });
  assert.equal(resource.stockStatus, "已过期");
  assert.ok(resource.missingFields.includes("machineSpec.cpu"));
  assert.ok(resource.missingFields.includes("minRentalUnit"));
});

test("written stock confirmation and written quote drive status without evidence files", () => {
  const resource = data.saveResource({
    id: "written-stock",
    supplierName: "书面确认供应方",
    stockConfirmMethod: "书面材料",
    stock: { qty: 2, confirmedAt: "2026-11-01", validUntil: "2027-11-01" },
    quotes: [{ id: "q-written", amount: 100000, unit: "元 / 台 / 月", priceMode: "含税", taxRate: 13, sourceType: "书面证明", validUntil: "2027-01-01" }]
  });
  assert.equal(resource.stockStatus, "可租");
  assert.equal(resource.stockConfirmationStatus, "书面已确认");
  assert.equal(resource.quotes[0].status, "有效");
  assert.equal(resource.verifiedStatus, "已书面核验");
  const oral = data.saveResource({
    id: "oral-stock",
    supplierName: "口头确认供应方",
    stockConfirmMethod: "口头确认",
    stock: { qty: 1, confirmedAt: "2026-11-01", validUntil: "2027-11-01" }
  });
  assert.equal(oral.stockStatus, "待确认");
  assert.equal(oral.stockConfirmationStatus, "口头确认待书面");
});

test("keeps personal intermediary tax assumptions separate from company defaults", () => {
  const company = data.saveIntermediary({ name: "测试公司中介", type: "公司" });
  const person = data.saveIntermediary({ name: "测试个人中介", type: "个人" });
  assert.equal(company.defaultTaxRate, data.state.taxConfig.defaults.companyIntermediary);
  assert.equal(person.defaultTaxRate, null);
  assert.equal(person.defaultTaxRateRange.min, data.state.taxConfig.defaults.individualWithInvoiceMin);
  assert.equal(person.defaultTaxRateRange.max, data.state.taxConfig.defaults.individualWithInvoiceMax);
});

test("allows the boss view to maintain the persistent GPU and NPU model catalog", () => {
  const catalog = JSON.parse(JSON.stringify(data.state.settings.modelCatalog));
  catalog.GPU.TestBrand = { TestSeries: ["Test Model 1G"] };
  data.saveModelCatalog(catalog);
  assert.deepEqual(data.state.settings.modelCatalog.GPU.TestBrand.TestSeries, ["Test Model 1G"]);

  data.state.role = "me";
  assert.throws(() => data.saveModelCatalog(catalog), /老板或财务视角/);
  data.state.role = "boss";
});

test("resetDemo 只清演示保留真实；reseedDemoState 完整重建演示种子", () => {
  const oldValueBeforeReset = values.get("cuohe-test-v1");
  data.saveDemand({ customerName: "临时记录", isDemo: false });
  data.resetDemo();
  assert.ok(data.state.demands.some((d) => d.customerName === "临时记录"));
  assert.ok(data.state.demands.every((d) => !d.isDemo));
  data.reseedDemoState();
  assert.equal(data.state.demands.length, 1);
  assert.equal(values.get("cuohe-test-v1"), oldValueBeforeReset);
});
