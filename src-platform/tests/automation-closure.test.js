import test from "node:test";
import assert from "node:assert/strict";
import {
  state,
  saveDemand,
  saveResource,
  saveDeal,
  updateDealStage,
  deductResourceStockForDeal,
  renewResourceValidity,
  buildDealFollowUpText
} from "../data.js";

test("deductResourceStockForDeal deducts rentable machines once, clamps at 0, and recovers on return + renew", () => {
  const res = saveResource({
    supplierName: "自动化测试机房A",
    modelText: "H200 8卡",
    rentableMachines: 4,
    cardsPerMachine: 8,
    stock: { qty: 4, confirmedAt: "2026-12-01", sourceType: "书面证明", validUntil: "2026-12-20" }
  });
  const dem = saveDemand({
    customerName: "自动化测试买方A",
    modelText: "H200 8卡",
    machineCount: 4,
    rentMonths: 6,
    budget: 200000
  });
  const deal = saveDeal({
    title: "自动化测试单A",
    demandId: dem.id,
    primaryResourceId: res.id,
    candidateResourceIds: [res.id],
    stage: 7,
    contract: { quantity: 4, leaseMonths: 6 }
  });

  const first = deductResourceStockForDeal(deal.id);
  assert.equal(first.skipped, false);
  assert.equal(first.deducted, 4);
  assert.equal(first.before, 4);
  assert.equal(first.after, 0);

  const liveRes = state.resources.find((r) => r.id === res.id);
  assert.equal(liveRes.rentableMachines, 0);
  assert.equal(liveRes.rentableCards, 0);
  assert.equal(liveRes.stock.qty, 0);
  assert.equal(liveRes.stock.status, "暂不可用");

  // Second call must be idempotent (never double-deduct)
  const second = deductResourceStockForDeal(deal.id);
  assert.equal(second.skipped, true);
  assert.equal(second.reason, "already_deducted");

  // Simulate machine return to pool + renew validity -> status recovers automatically
  liveRes.rentableMachines = 4;
  liveRes.rentableCards = 32;
  liveRes.stock.qty = 4;
  renewResourceValidity(liveRes.id, 7);
  assert.equal(liveRes.stock.status, "可租");
});

test("updateDealStage closed restores demand back to matchable pool when restoreDemand is checked and no other open deal exists", () => {
  const dem = saveDemand({
    customerName: "自动化测试买方B",
    modelText: "RTX 4090 8卡",
    machineCount: 2,
    rentMonths: 3,
    budget: 80000,
    status: "已转撮合单"
  });
  const deal1 = saveDeal({
    title: "测试商机B-1",
    demandId: dem.id,
    stage: 3
  });
  const deal2 = saveDeal({
    title: "测试商机B-2",
    demandId: dem.id,
    stage: 2
  });

  // Closing deal1 while deal2 is still active should NOT restore demand yet
  updateDealStage(deal1.id, "closed", { reason: "客户嫌该机房远", restoreDemand: true });
  const liveDem = state.demands.find((d) => d.id === dem.id);
  assert.equal(liveDem.status, "已转撮合单");

  // Closing the last active deal2 with restoreDemand=true restores demand to MatchHall
  updateDealStage(deal2.id, "closed", { reason: "价格未谈拢", restoreDemand: true });
  assert.notEqual(liveDem.status, "已转撮合单");
  assert.ok(["待核验", "需求确认中"].includes(liveDem.status));

  // Backward compatibility: plain string reason still works without restoring
  const dem2 = saveDemand({
    customerName: "自动化测试买方C",
    modelText: "A100 8卡",
    machineCount: 1,
    status: "已转撮合单"
  });
  const deal3 = saveDeal({ title: "测试商机C", demandId: dem2.id, stage: 1 });
  updateDealStage(deal3.id, "closed", "客户取消项目");
  assert.equal(state.demands.find((d) => d.id === dem2.id).status, "已转撮合单");
});

test("buildDealFollowUpText generates natural stage-aware WeChat follow-ups without forbidden brokerage words", () => {
  const forbidden = /锁货|锁库存|锁量|锁定|保证现货/;
  const cases = [
    { deal: { stage: 2, title: "测试单1" }, demand: { customerName: "星辰AI", modelText: "H200 8卡" }, staleDays: 4 },
    { deal: { stage: 4, poc: { status: "试机中" } }, demand: { customerName: "云帆模型", modelText: "H800 8卡" }, staleDays: 1 },
    { deal: { stage: 6 }, demand: { customerName: "数智科技", modelText: "昇腾 910B" }, staleDays: 0 },
    { deal: { stage: 8 }, demand: { customerName: "极光算力", modelText: "RTX 4090 8卡" }, staleDays: 0 }
  ];
  cases.forEach((c) => {
    const text = buildDealFollowUpText(c);
    assert.ok(text.length >= 20, "follow-up text should be substantial");
    assert.equal(forbidden.test(text), false, `forbidden phrase detected in: ${text}`);
  });
});
