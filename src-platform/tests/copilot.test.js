import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCopilotCandidates,
  pickLocalBriefCards,
  mergeAiBriefCards,
  toAiCandidatePayload,
  buildReplyDealContext
} from "../copilot.js";

const TODAY = "2026-12-01";
const FORBIDDEN = /锁货|锁库存|锁量|锁定|保证现货/;

function fixtureState() {
  return {
    taxConfig: undefined,
    followups: [],
    demands: [
      { id: "dm1", customerName: "深圳智语", modelText: "H200 8卡", machineCount: 2, rentMonths: 12, status: "已转撮合单" },
      { id: "dm2", customerName: "杭州深算", modelText: "H200 8卡", machineCount: 4, rentMonths: 6, status: "已转撮合单" },
      { id: "dm3", customerName: "星辰AI", modelText: "H200 8卡", model: "H200", machineCount: 2, rentMonths: 6, budget: 300000, budgetPeriod: "月", status: "需求确认中" }
    ],
    resources: [
      {
        id: "rs1", supplierName: "内蒙绝密机房", modelText: "H200 8卡", model: "H200", region: "内蒙古呼和浩特",
        cardsPerMachine: 8, rentableMachines: 6, listingStatus: "上架",
        quotes: [{ amount: 130000, unit: "元 / 台 / 月", status: "有效" }]
      }
    ],
    deals: [
      {
        id: "dl-stale", title: "深圳智语 · H200", demandId: "dm1", primaryResourceId: "rs1", stage: 3,
        updatedAt: "2026-11-24T10:00:00.000Z", createdAt: "2026-11-20T10:00:00.000Z",
        nextStepDue: "2026-12-05", nextStep: "等客户内部审批",
        quotes: [{ side: "customer", amount: 145000, unit: "元 / 台 / 月", version: 1 }, { side: "upstream", amount: 130000, unit: "元 / 台 / 月", version: 1 }],
        fee: { amount: 50000, taxRate: 6 }
      },
      {
        id: "dl-fee", title: "杭州深算 · H200", demandId: "dm2", primaryResourceId: "rs1", stage: 8,
        updatedAt: "2026-11-30T10:00:00.000Z",
        delivery: { status: "已验收" },
        contract: { leaseEndAt: "2026-12-20", quantity: 4 },
        fee: { amount: 80000, taxRate: 6, status: "部分结算", nodes: [{ id: "n1", name: "第 2 期", plannedAt: "2026-11-28", amount: 20000, status: "未到期" }] }
      }
    ]
  };
}

test("候选清单：识别沉睡单、逾期服务费、临期续租与可抢配对，且每条都有可跳转编号", () => {
  const list = buildCopilotCandidates(fixtureState(), { role: "boss", today: TODAY });
  const kinds = list.map((c) => c.kind);
  assert.ok(kinds.includes("deal-stale"), "应识别沉睡单");
  assert.ok(kinds.includes("fee-late"), "应识别逾期服务费");
  assert.ok(kinds.includes("lease-renew"), "应识别临期续租");
  assert.ok(kinds.includes("match-pair"), "应识别可抢配对");
  list.forEach((c) => {
    assert.ok(c.ref && c.route && c.id, `候选缺少跳转信息：${c.ref}`);
    assert.equal(FORBIDDEN.test(c.wechatSeed), false);
  });
  // 逾期款排在沉睡单前面
  assert.ok(kinds.indexOf("fee-late") < kinds.indexOf("deal-stale"));
  // 配对候选的话术与事实不暴露机房名称
  const pair = list.find((c) => c.kind === "match-pair");
  assert.equal(pair.wechatSeed.includes("内蒙绝密机房"), false);
  assert.equal(JSON.stringify(pair.facts).includes("内蒙绝密机房"), false);
  assert.equal(pair.id, "dm3");
});

test("候选清单：非老板视角不带净赚与毛利金额", () => {
  const list = buildCopilotCandidates(fixtureState(), { role: "staff", today: TODAY });
  list.forEach((c) => {
    const text = [c.tag, ...(c.facts || [])].join(" ");
    assert.equal(/净赚|毛利/.test(text), false, `非老板视角泄露金额：${text}`);
  });
});

test("合并 AI 结果：丢弃编造编号、去重，不够 3 张用本地规则补齐", () => {
  const list = buildCopilotCandidates(fixtureState(), { role: "boss", today: TODAY });
  const realRef = list[1].ref;
  const merged = mergeAiBriefCards([
    { ref: "deal:不存在的单", tag: "抓大单", reason: "编的", wechat: "编的" },
    { ref: realRef, tag: "防丢单", reason: "今天把审批卡点问清楚", wechat: "张总，审批走到哪一步了？" },
    { ref: realRef, tag: "重复", reason: "重复", wechat: "重复" }
  ], list, 3);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].ref, realRef);
  assert.equal(merged[0].source, "ai");
  assert.equal(merged[0].reason, "今天把审批卡点问清楚");
  assert.equal(new Set(merged.map((c) => c.ref)).size, 3);
  assert.ok(merged.every((c) => list.some((x) => x.ref === c.ref)));
  assert.ok(merged.slice(1).every((c) => c.source === "local"));
  // 标签数字始终取本地精确值
  assert.equal(merged[0].tag, list[1].tag);
});

test("本地兜底与发给 AI 的精简载荷", () => {
  const list = buildCopilotCandidates(fixtureState(), { role: "boss", today: TODAY });
  const local = pickLocalBriefCards(list, 3);
  assert.equal(local.length, Math.min(3, list.length));
  local.forEach((c) => assert.ok(c.wechat && c.reason && c.tone));
  const payload = toAiCandidatePayload(list);
  payload.forEach((p) => {
    assert.deepEqual(Object.keys(p).sort(), ["facts", "kind", "ref", "tag", "title"]);
  });
  assert.deepEqual(pickLocalBriefCards([], 3), []);
});

test("微信回话账本：老板视角带底价供 AI 守价，员工视角不带底价", () => {
  const st = fixtureState();
  const boss = buildReplyDealContext(st, "dl-stale", { role: "boss" });
  assert.equal(boss.customer, "深圳智语");
  assert.ok(boss.customerPrice.startsWith("145000"));
  assert.ok(boss.upstreamFloorPrice.startsWith("130000"));
  assert.equal(JSON.stringify(boss).includes("内蒙绝密机房"), false);
  const staff = buildReplyDealContext(st, "dl-stale", { role: "staff" });
  assert.equal(staff.upstreamFloorPrice, undefined);
  assert.equal(buildReplyDealContext(st, "nope"), null);
});

test("找客鱼塘联动：5天内临期招采与高意向未联系买家自动进入 AI 副驾驶候选池且零违禁词", () => {
  const st = fixtureState();
  st.fishpondLeads = [
    {
      id: "fl_tender_1",
      sourceKind: "tender",
      platform: "中国政府采购网",
      nickname: "山东某职业学院",
      postTitle: "算力服务器采购公告",
      modelText: "H200 8卡整机",
      machineCount: 2,
      budget: 985000,
      deadline: "2026-12-03",
      phone: "0531-67800509",
      status: "fresh",
      isDemo: false
    },
    {
      id: "fl_hot_1",
      sourceKind: "comment",
      platform: "小红书",
      nickname: "上海推理团队林工",
      modelText: "RTX 4090 8卡",
      machineCount: 3,
      rentMonths: 6,
      needLevel: "high",
      status: "fresh",
      isDemo: false
    }
  ];

  const list = buildCopilotCandidates(st, { role: "boss", today: TODAY, hideDemo: true, limit: 15 });
  const tenderCard = list.find((c) => c.kind === "fishpond-tender");
  const hotCard = list.find((c) => c.kind === "fishpond-lead");
  assert.ok(tenderCard, "应包含 5 天内截止的鱼塘招采线索");
  assert.equal(tenderCard.route, "fishpond");
  assert.equal(tenderCard.id, "fl_tender_1");
  assert.equal(FORBIDDEN.test(tenderCard.wechatSeed), false);

  assert.ok(hotCard, "应包含高意向未联系鱼塘买家");
  assert.equal(hotCard.route, "fishpond");
  assert.equal(hotCard.id, "fl_hot_1");
  assert.equal(FORBIDDEN.test(hotCard.wechatSeed), false);
});
