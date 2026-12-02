import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import {
  RADAR_ENGINES,
  RADAR_TIME_RANGES,
  LIVE_DISCOVERY_SCENES,
  OUTREACH_ANGLES,
  scanCopyCompliance,
  sanitizePublicCopy,
  splitCopyHighlightSegments,
  buildFishpondRadarLinks,
  buildCommunityDirectLinks,
  extractCanonicalModelFamily,
  buildFishpondLeadIdentity,
  isSameFishpondBuyer,
  parseFishpondInput,
  formatRangeLivePrice,
  resolveLeadPlaybookMode,
  buildEnterpriseLookupLinks,
  describeLeadIdentityBadge,
  isInvalidBrokerageTarget,
  FISHPOND_FEEDBACK_REASONS,
  isStaleOrMediaDirtyLead,
  scoreFishpondLeadPriority,
  cleanLeadDisplayExcerpt,
  healFishpondLeadRecord,
  buildFishpondOutreachTexts,
  getXhsRecommendedSources,
  buildXhsCopyPack,
  resolveChineseRelativeDate,
  matchActiveDealFromPrivateChat,
  evaluateBatchResourcePriceTruth,
  buildFishpondWeeklyStats,
  getDueFishpondFollowups,
  checkXhsRepeat
} from "../store/growth.js";
import { decodeChatFileBuffer, analyzeGroupChat } from "../chatparse.js";
import {
  state,
  saveDemand,
  saveFishpondPost,
  deleteFishpondPost,
  touchFishpondPostChecked,
  saveFishpondLeads,
  updateFishpondLeadStatus,
  updateFishpondLeadFields,
  addFishpondLeadNote,
  markFishpondLeadContacted,
  linkFishpondLeadToDemand,
  convertFishpondLeadToDemand,
  purgeDirtyFishpondLeads,
  saveXhsPublishLog,
  deleteXhsPublishLog,
  exportBackupData,
  importBackupData,
  resetDemo,
  reseedDemoState
} from "../data.js";
import {
  createPlatformServer,
  isInvalidBrokerageEntity,
  extractHtmlTablePreservingText,
  isJunkOrSellerAd,
  parseSoSearchHtml,
  parseCcgpSearchHtml,
  parseTenderDetailHtml,
  extractTenderDeadlineFromText,
  isStaleDiscoveryItem,
  evaluateLeadReachability,
  shouldPurgeInvalidLead,
  parseClippedSocialPayload
} from "../../server/index.mjs";

test("1. 双层违禁词与公域限流词扫描、分段高亮与一键合规替换，且新旧 .vue 源码零业务违禁词", () => {
  const dirty = "这批 H200 可以提前锁货并保证现货，全网最低价，加微信 vx123456 私信我！";
  const scan = scanCopyCompliance(dirty);
  assert.equal(scan.isClean, false);
  assert.equal(scan.hasBusinessRisk, true);
  assert.equal(scan.hasPublicRisk, true);
  assert.ok(scan.businessHits.length >= 2);
  assert.ok(scan.publicHits.length >= 2);

  const segments = splitCopyHighlightSegments(dirty);
  assert.ok(segments.some((s) => s.layer === "business"));
  assert.ok(segments.some((s) => s.layer === "public"));

  const fixed = sanitizePublicCopy(dirty, { includePublic: true });
  assert.ok(fixed.businessFixed >= 2);
  assert.ok(fixed.publicFixed >= 2);
  assert.equal(scanCopyCompliance(fixed.text).isClean, true);
  assert.ok(!/(锁货|锁库存|锁量|锁定|保证现货)/.test(fixed.text));

  const forbiddenRe = /(锁货|锁库存|锁量|锁定|保证现货)/;
  for (const rel of [
    "../views/GrowthFishpondView.vue",
    "../components/FishpondLiveRadar.vue",
    "../components/FishpondSocialModal.vue",
    "../components/GlobalSettingsModal.vue",
    "../store/xhs-canvas.js",
    "../../browser-extension/popup.js",
    "../views/DashboardView.vue",
    "../components/RecordDrawer.vue",
    "../App.vue"
  ]) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.ok(!forbiddenRe.test(src), `${rel} 不得出现任何业务红线违禁词`);
  }
});

test("2. 通搜雷达支持 8 大渠道、三引擎切换及发布时间范围过滤(默认近一月)", () => {
  assert.equal(RADAR_ENGINES.length, 3);
  assert.equal(RADAR_TIME_RANGES.length, 3);
  const bingLinks = buildFishpondRadarLinks("bing", "H200");
  assert.equal(bingLinks.length, 8);
  assert.match(bingLinks[0].url, /^https:\/\/cn\.bing\.com\/search\?q=/);
  assert.ok(decodeURIComponent(bingLinks[0].url).includes("site:edu.cn"));
  assert.ok(decodeURIComponent(bingLinks[0].url).includes("site:gov.cn"));
  assert.ok(decodeURIComponent(bingLinks[0].url).includes("H200"));
  assert.match(bingLinks[0].url, /ez3/);

  const bingWeek = buildFishpondRadarLinks("bing", "", { timeRange: "week" });
  assert.match(bingWeek[0].url, /ez2/);
  const bingAll = buildFishpondRadarLinks("bing", "", { timeRange: "all" });
  assert.ok(!bingAll[0].url.includes("filters="));

  const baiduLinks = buildFishpondRadarLinks("baidu", "910B", { timeRange: "week", now: new Date("2026-12-02T00:00:00Z") });
  assert.match(baiduLinks[0].url, /^https:\/\/www\.baidu\.com\/s\?wd=/);
  // 百度查询自动去掉复杂 OR 括号语法并带上时间窗参数
  assert.ok(!decodeURIComponent(baiduLinks[0].url).includes(" OR "));
  assert.match(baiduLinks[0].url, /gpc=/);

  const googleLinks = buildFishpondRadarLinks("google", "", { timeRange: "month" });
  assert.match(googleLinks[0].url, /^https:\/\/www\.google\.com\/search\?q=/);
  assert.match(googleLinks[0].url, /tbs=qdr:m/);
});

test("3. 鱼塘评论区清洗：过滤水贴与帖主自回、标红帖主未回置顶、继承鱼塘卡型、超过5天自动归档", () => {
  const sample = [
    "路人甲",
    "蹲一个",
    "1小时前 广东 回复",
    "",
    "已回潜客A",
    "想租 2 台八卡整机跑半年微调，含税包电大概什么价？",
    "昨天 10:00 北京 回复",
    "",
    "作者(作者)",
    "回复 @已回潜客A 已私你报价参考",
    "昨天 11:00 上海 回复",
    "",
    "未回高意向B",
    "急找 4 台整机租 6 个月，预算 55 万左右，要求专票支持远程试机",
    "2小时前 深圳 回复",
    "",
    "一周前老评论C",
    "请问八卡整机月租多少钱",
    "7天前 浙江 回复"
  ].join("\n");

  const parsed = parseFishpondInput(sample, {
    post: { id: "fp1", title: "H200避坑帖", platform: "小红书", model: "H200 8卡整机" },
    today: "2026-12-01"
  });

  assert.equal(parsed.mode, "comments");
  assert.equal(parsed.leads.length, 3);
  assert.ok(parsed.filteredNoise.some((n) => n.reason.includes("水贴")));
  assert.ok(parsed.filteredNoise.some((n) => n.reason.includes("帖主自回")));

  // 帖主未回的高意向买方必须置顶第一位，且继承了鱼塘帖型号
  assert.equal(parsed.leads[0].nickname, "未回高意向B");
  assert.equal(parsed.leads[0].hostReplied, false);
  assert.equal(parsed.leads[0].modelText, "H200 8卡整机");
  assert.equal(parsed.leads[0].inheritedFromPost, true);
  assert.equal(parsed.leads[0].status, "fresh");

  // 被作者回复的评论标记 hostReplied: true
  const leadA = parsed.leads.find((l) => l.nickname === "已回潜客A");
  assert.equal(leadA.hostReplied, true);
  assert.equal(leadA.status, "fresh");

  // 7 天前的老评论自动归档
  const leadC = parsed.leads.find((l) => l.nickname === "一周前老评论C");
  assert.equal(leadC.status, "archived");
});

test("4. 招采询价公告清洗：提取采购单位、配置、预算、截止倒计时、老师电话邮箱及过期归档", () => {
  const activeTender = [
    "【询价公告】某重点大学人工智能学院多模态训练算力服务器租赁项目",
    "采购单位：华东某大学人工智能研究院",
    "采购需求：昇腾 910B 八卡训练服务器 2 台，租期 6 个月，要求 13% 专票。",
    "预算金额：18.5 万元/月",
    "报价截止时间：2026-12-08",
    "联系人：陈老师 电话：021-65880123 邮箱：chen@demo-edu.cn"
  ].join("\n");

  const r1 = parseFishpondInput(activeTender, { today: "2026-12-01" });
  assert.equal(r1.mode, "tender");
  assert.equal(r1.leads.length, 1);
  assert.equal(r1.leads[0].nickname, "华东某大学人工智能研究院");
  assert.equal(r1.leads[0].budget, 185000);
  assert.equal(r1.leads[0].deadline, "2026-12-08");
  assert.equal(r1.leads[0].daysLeft, 7);
  assert.equal(r1.leads[0].isExpired, false);
  assert.equal(r1.leads[0].status, "fresh");
  assert.equal(r1.leads[0].phone, "021-65880123");
  assert.equal(r1.leads[0].email, "chen@demo-edu.cn");

  const expiredTender = activeTender.replace("2026-12-08", "2026-11-25");
  const r2 = parseFishpondInput(expiredTender, { today: "2026-12-01" });
  assert.equal(r2.leads[0].isExpired, true);
  assert.equal(r2.leads[0].status, "archived");
});

test("5. 双招防吞评话术：3套不同口吻(0数字0联系方式0违禁词) + 私聊活口价隐去供应商与底价 + 非boss严格脱敏", () => {
  const resource = {
    supplierName: "绝密克拉玛依自营机房",
    modelText: "H200 8卡整机",
    region: { province: "新疆维吾尔自治区", city: "克拉玛依市" },
    clusterNetwork: "IB 组网（多机互联）",
    feeInclusions: { electricityIncluded: true },
    trialSupported: true,
    quotes: [{ amount: 138000, unit: "元 / 台 / 月", status: "有效" }]
  };
  const lead = { nickname: "算法张工", modelText: "H200 8卡整机", sourceKind: "comment" };

  assert.equal(OUTREACH_ANGLES.length, 3);
  const comments = new Set();
  for (let i = 0; i < 3; i++) {
    const pack = buildFishpondOutreachTexts({ lead, resource, role: "boss", variantIndex: i });
    assert.ok(!/\d/.test(pack.commentText), `评论话术 ${i} 不得包含数字`);
    assert.equal(scanCopyCompliance(pack.commentText).isClean, true);
    assert.ok(!pack.commentText.includes("绝密克拉玛依"));
    assert.ok(!pack.dmQuote.includes("绝密克拉玛依"));
    assert.ok(!pack.dmQuote.includes("138000") && !pack.dmQuote.includes("13.8"));
    assert.ok(pack.internalHint && pack.internalHint.basePrice === 138000);
    comments.add(pack.commentText);
  }
  assert.equal(comments.size, 3, "3 套切入角度话术必须互不相同");

  const nonBoss = buildFishpondOutreachTexts({ lead, resource, role: "me", variantIndex: 0 });
  assert.equal(nonBoss.internalHint, null, "非 boss 视角严格隐藏底价与毛利参考");

  const liveRange = formatRangeLivePrice(138000, { marginRate: 0.08 });
  assert.match(liveRange, /万 ~ .*万/);
  assert.ok(!liveRange.includes("13.8"));
});

test("6. 小红书推荐好货(纠偏#1)：精准扫描 state.deals 中 15 天内到期未退租在租机 + 新上架货源，文案双层合规", () => {
  const mockState = {
    resources: [
      {
        id: "r1",
        supplierName: "保密机房甲",
        modelText: "H200 8卡整机",
        region: { province: "新疆维吾尔自治区", city: "克拉玛依市" },
        rentableMachines: 4,
        listingStatus: "上架",
        verifiedStatus: "已书面核验",
        quotes: [{ amount: 138000, unit: "元 / 台 / 月", status: "有效" }]
      }
    ],
    deals: [
      {
        id: "d_expiring",
        title: "某客户 · H200 8卡整机",
        primaryResourceId: "r1",
        status: "进行中",
        stage: 8,
        delivery: { status: "已验收" },
        contract: { leaseEndAt: "2026-12-10", quantity: 2, unitPrice: 145000 }
      },
      {
        id: "d_far",
        title: "远期客户 · H200",
        primaryResourceId: "r1",
        status: "进行中",
        stage: 8,
        delivery: { status: "已验收" },
        contract: { leaseEndAt: "2027-03-01", quantity: 2, unitPrice: 145000 }
      },
      {
        id: "d_retired",
        title: "已退租客户 · H200",
        primaryResourceId: "r1",
        status: "进行中",
        leaseState: "retired",
        stage: 8,
        delivery: { status: "已验收" },
        contract: { leaseEndAt: "2026-12-05", quantity: 2, unitPrice: 145000 }
      }
    ]
  };

  const recs = getXhsRecommendedSources(mockState, { today: "2026-12-01" });
  assert.equal(recs.length, 2);
  assert.equal(recs[0].sourceType, "expiring_lease");
  assert.equal(recs[0].dealId, "d_expiring");
  assert.equal(recs[0].daysUntilFree, 9);
  assert.equal(recs[1].sourceType, "inventory");

  for (const tpl of ["memo", "saving", "compare", "poster"]) {
    const pack = buildXhsCopyPack({ source: recs[0], template: tpl });
    assert.equal(pack.compliance.isClean, true);
    assert.ok(!pack.body.includes("保密机房甲"));
    assert.ok(!pack.body.includes("138000"));
    assert.ok(pack.coverBullets.length >= 4);
  }
});

test("7. 1对1微信私聊认老单(纠偏#6防误认) + 中文相对日期换算 + 客户还价调用黄金公式反推最高上游底价", () => {
  // 相对日期换算（基准 2026-12-01 周二）
  assert.equal(resolveChineseRelativeDate("我们下周三再确认合同", "2026-12-01").date, "2026-12-09");
  assert.equal(resolveChineseRelativeDate("明天下午给你回信", "2026-12-01").date, "2026-12-02");
  assert.equal(resolveChineseRelativeDate("3天后看试机结果", "2026-12-01").date, "2026-12-04");
  assert.equal(resolveChineseRelativeDate("12月18日签字", "2026-12-01").date, "2026-12-18");

  const mockState = {
    taxConfig: undefined,
    demands: [
      {
        id: "dem1",
        customerName: "深圳智语大模型科技",
        modelText: "H200 8卡整机",
        machineCount: 2,
        rentMonths: 6,
        contacts: [{ name: "刘总", phone: "13600136001", wechat: "sz_liuvp" }]
      }
    ],
    resources: [
      { id: "res1", supplierName: "克拉玛依机房", quotes: [{ amount: 138000, unit: "元 / 台 / 月" }] }
    ],
    deals: [
      {
        id: "deal1",
        title: "深圳智语大模型科技 · H200 8卡整机",
        demandId: "dem1",
        primaryResourceId: "res1",
        stage: 4,
        status: "进行中",
        quotes: [{ side: "upstream", amount: 138000 }],
        contract: { quantity: 2, rentMonths: 6 },
        fee: { taxRate: 6 },
        profit: { netIncome: 24000 },
        intermediaryFees: []
      }
    ]
  };

  // 严防误认：只提相同卡型 H200 且是新客户「王总」，绝不能误认成刘总老单
  const falsePositive = matchActiveDealFromPrivateChat("王总：你好，我这边想租 2 台 H200 八卡整机，预算 14 万以内", mockState, { today: "2026-12-01" });
  assert.equal(falsePositive, null, "仅同卡型绝不可误认老单");

  // 精准命中：刘总发来还价和下周三跟进
  const hit = matchActiveDealFromPrivateChat(
    "刘总：试机吞吐挺稳的，不过老板说价格能不能压到 14.2 万/台/月？下周三我们定下来",
    mockState,
    { today: "2026-12-01", role: "boss" }
  );
  assert.ok(hit);
  assert.equal(hit.dealId, "deal1");
  assert.equal(hit.nextFollowUpDate, "2026-12-09");
  assert.equal(hit.counterOfferPrice, 142000);
  assert.ok(hit.counterOfferAnalysis);
  assert.ok(hit.counterOfferAnalysis.maxAcceptableUpstreamPrice > 135000 && hit.counterOfferAnalysis.maxAcceptableUpstreamPrice < 142000);
  assert.equal(hit.counterOfferAnalysis.currentUpstreamPrice, 138000);

  // 非 boss 视角严禁暴露上游底价反推
  const nonBossHit = matchActiveDealFromPrivateChat(
    "刘总：价格能不能压到 14.2 万/台/月？下周三定",
    mockState,
    { today: "2026-12-01", role: "me" }
  );
  assert.ok(nonBossHit);
  assert.equal(nonBossHit.counterOfferAnalysis, null);
});

test("8. GB18030 防乱码解码 + 群聊四向洗客（踢单卡学生散客 / 带客同行对缝 / 13%拆穿未税假低价）", () => {
  // GB18030 编码「测试算力」字节序列: B2 E2 CA D4 CB E3 C1 A6
  const gbkBytes = new Uint8Array([0xb2, 0xe2, 0xca, 0xd4, 0xcb, 0xe3, 0xc1, 0xa6]);
  assert.equal(decodeChatFileBuffer(gbkBytes), "测试算力");

  // UTF-8 with BOM
  const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("H200八卡整机")]);
  assert.equal(decodeChatFileBuffer(utf8Bom), "H200八卡整机");

  // 13% 同口径拆穿未税假低价
  const truth = evaluateBatchResourcePriceTruth({ quoteAmount: 120000, priceMode: "未税", invoiceType: "专票" });
  assert.equal(truth.isUntaxed, true);
  assert.equal(truth.taxIncludedEquivalent, 135600);
  assert.equal(truth.hiddenTaxCost, 15600);
  assert.match(truth.warningLabel, /135,600/);

  const groupSample = [
    "大四学生小陈 09:50",
    "大佬们，跑毕业设计想按小时租单卡 4090 跑一下，两块多一小时有吗",
    "",
    "华南渠道老林 09:55",
    "手头有终端客户急寻 2 台 H200 8卡整机，租 6 个月，预算 14.5w/台/月，欢迎机房老板带价同行对缝，vx: lin_channel",
    "",
    "低价放盘老吴 10:00",
    "宁夏 H200 8卡 4台现货，12.2万/台/月 未税，需要的私 vx: wu_gpu"
  ].join("\n");

  const res = analyzeGroupChat(groupSample, { sourceGroup: "算力大群" });
  assert.equal(res.stats.retailNoiseCount, 1);
  assert.ok(res.noiseItems.some((n) => n.reason.includes("单卡短时散客")));

  const dem = res.items.find((i) => i.kind === "demand");
  assert.ok(dem);
  assert.equal(dem.isClientCarryingPeer, true);
  assert.ok(dem.peerMatchText && !/(锁货|锁库存|锁量|锁定|保证现货)/.test(dem.peerMatchText));

  const resItem = res.items.find((i) => i.kind === "resource");
  assert.ok(resItem);
  assert.equal(resItem.priceTruth.isUntaxed, true);
  assert.equal(resItem.priceTruth.taxIncludedEquivalent, Math.round(122000 * 1.13));
});

test("9. 鱼塘帖子与潜客 CRUD、去重、转正式需求、备份恢复与清除演示闭环", () => {
  reseedDemoState();
  assert.ok(state.fishpondPosts.length >= 2);
  assert.ok(state.fishpondLeads.length >= 3);

  const post = saveFishpondPost({ title: "测试新鱼塘帖", platform: "知乎", model: "H100 8卡", url: "https://www.zhihu.com" });
  assert.ok(post.id.startsWith("fpost_"));
  const touched = touchFishpondPostChecked(post.id);
  assert.ok(touched.lastCheckedAt && touched.lastCheckedAt.length === 10);

  const leadPayload = {
    sourceKind: "comment",
    postId: post.id,
    platform: "知乎",
    nickname: "北京模型团队赵工",
    modelText: "H100 8卡",
    machineCount: 2,
    rentMonths: 6,
    budget: 260000,
    rawText: "求 2 台 H100 八卡整机租半年，预算 26 万",
    isDemo: false
  };
  const saved1 = saveFishpondLeads([leadPayload]);
  const saved2 = saveFishpondLeads([leadPayload]);
  assert.equal(saved1.length, 1);
  assert.equal(saved2.length, 0, "重复粘贴同潜客应自动去重");

  const updated = updateFishpondLeadStatus(saved1[0].id, "contacted");
  assert.equal(updated.status, "contacted");

  const demand = convertFishpondLeadToDemand(saved1[0].id);
  assert.equal(demand.customerName, "北京模型团队赵工");
  assert.equal(demand.machineCount, 2);
  const demandAgain = convertFishpondLeadToDemand(saved1[0].id);
  assert.equal(demandAgain.id, demand.id, "重复点击转正式需求应返回已有需求不重复建单");

  // 备份与恢复包含 fishpondPosts 和 fishpondLeads
  const backup = exportBackupData({ includeDemo: false });
  assert.ok(backup.state.fishpondPosts.some((p) => p.id === post.id));
  assert.ok(backup.state.fishpondLeads.some((l) => l.id === saved1[0].id));

  deleteFishpondPost(post.id);
  assert.ok(!state.fishpondPosts.some((p) => p.id === post.id));

  importBackupData(backup);
  assert.ok(state.fishpondPosts.some((p) => p.id === post.id));

  // resetDemo 只清演示数据，不误删真实鱼塘数据
  resetDemo();
  assert.ok(state.fishpondPosts.every((p) => !p.isDemo));
  assert.ok(state.fishpondPosts.some((p) => p.id === post.id));
  assert.ok(state.fishpondLeads.some((l) => l.id === saved1[0].id));
});

test("10. 服务端 /api/ai/chat 新增 fishpond_parse 与 followup_summary 分支及违禁词强脱敏", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-growth-test-"));
  const mockAiServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      const userPrompt = String(parsed?.messages?.[1]?.content || "");
      let content = "{}";
      if (userPrompt.includes("待清洗原文")) {
        content = JSON.stringify({
          leads: [{
            sourceKind: "comment",
            nickname: "上海AI团队",
            modelText: "H200 8卡",
            machineCount: 2,
            rentMonths: 6,
            hostReplied: false,
            needLevel: "high",
            summary: "想提前锁货2台H200并保证现货"
          }]
        });
      } else {
        content = JSON.stringify({
          summary: "客户想锁货两台并压价到14.2万",
          nextStep: "下周三确认保证现货排期",
          nextDate: "2026-12-09",
          counterOfferPrice: 142000
        });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });

  await new Promise((resolve) => mockAiServer.listen(0, "127.0.0.1", resolve));
  const aiPort = mockAiServer.address().port;

  const platformServer = createPlatformServer({
    dataDir: tmpDir,
    adminUser: "admin",
    adminPass: "TestPass@2026"
  });
  await new Promise((resolve) => platformServer.listen(0, "127.0.0.1", resolve));
  const port = platformServer.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "TestPass@2026" })
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const cfgRes = await fetch(`${baseUrl}/api/ai/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        baseUrl: `http://127.0.0.1:${aiPort}`,
        model: "deepseek-chat",
        apiKey: "sk-test-mock-key"
      })
    });
    assert.equal(cfgRes.status, 200);

    const fpRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        task: "fishpond_parse",
        input: "上海AI团队：想租2台H200半年",
        context: { post: { title: "测试帖", platform: "小红书", model: "H200 8卡" } }
      })
    });
    assert.equal(fpRes.status, 200);
    const fpData = await fpRes.json();
    assert.equal(fpData.ok, true);
    assert.equal(fpData.leads.length, 1);
    assert.ok(!/(锁货|保证现货)/.test(fpData.leads[0].summary));

    const fuRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        task: "followup_summary",
        input: "刘总：14.2万能做吗，下周三签",
        context: { today: "2026-12-01", dealTitle: "测试商机" }
      })
    });
    assert.equal(fuRes.status, 200);
    const fuData = await fuRes.json();
    assert.equal(fuData.ok, true);
    assert.equal(fuData.data.nextDate, "2026-12-09");
    assert.equal(fuData.data.counterOfferPrice, 142000);
    assert.ok(!/(锁货|保证现货)/.test(fuData.data.summary));
    assert.ok(!/(锁货|保证现货)/.test(fuData.data.nextStep));
  } finally {
    await new Promise((resolve) => platformServer.close(resolve));
    await new Promise((resolve) => mockAiServer.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("11. 鱼塘第二轮完善：跟进提醒联动、修改识别信息、复制自动标已联系、防撞单归并老需求、本周统计与小红书防重记录", () => {
  reseedDemoState();

  // 1) 新筛入买家并直接修改识别错的字段（含负数拦截）
  const [lead] = saveFishpondLeads([{
    sourceKind: "comment",
    platform: "小红书",
    nickname: "深圳多模态陈总",
    modelText: "待确认",
    machineCount: 1,
    capturedDate: "2026-12-01",
    rawText: "求租 H200 八卡整机",
    isDemo: false
  }]);
  assert.throws(() => updateFishpondLeadFields(lead.id, { budget: -500 }), /非负数字/);
  const edited = updateFishpondLeadFields(lead.id, {
    nickname: "深圳星辰多模态科技",
    contactName: "陈总",
    modelText: "H200 8卡整机",
    machineCount: 4,
    rentMonths: 6,
    budget: 560000,
    phone: "13900008899",
    wechat: "sz_chen_ai"
  });
  assert.equal(edited.nickname, "深圳星辰多模态科技");
  assert.equal(edited.machineCount, 4);
  assert.equal(edited.budget, 560000);
  assert.equal(edited.inheritedFromPost, false);

  // 2) 复制话术自动标为已联系 + 默认约 2 天后回访；已有回访日不覆盖
  const marked1 = markFishpondLeadContacted(lead.id, { followInDays: 2, today: "2026-12-01" });
  assert.equal(marked1.prevSnapshot.status, "fresh");
  assert.equal(marked1.lead.status, "contacted");
  assert.equal(marked1.lead.contactedAt, "2026-12-01");
  assert.equal(marked1.lead.nextFollowAt, "2026-12-03");

  addFishpondLeadNote(lead.id, { text: "已私信发区间报价，约明天上午电话", nextFollowAt: "2026-12-02" });
  const marked2 = markFishpondLeadContacted(lead.id, { followInDays: 2, today: "2026-12-01" });
  assert.equal(marked2.lead.nextFollowAt, "2026-12-02", "已有明确回访日期时不应被默认 2 天覆盖");
  assert.equal(marked2.lead.followLogs.length, 1);

  // 3) 到期与超期回访筛选（工作台待办数据源）
  const dueOnDec2 = getDueFishpondFollowups(state.fishpondLeads, { today: "2026-12-02", hideDemo: true });
  assert.equal(dueOnDec2.length, 1);
  assert.equal(dueOnDec2[0].lead.id, lead.id);
  assert.equal(dueOnDec2[0].overdueDays, 0);

  const overdueOnDec4 = getDueFishpondFollowups(state.fishpondLeads, { today: "2026-12-04", hideDemo: true });
  assert.equal(overdueOnDec4[0].overdueDays, 2);

  // 4) 转正式需求防撞单：归并到库里已有相似老需求并写入跟进日志，清空鱼塘回访提醒
  const existingDemand = saveDemand({
    customerName: "深圳星辰多模态科技有限公司",
    serviceType: "裸金属整机租赁",
    modelText: "H200 8卡整机",
    machineCount: 2,
    rentMonths: 6,
    budget: 280000,
    budgetPeriod: "月",
    budgetTaxIncluded: true,
    invoiceRequirement: "专票",
    contacts: [{ name: "陈总", phone: "13900008899", wechat: "", preferredChannel: "电话" }],
    isDemo: false
  });
  const merged = linkFishpondLeadToDemand(lead.id, existingDemand.id, { wechat: "sz_chen_ai" });
  assert.equal(merged.id, existingDemand.id);
  assert.ok(merged.contacts.some((c) => c.wechat === "sz_chen_ai"));
  assert.ok(merged.logs.some((lg) => String(lg.content).includes("鱼塘归并")));
  assert.equal(edited.status, "converted");
  assert.equal(edited.nextFollowAt, "");
  assert.equal(getDueFishpondFollowups(state.fishpondLeads, { today: "2026-12-04", hideDemo: true }).length, 0);

  // 5) 本周轻量效果统计
  const stats = buildFishpondWeeklyStats(state.fishpondLeads, { today: "2026-12-02", hideDemo: true });
  assert.equal(stats.captured, 1);
  assert.equal(stats.contacted, 1);
  assert.equal(stats.converted, 1);
  assert.equal(stats.topChannel, "小红书");

  // 6) 小红书发布历史记录、7 天同货源同版式防重复检测与备份恢复闭环
  const log = saveXhsPublishLog({
    sourceId: "res_h200_1",
    modelText: "H200 8卡整机",
    template: "compare",
    theme: "teal",
    title: "H200 租机报价对比清单",
    publishedAt: "2026-12-01",
    isDemo: false
  });
  const repSame = checkXhsRepeat(state.fishpondXhsLogs, { sourceId: "res_h200_1", template: "compare", today: "2026-12-03" });
  assert.equal(repSame.lastDaysAgo, 2);
  assert.equal(repSame.isRepeat, true);
  assert.equal(repSame.repeatDaysAgo, 2);

  const repDiffTpl = checkXhsRepeat(state.fishpondXhsLogs, { sourceId: "res_h200_1", template: "poster", today: "2026-12-03" });
  assert.equal(repDiffTpl.lastDaysAgo, 2);
  assert.equal(repDiffTpl.isRepeat, false);

  const backup = exportBackupData({ includeDemo: false });
  assert.ok(backup.state.fishpondXhsLogs.some((x) => x.id === log.id));
  deleteXhsPublishLog(log.id);
  assert.ok(!state.fishpondXhsLogs.some((x) => x.id === log.id));
  importBackupData(backup);
  assert.ok(state.fishpondXhsLogs.some((x) => x.id === log.id));
});

test("12. 同买家本地快筛+AI精拆原地合并(零重卡) + 样例默认隔离不污染本周战绩 + 社区原站直达链接", () => {
  reseedDemoState();
  resetDemo();

  assert.equal(LIVE_DISCOVERY_SCENES.length, 4);
  const directLinks = buildCommunityDirectLinks("H200");
  assert.equal(directLinks.length, 5);
  assert.ok(directLinks.some((l) => l.url.includes("xiaohongshu.com/search_result")));
  assert.ok(directLinks.some((l) => l.url.includes("zhihu.com/search")));
  assert.ok(directLinks.some((l) => l.url.includes("tieba.baidu.com")));
  assert.ok(directLinks.some((l) => l.url.includes("search.bilibili.com")));
  assert.ok(directLinks.some((l) => l.url.includes("search.ccgp.gov.cn")));

  assert.equal(extractCanonicalModelFamily("H200 八卡整机"), "H200");
  assert.equal(extractCanonicalModelFamily("RTX 4090 整机"), "4090");
  assert.equal(extractCanonicalModelFamily("Atlas 800T A2"), "910B");

  // 模拟同一段评论先本地快筛、再 AI 深度识别
  const localLead = {
    sourceKind: "comment",
    platform: "小红书",
    nickname: "北京多模态小周",
    modelText: "H200",
    machineCount: 2,
    rawText: "请问 2 台 H200 八卡整机租半年含税包电大概什么价位？",
    capturedDate: "2026-12-02",
    isDemo: false
  };
  const aiLead = {
    sourceKind: "comment",
    platform: "小红书",
    nickname: "北京多模态小周",
    modelText: "H200 八卡整机",
    machineCount: 2,
    rentMonths: 6,
    budget: 280000,
    summary: "求租2台H200八卡整机半年，含税包电，需IB互联",
    rawText: "求租2台H200八卡整机半年，含税包电，需IB互联",
    capturedDate: "2026-12-02",
    isDemo: false
  };

  assert.equal(isSameFishpondBuyer(localLead, aiLead), true);
  assert.equal(buildFishpondLeadIdentity(localLead), buildFishpondLeadIdentity(aiLead));

  const savedLocal = saveFishpondLeads([localLead]);
  assert.equal(savedLocal.length, 1);
  assert.equal(savedLocal.mergedCount, 0);

  const savedAi = saveFishpondLeads([aiLead]);
  assert.equal(savedAi.length, 0, "AI 二次识别同一买家绝不能克隆第 2 张重复卡片");
  assert.equal(savedAi.mergedCount, 1);

  const zhouCards = state.fishpondLeads.filter((l) => l.nickname === "北京多模态小周");
  assert.equal(zhouCards.length, 1);
  assert.equal(zhouCards[0].modelText, "H200 八卡整机");
  assert.equal(zhouCards[0].rentMonths, 6);
  assert.equal(zhouCards[0].budget, 280000);

  // 样例数据（isDemo: true）默认绝不计入本周真实战绩
  saveFishpondLeads([{
    sourceKind: "comment",
    platform: "小红书",
    nickname: "演示测试买家甲",
    modelText: "4090",
    capturedDate: "2026-12-02",
    isDemo: true
  }]);
  const weeklyDefault = buildFishpondWeeklyStats(state.fishpondLeads, { today: "2026-12-02" });
  assert.equal(weeklyDefault.captured, 1, "默认周统计只计真实买家，自动隔离 isDemo 样例");
});

test("13. 服务端真客引擎：官招列表与详情提取、国内网页解析、卖卡垃圾广告拦截及接口鉴权", async () => {
  // 1) 卖卡广告与百科噪音拦截
  assert.equal(isJunkOrSellerAd({ title: "算（汉语文字）_百度百科", url: "https://baike.baidu.com/item/1" }), true);
  assert.equal(isJunkOrSellerAd({ title: "上海GPU算力租赁公司电话|联系方式推荐", url: "https://b2b.example.com/1" }), true);
  assert.equal(isJunkOrSellerAd({ title: "山东水利职业学院算力服务器竞争性谈判公告", url: "http://www.ccgp.gov.cn/cggg/dfgg/jzxcs/202612/t1.htm" }), false);

  // 2) 官招列表解析（含频控检测与真实列表项提取）
  const limited = parseCcgpSearchHtml("<html><head><title>频繁访问!中国政府采购网</title></head></html>");
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.items.length, 0);

  const ccgpListHtml = `
    <ul class="vT-srch-result-list-bid">
      <li>
        <a href="http://www.ccgp.gov.cn/cggg/dfgg/jzxcs/202612/t20261201_99999.htm" target="_blank">
          山东水利职业学院人工智能应用开发赋能中心算力服务器竞争性谈判公告
        </a>
        <span>2026.12.01 16:30:00 | 采购人：山东水利职业学院 | 代理机构：某招标公司 | 山东省</span>
      </li>
    </ul>
  `;
  const parsedList = parseCcgpSearchHtml(ccgpListHtml);
  assert.equal(parsedList.rateLimited, false);
  assert.equal(parsedList.items.length, 1);
  assert.equal(parsedList.items[0].publishedAt, "2026-12-01");
  assert.equal(parsedList.items[0].buyerHint, "山东水利职业学院");

  // 3) 官招详情页提取（预算万元转元、截止日、采购单位、采购联系电话）
  const detailHtml = `
    <div class="vF_detail_content">
      <p>项目概况：算力服务器采购项目的潜在供应商应在规定时间提交响应文件。</p>
      <p>一、项目基本情况</p>
      <p>项目名称：人工智能实验室 H200 算力服务器采购项目</p>
      <p>预算金额：98.50万元</p>
      <p>三、提交响应文件截止时间：2026年12月09日 09点30分</p>
      <p>七、对本次招标提出询问，请按以下方式联系。</p>
      <p>1.采购人信息 名称：山东水利职业学院</p>
      <p>3.项目联系方式 项目联系人：张老师 电话：0531-67800509 邮箱：bid@sd-edu.cn</p>
    </div>
  `;
  const detail = parseTenderDetailHtml(detailHtml, "算力服务器采购公告");
  assert.ok(detail);
  assert.equal(detail.buyerUnit, "山东水利职业学院");
  assert.equal(detail.modelText, "H200");
  assert.equal(detail.budget, 985000);
  assert.equal(detail.deadline, "2026-12-09");
  assert.equal(detail.contactPhone, "0531-67800509");
  assert.equal(detail.contactEmail, "bid@sd-edu.cn");

  // 3b) 中标公告正文自动跳过官招顶部导航栏与 &raquo; 残留，直取中标（成交）信息与中标集成商
  const winHtml = `
    <div>财政部唯一指定政府采购信息网络发布媒体 国家级政府采购专业网站 网站服务热线：400-810-1996 当前位置：首页 &raquo; 地方公告 &raquo; 中标公告</div>
    <div>一、项目编号：ZJNL-2026-01 三、中标（成交）信息 供应商名称：杭州云算智联科技有限公司 中标金额：714.996万元</div>
  `;
  const winDetail = parseTenderDetailHtml(winHtml, "浙江农林大学算力综合服务中标公告");
  assert.ok(winDetail);
  assert.equal(winDetail.winnerCompany, "杭州云算智联科技有限公司");
  assert.ok(!winDetail.excerpt.includes("财政部唯一指定"), "摘要不应夹带官招顶部导航栏");
  assert.ok(!/&raquo;|&raqu/.test(winDetail.excerpt), "摘要不应残留 HTML 实体");
  assert.match(winDetail.excerpt, /中标（成交）信息/);

  // 3c) 旧年份与超期网页硬拦截
  assert.equal(
    isStaleDiscoveryItem({ url: "https://gsgl.wbu.edu.cn/2023/0701/c1234/page.htm", title: "武汉商学院算力租赁" }, { maxDays: 16, today: "2026-12-02" }),
    true,
    "2023年旧URL必须被拦截"
  );
  assert.equal(
    isStaleDiscoveryItem({ url: "https://example.com/a", publishedAt: "2026-08-11", title: "遂宁银行算力租赁" }, { maxDays: 16, today: "2026-12-02" }),
    true,
    "超过时间窗的8月旧公告必须被拦截"
  );
  assert.equal(
    isStaleDiscoveryItem({ url: "http://www.ccgp.gov.cn/cggg/dfgg/202612/t20261201_1.htm", publishedAt: "2026-12-01" }, { maxDays: 16, today: "2026-12-02" }),
    false,
    "昨日新公告应保留"
  );

  // 4) 国内 360 网页搜索解析（提取真实 data-mdurl 并自动剔除卖卡黄页广告）
  const soHtml = `
    <ul class="result">
      <li class="res-list">
        <h3 class="res-title"><a href="https://www.so.com/link?m=abc" data-mdurl="https://www.wbu.edu.cn/info/1024/5566.htm">武汉商学院高性能<em>算力服务器租赁</em>项目询价公告</a></h3>
        <p class="res-desc">2026年12月1日 为满足学院科研需要，现对4台RTX 4090整机租赁进行公开询价，预算16万元。</p>
      </li>
      <li class="res-list">
        <h3 class="res-title"><a href="https://www.so.com/link?m=ad" data-mdurl="https://ad.example.com/gpu">上海算力租赁公司电话|联系方式推荐|哪家便宜</a></h3>
        <p class="res-desc">专业显卡出租直销</p>
      </li>
    </ul>
  `;
  const soItems = parseSoSearchHtml(soHtml);
  assert.equal(soItems.length, 1, "应保留真实高校询价并剔除黄页广告");
  assert.equal(soItems[0].url, "https://www.wbu.edu.cn/info/1024/5566.htm");
  assert.match(soItems[0].title, /武汉商学院/);

  // 5) 新增接口未登录鉴权保护
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-disc-test-"));
  const srv = createPlatformServer({ dataDir: tmpDir, adminUser: "admin", adminPass: "TestPass@2026" });
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r1 = await fetch(`${baseUrl}/api/fishpond/discover`, { method: "POST", body: "{}" });
    assert.equal(r1.status, 401);
    const r2 = await fetch(`${baseUrl}/api/market/test`, { method: "POST", body: "{}" });
    assert.equal(r2.status, 401);
    const r3 = await fetch(`${baseUrl}/api/fishpond/autopatrol`);
    assert.equal(r3.status, 401);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("14. 浏览器插件一键收客与后台自动巡客收件箱闭环：MV3清单校验、评论清洗、密钥鉴权与轮换", async () => {
  // 1) 校验 browser-extension Manifest V3 文件与图标实体完整存在
  const extRoot = new URL("../../browser-extension/", import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL("manifest.json", extRoot), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.action?.default_popup);
  assert.ok(fs.existsSync(new URL(manifest.action.default_popup, extRoot)));
  for (const iconRel of Object.values(manifest.icons || {})) {
    assert.ok(fs.existsSync(new URL(iconRel, extRoot)), `缺失插件图标文件: ${iconRel}`);
  }

  // 2) 校验社媒插件评论清洗器（过滤水贴与作者自回、提取真实找卡买家并做违禁词脱敏）
  const clipped = parseClippedSocialPayload({
    platform: "小红书",
    title: "2026年H200八卡整机算力租赁避坑记录",
    url: "https://www.xiaohongshu.com/explore/demo123",
    comments: [
      { nickname: "杭州视觉团队李总", text: "请问2台H200八卡整机租6个月含税专票什么价？能提前锁货吗？微信：hz_ai_li", time: "10分钟前", isAuthor: false },
      { nickname: "路过用户", text: "蹲一个", time: "5分钟前", isAuthor: false },
      { nickname: "原帖博主", text: "已私发你", time: "3分钟前", isAuthor: true }
    ]
  });
  assert.equal(clipped.leads.length, 1);
  assert.equal(clipped.filteredNoiseCount, 2);
  assert.equal(clipped.leads[0].nickname, "杭州视觉团队李总");
  assert.equal(clipped.leads[0].machineCount, 2);
  assert.equal(clipped.leads[0].rentMonths, 6);
  assert.equal(clipped.leads[0].wechat, "hz_ai_li");
  assert.ok(!/(锁货|锁库存|锁量|锁定|保证现货)/.test(clipped.leads[0].rawText));

  // 3) 服务端完整收客闭环：登录拿专属密钥 -> 插件携带 Bearer 推送入收件箱 -> 密钥轮换旧钥失效 -> 忽略/认领清空
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-ext-test-"));
  const srv = createPlatformServer({ dataDir: tmpDir, adminUser: "admin", adminPass: "TestPass@2026" });
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "TestPass@2026" })
    });
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const apRes = await fetch(`${baseUrl}/api/fishpond/autopatrol`, { headers: { Cookie: cookie } });
    assert.equal(apRes.status, 200);
    const apData = await apRes.json();
    assert.equal(apData.ok, true);
    assert.ok(apData.clipToken && apData.clipToken.length >= 20);

    // 伪造密钥必须被拦截
    const badClip = await fetch(`${baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer wrong-token", Origin: "chrome-extension://testext" },
      body: JSON.stringify({ platform: "贴吧", title: "测试", url: "https://tieba.baidu.com/p/1", comments: [] })
    });
    assert.equal(badClip.status, 401);
    assert.equal(badClip.headers.get("access-control-allow-origin"), "chrome-extension://testext");

    // 正确密钥推送真实评论入收件箱
    const okClip = await fetch(`${baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apData.clipToken}`, Origin: "chrome-extension://testext" },
      body: JSON.stringify({
        platform: "百度贴吧",
        title: "急租4090八卡整机",
        url: "https://tieba.baidu.com/p/888999",
        comments: [
          { nickname: "成都算法周工", text: "我们也要租2台4090整机包月，预算7万左右，电话13800138000" },
          { nickname: "水军", text: "666" }
        ]
      })
    });
    assert.equal(okClip.status, 200);
    const clipJson = await okClip.json();
    assert.equal(clipJson.addedCount, 1);
    assert.equal(clipJson.filteredNoiseCount, 1);

    // 查询收件箱确认已入池且标记为插件来源
    const apAfter = await (await fetch(`${baseUrl}/api/fishpond/autopatrol`, { headers: { Cookie: cookie } })).json();
    assert.equal(apAfter.inbox.length, 1);
    assert.equal(apAfter.inbox[0].origin, "extension");
    assert.equal(apAfter.inbox[0].nickname, "成都算法周工");
    assert.equal(apAfter.inbox[0].phone, "13800138000");

    // 认领/清空收件箱
    const disRes = await fetch(`${baseUrl}/api/fishpond/autopatrol/inbox/dismiss`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ inboxIds: [apAfter.inbox[0].inboxId] })
    });
    assert.equal((await disRes.json()).inbox.length, 0);

    // 轮换密钥后旧密钥立刻失效
    const rotRes = await fetch(`${baseUrl}/api/fishpond/autopatrol/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ rotateClipToken: true, enabled: false })
    });
    const rotData = await rotRes.json();
    assert.equal(rotData.enabled, false);
    assert.notEqual(rotData.clipToken, apData.clipToken);
    const oldTokenTry = await fetch(`${baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apData.clipToken}` },
      body: JSON.stringify({ platform: "知乎", title: "测试", url: "https://zhihu.com/q/1", comments: [] })
    });
    assert.equal(oldTokenTry.status, 401);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("15. 深度业务纠偏：门户融资旧闻(2024腾讯新闻)双保险拦截与清理、可触达分级门禁、四类客户专属话术分流与企业一键查号闭环", () => {
  reseedDemoState();
  resetDemo();

  // 1) 真实复现并拦截「穹彻智能 2024-09-06 腾讯新闻融资通稿」
  const prUrl = "https://new.qq.com/rain/a/20240906A01XYZ00";
  const prTitle = "独家首发丨卢策吾联合创立具身智能公司穹彻智能，已完成天使轮和Pre-A轮融资_腾讯新闻";
  assert.equal(isJunkOrSellerAd({ title: prTitle, url: prUrl }), true, "腾讯新闻融资通稿必须在源头被拦截");
  assert.equal(isJunkOrSellerAd({ title: "某大模型公司宣布完成数亿元A轮融资-36氪", url: "https://36kr.com/p/12345" }), true);

  // 即使标题和链接伪装成普通网页，抓回正文暴露 2024-09-06 发布时间也必须二次检出并拦截
  const disguisedHtml = `
    <html><body>
      <h1>穹彻智能具身智能大脑研发动态</h1>
      <div>DeepTech深科技 2024-09-06 10:02 发布于 北京</div>
      <p>近日，具身智能领域初创公司宣布完成累计数亿元融资。</p>
    </body></html>
  `;
  const parsedPrDetail = parseTenderDetailHtml(disguisedHtml, "穹彻智能研发动态");
  assert.equal(parsedPrDetail.publishedAt, "2024-09-06", "正文里的 2024-09-06 发布时间必须被准确提取");
  assert.equal(
    isStaleDiscoveryItem({ publishedAt: parsedPrDetail.publishedAt, url: "https://example.org/p/1", title: "穹彻智能研发动态" }, { maxDays: 60, today: "2026-12-02" }),
    true,
    "抓正文后暴露 2024 年旧日期必须当场淘汰"
  );
  assert.equal(
    shouldPurgeInvalidLead({
      sourceKind: "web_lead",
      platform: "算力券 / 融资备案",
      nickname: "穹彻智能",
      postTitle: prTitle,
      sourceUrl: prUrl,
      rawText: "DeepTech深科技 2024-09-06 10:02 发布于 北京"
    }, { today: "2026-12-02" }),
    true,
    "收件箱脏数据巡检必须清除历史缓存的腾讯新闻旧稿"
  );

  // 本地已存脏数据一键净化（保留正常客户与已联系记录，仅清门户旧闻）
  saveFishpondLeads([
    {
      sourceKind: "web_lead",
      platform: "算力券 / 融资备案",
      nickname: "穹彻智能",
      postTitle: prTitle,
      sourceUrl: prUrl,
      rawText: "独家首发 2024-09-06 10:02 发布于 北京 已完成天使轮融资",
      isDemo: false
    },
    {
      sourceKind: "tender",
      leadSubKind: "gov_tender",
      platform: "中国政府采购网",
      nickname: "山东水利职业学院",
      postTitle: "算力服务器采购公告",
      phone: "0531-67800509",
      budget: 985000,
      isDemo: false
    }
  ]);
  assert.equal(isStaleOrMediaDirtyLead(state.fishpondLeads.find((l) => l.nickname === "穹彻智能"), { today: "2026-12-02" }), true);
  const purgedCount = purgeDirtyFishpondLeads({ today: "2026-12-02" });
  assert.equal(purgedCount, 1);
  assert.ok(!state.fishpondLeads.some((l) => l.nickname === "穹彻智能"));
  assert.ok(state.fishpondLeads.some((l) => l.nickname === "山东水利职业学院"));

  // 2) 可触达分级门禁：有电话 -> direct_contact；实名企业 -> named_entity；无主体无入口 -> unreachable
  assert.equal(evaluateLeadReachability({ nickname: "山东水利职业学院", phone: "0531-67800509" }).reachabilityLevel, "direct_contact");
  assert.equal(evaluateLeadReachability({ nickname: "北京信创达科技有限公司", sourceKind: "web_lead" }).reachabilityLevel, "named_entity");
  assert.equal(evaluateLeadReachability({ nickname: "潜在算力采购方", sourceKind: "web_lead", sourceUrl: "https://blog.example.com/a" }).reachabilityLevel, "unreachable");

  // 3) 四类买家身份自动切换专属话术，彻底杜绝招采/中标企业显示「评论区防屏蔽回复」
  const mockResource = {
    id: "res_test_h200",
    supplierName: "克拉玛依核心机房",
    model: "H200 8卡",
    modelText: "H200 8卡",
    region: { province: "新疆", city: "克拉玛依" },
    clusterNetwork: "IB 3.2T 高速互联",
    feeInclusions: { electricityIncluded: true },
    trialSupported: true,
    quotes: [{ amount: 138000, unit: "元 / 台 / 月" }]
  };

  // 模式 A：高校/政企招采单
  const tenderPack = buildFishpondOutreachTexts({
    lead: {
      sourceKind: "tender",
      leadSubKind: "gov_tender",
      nickname: "山东水利职业学院",
      contactName: "张老师",
      postTitle: "山东水利职业学院算力服务器采购项目",
      modelText: "H200 8卡",
      phone: "0531-67800509"
    },
    resource: mockResource,
    role: "boss"
  });
  assert.equal(tenderPack.playbookMode, "tender_bid");
  assert.ok(!tenderPack.step1.title.includes("评论区"), "招采单绝不能显示评论区防屏蔽回复");
  assert.match(tenderPack.step1.title, /核标电话开场白/);
  assert.match(tenderPack.step2.title, /公对公正式商务配置/);
  assert.ok(!tenderPack.step2.text.includes("哈喽"), "公对公报价函绝不能用轻浮口吻");
  assert.equal(tenderPack.checklist.length, 3);

  // 模式 B：刚中标集成商 / 算力券企业（含一键查号链接与非老板视角底价隐藏）
  const winnerPack = buildFishpondOutreachTexts({
    lead: {
      sourceKind: "web_lead",
      leadSubKind: "bid_winner",
      platform: "中标集成商公示",
      nickname: "北京信创达科技有限公司",
      winnerCompany: "北京信创达科技有限公司",
      postTitle: "某智算中心建设项目中标公告",
      modelText: "H200 8卡"
    },
    resource: mockResource,
    role: "sales"
  });
  assert.equal(winnerPack.playbookMode, "enterprise_b2b");
  assert.ok(!winnerPack.step1.title.includes("评论区"));
  assert.match(winnerPack.step1.text, /祝贺贵司近期中标/);
  assert.equal(winnerPack.lookupLinks.length, 3, "未附电话的实名中标企业必须生成爱企查/企查查/招采电话一键检索链接");
  assert.ok(winnerPack.lookupLinks[0].url.includes(encodeURIComponent("北京信创达科技有限公司")));
  assert.equal(winnerPack.internalHint, null, "非 boss 视角严格隐藏底价核算");

  // 模式 C：小红书/知乎社媒活人评论
  const socialPack = buildFishpondOutreachTexts({
    lead: {
      sourceKind: "comment",
      platform: "小红书",
      nickname: "上海多模态小周",
      modelText: "H200 8卡"
    },
    resource: mockResource,
    role: "boss"
  });
  assert.equal(socialPack.playbookMode, "social_comment");
  assert.match(socialPack.step1.title, /评论区防屏蔽回复/);
  assert.ok(!/\d/.test(socialPack.step1.text), "社媒评论回复严格不含任何数字");

  // 模式 D：微信群聊半熟买家（验证语 <= 28 字）
  const groupPack = buildFishpondOutreachTexts({
    lead: {
      sourceKind: "group_warm",
      platform: "微信群聊",
      nickname: "深圳推理王总",
      modelText: "4090 八卡整机"
    },
    resource: mockResource,
    role: "boss"
  });
  assert.equal(groupPack.playbookMode, "wechat_group");
  assert.ok(groupPack.step1.text.length <= 28, `微信好友验证语必须 <=28 字，实际 ${groupPack.step1.text.length} 字`);

  // 四种模式全量违禁词扫描：0 命中
  for (const pack of [tenderPack, winnerPack, socialPack, groupPack]) {
    assert.ok(!/(锁货|锁库存|锁量|锁定|保证现货)/.test(`${pack.step1.text}\n${pack.step2.text}`));
  }

  // 4) 队列优先级打分：带电话急标 > 未回社媒买家 > 普通无电话线索
  const sUrgentTender = scoreFishpondLeadPriority({ sourceKind: "tender", phone: "0531-67800509", daysLeft: 2, needLevel: "high", budget: 985000 }, { today: "2026-12-02" });
  const sSocialFresh = scoreFishpondLeadPriority({ sourceKind: "comment", hostReplied: false, needLevel: "high" }, { today: "2026-12-02" });
  const sPlainB2b = scoreFishpondLeadPriority({ sourceKind: "web_lead", leadSubKind: "bid_winner", nickname: "某集成商公司" }, { today: "2026-12-02" });
  assert.ok(sUrgentTender > sSocialFresh && sSocialFresh > sPlainB2b);
  assert.equal(describeLeadIdentityBadge({ sourceKind: "web_lead", leadSubKind: "bid_winner", nickname: "北京信创达科技有限公司" }).categoryLabel, "中标总包");
  assert.equal(LIVE_DISCOVERY_SCENES[3].id, "policy_company");
});

test("16. 真人实测回归修复：正确提取投标截止日(不被领标日误导)、政务顶栏与乱码自愈、话术防重名防半截断及招采查号补齐", () => {
  // 1) 原文同时出现「获取采购文件 2026年12月02日」和「并于 ?? 2026年12月09日09时00分 前提交响应文件」时必须取 12-09
  const sdRaw = "项目概况 山东水利职业学院基层水利人才技能培训平台建设-算力服务器 采购项目的潜在供应商应在(山东省政府采购交易平台)获取采购文件(2026年12月02日至2026年12月08日)，并于 ?? 2026年12月09日09时00分 (北京时间)前提交响应文件。 &#xa0; 一、项目基本情况";
  assert.equal(extractTenderDeadlineFromText(sdRaw), "2026-12-09");

  const healed = healFishpondLeadRecord({
    sourceKind: "tender",
    leadSubKind: "gov_tender",
    nickname: "山东水利职业学院",
    postTitle: "山东水利职业学院",
    rawText: sdRaw,
    summary: sdRaw,
    deadline: "2026-12-02",
    daysLeft: 0
  }, { today: "2026-12-02" });
  assert.equal(healed.deadline, "2026-12-09", "历史错误截止日应自动修正为 2026-12-09");
  assert.equal(healed.daysLeft, 7);
  assert.ok(!/&#xa0;|\?\?/.test(healed.rawText), "摘要与原文不应残留 HTML 实体与双问号");

  // 2) 地方政务网顶栏与半截日期片段清理
  const cqDirty = "中国政府网 | 重庆市人民政府网 网站无障碍 适老版 注册 注销 | 登录 首页 政务公开 您当前的位置：首页 > 政务公开 > 通知公告 [索引号] 11500000/2026-00076 发布 关于2026年第二批算力券拟兑现名单的公示";
  const cqClean = cleanLeadDisplayExcerpt(cqDirty);
  assert.ok(!cqClean.includes("网站无障碍") && !cqClean.includes("适老版"));
  assert.match(cqClean, /2026年第二批算力券拟兑现名单/);
  assert.equal(cleanLeadDisplayExcerpt("-11-20 关键词：芜湖市算力券"), "关键词：芜湖市算力券");

  // 3) 招采话术不重复念采购单位名、称呼自然且配齐 10 秒查号链接
  const sdPack = buildFishpondOutreachTexts({
    lead: healed,
    resource: { modelText: "H200 8卡", region: { province: "新疆", city: "克拉玛依" }, quotes: [{ amount: 138000, unit: "元 / 台 / 月" }] },
    role: "boss"
  });
  assert.ok(!sdPack.step1.text.includes("发布的「山东水利职业学院」"), "话术绝不应把采购单位名重复当成项目名");
  assert.ok(!sdPack.step1.text.includes("潜在供应商应在"), "话术不应误把公告套话当成项目名");
  assert.match(sdPack.step1.text, /基层水利人才技能培训平台建设/);
  assert.match(sdPack.step1.text, /山东水利职业学院采购负责老师您好/);
  assert.equal(sdPack.lookupLinks.length, 3, "缺电话的实名高校招采单也必须配齐 3 个一键查号链接");

  // 4) 中标总包标题去掉多余汉字空格、不截断在半个词，且已有电话时必问清单不再让去查号
  const linyiPack = buildFishpondOutreachTexts({
    lead: {
      sourceKind: "web_lead",
      leadSubKind: "bid_winner",
      nickname: "中国移动通信集团山东有限公司临沂分公司",
      postTitle: "某单位 人工智能 算力 分中心建设项目中标（成交）结果公告",
      phone: "0539-8886666"
    },
    resource: { modelText: "H200 8卡", quotes: [{ amount: 138000, unit: "元 / 台 / 月" }] },
    role: "boss"
  });
  assert.ok(!linyiPack.step1.text.includes("人工智能 算力 分中心"), "应自动压缩中文词间断层空格");
  assert.ok(!linyiPack.step1.text.includes("结果公"), "标题收束不应截出半截词");
  assert.ok(!linyiPack.checklist[0].includes("先点上方按钮查出"), "已有电话的中标总包不应再提示先查号");
});

test("17. 鱼塘纯居间重塑回归：三大运营商/发券机关/医院/算力券兑现/CSDN 100% 拦截，中标乙方绝不误带甲方座机", () => {
  assert.equal(FISHPOND_FEEDBACK_REASONS.length, 4);

  // 1) 真实错单样本库：全部必须被服务端与前端双门禁 100% 拦死
  const invalidSamples = [
    { nickname: "中国联合网络通信有限公司芜湖市分公司", postTitle: "2026年芜湖市算力券供给方服务商目录公示", leadSubKind: "policy_subsidy", sourceUrl: "https://wuhu.gov.cn/1" },
    { nickname: "重庆市大数据应用发展管理局", postTitle: "关于2026年第二批算力券拟兑现名单的公示", leadSubKind: "policy_subsidy", sourceUrl: "https://cq.gov.cn/2" },
    { nickname: "中国移动通信集团山东有限公司临沂分公司", postTitle: "某智算分中心建设项目中标公告", leadSubKind: "bid_winner", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202612/t1.htm" },
    { nickname: "中国电信股份有限公司杭州分公司", postTitle: "政务云算力服务采购中标结果公告", leadSubKind: "bid_winner", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202612/t2.htm" },
    { nickname: "联通（江苏）产业互联网有限公司", postTitle: "市级智算中心算力扩容中标公告", leadSubKind: "bid_winner", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202612/t3.htm" },
    { nickname: "新疆维吾尔自治区疾病预防控制中心", postTitle: "疾控信息机房GPU服务器采购招标公告", leadSubKind: "gov_tender", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/gkzb/202612/t4.htm" },
    { nickname: "江苏省气候中心", postTitle: "气候数值模拟高性能计算节点采购招标公告", leadSubKind: "gov_tender", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/gkzb/202612/t5.htm" },
    { nickname: "中国医科大学附属盛京医院", postTitle: "医院影像AI算力一体机硬件采购公开招标", leadSubKind: "gov_tender", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/gkzb/202612/t6.htm" },
    { nickname: "常州市第一人民医院", postTitle: "智慧医疗算力服务器硬件设备采购公告", leadSubKind: "gov_tender", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/gkzb/202612/t7.htm" },
    { nickname: "某市特检院", postTitle: "特检院数据机房精密空调及UPS电源维保采购公告", leadSubKind: "gov_tender", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/gkzb/202612/t8.htm" },
    { nickname: "阿里云计算有限公司", postTitle: "算力调度平台中标结果公告", leadSubKind: "bid_winner", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202612/t9.htm" },
    { nickname: "csdn_user_88", postTitle: "4090 GPU 算力租赁对比测评", platform: "CSDN 技术社区", sourceKind: "web_lead", sourceUrl: "https://blog.csdn.net/u01/article/details/123" }
  ];
  for (const sample of invalidSamples) {
    assert.equal(isInvalidBrokerageEntity(sample), true, `服务端必须拦死无效样本：${sample.nickname}`);
    assert.equal(shouldPurgeInvalidLead(sample, { today: "2026-12-02" }), true, `收件箱清洗必须拦死：${sample.nickname}`);
    assert.equal(isInvalidBrokerageTarget(sample), true, `前端门禁必须拦死无效样本：${sample.nickname}`);
  }

  // 2) 优质正向样本必须放行（高校算力租赁 + 民营中标总包乙方 + 拟申领算力券的民营 AI 公司）
  const validSamples = [
    { nickname: "山东水利职业学院", postTitle: "山东水利职业学院算力服务器租赁询价公告", leadSubKind: "gov_tender", sourceKind: "tender", phone: "0531-67800509", publishedAt: "2026-12-01", sourceUrl: "https://www.ccgp.gov.cn/cggg/dfgg/xjgg/202612/t_ok1.htm" },
    { nickname: "珠海市南风信息技术有限公司", winnerCompany: "珠海市南风信息技术有限公司", buyerUnit: "中华人民共和国拱北海关", postTitle: "拱北海关智能分析算力项目中标公告", leadSubKind: "bid_winner", sourceKind: "web_lead", publishedAt: "2026-12-01", sourceUrl: "https://www.ccgp.gov.cn/cggg/zygg/zbgg/202612/t_ok2.htm" },
    { nickname: "杭州星云智算科技有限公司", postTitle: "2026年高新区算力券拟申领支持企业名单公示", leadSubKind: "policy_subsidy", sourceKind: "web_lead", publishedAt: "2026-12-01", sourceUrl: "https://gxq.gov.cn/2026/ok3.html" }
  ];
  for (const okLead of validSamples) {
    assert.equal(isInvalidBrokerageEntity(okLead), false, `不应误杀优质样本：${okLead.nickname}`);
    assert.equal(shouldPurgeInvalidLead(okLead, { today: "2026-12-02" }), false, `收件箱不应误清优质样本：${okLead.nickname}`);
    assert.equal(isInvalidBrokerageTarget(okLead), false, `前端不应误杀优质样本：${okLead.nickname}`);
  }

  // 3) 根治中标乙方电话张冠李戴：珠海市南风信息技术有限公司中标海关项目，公告末尾仅挂海关甲方与代理座机
  const nanfengHtml = `
    <html><body>
      <h2>一、项目基本情况</h2>
      <p>发布时间：2026-12-01</p>
      <h2>二、中标（成交）信息</h2>
      <table>
        <tr><th>供应商名称</th><th>中标金额</th><th>主要标的</th></tr>
        <tr><td>珠海市南风信息技术有限公司</td><td>168.50万元</td><td>H200 GPU算力节点集成服务</td></tr>
      </table>
      <h2>三、凡对本次公告内容提出询问，请按以下方式联系</h2>
      <p>1.采购人信息 名称：中华人民共和国拱北海关 联系方式：0756-8164201</p>
      <p>2.采购代理机构信息 名称：广东中采招标代理有限公司 项目联系人：王工 联系方式：0756-8899001</p>
    </body></html>
  `;
  const detail = parseTenderDetailHtml(nanfengHtml, "拱北海关智能算力项目中标公告");
  assert.equal(detail.winnerCompany, "珠海市南风信息技术有限公司");
  assert.equal(detail.contactPhone, "0756-8164201");
  assert.equal(detail.winnerPhone, "", "公告末尾甲方/代理座机绝不能当成中标乙方电话");
  assert.ok(detail.tableExcerpt.includes("珠海市南风信息技术有限公司 | 168.50万元"), "tableExcerpt 必须保留 HTML 表格行列结构");

  // 4) 当中标栏位明确给出独立乙方联系电话（且不与末尾甲方电话重合）时，应正确提取
  const withWinnerPhoneHtml = `
    <html><body>
      <h2>中标（成交）信息</h2>
      <p>供应商名称：深圳极光智算科技有限公司 供应商联系电话：13922886655 中标金额：240万元</p>
      <h2>采购人信息</h2>
      <p>采购人名称：某大学实验室 联系方式：0755-26531111</p>
    </body></html>
  `;
  const detail2 = parseTenderDetailHtml(withWinnerPhoneHtml, "高校算力中标公告");
  assert.equal(detail2.winnerPhone, "13922886655");

  // 5) 历史中标旧卡带未核验的甲方座机时，healFishpondLeadRecord 应自动剥离该误填座机
  const healedNanfeng = healFishpondLeadRecord({
    sourceKind: "web_lead",
    leadSubKind: "bid_winner",
    nickname: "珠海市南风信息技术有限公司",
    buyerUnit: "中华人民共和国拱北海关",
    phone: "0756-8164201",
    contactPhone: "0756-8164201",
    rawText: "采购人信息：中华人民共和国拱北海关 联系方式：0756-8164201"
  }, { today: "2026-12-02" });
  assert.equal(healedNanfeng.phone, "");
  assert.equal(healedNanfeng.contactPhone, "");
});

test("18. 社媒评论区去伪(含 AI 语义踢双簧小号)与错单一键拉黑反馈学习闭环 API", async () => {
  // 1) 规则层：小红书博主已回复的真实买家不被误删、未回复买家优先置顶；同行马甲/DIY单卡/>7天旧评全部踢掉
  const clipParsed = parseClippedSocialPayload({
    platform: "小红书",
    title: "2026 H200 八卡整机算力租赁真实价格参考",
    url: "https://www.xiaohongshu.com/explore/67a1234567890",
    today: "2026-12-02",
    comments: [
      { nickname: "深圳大模型创业阿凯", text: "急租 2 台 H200 8卡整机跑训练，需要含税专票，有报价吗？", time: "2小时前", isAuthor: false, hostReplied: true },
      { nickname: "杭州视觉研发林工", text: "想问下 4090 整机租半年包月大概多少钱？能远程试机吗", time: "昨天", isAuthor: false, hostReplied: false },
      { nickname: "华东算力租赁小王", bio: "自家机房一手资源", text: "我们有 H200 整机现货可租，欢迎同行返佣合作，私我报价", time: "1小时前", isAuthor: false, hostReplied: false },
      { nickname: "学生装机党", text: "自己装机打游戏黑神话买一张 4090 还是按小时租单卡划算？", time: "3小时前", isAuthor: false, hostReplied: false },
      { nickname: "老评论用户", text: "求租 2 台 H100 整机报价", time: "15天前", isAuthor: false, hostReplied: false },
      { nickname: "拉黑同行小号", text: "问下 H200 8卡整机包月什么价格", time: "1小时前", isAuthor: false, hostReplied: false }
    ],
    blockedNames: new Set(["拉黑同行小号"])
  });
  assert.equal(clipParsed.leads.length, 2, "应只保留 2 位真买家（含博主已回复的阿凯与未回复的林工）");
  assert.equal(clipParsed.leads[0].nickname, "杭州视觉研发林工", "博主尚未回复的买家应优先置顶");
  assert.equal(clipParsed.leads[0].hostReplied, false);
  assert.equal(clipParsed.leads[1].nickname, "深圳大模型创业阿凯", "博主回复了买家不应误判成博主本人删掉");
  assert.equal(clipParsed.leads[1].hostReplied, true);
  assert.ok(clipParsed.filteredNoiseCount >= 4);

  // 2) 启动真实平台后端 + 本地 Mock DeepSeek，验证 /api/fishpond/clip AI 语义踢隐蔽双簧小号 & /api/fishpond/feedback 全流程
  const mockAiServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const userMsg = body.messages?.[1]?.content || "";
      const parsedUser = JSON.parse(userMsg || "{}");
      const comments = Array.isArray(parsedUser.comments) ? parsedUser.comments : [];
      // 模拟 AI 识别出“隐蔽托儿”为同行双簧小号并剔除，仅保留“真实企业买方”
      const kept = comments
        .filter((c) => !String(c.nickname || "").includes("隐蔽托儿"))
        .map((c) => ({
          idx: c.idx,
          modelText: "H200 8卡",
          needLevel: "high",
          reasonWhyReal: "明确要整机包月且需专票，属高意向 B 端买方"
        }));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ kept }) } }] }));
    });
  });
  await new Promise((resolve) => mockAiServer.listen(0, "127.0.0.1", resolve));
  const aiPort = mockAiServer.address().port;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-fp-fb-"));
  const server = createPlatformServer({ dataDir: tmpDir, adminUser: "admin", adminPass: "Test@1234" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 登录获取 Cookie
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Test@1234" })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

    // 配置本地 Mock DeepSeek
    const aiCfgRes = await fetch(`${baseUrl}/api/ai/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ baseUrl: `http://127.0.0.1:${aiPort}`, model: "deepseek-chat", apiKey: "sk-mock-test" })
    });
    assert.equal(aiCfgRes.status, 200);

    // 推送社媒评论至 /api/fishpond/clip，验证 AI 踢掉隐蔽托儿、保留真实买方进收件箱
    const clipRes = await fetch(`${baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        platform: "小红书",
        title: "H200 整机算力租用交流",
        url: "https://www.xiaohongshu.com/explore/67a9999999",
        comments: [
          { nickname: "真实企业买方张总", text: "我们AI团队要租4台H200整机半年，含税专票请报价", time: "1小时前", isAuthor: false, hostReplied: false },
          { nickname: "隐蔽托儿小陈", text: "楼主家的H200整机租着真稳，求再报价两台", time: "2小时前", isAuthor: false, hostReplied: false }
        ]
      })
    });
    const clipData = await clipRes.json();
    assert.equal(clipRes.status, 200);
    assert.equal(clipData.aiFiltered, true);
    assert.equal(clipData.addedCount, 1, "AI 语义去伪应踢掉隐蔽托儿，仅入库 1 位真买方");
    assert.equal(clipData.leads[0].nickname, "真实企业买方张总");

    // 标记错单拉黑 POST /api/fishpond/feedback，应持久落盘并同步清出收件箱
    const fbPost = await fetch(`${baseUrl}/api/fishpond/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        reason: "seller_peer",
        buyerName: "真实企业买方张总",
        nickname: "真实企业买方张总",
        title: "H200 整机算力租用交流",
        sourceUrl: "https://www.xiaohongshu.com/explore/67a9999999",
        inboxId: clipData.leads[0].inboxId
      })
    });
    const fbPostData = await fbPost.json();
    assert.equal(fbPost.status, 200);
    assert.equal(fbPostData.ok, true);
    assert.equal(fbPostData.removedInboxCount, 1, "标错后应同步从收件箱移出该错单");
    assert.equal(fbPostData.inbox.length, 0);

    // 查反馈库 GET /api/fishpond/feedback
    const fbGet = await fetch(`${baseUrl}/api/fishpond/feedback`, { headers: { Cookie: cookie } });
    const fbGetData = await fbGet.json();
    assert.equal(fbGetData.total, 1);
    assert.equal(fbGetData.blockedCount, 1);

    // 再次通过插件推同一昵称，必须被持久黑名单直接挡在门外
    const clipRes2 = await fetch(`${baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        platform: "小红书",
        title: "另一个算力贴",
        url: "https://www.xiaohongshu.com/explore/67a8888888",
        comments: [
          { nickname: "真实企业买方张总", text: "急租 2 台 H200 整机报价", time: "10分钟前", isAuthor: false, hostReplied: false }
        ]
      })
    });
    const clipData2 = await clipRes2.json();
    assert.equal(clipData2.totalExtracted, 0, "已拉黑主体再次出现应被直接拦死");

    // 撤销拉黑 DELETE /api/fishpond/feedback
    const fbDel = await fetch(`${baseUrl}/api/fishpond/feedback?id=${encodeURIComponent(fbPostData.item.id)}`, {
      method: "DELETE",
      headers: { Cookie: cookie }
    });
    const fbDelData = await fbDel.json();
    assert.equal(fbDel.status, 200);
    assert.equal(fbDelData.total, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => mockAiServer.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
