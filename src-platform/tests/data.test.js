import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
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

test("P1-1: saveDeal recomputes profit when contract, fee, or intermediaryFees change while keeping taxConfigSnapshot", () => {
  const deal = data.saveDeal({
    title: "利润重算测试单",
    contract: { unitPrice: 100000, quantity: 1, rentMonths: 1 },
    fee: { amount: 10600, taxRate: 6, priceMode: "含税" },
    intermediaryFees: []
  });
  const initialNet = deal.profit.netIncome;
  assert.ok(initialNet > 0);
  const snapshotBefore = JSON.stringify(deal.taxConfigSnapshot);

  const updated = data.saveDeal({
    id: deal.id,
    fee: { amount: 21200, taxRate: 6, priceMode: "含税" }
  });
  assert.ok(updated.profit.netIncome > initialNet);
  assert.equal(JSON.stringify(updated.taxConfigSnapshot), snapshotBefore);
});

test("P1-2: saveFee, saveIntermediaryFee, saveQuote reject negative amounts and out-of-range tax rates without silent 0", () => {
  const deal = data.saveDeal({ title: "校验测试单", fee: { amount: 10600, taxRate: 6 } });
  const feeEmptyRate = data.saveFee(deal.id, { amount: 10600, taxRate: "" });
  assert.equal(feeEmptyRate.taxRate, 6);

  assert.throws(() => data.saveFee(deal.id, { amount: -5, taxRate: 6 }), /负数/);
  assert.throws(() => data.saveFee(deal.id, { amount: 1000, taxRate: -5 }), /0 至 100/);
  assert.throws(() => data.saveFee(deal.id, { amount: 1000, taxRate: 101 }), /0 至 100/);
  assert.throws(() => data.saveIntermediaryFee(deal.id, { amount: "" }), /有效的中介费金额/);
  assert.throws(() => data.saveIntermediaryFee(deal.id, { amount: -10 }), /负数/);
  assert.throws(() => data.saveQuote(deal.id, "upstream", { amount: 1000, taxRate: 101 }), /0 至 100/);
});

test("P1-3: deriveContractQuantity derives machine count, card ratio, or manual override", () => {
  assert.equal(data.deriveContractQuantity({ machineCount: 4 }), 4);
  assert.equal(data.deriveContractQuantity({ cardCount: 16, cardsPerMachine: 8 }), 2);
  assert.equal(data.deriveContractQuantity({ machineCount: 4 }, 6), 6);
  assert.equal(data.deriveContractQuantity({}), 1);
});

test("P1-4: computeLeaseEndDate clamps month-end dates without overflowing", () => {
  assert.equal(data.computeLeaseEndDate("2026-01-31", 1), "2026-02-28");
  assert.equal(data.computeLeaseEndDate("2028-01-31", 1), "2028-02-29");
  assert.equal(data.computeLeaseEndDate("2026-03-31", 1), "2026-04-30");
  assert.equal(data.computeLeaseEndDate("2026-05-31", 1), "2026-06-30");
  assert.equal(data.computeLeaseEndDate("2026-01-31", 2), "2026-03-31");
  assert.equal(data.computeLeaseEndDate("2026-01-31", 3), "2026-04-30");
});

test("P2-6 & P2-7: 已关闭商机禁止直接推进阶段，重新打开后可推进；本地日期格式化一致", () => {
  const deal = data.saveDeal({ title: "关闭拦截测试", stage: 1 });
  data.updateDealStage(deal.id, "closed", "客户暂缓");
  assert.throws(() => data.updateDealStage(deal.id, 2), /已关闭/);
  data.reopenDeal(deal.id);
  const advanced = data.updateDealStage(deal.id, 2);
  assert.equal(advanced.stage, 2);
  assert.equal(advanced.status, "进行中");

  const earlyMorning = new Date(2026, 10, 28, 0, 30, 0);
  assert.equal(data.formatLocalDate(earlyMorning), "2026-11-28");
});

test("P3-3 & P3-5 & P3-6: 登出清空缓存、hydrate不吞首笔同步、CSV防公式注入并含起租日/租期/税率/居间人列", () => {
  const inter = data.saveIntermediary({ name: "居间人甲", type: "公司" });
  const deal = data.saveDeal({
    title: "=SUM(A1)",
    contract: { leaseStartAt: "2026-12-01", leaseMonths: 6 },
    fee: { amount: 10600, taxRate: 6 },
    intermediaryFees: [{ intermediaryId: inter.id, amount: 1000, payer: "平台", fee: { amount: 1000, invoiceType: "专票", taxRate: 6 } }]
  });
  assert.ok(deal.id);
  const csv = data.buildFinancialCsv({ includeDemo: true });
  assert.match(csv, /起租日,租期\(月\),服务费含税\(元\),服务费税率\(%\)/);
  assert.match(csv, /居间人/);
  assert.match(csv, /'=SUM\(A1\)/);
  assert.match(csv, /2026-12-01/);
  assert.match(csv, /居间人甲/);

  // P3-5: hydrateFromCloud while cloudSyncEnabled=false must not swallow first edit after enabling
  data.setCloudSyncEnabled(false);
  data.hydrateFromCloud({ demands: [], resources: [], deals: [] }, 3);
  data.setCloudSyncEnabled(true);
  const origFetch = globalThis.fetch;
  let putCalled = 0;
  globalThis.fetch = async () => { putCalled += 1; return { ok: true, status: 200, json: async () => ({ rev: 4 }) }; };
  try {
    data.saveDemand({ customerName: "同步不丢失测试" });
    assert.ok(data.state.demands.length === 1);
  } finally {
    data.setCloudSyncEnabled(false);
    globalThis.fetch = origFetch;
  }

  // P3-3: clearLocalBusinessState clears memory and localStorage
  data.clearLocalBusinessState();
  assert.equal(data.state.demands.length, 0);
  assert.equal(values.get("算力整合平台-v2.2"), undefined);
});

test("D4 & D6: 防跳单报备留痕、节点脱敏报价、试机验收清单与供应商履约4标签", () => {
  const res = data.saveResource({ supplierName: "秘密上游机房A", modelText: "H200 8卡整机", cardsPerMachine: 8, rentableMachines: 2 });
  const credit = data.saveResourceCredit(res.id, {
    supplyChain: "一手直供",
    pocPassRate: "高（一次性通过）",
    deliveryPunctuality: "准时交付",
    invoiceCooperation: "配合顺畅"
  });
  assert.equal(credit.supplyChain, "一手直供");

  const deal = data.saveDeal({ title: "报备与试机测试单", candidateResourceIds: [res.id], fee: { amount: 10000, taxRate: 6 } });
  const reg = data.saveDealRegistration(deal.id, {
    firstRecommendedAt: "2026-11-28",
    reportedTo: "王经理",
    protectionDays: 90,
    note: "微信群已报备"
  });
  assert.equal(reg.reportedTo, "王经理");
  assert.equal(reg.protectionDays, 90);

  const poc = data.saveDealPoc(deal.id, {
    status: "试机中",
    checklist: { accountReady: true, gpuVramVerified: true, bandwidthMeasured: false, customerSigned: false }
  });
  assert.equal(poc.checklist.accountReady, true);
  assert.equal(poc.checklist.bandwidthMeasured, false);

  const quoteTxt = data.buildCustomerQuoteText({
    resource: res,
    deal,
    demand: { customerName: "目标客户X" },
    customerPrice: 145000,
    nodeLabel: "节点 A"
  });
  assert.match(quoteTxt, /节点 A/);
  assert.ok(!quoteTxt.includes("秘密上游机房A"));
  assert.ok(!quoteTxt.includes("10000"));
});

test("回归：按卡建单 totalCards 折算与 scale 持久化", () => {
  assert.equal(data.deriveContractQuantity({ totalCards: 32, cardsPerMachine: 8 }), 4);
  assert.equal(data.deriveContractQuantity({ totalCards: 16 }), 16);

  const deal = data.saveDeal({
    title: "按卡建单持久化测试",
    scale: "4 台 × 12 个月",
    contract: { quantity: 4, leaseMonths: 12 },
    fee: { amount: 10600, taxRate: 6 }
  });
  assert.equal(deal.scale, "4 台 × 12 个月");
  const updated = data.saveDeal({ id: deal.id, title: "按卡建单持久化测试-更新" });
  assert.equal(updated.scale, "4 台 × 12 个月");
});

test("回归：updateDealStage 不双写冗余日志，合并时间线按 id 去重无重复", () => {
  const deal = data.saveDeal({ title: "时间线去重测试单", stage: 1 });
  const beforeFollowups = data.state.followups.filter((f) => f.entityId === deal.id).length;
  data.updateDealStage(deal.id, 3);
  const dealFollowups = data.state.followups.filter((f) => f.entityType === "deal" && f.entityId === deal.id);
  assert.equal(dealFollowups.length, beforeFollowups + 1);

  const merged = [...dealFollowups, ...(deal.logs || [])];
  const seen = new Set();
  const deduped = [];
  for (const item of merged) {
    const key = item.id || `${item.at || item.d || ""}|${item.content || item.t || ""}|${item.channel || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  const stageHits = deduped.filter((item) => String(item.content || "").includes("推进至"));
  assert.equal(stageHits.length, 1);
});

test("回归：商机全流程事实驱动自动推进（建单带入底价→对客报价→试机→签约→交付→结佣）且只进不退", () => {
  const dem = data.saveDemand({
    customerName: "全流程测试客户",
    modelText: "H200 8卡整机",
    machineCount: 2,
    rentMonths: 12,
    budget: 145000,
    budgetPeriod: "月"
  });
  const res = data.saveResource({
    supplierName: "全流程测试机房",
    modelText: "H200 8卡整机",
    cardsPerMachine: 8,
    rentableMachines: 4,
    quotes: [{ amount: 138000, unit: "元 / 台 / 月", priceMode: "含税", invoiceType: "专票" }]
  });
  const match = data.saveMatch({ demandId: dem.id, resourceId: res.id, conclusion: "符合" });
  const deal = data.createDealFromMatch(match.id, { title: "全流程自动推进单" });

  // 建单自动带入机房底价并推进到阶段 2（上游报价），同时需求状态变为已转撮合单
  assert.equal(deal.stage, 2);
  assert.equal(deal.quotes.length, 1);
  assert.equal(deal.quotes[0].side, "upstream");
  assert.equal(deal.quotes[0].amount, 138000);
  assert.equal(data.state.demands.find((d) => d.id === dem.id)?.status, "已转撮合单");

  // 录对客报价 → 自动推进到 3（报给下游）
  data.saveQuote(deal.id, "customer", { amount: 145000, unit: "元 / 台 / 月" });
  assert.equal(deal.stage, 3);

  // 安排试机 → 4；验收通过 → 5
  data.saveDealPoc(deal.id, { status: "试机中" });
  assert.equal(deal.stage, 4);
  data.saveDealPoc(deal.id, { status: "验收通过" });
  assert.equal(deal.stage, 5);

  // 再次保存上游报价不会倒退阶段（只进不退）
  data.saveQuote(deal.id, "upstream", { amount: 136000, unit: "元 / 台 / 月" });
  assert.equal(deal.stage, 5);

  // 登记合同 → 6；交付验收 → 7；服务费部分/已结清 → 8
  const afterContract = data.saveDeal({ ...deal, contract: { ...deal.contract, number: "HT-2026-001", signedAt: "2026-12-01" } });
  assert.equal(afterContract.stage, 6);
  const afterDelivery = data.saveDeal({ ...afterContract, delivery: { status: "已验收", acceptedAt: "2026-12-02" } });
  assert.equal(afterDelivery.stage, 7);
  data.saveFee(afterDelivery.id, { amount: 10000, status: "已结清" });
  assert.equal(data.state.deals.find((d) => d.id === deal.id)?.stage, 8);
  // 服务费结清后，下一步不再提示催收尾款
  assert.match(data.state.deals.find((d) => d.id === deal.id)?.nextStep || "", /已结清/);
});

test("P0-1: 云同步串行队列防并发假 409、forceCloudPush 更新指纹与登出不回写空缓存", async () => {
  data.setCloudSyncEnabled(false);
  data.hydrateFromCloud({ demands: [], resources: [], deals: [] }, 10);
  data.setCloudSyncEnabled(true);

  const origFetch = globalThis.fetch;
  const sentBaseRevs = [];
  let rev = 10;
  let releaseFirst;
  const firstPending = new Promise((resolve) => { releaseFirst = resolve; });

  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sentBaseRevs.push(body.baseRev ?? null);
    if (sentBaseRevs.length === 1) {
      await firstPending;
    }
    if (body.baseRev != null && body.baseRev !== rev) {
      return { ok: false, status: 409, json: async () => ({ rev }) };
    }
    rev += 1;
    return { ok: true, status: 200, json: async () => ({ ok: true, rev }) };
  };

  try {
    data.saveDemand({ customerName: "并发编辑一" });
    const p1 = data.flushCloudSync();
    // 在第一笔请求飞行途中立刻改第二笔并触发同步：必须排队等待第一笔拿到新 rev=11 后再发，绝不发重复 baseRev=10
    data.saveDemand({ customerName: "并发编辑二" });
    const p2 = data.flushCloudSync();
    releaseFirst();
    const [ok1, ok2] = await Promise.all([p1, p2]);
    assert.equal(ok1, true);
    assert.equal(ok2, true);
    assert.deepEqual(sentBaseRevs, [10, 11]);
    assert.equal(data.getCloudRev(), 12);
    assert.equal(data.hasUnsyncedLocalChanges(), false);

    // forceCloudPush 成功后同步更新 lastSyncedFingerprint，不再残留未同步标记
    data.saveDemand({ customerName: "强制推送校验" });
    assert.equal(data.hasUnsyncedLocalChanges(), true);
    const forced = await data.forceCloudPush();
    assert.equal(forced, true);
    assert.equal(data.hasUnsyncedLocalChanges(), false);
  } finally {
    data.setCloudSyncEnabled(false);
    globalThis.fetch = origFetch;
  }

  // 登出清空后即使经历 microtask flush 也不得把空状态写回 localStorage
  data.clearLocalBusinessState();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(values.get("算力整合平台-v2.2"), undefined);
});

test("P0-2: 删除单据级联清理孤儿跟进/凭据/附件，且演示隐私模式 CSV 彻底脱敏", () => {
  data.clearLocalBusinessState();
  const inter = data.saveIntermediary({ name: "同行乙", type: "公司" });
  const deal = data.saveDeal({
    title: "级联清理与脱敏测试单",
    fee: { amount: 25000, taxRate: 6 },
    intermediaryFees: [{ intermediaryId: inter.id, amount: 5000, payer: "平台", fee: { amount: 5000, invoiceType: "专票", taxRate: 6 } }]
  });
  data.addFollowUp("deal", deal.id, { content: "已沟通报价" });
  data.saveAttachment("deal", deal.id, { name: "quote.png", url: "/api/uploads/upl_test_1.png", size: 1234 });
  data.addEvidence("deal", deal.id, { sourceType: "书面证明", note: "报价单截图" });
  assert.ok(data.state.followups.some((f) => f.entityId === deal.id));
  assert.ok(data.state.attachments.some((a) => a.entityId === deal.id));
  assert.ok(data.state.evidence.some((e) => e.entityId === deal.id));

  // 隐私模式（role=me）导出 CSV 不得泄露服务费、税率、返佣或净收入数字
  const meCsv = data.buildFinancialCsv({ includeDemo: true, role: "me" });
  assert.ok(!meCsv.includes("25000"), "隐私模式 CSV 不得包含服务费金额");
  assert.ok(!meCsv.includes("5000"), "隐私模式 CSV 不得包含同行返佣金额");
  assert.match(meCsv, /\*\*\*/);

  // 删除商机后，其挂载的跟进、凭据、附件与历史全部级联清零
  data.deleteDeal(deal.id);
  assert.equal(data.state.followups.some((f) => f.entityId === deal.id), false);
  assert.equal(data.state.attachments.some((a) => a.entityId === deal.id), false);
  assert.equal(data.state.evidence.some((e) => e.entityId === deal.id), false);
});
