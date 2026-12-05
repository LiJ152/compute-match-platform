import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  escapeCsvCell,
  buildDemandsCsv,
  buildResourcesCsv,
  buildDealsCsv,
  buildLeasesCsv
} from "../store/export-csv.js";
import {
  buildDesensitizedNodeCompareSpec,
  buildRigBasketCompareSpec
} from "../store/compare-canvas.js";
import { evaluateMatch } from "../store/match.js";
import {
  matchFishpondLeadToInventory,
  parseUpstreamSocialInput,
  isStaleOrMediaDirtyLead,
  isUpstreamCarrierLead
} from "../store/growth.js";
import {
  state,
  saveFishpondLeads,
  purgeDirtyFishpondLeads,
  convertFishpondLeadToResource,
  convertFishpondLeadToDemand
} from "../data.js";
import { DEFAULT_SPEC_BENCHMARKS } from "../store/spec-kb.js";
import { isValidUpstreamEntityName, classifyServerUpstreamCandidate } from "../../server/outbound-research.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FORBIDDEN_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/;

test("P1-1: CSV 导出防公式注入、含 UTF-8 BOM 且演示模式严格隐藏底价/供应方/净赚", () => {
  assert.equal(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell("+1+2"), "'+1+2");
  assert.equal(escapeCsvCell("含逗号,文本"), '"含逗号,文本"');

  const sampleResources = [
    {
      id: "res_1",
      supplierName: "秘密上游机房有限公司",
      sourceTier: "一手直签",
      modelText: "H200 8卡整机",
      cardsPerMachine: 8,
      rentableMachines: 4,
      region: { province: "上海市", city: "嘉定区" },
      clusterNetwork: "IB 400G",
      deliveryMode: "现货可测",
      quotes: [{ amount: 128000, unit: "元 / 台 / 月", invoiceType: "专票", validUntil: "2026-12-30" }],
      stockStatus: "可租",
      verifiedStatus: "已书面核验"
    }
  ];

  const bossCsv = buildResourcesCsv(sampleResources, { role: "boss" });
  assert.ok(bossCsv.startsWith("\uFEFF"), "CSV 必须带 UTF-8 BOM 防 Excel 乱码");
  assert.match(bossCsv, /秘密上游机房有限公司/);
  assert.match(bossCsv, /128000/);

  const demoCsv = buildResourcesCsv(sampleResources, { role: "demo" });
  assert.doesNotMatch(demoCsv, /秘密上游机房有限公司/, "演示模式导出绝不能泄露供应方名");
  assert.doesNotMatch(demoCsv, /128000/, "演示模式导出绝不能泄露底价");
  assert.match(demoCsv, /演示模式已隐藏/);

  const sampleDemands = [{ id: "dm_1", customerName: "某多模态公司", modelText: "H200", machineCount: 2, budget: 150000, budgetPeriod: "月" }];
  assert.doesNotMatch(buildDemandsCsv(sampleDemands, { role: "demo" }), /150000/);

  const sampleDeals = [
    {
      id: "dl_1",
      demandId: "dm_1",
      resourceId: "res_1",
      customerName: "某多模态公司",
      stage: "谈判",
      contract: { quantity: 2, rentMonths: 6, customerTotalAmount: 1800000 },
      fee: { amount: 90000 },
      profit: { netProfit: 72000 }
    }
  ];
  const state = { demands: sampleDemands, resources: sampleResources };
  const dealsDemoCsv = buildDealsCsv(sampleDeals, state, { role: "demo" });
  assert.doesNotMatch(dealsDemoCsv, /1800000|90000|72000|秘密上游机房有限公司/);

  const leasesDemoCsv = buildLeasesCsv(sampleDeals, state, { role: "demo" });
  assert.doesNotMatch(leasesDemoCsv, /1800000|90000|72000/);
});

test("P1-2: 多节点与装机对比长图严格脱敏（0机房真名/0原始底价/0违禁词）", () => {
  const resources = [
    {
      id: "r_a",
      supplierName: "绝密华东IDC直供",
      modelText: "H200 8卡整机 保证现货",
      cardsPerMachine: 8,
      rentableMachines: 3,
      region: { province: "浙江省", city: "杭州市" },
      clusterNetwork: "IB 400G（8卡高速互联）",
      deliveryMode: "可先锁货测试",
      trialSupported: true,
      feeInclusions: { electricityIncluded: true },
      quotes: [{ amount: 100000, unit: "元 / 台 / 月", invoiceType: "专票", validUntil: "2026-12-28" }]
    },
    {
      id: "r_b",
      supplierName: "绝密华北渠道商",
      modelText: "H100 8卡整机",
      cardsPerMachine: 8,
      rentableMachines: 2,
      region: "北京亦庄机房",
      clusterNetwork: "RoCE 200G",
      deliveryMode: "7日内交付",
      trialSupported: true,
      quotes: [{ amount: 80000, unit: "元 / 台 / 月", invoiceType: "专票" }]
    }
  ];

  const nodeSpec = buildDesensitizedNodeCompareSpec(resources);
  const serialized = JSON.stringify(nodeSpec);
  assert.equal(nodeSpec.columns.length, 2);
  assert.equal(nodeSpec.columns[0].region, "华东节点");
  assert.equal(nodeSpec.columns[1].region, "华北节点");
  assert.doesNotMatch(serialized, /绝密华东IDC直供|绝密华北渠道商|亦庄/, "绝不能泄露机房真名与供应方名");
  assert.doesNotMatch(serialized, /100000|80000|10\.0万|8\.0万/, "绝不能直接泄露原始底价");
  assert.doesNotMatch(serialized, FORBIDDEN_RE, "对比长图必须彻底清洗违禁词");
  assert.match(nodeSpec.columns[0].priceRange, /10\.8~11\.5万/);

  const rigSpec = buildRigBasketCompareSpec([
    {
      modelLabel: "H200 8卡",
      sceneName: "大模型微调",
      scaleText: "2 台 × 8 卡",
      vramText: "2,256 GB 总显存",
      networkText: "NVLink + IB 400G",
      powerText: "约 20 kW",
      fitText: "70B 全参微调（保证现货）",
      monthlyBudgetText: "约 ¥280,000/月"
    }
  ]);
  assert.doesNotMatch(JSON.stringify(rigSpec), FORBIDDEN_RE);
});

test("P1-3: 新增弹窗组件源码零违禁词检查", () => {
  for (const rel of [
    "src-platform/components/ComparePosterModal.vue",
    "src-platform/components/GlobalAiReplyModal.vue",
    "src-platform/store/compare-canvas.js",
    "src-platform/store/export-csv.js"
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    // 跳过正则定义行
    const cleaned = content.replace(/const FORBIDDEN[^;\n]+/g, "");
    assert.doesNotMatch(cleaned, FORBIDDEN_RE, `${rel} 不得包含业务违禁词`);
  }
});

test("实战复盘回归：跨省不再错判地域吻合、上游实名过滤防查询词回显、硬件采购标不硬套月租、910B2不再高于H200", () => {
  // 1. 跨省匹配不得标“地域吻合”
  const bjDemand = {
    customerName: "北京测试客户",
    modelText: "H200 8卡整机",
    region: { province: "北京市", city: "北京市" },
    machineCount: 2,
    rentMonths: 6
  };
  const szResource = {
    supplierName: "苏州机房",
    modelText: "H200 8卡整机",
    region: { province: "江苏省", city: "苏州市" },
    cardsPerMachine: 8,
    rentableMachines: 4,
    stockStatus: "可租"
  };
  const cross = evaluateMatch(bjDemand, szResource);
  const regDim = cross.dimensions.find((d) => d.dimension === "地域");
  assert.equal(regDim.conclusion, "部分符合");
  assert.doesNotMatch(cross.matchSummary, /地域吻合/);
  assert.match(cross.matchSummary, /跨省·待确认/);

  const bjResource = { ...szResource, region: { province: "北京市", city: "北京市" } };
  const same = evaluateMatch(bjDemand, bjResource);
  assert.equal(same.dimensions.find((d) => d.dimension === "地域").conclusion, "符合");
  assert.match(same.matchSummary, /地域吻合/);

  // 2. 上游实体名严防查询词回显与句子碎片，且政采正文含“大学/大数据局”不得连坐误杀合法民营成交商
  assert.equal(isValidUpstreamEntityName("智算中心算力服务商入围名单公示有限公司"), false);
  assert.equal(isValidUpstreamEntityName("在昌吉回族自治州搜索智算中心"), false);
  assert.equal(isValidUpstreamEntityName("互联网数据中心业务智算中心"), false);
  assert.equal(isValidUpstreamEntityName("北京并行科技股份有限公司"), true);
  assert.equal(isValidUpstreamEntityName("深圳智芯云算科技有限公司"), true);

  const graded = classifyServerUpstreamCandidate({
    nickname: "北京并行科技股份有限公司",
    postTitle: "某大学GPU算力服务成交公告",
    rawText: "采购人：某某大学，招标代理：某某代理有限公司，成交供应商：北京并行科技股份有限公司",
    leadSubKind: "ccgp_win_supply"
  });
  assert.equal(graded.accepted, true);

  // 3. 一次性硬件设备采购标不强行硬配月租 H200
  const hwLead = {
    leadSubKind: "bid_winner",
    postTitle: "南昌大学联想GPU算力服务器采购项目成交公告",
    modelText: "H200",
    summary: "一次性硬件设备采购 89 万元"
  };
  const inv = matchFishpondLeadToInventory(hwLead, [szResource], []);
  assert.equal(inv.matched, false);

  // 4. 装机库基准价：910B2 不得高于 H200 SXM 141G
  const h200 = DEFAULT_SPEC_BENCHMARKS.find((b) => b.key === "h200_sxm_141g");
  const a2 = DEFAULT_SPEC_BENCHMARKS.find((b) => b.key === "atlas_800t_a2");
  assert.ok(a2.baseMonthly8Card < h200.baseMonthly8Card, "910B2 基准月租应低于 H200 SXM 141G");
});

test("实战体检 5 项真问题专项回归：贴政采公告不静默丢单、未核机房不标一手直签、运营商一致折叠、空联系人不填占位词", () => {
  // 1. 手工粘贴含 2024 年日期的真实政采成交公告（如国科大/上海亘聪）存入后执行 purgeDirtyFishpondLeads 绝不被静默删除
  const ucasAnnouncement = [
    "中国科学院大学A100高性能GPU算力租赁项目成交公告",
    "发布日期：2024年11月18日",
    "一、项目名称：中国科学院大学A100高性能GPU算力租赁项目",
    "二、中标（成交）信息",
    "供应商名称：上海亘聪信息科技有限公司",
    "供应商地址：上海市浦东新区张江高科技园区",
    "成交金额：198.00万元",
    "联系方式：010-69671111"
  ].join("\n");
  const parsed = parseUpstreamSocialInput(ucasAnnouncement, { platform: "社媒/群聊粘贴", today: "2026-12-05" });
  assert.equal(parsed.leads.length, 1);
  assert.equal(parsed.leads[0].nickname, "上海亘聪信息科技有限公司");
  assert.equal(isStaleOrMediaDirtyLead({ ...parsed.leads[0], manualImported: true }, { today: "2026-12-05" }), false);

  const saved = saveFishpondLeads(parsed.leads.map((l) => ({ ...l, leadRole: "upstream", manualImported: true, isDemo: false })));
  assert.equal(saved.length, 1);
  purgeDirtyFishpondLeads({ today: "2026-12-05" });
  const survived = (state.fishpondLeads || []).find((l) => l.id === saved[0].id);
  assert.ok(survived, "手工粘贴的上海亘聪政采公告绝不可被自动清理静默删除");

  // 2. 鱼塘未核验/手数未知机房转入正式货源库后，sourceTier 应标为「公开来源待核」，绝不可错标「一手直签」
  const unverifiedSaved = saveFishpondLeads([{
    leadRole: "upstream",
    nickname: "深圳智芯云算科技有限公司",
    modelText: "H200 8卡整机",
    regionHint: "深圳",
    phone: "13800138999",
    handTier: "未知",
    upstreamTier: "tier_b",
    status: "fresh",
    manualImported: true
  }]);
  const res = convertFishpondLeadToResource(unverifiedSaved[0].id, {
    ownership: "待确认",
    manuallyConfirmed: false
  });
  assert.equal(res.ownership, "待确认");
  assert.equal(res.sourceTier, "公开来源待核");

  // 3. 运营商识别覆盖「中电信数智科技有限公司」与「中国移动通信集团广西有限公司」
  const ctSub = classifyServerUpstreamCandidate({
    nickname: "中电信数智科技有限公司",
    postTitle: "算力服务商白名单",
    rawText: "智算中心算力服务",
    leadSubKind: "voucher_supply"
  });
  assert.equal(ctSub.isCarrier, true);
  assert.equal(ctSub.upstreamTier, "tier_c_carrier");
  assert.equal(isUpstreamCarrierLead({ nickname: "中电信数智科技有限公司", isCarrier: false }), true);
  assert.equal(isUpstreamCarrierLead({ nickname: "中国移动通信集团广西有限公司", isCarrier: false }), true);

  // 4. 下游线索空联系人转入需求时，不强填“联系人”占位词（防止详情页显示「联系人：联系人」）
  const dsSaved = saveFishpondLeads([{
    leadRole: "downstream",
    sourceKind: "tender",
    nickname: "某研究院算力采购项目",
    contactName: "",
    phone: "010-88887777",
    modelText: "A100",
    status: "fresh",
    manualImported: true
  }]);
  const dm = convertFishpondLeadToDemand(dsSaved[0].id, { contactName: "" });
  assert.equal(dm.contacts[0].name, "");

  // 清理本用例写入的内存临时状态
  state.fishpondLeads = (state.fishpondLeads || []).filter((l) => ![saved[0].id, unverifiedSaved[0].id, dsSaved[0].id].includes(l.id));
  state.resources = (state.resources || []).filter((r) => r.id !== res.id);
  state.demands = (state.demands || []).filter((d) => d.id !== dm.id);
});
