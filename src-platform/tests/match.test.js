import test from "node:test";
import assert from "node:assert/strict";
import { computeSpreadHint, computeResourceSpreadMetric, evaluateMatch, formatRegionDisplay, normalizeRegionRecord, REGION_STATS, REGION_TREE, searchRegions } from "../data.js";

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

test("P4: 全国三级地区字典完整覆盖、新疆兵团、港澳台海外、旧记录迁移与搜索", () => {
  assert.ok(REGION_STATS.provinces >= 31);
  assert.ok(REGION_STATS.cities >= 340);
  assert.ok(REGION_STATS.counties >= 2700);

  assert.ok(REGION_TREE["新疆维吾尔自治区"]["昌吉回族自治州"]);
  assert.ok(REGION_TREE["新疆维吾尔自治区"]["伊犁哈萨克自治州"]);
  assert.ok(REGION_TREE["新疆维吾尔自治区"]["新疆兵团"].includes("阿拉尔市"));
  assert.ok(REGION_TREE["新疆维吾尔自治区"]["新疆兵团"].includes("昆玉市"));
  assert.ok(REGION_TREE["内蒙古自治区"]["阿拉善盟"]);
  assert.ok(REGION_TREE["湖北省"]["恩施土家族苗族自治州"]);
  assert.ok(REGION_TREE["湖南省"]["湘西土家族苗族自治州"]);
  assert.ok(REGION_TREE["港澳台"]["香港"]);
  assert.ok(REGION_TREE["海外"]["新加坡"]);

  const migrated = normalizeRegionRecord({ province: "新疆", city: "乌鲁木齐" });
  assert.equal(migrated.province, "新疆维吾尔自治区");
  assert.equal(migrated.city, "乌鲁木齐市");
  assert.equal(migrated.county, "");

  const unknownStr = normalizeRegionRecord("火星算力园");
  assert.equal(unknownStr.customTag, "火星算力园");

  const unknownObj = normalizeRegionRecord({ province: "未知省", city: "未知市", customTag: "自建机房" });
  assert.match(unknownObj.customTag, /自建机房/);
  assert.match(unknownObj.customTag, /未知省/);
  assert.match(unknownObj.customTag, /未知市/);

  const btHits = searchRegions("阿拉尔");
  assert.ok(btHits.some((h) => h.county === "阿拉尔市" && h.isBingtuan === true));
});

test("回归：normalizeRegionRecord 对直辖市与未知地域严格幂等，自动清洗历史重复customTag并去重显示", () => {
  let bj = { province: "北京市", city: "北京市", customTag: "" };
  for (let i = 0; i < 5; i += 1) {
    bj = normalizeRegionRecord(bj);
  }
  assert.equal(bj.province, "北京市");
  assert.equal(bj.city, "北京市");
  assert.equal(bj.customTag, "");
  assert.equal(formatRegionDisplay(bj), "北京市");

  const polluted = normalizeRegionRecord({
    province: "北京市",
    city: "北京市",
    customTag: "北京市 / 北京市 / 北京市 / 亦庄机房"
  });
  assert.equal(polluted.customTag, "亦庄机房");
  assert.equal(formatRegionDisplay(polluted), "北京市 · 亦庄机房");

  let unknown = { province: "未知省", city: "未知市", customTag: "自建机房" };
  const first = normalizeRegionRecord(unknown);
  const second = normalizeRegionRecord(first);
  assert.equal(second.customTag, first.customTag);
});

test("回归：evaluateMatch 同时返回 demand 与 resource 对象，支持双向配货读取 .id", () => {
  const demand = { id: "dem_rev_1", customerName: "星辰科技", model: "H200", machineCount: 4 };
  const resource = { id: "res_rev_1", supplierName: "西部机房", model: "H200", cardsPerMachine: 8, rentableMachines: 8 };
  const res = evaluateMatch(demand, resource);
  assert.equal(res.demand.id, "dem_rev_1");
  assert.equal(res.resource.id, "res_rev_1");
});

test("底层打通：全包同口径撮合拆穿未税不含电假低价 + 卡/时与卡/月跨单位自动折算", () => {
  // 1) 新疆 H100 未税 65,000 且不含电/IB/运维 -> 全包实为 81,450，面对 80,000 预算必须判超预算而非误报 15,000 毛利
  const h100Demand = {
    id: "dem_allin_1",
    customerName: "大模型训练客户",
    modelText: "H100 8卡整机",
    machineCount: 1,
    budget: 80000,
    budgetPeriod: "月"
  };
  const h100BareResource = {
    id: "res_allin_1",
    supplierName: "新疆裸价机房",
    modelText: "H100 80G 8卡整机",
    region: { province: "新疆维吾尔自治区", city: "乌鲁木齐市" },
    cardsPerMachine: 8,
    rentableMachines: 4,
    feeInclusions: { electricityIncluded: false, ibIncluded: false, opsIncluded: false },
    quotes: [{ id: "q_bare", amount: 65000, unit: "元/台/月", priceMode: "未税", taxIncluded: false, status: "有效" }]
  };
  const evalRes = evaluateMatch(h100Demand, h100BareResource);
  const priceDim = evalRes.dimensions.find((d) => d.dimension === "价格");
  assert.equal(priceDim.conclusion, "部分符合");
  assert.match(priceDim.note, /81,450/);
  assert.match(priceDim.note, /按全包同口径已超预算/);

  const spreadBare = computeSpreadHint(h100Demand, h100BareResource);
  assert.match(spreadBare, /超出客户月预算约 ¥1,450/);
  assert.match(spreadBare, /按含税全包同口径折算/);

  // 2) 元/卡/小时（12 元/卡/时 × 8卡 × 720h = 69,120 元/台/月）自动折算并与 80,000 预算算出 10,880 毛利
  const hourlyResource = {
    id: "res_hour_1",
    supplierName: "按时计费机房",
    modelText: "H100 80G 8卡整机",
    cardsPerMachine: 8,
    rentableMachines: 4,
    quotes: [{ id: "q_hr", amount: 12, unit: "元/卡/小时", priceMode: "含税", status: "有效" }]
  };
  const evalHr = evaluateMatch(h100Demand, hourlyResource);
  assert.equal(evalHr.dimensions.find((d) => d.dimension === "价格").conclusion, "符合");
  assert.match(evalHr.dimensions.find((d) => d.dimension === "价格").note, /69,120/);
  const spreadHr = computeSpreadHint(h100Demand, hourlyResource);
  assert.match(spreadHr, /10,880/);

  // 3) 元/卡/月 精确兼容按 4 卡（半台）需求计费
  const halfCardDemand = { id: "dem_4card", customerName: "推理团队", modelText: "4090", totalCards: 4, budget: 8000, budgetPeriod: "月" };
  const cardMonthResource = {
    id: "res_cm_1",
    supplierName: "单卡月租机房",
    modelText: "RTX 4090 8卡",
    cardsPerMachine: 8,
    rentableMachines: 2,
    quotes: [{ id: "q_cm", amount: 1500, unit: "元/卡/月", priceMode: "含税", status: "有效" }]
  };
  const spread4Cards = computeSpreadHint(halfCardDemand, cardMonthResource);
  assert.match(spread4Cards, /2,000/); // 8000 - 1500*4 = 2000
});

test("整合方案模块1：杜绝 H20 串 H200 / 4090 串 4090D、SXM/PCIe 形态区分、16条排雷复用、仅一手核验开关与全包排序一致性", () => {
  // 1) H20 绝不命中 H200，4090 绝不误等同 4090D，910B 绝不误等同 910C
  const h20Demand = { customerName: "推理客户", modelText: "H20 八卡整机", machineCount: 2 };
  const h200Res = { supplierName: "H200机房", modelText: "H200 141G 8卡整机", cardsPerMachine: 8, rentableMachines: 4 };
  const r1 = evaluateMatch(h20Demand, h200Res);
  assert.ok(r1.hardReasons.includes("型号不匹配"), "H20 需求绝不能匹配 H200 货源");
  assert.equal(r1.dimensions.find((d) => d.dimension === "型号").conclusion, "不符合");

  const r4090 = evaluateMatch(
    { customerName: "游戏渲染", modelText: "RTX 4090 8卡整机" },
    { supplierName: "4090D机房", modelText: "RTX 4090D 8卡整机", cardsPerMachine: 8, rentableMachines: 2 }
  );
  assert.ok(r4090.hardReasons.includes("型号不匹配"), "4090 不应误配 4090D");

  // 2) SXM/HGX 需求配 PCIe 货源 -> 型号降级为「部分符合」并标注形态差异
  const sxmDemand = { customerName: "重训练客户", modelText: "H100 SXM 8卡整机" };
  const pcieRes = { supplierName: "PCIe机房", modelText: "H100 PCIe 8卡整机", cardsPerMachine: 8, rentableMachines: 4 };
  const rForm = evaluateMatch(sxmDemand, pcieRes);
  assert.ok(!rForm.hardReasons.includes("型号不匹配"));
  assert.equal(rForm.dimensions.find((d) => d.dimension === "型号").conclusion, "部分符合");
  assert.match(rForm.dimensions.find((d) => d.dimension === "型号").note, /形态差异/);

  // 3) 复用 16 条硬件配置排雷规则：H200 误写 80G 在撮合大厅同样亮红灯
  const badSpecMatch = evaluateMatch(
    { customerName: "训练客户", modelText: "H200 8卡" },
    { supplierName: "三手抄错机房", modelText: "H200 80G 8卡整机", cardsPerMachine: 8, rentableMachines: 2 }
  );
  assert.ok(badSpecMatch.specAudit.redFlags.length >= 1, "假配置货源在撮合大厅也必须亮配置排雷红灯");

  // 4) hard.verifiedFirstHand 开关：开启后排除「同行转介 + 待核验」，保留「一手直签」与「已书面核验」
  const peerUnverified = { supplierName: "三手转介", sourceTier: "同行转介", verifiedStatus: "待核验", modelText: "H200 8卡", cardsPerMachine: 8, rentableMachines: 2 };
  const firstHand = { supplierName: "自持机房", sourceTier: "一手直签", verifiedStatus: "待核验", modelText: "H200 8卡", cardsPerMachine: 8, rentableMachines: 2 };
  const writtenPeer = { supplierName: "书面核验渠道", sourceTier: "同行转介", verifiedStatus: "已书面核验", modelText: "H200 8卡", cardsPerMachine: 8, rentableMachines: 2 };
  const baseDem = { customerName: "直签客户", modelText: "H200 8卡", machineCount: 1 };
  assert.ok(evaluateMatch(baseDem, peerUnverified, { model: true, quantity: true, region: true, invoice: true, verifiedFirstHand: true }).hardReasons.includes("非一手直签且未书面核验"));
  assert.equal(evaluateMatch(baseDem, firstHand, { model: true, quantity: true, region: true, invoice: true, verifiedFirstHand: true }).hardReasons.length, 0);
  assert.equal(evaluateMatch(baseDem, writtenPeer, { model: true, quantity: true, region: true, invoice: true, verifiedFirstHand: true }).hardReasons.length, 0);

  // 5) 全包排序真值：75,000 全包货源的 spread（+5,000）高于 65,000 未税不含电假低价（全包实为 81,450，spread = -1,450）
  const dem80k = { customerName: "预算8万", modelText: "H100 8卡", machineCount: 1, budget: 80000, budgetPeriod: "月" };
  const fakeLow = {
    supplierName: "新疆假低价", modelText: "H100 80G 8卡", region: "新疆", cardsPerMachine: 8,
    feeInclusions: { electricityIncluded: false, ibIncluded: false, opsIncluded: false },
    quotes: [{ amount: 65000, unit: "元/台/月", priceMode: "未税", taxIncluded: false, status: "有效" }]
  };
  const realAllIn = {
    supplierName: "新疆真全包", modelText: "H100 80G 8卡", region: "新疆", cardsPerMachine: 8,
    feeInclusions: { electricityIncluded: true, ibIncluded: true, opsIncluded: true },
    quotes: [{ amount: 75000, unit: "元/台/月", priceMode: "含税", taxIncluded: true, status: "有效" }]
  };
  const mFake = computeResourceSpreadMetric(dem80k, fakeLow);
  const mReal = computeResourceSpreadMetric(dem80k, realAllIn);
  assert.ok(mReal.spread > mFake.spread, "撮合排序必须让真全包低价排在未税不含电假低价前面");
  assert.equal(mReal.spread, 5000);
  assert.equal(mFake.spread, -1450);
});