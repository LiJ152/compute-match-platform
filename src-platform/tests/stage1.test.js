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

  data.reseedDemoState();
  assert.ok(data.state.demands.every((d) => d.id !== realDemand.id));

  const summary = data.importBackupData(JSON.stringify(realOnly));
  assert.equal(summary.demands, 1);
  assert.equal(data.state.demands[0].customerName, "真实测试客户");
  data.reseedDemoState();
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

test("8. buildResourceFollowUpText 在缺项时列出编号，齐全时返回确认话术", () => {
  const incomplete = data.buildResourceFollowUpText({ supplierName: "华东算力", modelText: "H100 八卡" });
  assert.match(incomplete, /1\./);
  assert.match(incomplete, /付款方式/);
  assert.match(incomplete, /电费/);

  const complete = data.buildResourceFollowUpText({
    supplierName: "克拉玛依智算",
    modelText: "H200 八卡",
    paymentMethod: "押一付三",
    deliveryMode: "现货即时开机",
    clusterNetwork: "IB 组网（多机互联）",
    feeInclusions: { electricityIncluded: true },
    minRentalUnit: "1 台",
    rentTerm: "6 个月起",
    trialSupported: true,
    contractEntity: "克拉玛依智算科技有限公司",
    invoiceType: "专票",
    quotes: [{ amount: 138000, sourceType: "书面证明", validUntil: "2027-01-01" }]
  });
  assert.match(complete, /已登记齐全/);
});

test("9. buildDemandFollowUpText 在缺项时列出用途、组网与付款偏好追问", () => {
  const text = data.buildDemandFollowUpText({ customerName: "测试客户", modelText: "4090 八卡" });
  assert.match(text, /1\./);
  assert.match(text, /预训练/);
  assert.match(text, /IB\/RoCE/);
  assert.match(text, /月结/);
});

test("10. evaluateMatch 在需求需多机高速互联且资源仅普通以太网时输出组网不符合", () => {
  const res = data.evaluateMatch(
    { customerName: "大模型训练", networkNeed: "需多机高速互联（IB / RoCE）", modelText: "H200" },
    { supplierName: "单机机房", modelText: "H200", clusterNetwork: "普通以太网（单机独立）" }
  );
  const netDim = res.dimensions.find((d) => d.dimension === "组网");
  assert.ok(netDim);
  assert.equal(netDim.conclusion, "不符合");
});

test("11. buildCustomerQuoteText 严格脱敏，不泄露供应商名称与底价", () => {
  const text = data.buildCustomerQuoteText({
    resource: {
      supplierName: "秘密上游机房公司",
      machineBrand: "超聚变",
      model: "H200 SXM 141G",
      vram: "141G",
      cardsPerMachine: 8,
      rentableMachines: 4,
      region: { province: "宁夏回族自治区", city: "中卫市" },
      deliveryMode: "现货即时开机",
      paymentMethod: "押一付三",
      trialSupported: true,
      clusterNetwork: "IB 组网（多机互联）",
      machineSpec: { cpu: "Intel 8468", memory: "2TB DDR5" }
    },
    demand: { customerName: "智语大模型" },
    customerPrice: 145000,
    customerUnit: "元 / 台 / 月",
    priceMode: "含税",
    invoiceType: "专票",
    validUntil: "2026-12-31"
  });
  assert.doesNotMatch(text, /秘密上游机房公司/);
  assert.match(text, /145,000/);
  assert.match(text, /H200 SXM 141G/);
  assert.match(text, /IB 组网/);
});

test("12. saveSettings 支持 fontSize 持久化并钳制在 12~18 之间", () => {
  data.saveSettings({ fontSize: 16 });
  assert.equal(data.state.settings.fontSize, 16);
  data.saveSettings({ fontSize: 30 });
  assert.equal(data.state.settings.fontSize, 18);
  data.saveSettings({ fontSize: 8 });
  assert.equal(data.state.settings.fontSize, 12);
});

test("13. deleteDemand / deleteResource / deleteDeal / deleteIntermediary 支持引用保护与正常删除", () => {
  data.reseedDemoState();
  const demoDeal = data.state.deals[0];
  assert.throws(() => data.deleteDemand(demoDeal.demandId), /进行中商机/);
  assert.throws(() => data.deleteResource(demoDeal.primaryResourceId), /主货源/);
  assert.throws(() => data.deleteIntermediary("int_demo_co"), /未结清返佣/);

  const tempDemand = data.saveDemand({ customerName: "临时测试需求", isDemo: false });
  data.deleteDemand(tempDemand.id);
  assert.ok(!data.state.demands.some((d) => d.id === tempDemand.id));

  const tempRes = data.saveResource({ supplierName: "临时测试机房", isDemo: false });
  data.deleteResource(tempRes.id);
  assert.ok(!data.state.resources.some((r) => r.id === tempRes.id));

  data.deleteDeal(demoDeal.id);
  assert.equal(data.state.deals.length, 0);
  data.reseedDemoState();
});

test("14. renewResourceValidity 可一键顺延报价与库存有效期 7 天并刷新状态", () => {
  data.reseedDemoState();
  const target = data.state.resources[0];
  const oldQuoteValid = target.quotes[0].validUntil;
  const renewed = data.renewResourceValidity(target.id, 7);
  assert.ok(renewed.quotes[0].validUntil > oldQuoteValid);
  assert.ok(renewed.stock.validUntil > oldQuoteValid);
  data.setResourceListingStatus(target.id, "下架");
  assert.equal(target.listingStatus, "下架");
  data.reseedDemoState();
});

test("15. saveScreenshotEvidence 与 deleteEvidence 可正常写入并清理截图凭据", () => {
  data.reseedDemoState();
  const deal = data.state.deals[0];
  const { evidence, attachment } = data.saveScreenshotEvidence("deal", deal.id, {
    dataUrl: "data:image/jpeg;base64,AAAA",
    note: "微信确认试机截图"
  });
  assert.equal(evidence.sourceType, "书面证明");
  assert.ok(data.state.attachments.some((a) => a.id === attachment.id));
  data.deleteEvidence(evidence.id);
  assert.ok(!data.state.evidence.some((e) => e.id === evidence.id));
  assert.ok(!data.state.attachments.some((a) => a.id === attachment.id));
  data.reseedDemoState();
});

test("16. saveContact / getAllContacts / deleteContact 正常汇总全渠道联系人并支持删除", () => {
  data.reseedDemoState();
  const c = data.saveContact({ name: "李运维", company: "庆阳算力", channelType: "技术运维", wechat: "qy_ops" });
  const all = data.getAllContacts();
  assert.ok(all.some((x) => x.id === c.id && x.sourceKind === "contact"));
  assert.ok(all.some((x) => x.sourceKind === "demand"));
  assert.ok(all.some((x) => x.sourceKind === "resource"));
  assert.ok(all.some((x) => x.sourceKind === "intermediary"));
  data.deleteContact(c.id);
  assert.ok(!data.state.contacts.some((x) => x.id === c.id));
  data.reseedDemoState();
});

test("17. recordQuoteDispatch 与 getRecentQuotesForCustomer 支持对客报价防串价查询", () => {
  data.reseedDemoState();
  data.recordQuoteDispatch({ customerName: "智语测试客户", price: 148000, spec: "H200 8卡", channel: "微信报价图" });
  const logs = data.getRecentQuotesForCustomer("智语测试客户");
  assert.equal(logs.length, 1);
  assert.equal(logs[0].price, 148000);
  data.reseedDemoState();
});

test("18. saveDealPoc 与 computeLeaseEndDate 正确保存试机状态并推算租约到期日", () => {
  data.reseedDemoState();
  const deal = data.state.deals[0];
  const poc = data.saveDealPoc(deal.id, { status: "验收通过", startAt: "2026-12-01", endAt: "2026-12-03", opsContact: "陈工" });
  assert.equal(poc.status, "验收通过");
  assert.equal(deal.poc.opsContact, "陈工");
  assert.equal(data.computeLeaseEndDate("2026-01-15", 6), "2026-07-15");
  data.reseedDemoState();
});

test("19. buildFinancialCsv 输出带 BOM 的财务对账表并包含黄金算例净收入", () => {
  data.reseedDemoState();
  const csv = data.buildFinancialCsv({ includeDemo: true });
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /预计税后净收入/);
  assert.match(csv, /4439\.7/);
  data.reseedDemoState();
});

test("20. 续期依据门槛：口头确认不洗白暂不可用、书面材料/退租回流可恢复可租、累计 renewCount 并写变更流水", () => {
  data.reseedDemoState();
  const res = data.saveResource({
    supplierName: "续期门槛测试机房",
    modelText: "H200 8卡",
    rentableMachines: 4,
    cardsPerMachine: 8,
    stock: { qty: 4, status: "暂不可用", sourceType: "人工确认", validUntil: "2026-12-30" },
    quotes: [{ amount: 72000, unit: "元/台/月", validUntil: "2026-11-01", status: "已过期" }]
  });
  // 非法 basis 抛错
  assert.throws(() => data.renewResourceValidity(res.id, 7, { basis: "随便写" }));

  // 口头确认：顺延日期、renewCount=1、但绝不把「暂不可用」洗白成「可租」
  const rOral = data.renewResourceValidity(res.id, 7, { basis: "口头确认" });
  assert.equal(rOral.stockStatus, "暂不可用", "口头确认绝不允许把暂不可用翻回可租");
  assert.equal(rOral.renewCount, 1);
  assert.equal(rOral.stockConfirmMethod, "口头确认");

  // 书面材料：允许恢复为「可租」，renewCount=2，fieldHistory 留痕
  const rWritten = data.renewResourceValidity(res.id, 7, { basis: "书面材料" });
  assert.equal(rWritten.stockStatus, "可租", "拿到书面确认才允许恢复可租");
  assert.equal(rWritten.renewCount, 2);
  assert.ok(data.state.fieldHistory.some((h) => h.entityId === res.id && h.field === "renew" && h.newValue?.basis === "书面材料"));
  data.reseedDemoState();
});
