import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_QUICK_PHRASES,
  buildGroupSourcingText,
  buildMultiNodeCompareText,
  computeQuickFollowUpDate,
  getDealLastActivityAt,
  isStaleDeal,
  getStaleDeals,
  isDemandUntouched,
  findDuplicateRecords,
  getEntityProfile,
  buildDailyBriefText,
  convertComputeUnitPrices,
  getDemandMissingFields,
  getResourceMissingFields,
  buildInternalSettlementText,
  buildIntermediarySettlementText,
  buildCustomerQuoteText
} from "../data.js";

test("DEFAULT_QUICK_PHRASES 含 4 条默认话术且不含违禁词", () => {
  assert.equal(DEFAULT_QUICK_PHRASES.length, 4);
  for (const item of DEFAULT_QUICK_PHRASES) {
    assert.ok(item.title && item.content);
    assert.ok(!/(锁货|锁库存|锁量|保证现货)/.test(item.content));
  }
});

test("buildGroupSourcingText 脱敏移除客户名称与联系方式", () => {
  const text = buildGroupSourcingText({
    customerName: "秘密AI实验室有限公司",
    contacts: [{ name: "张三", phone: "13912345678", wechat: "secret_wx" }],
    customerBrand: "NVIDIA",
    modelText: "H200 8卡",
    machineCount: 4,
    totalCards: 32,
    rentMonths: 6,
    region: { province: "新疆维吾尔自治区", city: "克拉玛依市" },
    networkNeed: "需多机高速互联（IB / RoCE）",
    invoiceRequirement: "专票",
    budget: 500000,
    budgetPeriod: "月",
    purpose: "大模型预训练"
  });
  assert.ok(!text.includes("秘密AI实验室"));
  assert.ok(!text.includes("张三"));
  assert.ok(!text.includes("13912345678"));
  assert.ok(!text.includes("secret_wx"));
  assert.ok(text.includes("H200 8卡"));
  assert.ok(text.includes("4 台 / 32 卡"));
  assert.ok(text.includes("专票"));
});

test("buildMultiNodeCompareText 脱敏移除供应商名称、底价与同行名称", () => {
  const resources = [
    {
      id: "r1",
      supplierName: "秘密机房一号",
      region: { province: "新疆", city: "克拉玛依" },
      modelText: "H200 8卡",
      cardsPerMachine: 8,
      rentableMachines: 4,
      deliveryMode: "现货即时开机",
      paymentMethod: "押一付三",
      rentTerm: "6个月起",
      invoiceType: "专票",
      quotes: [{ amount: 120000, unit: "元 / 台 / 月" }]
    },
    {
      id: "r2",
      supplierName: "隐藏代理商二号",
      region: { province: "宁夏", city: "中卫" },
      modelText: "H200 8卡",
      cardsPerMachine: 8,
      rentableMachines: 2,
      deliveryMode: "3天内交付",
      paymentMethod: "季付",
      rentTerm: "3个月起",
      invoiceType: "专票",
      quotes: [{ amount: 125000, unit: "元 / 台 / 月" }]
    }
  ];
  const text = buildMultiNodeCompareText(resources, {
    demand: { customerName: "某智算客户", modelText: "H200 8卡", rentMonths: 6 },
    customPrices: { r1: 145000, r2: 149000 }
  });
  assert.ok(text.includes("节点 A"));
  assert.ok(text.includes("节点 B"));
  assert.ok(text.includes("145,000"));
  assert.ok(text.includes("149,000"));
  assert.ok(!text.includes("秘密机房一号"));
  assert.ok(!text.includes("隐藏代理商二号"));
  assert.ok(!text.includes("120,000"));
  assert.ok(!text.includes("125,000"));
});

test("computeQuickFollowUpDate 正确计算明天、3天后与下周一", () => {
  const friday = new Date(2026, 10, 27); // 2026-11-27 周五
  assert.equal(computeQuickFollowUpDate("tomorrow", friday), "2026-11-28");
  assert.equal(computeQuickFollowUpDate("plus3", friday), "2026-11-30");
  assert.equal(computeQuickFollowUpDate("nextMonday", friday), "2026-11-30");

  const monday = new Date(2026, 10, 23); // 2026-11-23 周一 -> 下周一 2026-11-30
  assert.equal(computeQuickFollowUpDate("nextMonday", monday), "2026-11-30");

  const sunday = new Date(2026, 10, 29); // 2026-11-29 周日 -> 明天周一 2026-11-30
  assert.equal(computeQuickFollowUpDate("nextMonday", sunday), "2026-11-30");
});

test("沉睡商机与未跟进需求判定逻辑", () => {
  const ref = new Date("2026-11-29T12:00:00Z");
  const deals = [
    { id: "d1", title: "沉睡商机A", stage: 2, status: "进行中", updatedAt: "2026-11-24T10:00:00Z", logs: [] },
    { id: "d2", title: "有新跟进商机B", stage: 3, status: "进行中", updatedAt: "2026-11-24T10:00:00Z", logs: [{ at: "2026-11-28T10:00:00Z" }] },
    { id: "d3", title: "已关闭商机C", stage: 2, status: "已关闭", updatedAt: "2026-11-20T10:00:00Z", logs: [] }
  ];
  assert.equal(getDealLastActivityAt(deals[1], []), "2026-11-28T10:00:00Z");
  assert.equal(isStaleDeal(deals[0], 3, ref, []), true);
  assert.equal(isStaleDeal(deals[1], 3, ref, []), false);
  assert.equal(isStaleDeal(deals[2], 3, ref, []), false);

  const stale = getStaleDeals(deals, { days: 3, referenceDate: ref, followups: [] });
  assert.equal(stale.length, 1);
  assert.equal(stale[0].deal.id, "d1");
  assert.equal(stale[0].staleDays, 5);

  assert.equal(isDemandUntouched({ id: "dem1", status: "待核验", updatedAt: "2026-11-25T10:00:00Z" }, 3, ref, []), true);
  assert.equal(isDemandUntouched({ id: "dem2", status: "已转撮合单", updatedAt: "2026-11-20T10:00:00Z" }, 3, ref, []), false);
});

test("findDuplicateRecords 录单防重匹配", () => {
  const demands = [
    { id: "dem1", customerName: "上海星辰大模型有限公司", modelText: "H200 8卡" },
    { id: "dem2", customerName: "北京测试公司", modelText: "4090" }
  ];
  const dupDem = findDuplicateRecords("demand", { customerName: "星辰大模型", modelText: "H200" }, { demands });
  assert.equal(dupDem.length, 1);
  assert.equal(dupDem[0].id, "dem1");
  assert.equal(dupDem[0].reason, "同客户 + 相似型号");

  const resources = [
    { id: "r1", supplierName: "克拉玛依智算中心", modelText: "4090 8卡" },
    { id: "r2", supplierName: "克拉玛依智算中心", modelText: "H200 8卡" }
  ];
  const dupRes = findDuplicateRecords("resource", { supplierName: "克拉玛依智算", modelText: "H200 8卡" }, { resources });
  assert.equal(dupRes.length, 2);
  assert.equal(dupRes[0].id, "r2");
  assert.equal(dupRes[0].reason, "同供应方 + 同型号");
});

test("getEntityProfile 零新表聚合联系人、需求、货源与商机", () => {
  const dataState = {
    demands: [{ id: "dem1", customerName: "星辰科技", contacts: [{ name: "李总", phone: "13800001234", wechat: "xingchen_li" }] }],
    resources: [{ id: "res1", supplierName: "西部机房", contacts: [{ name: "王工", phone: "13900005678" }] }],
    deals: [{ id: "deal1", title: "星辰科技 H200", demandId: "dem1", primaryResourceId: "res1", candidateResourceIds: ["res1"], intermediaryFees: [] }],
    intermediaries: [],
    contacts: [],
    quoteDispatchLogs: [{ id: "ql1", customerName: "星辰科技", spec: "H200", price: 145000 }]
  };
  const profileByPhoneSuffix = getEntityProfile({ phone: "1234" }, { dataState });
  assert.equal(profileByPhoneSuffix.demands.length, 1);
  assert.equal(profileByPhoneSuffix.deals.length, 1);
  assert.equal(profileByPhoneSuffix.quoteLogs.length, 1);
  assert.equal(profileByPhoneSuffix.contacts.length, 1);
});

test("buildDailyBriefText 与 convertComputeUnitPrices 计算准确", () => {
  const brief = buildDailyBriefText({
    includeMoney: false,
    referenceDate: new Date("2026-11-29T10:00:00"),
    dataState: {
      demands: [{ id: "d1", createdAt: "2026-11-29T09:00:00" }],
      resources: [],
      deals: [{ id: "dl1", title: "测试单", stage: 1, status: "进行中", updatedAt: "2026-11-20T09:00:00", nextStepDue: "2026-11-28", logs: [] }],
      followups: []
    }
  });
  assert.ok(brief.includes("今日新增：需求 1 条 · 货源 0 批"));
  assert.ok(brief.includes("已超期 1 笔 · 沉睡（>3天未更新）1 笔"));

  const conv = convertComputeUnitPrices({ value: 144000, fromUnit: "machine_month", cardsPerMachine: 8, hoursPerMonth: 720 });
  assert.equal(conv.machineMonth, 144000);
  assert.equal(conv.cardMonth, 18000);
  assert.equal(conv.cardHour, 25);
  assert.equal(conv.machineYear, 1728000);
});

test("buildGroupSourcingText 支持 hideBudget 隐藏预算，且 getDemandMissingFields / getResourceMissingFields 返回待补项", () => {
  const masked = buildGroupSourcingText({
    customerName: "秘密客户",
    modelText: "H200 8卡",
    budget: 500000,
    budgetPeriod: "月"
  }, { hideBudget: true });
  assert.ok(!masked.includes("500,000"));
  assert.ok(masked.includes("预算一单一议"));

  const dMissing = getDemandMissingFields({ customerName: "测试客户", modelText: "4090" });
  assert.ok(dMissing.includes("用途"));
  assert.ok(dMissing.includes("预算"));
  assert.ok(dMissing.includes("数量规模"));

  const rMissing = getResourceMissingFields({ supplierName: "华东算力", modelText: "H100" });
  assert.ok(rMissing.includes("付款方式"));
  assert.ok(rMissing.includes("书面报价单"));
});

test("双版结款对账单：内部财务版完整清晰，合作同行核对单严格脱敏不泄密", () => {
  const deal = {
    title: "星辰科技 H200 撮合单",
    contract: { number: "HT-2026-01", leaseMonths: 6, leaseStartAt: "2026-12-01", leaseEndAt: "2027-05-31" },
    delivery: { status: "已验收" },
    fee: { amount: 24000, payer: "客户", priceMode: "含税", invoiceType: "专票", status: "已约定·待结算", nodes: [{ name: "首期", amount: 24000, plannedAt: "2026-12-10", status: "未到期", invoiceStatus: "未开" }] },
    intermediaryFees: [{ id: "if1", intermediaryId: "int1", role: "渠道", payer: "平台", fee: { amount: 6000, method: "固定", priceMode: "含税", invoiceType: "专票", taxBearer: "中介", unit: "元 / 单", status: "已约定" } }]
  };
  const demand = { customerName: "星辰科技", modelText: "H200 8卡", rentMonths: 6 };
  const resources = [{ id: "r1", supplierName: "保密上游机房" }];
  const intermediaries = [{ id: "int1", name: "老王算力渠道" }, { id: "int2", name: "另一家渠道" }];
  const profit = { serviceFeeNetAmount: 22641.51, vatPayableAmount: 1018.87, surchargeAmount: 122.26, incomeTaxAmount: 420.38, netIncome: 14500, netProfitMargin: 0.604 };

  const internalText = buildInternalSettlementText({ deal, demand, resources, intermediaries, profit, canSeeNet: true });
  assert.ok(internalText.includes("内部财务结算对账单"));
  assert.ok(internalText.includes("24,000.00"));
  assert.ok(internalText.includes("14,500.00"));
  assert.ok(internalText.includes("老王算力渠道"));

  const partnerText = buildIntermediarySettlementText({ deal, demand, entry: deal.intermediaryFees[0], intermediary: intermediaries[0] });
  assert.ok(partnerText.includes("合作渠道结算核对单"));
  assert.ok(partnerText.includes("老王算力渠道"));
  assert.ok(partnerText.includes("6,000.00"));
  assert.ok(!partnerText.includes("24,000"));
  assert.ok(!partnerText.includes("14,500"));
  assert.ok(!partnerText.includes("保密上游机房"));
  assert.ok(!partnerText.includes("另一家渠道"));
  assert.ok(!partnerText.includes("星辰科技"));
});

test("回归：对客报价文案在未填费用包含项与空地域时绝不暴露 {} 或空冒号", () => {
  const text = buildCustomerQuoteText({
    resource: { modelText: "H200 8卡", feeInclusions: {}, region: "" },
    customerPrice: 145000
  });
  assert.ok(!text.includes("{}"));
  assert.ok(text.includes("机房区域：待确认"));
});

test("一屏快建与万能录单：不含违禁词且立项建单自动带入明日跟进与更新需求状态", async () => {
  const fs = await import("node:fs");
  const forbidden = /(锁货|锁库存|锁量|锁定|保证现货)/;
  const recordVue = fs.readFileSync(new URL("../components/RecordDrawer.vue", import.meta.url), "utf8");
  const newDealVue = fs.readFileSync(new URL("../views/NewDealView.vue", import.meta.url), "utf8");
  assert.ok(!forbidden.test(recordVue), "RecordDrawer.vue 不得包含违禁词");
  assert.ok(!forbidden.test(newDealVue), "NewDealView.vue 不得包含违禁词");

  const { saveDemand, saveResource, saveMatch, createDealFromMatch, computeQuickFollowUpDate } = await import("../data.js");
  const dem = saveDemand({ customerName: "极速建单客户", modelText: "H200 8卡", machineCount: 2, rentMonths: 6, budget: 300000, budgetPeriod: "月" });
  const res = saveResource({ supplierName: "极速建单机房", modelText: "H200 8卡", cardsPerMachine: 8, rentableMachines: 4, quotes: [{ amount: 135000, unit: "元 / 台 / 月", status: "草稿" }] });
  const match = saveMatch({ demandId: dem.id, resourceId: res.id, conclusion: "符合", hardFilterResult: "符合硬条件", dimensions: [] });
  const tomorrow = computeQuickFollowUpDate("tomorrow");
  const deal = createDealFromMatch(match.id, {
    title: `${dem.customerName} · H200 8卡`,
    primaryResourceId: res.id,
    candidateResourceIds: [res.id],
    nextStepDue: tomorrow,
    nextFollowUpAt: tomorrow
  });
  assert.equal(deal.demandId, dem.id);
  assert.equal(deal.primaryResourceId, res.id);
  assert.equal(deal.nextStepDue, tomorrow);
  assert.equal(dem.status, "已转撮合单");
});

test("在租台账闭环：无违禁词、租期到期日计算、退租回流货源与续租新单隔离", async () => {
  const fs = await import("node:fs");
  const forbidden = /(锁货|锁库存|锁量|锁定|保证现货)/;
  for (const rel of [
    "../views/ActiveLeasesView.vue",
    "../views/DealDetailView.vue",
    "../views/DashboardView.vue",
    "../views/DealBoardView.vue"
  ]) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.ok(!forbidden.test(src), `${rel} 不得包含违禁词`);
  }

  const { saveResource, saveDeal, computeLeaseEndDate } = await import("../data.js");
  assert.equal(computeLeaseEndDate("2026-01-31", 1), "2026-02-28");

  const res = saveResource({ supplierName: "在租回流机房", modelText: "H200 8卡", cardsPerMachine: 8, rentableMachines: 2, listingStatus: "上架" });
  const phase1 = saveDeal({
    title: "在租一期单",
    primaryResourceId: res.id,
    candidateResourceIds: [res.id],
    stage: 8,
    delivery: { status: "已验收", acceptedAt: "2026-06-01" },
    contract: { leaseStartAt: "2026-06-01", leaseMonths: 6, leaseEndAt: computeLeaseEndDate("2026-06-01", 6), quantity: 2 }
  });
  assert.equal(phase1.contract.leaseEndAt, "2026-12-01");

  const phase2 = saveDeal({
    title: `${phase1.title}（续租）`,
    parentDealId: phase1.id,
    primaryResourceId: res.id,
    candidateResourceIds: [res.id],
    stage: 7,
    delivery: { status: "已验收", acceptedAt: "2026-12-02" },
    contract: { leaseStartAt: "2026-12-02", leaseMonths: 6, leaseEndAt: computeLeaseEndDate("2026-12-02", 6), quantity: 2 }
  });
  const updatedPhase1 = saveDeal({ ...phase1, leaseState: "renewed", renewedToDealId: phase2.id });
  assert.equal(updatedPhase1.leaseState, "renewed");
  assert.equal(phase2.parentDealId, phase1.id);
  assert.equal(phase2.contract.leaseEndAt, "2027-06-02");

  const returned = saveResource({ ...res, rentableMachines: res.rentableMachines + 2, rentableCards: (res.rentableMachines + 2) * 8 });
  assert.equal(returned.rentableMachines, 4);
});

test("群聊撞单改价识别与老记录一键增量合并：区分重复刷屏与报价变动并保留来源群名", async () => {
  const { saveResource, saveDemand, saveIntermediary, findDuplicateRecords, mergeBatchLeadIntoExisting } = await import("../data.js");

  const existingRes = saveResource({
    supplierName: "西北云算机房",
    modelText: "H200 8卡",
    cardsPerMachine: 8,
    rentableMachines: 4,
    contacts: [{ name: "张总", wechat: "zhang_nw88", phone: "" }],
    quotes: [{ id: "q_init", amount: 138000, unit: "元 / 台 / 月", priceMode: "含税", invoiceType: "专票", version: 1, status: "草稿" }]
  });

  // 1) 同微信号、同型号、同价格 -> 判定为重复刷屏 (exactSame: true, priceChanged: false)
  const sameDup = findDuplicateRecords("resource", {
    supplierName: "算力张总",
    modelText: "H200 8卡",
    quoteAmount: 138000,
    contacts: [{ name: "张总", wechat: "zhang_nw88" }]
  });
  assert.ok(sameDup.length >= 1);
  assert.equal(sameDup[0].id, existingRes.id);
  assert.equal(sameDup[0].exactSame, true);
  assert.equal(sameDup[0].priceChanged, false);

  // 2) 同微信号、同型号、降价至 132000 -> 判定为报价变动 (priceChanged: true)
  const changedDup = findDuplicateRecords("resource", {
    supplierName: "算力张总",
    modelText: "H200 8卡",
    quoteAmount: 132000,
    contacts: [{ name: "张总", wechat: "zhang_nw88", phone: "13900139999" }]
  });
  assert.equal(changedDup[0].id, existingRes.id);
  assert.equal(changedDup[0].priceChanged, true);
  assert.equal(changedDup[0].currentAmount, 138000);

  // 3) 一键更新老货源：旧报价标记取代、新增 v2 报价、补齐手机号并记录来源群名
  const updatedRes = mergeBatchLeadIntoExisting("resource", existingRes.id, {
    rentableMachines: 6,
    cardsPerMachine: 8,
    quoteAmount: 132000,
    quoteUnit: "元 / 台 / 月",
    priceMode: "含税",
    invoiceType: "专票",
    contacts: [{ name: "张总", wechat: "zhang_nw88", phone: "13900139999" }]
  }, { sourceGroup: "京津冀算力群" });
  assert.equal(updatedRes.rentableMachines, 6);
  assert.equal(updatedRes.sourceGroup, "京津冀算力群");
  assert.equal(updatedRes.contacts[0].phone, "13900139999");
  assert.equal(updatedRes.quotes.length, 2);
  assert.equal(updatedRes.quotes[0].status, "已被新版本取代");
  assert.equal(updatedRes.quotes[1].amount, 132000);
  assert.equal(updatedRes.quotes[1].version, 2);

  // 4) 同行名片按微信号查重与增量补齐
  const peer = saveIntermediary({ name: "华东老周", channelRole: "双向合作同行", wechat: "zhou_gpu88" });
  const peerDup = findDuplicateRecords("intermediary", { name: "老周渠道", wechat: "zhou_gpu88" });
  assert.equal(peerDup[0].id, peer.id);

  // 5) 报价不变但台数变化（6台 -> 3台）应判定为 qtyChanged: true, exactSame: false，且合并时自动续期 7 天有效期
  const qtyDup = findDuplicateRecords("resource", {
    supplierName: "算力张总",
    modelText: "H200 8卡",
    rentableMachines: 3,
    quoteAmount: 132000,
    contacts: [{ name: "张总", wechat: "zhang_nw88" }]
  });
  assert.equal(qtyDup[0].id, existingRes.id);
  assert.equal(qtyDup[0].qtyChanged, true);
  assert.equal(qtyDup[0].exactSame, false);
  assert.equal(qtyDup[0].currentQty, 6);

  const renewedRes = mergeBatchLeadIntoExisting("resource", existingRes.id, {
    rentableMachines: 3,
    quoteAmount: 132000,
    contacts: [{ name: "张总", wechat: "zhang_nw88" }]
  }, { sourceGroup: "京津冀算力群" });
  assert.ok(renewedRes.stock.validUntil && renewedRes.stock.validUntil.length === 10);
  assert.ok(renewedRes.quotes[renewedRes.quotes.length - 1].validUntil >= renewedRes.stock.validUntil);

  const dem = saveDemand({ customerName: "深智大模型", modelText: "H200 8卡", machineCount: 2, budget: 260000 });
  const mergedDem = mergeBatchLeadIntoExisting("demand", dem.id, { budget: 280000, rentMonths: 6 }, { sourceGroup: "华南算力群" });
  assert.equal(mergedDem.budget, 280000);
  assert.equal(mergedDem.rentMonths, 6);
  assert.equal(mergedDem.sourceGroup, "华南算力群");
});
