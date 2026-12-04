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
  hasAnyContact,
  contactTier,
  extractSafeQq,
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
  matchFishpondLeadToInventory,
  buildAntiBypassSourcingText,
  analyzeWechatGroupForFishpond,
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
  checkXhsRepeat,
  buildUpstreamPlatformLinks,
  classifyUpstreamCandidate,
  parseUpstreamSocialInput,
  computeLeadStaleDays,
  scoreUpstreamLeadPriority,
  buildUpstreamOutreachTexts,
  detectUpstreamSpecConflicts,
  evaluateUpstreamRiskSignals,
  buildUpstreamEnterpriseLinks,
  computeUpstreamDemandGaps,
  computeInternalUpstreamPriceBand,
  matchUpstreamLeadToActiveDemands,
  buildFishpondCuratedReason,
  selectTodayCuratedLeads,
  UPSTREAM_KB_META,
  UPSTREAM_SPEC_RULES,
  BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  checkCorpScaleMismatch,
  calculateUpstreamAllInMonthly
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
  convertFishpondLeadToResource,
  convertFishpondLeadToIntermediary,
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
  parseClippedUpstreamPayload,
  splitVoucherSupplyTableCompanies,
  parseSoSearchHtml,
  parseSogouSearchHtml,
  parseCcgpSearchHtml,
  isUpstreamPatrolItemStale,
  buildExistingLibraryKeySet,
  isLeadInExistingLibrary,
  runUpstreamDiscoverySweep,
  parseTenderDetailHtml,
  extractTenderDeadlineFromText,
  isStaleDiscoveryItem,
  evaluateLeadReachability,
  shouldPurgeInvalidLead,
  parseClippedSocialPayload,
  DEFAULT_AUTOPATROL_SCENES,
  splitVoucherTableCompanies,
  extractGithubOrgCandidates,
  validateBusinessEmail,
  buildCargoToBuyerStrategy,
  waterfallEnrichCompanyContact,
  mergeCrossChannelLeads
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
    "../components/FishpondMailModal.vue",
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
    wechat: "bj_zhao_ai",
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

  // 5) 本周轻量效果统计（锁定同一基准日，防止跨午夜日期漂移）
  edited.convertedAt = "2026-12-02";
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

test("19. 第2A批 AI 四跳侦察底座：算力券表格逐行裂变、GitHub 活跃团队、三阶瀑布挖 CTO 邮箱、跨渠道合档升温与以货定客反推", async () => {
  // 1) 默认自动巡客水源已彻底移出重型政采 gov_tender，切换为 4 路纯民营真客水源
  assert.deepEqual(DEFAULT_AUTOPATROL_SCENES, ["voucher_table", "github_ai", "ai_funding_hiring", "bid_winner"]);
  assert.ok(!DEFAULT_AUTOPATROL_SCENES.includes("gov_tender"));

  // 2) 算力券拟申领公示表格逐行裂变（踢掉运营商与机关，保留民营真买家并提取额度与 whyNowHook）
  const voucherTable = [
    "序号 | 企业名称 | 拟申领算力券额度 | 应用场景",
    "1 | 杭州星云智算科技有限公司 | 50万元 | 多模态大模型推理",
    "2 | 中国联合网络通信有限公司杭州市分公司 | 80万元 | 算力中心",
    "3 | 苏州深蓝机器人有限公司 | 30万元 | 具身智能训练",
    "4 | 深圳极光人工智能有限公司 | 120万元 | H200 集群微调"
  ].join("\n");
  const splitLeads = splitVoucherTableCompanies(voucherTable, {
    title: "2026年高新区第一批算力券拟申领企业名单公示",
    url: "https://gxq.gov.cn/2026/voucher-list.html",
    publishedAt: "2026-12-01",
    isInvalidEntity: (c) => isInvalidBrokerageEntity(c)
  });
  assert.equal(splitLeads.length, 3, "应精准裂变出 3 家民营企业并剔除联通分公司");
  assert.equal(splitLeads[0].nickname, "杭州星云智算科技有限公司");
  assert.equal(splitLeads[0].budget, 500000);
  assert.match(splitLeads[0].whyNowHook, /算力券拟申领/);
  assert.equal(splitLeads[2].budget, 1200000);

  // 服务商供给方目录或事后拟兑现公示必须 0 裂变
  assert.equal(
    splitVoucherTableCompanies(voucherTable, { title: "2026年算力券服务商供给方目录公示", url: "https://a.gov.cn/1" }).length,
    0
  );
  assert.equal(
    splitVoucherTableCompanies(voucherTable, { title: "2026年第二批算力券拟兑现名单公示", url: "https://a.gov.cn/2" }).length,
    0
  );

  // 3) GitHub / 魔搭活跃中文大模型团队提取（过滤大厂官方库）
  const ghLeads = extractGithubOrgCandidates([
    { title: "alibaba/Qwen2.5", snippet: "阿里云开源大模型", url: "https://github.com/alibaba/Qwen2.5", pubDate: "2026-12-01" },
    { title: "xingyun-lab/VideoGen-CN - 杭州星云智算科技有限公司开源视频生成框架", snippet: "基于 4090 / H200 推理优化，商务与技术联系 cto@xingyun-ai.cn", url: "https://github.com/xingyun-lab/VideoGen-CN", pubDate: "2026-12-01" }
  ], { today: "2026-12-02" });
  assert.equal(ghLeads.length, 1);
  assert.equal(ghLeads[0].email, "cto@xingyun-ai.cn");
  assert.equal(ghLeads[0].contactRole, "CTO / 技术负责人");

  // 4) 邮箱质检：踢除 noreply / example 占位邮箱，识别企业域名 CTO 角色
  assert.equal(validateBusinessEmail("noreply@github.com").valid, false);
  assert.equal(validateBusinessEmail("test@example.com").valid, false);
  const validMail = validateBusinessEmail("cto@shenlan-robo.cn", { companyName: "苏州深蓝机器人有限公司" });
  assert.equal(validMail.valid, true);
  assert.equal(validMail.isCorporateDomain, true);
  assert.equal(validMail.contactRole, "CTO / 技术负责人");

  // 5) 三阶瀑布挖决策人（模拟第 1 阶官网无果 -> 第 2 阶 GitHub 挖出 CTO 邮箱）
  const targetLead = { nickname: "苏州深蓝机器人有限公司", winnerCompany: "苏州深蓝机器人有限公司", leadSubKind: "policy_subsidy", phone: "", email: "" };
  const enriched = await waterfallEnrichCompanyContact(targetLead, {
    runUnifiedWebSearch: async (q) => {
      if (q.includes("site:github.com")) {
        return {
          items: [{
            title: "shenlan-robo - 苏州深蓝机器人有限公司",
            snippet: "具身智能开源项目，联系技术负责人 cto@shenlan-robo.cn",
            url: "https://github.com/shenlan-robo"
          }]
        };
      }
      return { items: [] };
    }
  });
  assert.equal(enriched.email, "cto@shenlan-robo.cn");
  assert.equal(enriched.contactRole, "CTO / 技术负责人");
  assert.equal(enriched.contactSource, "GitHub 公开主页");

  // 6) 跨渠道同公司合档升温（算力券 + GitHub 两条合并为 1 条高意向，signalChannels 累加）
  const merged = mergeCrossChannelLeads(
    [{ nickname: "杭州星云智算科技有限公司", winnerCompany: "杭州星云智算科技有限公司", budget: 500000, whyNowHook: "刚入选算力券拟申领名单", signalChannels: ["算力券表格裂变"], needLevel: "normal" }],
    [{ nickname: "杭州星云智算科技有限公司", email: "cto@xingyun-ai.cn", contactRole: "CTO / 技术负责人", whyNowHook: "GitHub 持续更新视频大模型", signalChannels: ["GitHub 开源活跃"], needLevel: "normal" }]
  );
  assert.equal(merged.leads.length, 1);
  assert.equal(merged.upgradedCount, 1);
  assert.equal(merged.leads[0].needLevel, "high");
  assert.equal(merged.leads[0].signalChannels.length, 2);
  assert.equal(merged.leads[0].email, "cto@xingyun-ai.cn");

  // 7) 以货定客卡型反推策略（4090 / H200 / 昇腾 910B 精准分流）
  const strat910 = buildCargoToBuyerStrategy({ modelText: "昇腾 910B 64G", rentableMachines: 4 });
  assert.ok(strat910.scenes.includes("bid_winner") && strat910.scenes.includes("voucher_table"));
  const strat4090 = buildCargoToBuyerStrategy({ modelText: "RTX 4090 8卡", rentableMachines: 8 });
  assert.equal(strat4090.scenes[0], "github_ai");
  const stratH200 = buildCargoToBuyerStrategy({ modelText: "H200 SXM 8卡", rentableMachines: 2 });
  assert.equal(stratH200.scenes[0], "ai_funding_hiring");
});

test("20. 第2A批前端业务与服务端战役闭环：库里有可配绿标、防跳单调货单、微信群4重踢贩子、3套小红书钩子图与双路自学习API", async () => {
  // 1) 货源 <-> 鱼塘双向自动匹配（在架 H200 + 15 天内临期空机均命中，无货卡型不误匹配）
  const resources = [
    { id: "r_h200", modelText: "H200 SXM 8卡", rentableMachines: 3, listingStatus: "上架" },
    { id: "r_4090_rented", modelText: "RTX 4090 8卡", rentableMachines: 0, listingStatus: "上架" }
  ];
  const deals = [
    { id: "d_exp", stage: "已签约/成交", primaryResourceId: "r_4090_rented", contract: { quantity: 2, leaseStatus: "在租", leaseEndDate: "2026-12-10" } }
  ];
  const mSpot = matchFishpondLeadToInventory({ modelText: "H200 八卡整机" }, resources, deals, { today: "2026-12-02" });
  assert.equal(mSpot.matched, true);
  assert.match(mSpot.badge, /库里有可配/);
  const mExp = matchFishpondLeadToInventory({ modelText: "4090 整机" }, resources, deals, { today: "2026-12-02" });
  assert.equal(mExp.matched, true);
  assert.equal(mExp.expiringSoon, true);
  const mNone = matchFishpondLeadToInventory({ modelText: "昇腾 910B" }, resources, deals, { today: "2026-12-02" });
  assert.equal(mNone.matched, false);

  // 2) 防跳单上游调货单：必须彻底抹掉买家公司名、联系人、手机微信且 0 违禁词
  const sourcing = buildAntiBypassSourcingText({
    nickname: "杭州星云智算科技有限公司",
    contactName: "张总",
    phone: "13800138000",
    wechat: "xy_zhang888",
    modelText: "昇腾 910B 8卡整机",
    machineCount: 4,
    rentMonths: 6,
    budget: 360000,
    leadSubKind: "policy_subsidy"
  });
  assert.ok(!sourcing.includes("星云智算") && !sourcing.includes("张总") && !sourcing.includes("13800138000") && !sourcing.includes("xy_zhang888"));
  assert.ok(!/(锁货|锁库存|锁量|锁定|保证现货)/.test(sourcing));
  assert.match(sourcing, /昇腾 910B/);

  // 3) 微信群聊 4 重踢贩子洗客（踢自家上游、拉黑主体、同群既卖卡又问价双面广告党；带客同行单独分流）
  const mockBatch = {
    items: [
      { kind: "resource", speaker: "双面贩子老刘", resource: { modelText: "H200" }, rawText: "自家机房 H200 现货直出" },
      { kind: "demand", speaker: "双面贩子老刘", demand: { modelText: "H200", machineCount: 2 }, rawText: "问下 H200 2台什么价" },
      { kind: "demand", speaker: "新疆合作机房陈工", demand: { modelText: "4090", contactPhone: "13911112222" }, rawText: "找 4090 报价" },
      { kind: "demand", speaker: "渠道老李", demand: { modelText: "H200", machineCount: 2 }, rawText: "帮客户找 2 台 H200 整机，同行有货私聊合作对缝" },
      { kind: "demand", speaker: "真实AI研发赵总", demand: { modelText: "4090", machineCount: 4, rentMonths: 6, contactWechat: "zhao_ai66" }, rawText: "我们自己团队急租 4 台 4090 整机半年" }
    ]
  };
  const washed = analyzeWechatGroupForFishpond(mockBatch, {
    state: {
      resources: [{ supplierName: "新疆合作机房", contacts: [{ name: "新疆合作机房陈工", phone: "13911112222" }] }],
      intermediaries: []
    },
    blockedNames: new Set(),
    today: "2026-12-02",
    groupName: "华东算力群"
  });
  assert.equal(washed.buyerLeads.length, 1, "只应留下 1 位干净终端买家");
  assert.equal(washed.buyerLeads[0].nickname, "真实AI研发赵总");
  assert.equal(washed.channelPeerLeads.length, 1, "带客同行应单独分流不污染终端队列");
  assert.equal(washed.channelPeerLeads[0].leadSubKind, "channel_peer");
  assert.ok(washed.kickedSellerAdCount >= 2 && washed.kickedPeerCount >= 1);

  // 3b) 真实串联 analyzeGroupChat -> analyzeWechatGroupForFishpond 回归：防止“同行有货私聊合作对缝”被上游误判为卖货资源
  const realGroupRaw = [
    "双面贩子老刘 10:01",
    "自家机房 H200 八卡整机现货直出，欢迎同行返佣",
    "双面贩子老刘 10:03",
    "问下 H200 2台什么价？",
    "渠道老李 10:05",
    "帮客户找 2 台 H200 整机，同行有货私聊合作对缝",
    "真实AI研发赵总 10:08",
    "我们团队急租 2 台 4090 整机包月半年，含税专票预算 8 万，微信 zhao_ai88"
  ].join("\n");
  const realWashed = analyzeWechatGroupForFishpond(analyzeGroupChat(realGroupRaw, { today: "2026-12-02" }), {
    state: { resources: [], intermediaries: [] },
    blockedNames: new Set(),
    today: "2026-12-02",
    groupName: "真实测试群"
  });
  assert.equal(realWashed.buyerLeads.length, 1);
  assert.equal(realWashed.buyerLeads[0].nickname, "真实AI研发赵总");
  assert.equal(realWashed.channelPeerLeads.length, 1, "真实群聊中「帮客户找...同行有货私聊合作对缝」必须准确分流进带客同行");
  assert.equal(realWashed.channelPeerLeads[0].nickname, "渠道老李");
  assert.match(formatRangeLivePrice(2.2, { unit: "元 / 卡 / 小时" }), /¥2\.\d ~ ¥2\.\d/);

  // 4) 小红书新增 3 套爆款干货钩子图：双层合规 0 违禁词
  for (const tpl of ["weekly_quote", "cloud_vs_monthly", "voucher_pitfall"]) {
    const pack = buildXhsCopyPack({ source: { modelText: "H200 八卡整机", machines: 4, basePrice: 138000, invoiceType: "专票", electricityIncluded: true }, template: tpl });
    assert.equal(pack.compliance.isClean, true, `模板 ${tpl} 必须双层合规零违禁词`);
    assert.ok(pack.coverBullets.length >= 5);
  }

  // 5) 服务端默认巡客 4 路民营水源 + 双路正例自学习 + 战役记录持久化 API
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-2a-api-"));
  const server = createPlatformServer({ dataDir: tmpDir, adminUser: "admin", adminPass: "Test@1234" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Test@1234" })
    });
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

    const apRes = await fetch(`${baseUrl}/api/fishpond/autopatrol`, { headers: { Cookie: cookie } });
    const apData = await apRes.json();
    assert.equal(apData.ok, true);
    assert.deepEqual(apData.scenes, ["voucher_table", "github_ai", "ai_funding_hiring", "bid_winner"]);

    // 提交正例自学习（转正式需求）
    const posRes = await fetch(`${baseUrl}/api/fishpond/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        direction: "positive",
        reason: "converted_demand",
        buyerName: "杭州星云智算科技有限公司",
        modelText: "H200 8卡",
        platform: "算力券拟申领名单"
      })
    });
    const posData = await posRes.json();
    assert.equal(posRes.status, 200);
    assert.equal(posData.item.direction, "positive");

    const fbListRes = await fetch(`${baseUrl}/api/fishpond/feedback`, { headers: { Cookie: cookie } });
    const fbList = await fbListRes.json();
    assert.equal(fbList.positiveCount, 1);
    assert.equal(fbList.blockedCount, 0, "正例绝不能误计入拉黑数");

    // 战役列表查询接口正常
    const cmpRes = await fetch(`${baseUrl}/api/fishpond/campaigns`, { headers: { Cookie: cookie } });
    const cmpData = await cmpRes.json();
    assert.equal(cmpRes.status, 200);
    assert.equal(cmpData.ok, true);
    assert.ok(Array.isArray(cmpData.items));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("26. 上游机房寻源重构：12平台矩阵 + 严进排雷分级 + 运营商折叠 + 未税13%折算 + 白名单裂变 + 转货源库/转合作同行全闭环", () => {
  reseedDemoState();
  resetDemo();

  // 1) 12 平台寻源分组链接（覆盖小红书/知乎/贴吧/B站/抖音/V2EX/NodeSeek/Hostloc/掘金/闲鱼/1688/脉脉/白名单/公众号）
  const groups = buildUpstreamPlatformLinks("H200");
  const allLinks = groups.flatMap((g) => g.links);
  assert.ok(groups.length >= 3);
  assert.ok(allLinks.length >= 12, `应至少覆盖 12 个上游寻源平台，实际 ${allLinks.length}`);
  assert.ok(allLinks.some((l) => l.url.includes("v2ex.com")));
  assert.ok(allLinks.some((l) => l.url.includes("nodeseek.com")));
  assert.ok(allLinks.some((l) => l.url.includes("hostloc.com")));
  assert.ok(allLinks.some((l) => l.url.includes("juejin.cn")));
  assert.ok(allLinks.some((l) => l.url.includes("goofish.com")));
  assert.ok(allLinks.some((l) => l.url.includes("1688.com")));
  assert.ok(allLinks.some((l) => l.url.includes("maimai.cn")));

  // 2) 严进排雷 + 三级分级 + 未税价自动折算 13% 专票
  assert.equal(classifyUpstreamCandidate({ nickname: "玩家阿强", rawText: "自己装机出闲置单卡 4090 二手显卡，打黑神话用" }).accepted, false);
  assert.equal(classifyUpstreamCandidate({ nickname: "全型号最低价", rawText: "全型号都有全网最低价欢迎私我" }).accepted, false);
  assert.equal(classifyUpstreamCandidate({ nickname: "阿里云官方旗舰", rawText: "阿里云官网活动 GPU 服务器租赁" }).accepted, false);

  const tierA = classifyUpstreamCandidate({
    nickname: "甘肃庆阳智算中心",
    rawText: "自家自持机房直出 8 台 H200 八卡整机，庆阳节点随时可实地看机房，含 13% 专票底价 6.8 万/台/月"
  });
  assert.equal(tierA.accepted, true);
  assert.equal(tierA.upstreamTier, "tier_a");
  assert.equal(tierA.isCarrier, false);
  assert.equal(tierA.regionHint, "庆阳");
  assert.equal(tierA.quoteAmount, 68000);
  assert.equal(tierA.priceMode, "含税");

  const tierB = classifyUpstreamCandidate({
    nickname: "华东算力老吴",
    rawText: "杭州机房刚空出 4 台 RTX 4090 八卡整机，未税价 18000 元/台/月，支持远程验卡与返佣"
  });
  assert.equal(tierB.accepted, true);
  assert.equal(tierB.upstreamTier, "tier_b");
  assert.equal(tierB.priceMode, "未税");
  assert.equal(tierB.taxIncludedEst, Math.round(18000 * 1.13));

  const tierC = classifyUpstreamCandidate({
    nickname: "中国移动某省政企分公司",
    rawText: "中国移动智算中心有 16 台昇腾 910B 整机可排期，可开专票"
  });
  assert.equal(tierC.accepted, true);
  assert.equal(tierC.upstreamTier, "tier_c_carrier");
  assert.equal(tierC.isCarrier, true);

  assert.ok(scoreUpstreamLeadPriority(tierA) > scoreUpstreamLeadPriority(tierB));
  assert.ok(scoreUpstreamLeadPriority(tierB) > scoreUpstreamLeadPriority(tierC));

  // 3) 社媒/评论区/群聊一键提取 + 上游核验 3 角度话术零违禁词
  const sampleText = [
    "甘肃庆阳智算中心-陈经理",
    "自家自持机房直出 8 台 H200 八卡整机，庆阳节点随时可看机房，含税 6.8 万/台/月，电话 13800138800",
    "",
    "华东渠道老吴",
    "杭州 4 台 4090 八卡整机，未税价 18000 元/台/月，微信 hz_wu88",
    "",
    "中国联通智算节点",
    "中国联通算力中心 10 台 910B 整机可租",
    "",
    "散户阿强",
    "个人单卡 4090 二手游戏卡出售"
  ].join("\n");
  const parsedUp = parseUpstreamSocialInput(sampleText, { platform: "小红书", today: "2026-12-03" });
  assert.equal(parsedUp.leads.length, 3);
  assert.equal(parsedUp.stats.carrierCount, 1);
  assert.ok(parsedUp.stats.noiseCount >= 1);
  assert.equal(parsedUp.leads[0].upstreamTier, "tier_a", "一手实盘应排第 1");

  for (let i = 0; i < 3; i++) {
    const out = buildUpstreamOutreachTexts({ lead: parsedUp.leads[0], variantIndex: i });
    assert.ok(out.text.length >= 25);
    assert.equal(scanCopyCompliance(out.text).hasBusinessRisk, false, `上游核验话术角度 ${i} 不得含业务违禁词`);
  }

  // 4) 算力券供给方官方白名单表格裂变（反转下游黑名单成上游金矿）
  const supplyTable = [
    "2026年上海市算力券服务商名单（算力供给方目录）公示",
    "序号 单位名称 所在区域 联系电话",
    "1 上海临港智算科技有限公司 上海 021-58881122",
    "2 中国电信股份有限公司上海分公司 上海 021-58883344",
    "3 上海市数据局 上海 021-58885566",
    "4 阿里云计算有限公司 杭州 0571-88889999"
  ].join("\n");
  const supplyLeads = splitVoucherSupplyTableCompanies(supplyTable, {
    title: "2026年上海市算力券服务商名单公示",
    sourceUrl: "https://example.gov.cn/supply",
    today: "2026-12-03"
  });
  assert.equal(supplyLeads.length, 2, "应剔除政府机关与大厂公有云，保留合规民营机房与折叠运营商");
  const privateSupply = supplyLeads.find((x) => x.nickname.includes("临港智算"));
  const carrierSupply = supplyLeads.find((x) => x.nickname.includes("中国电信"));
  assert.equal(privateSupply?.upstreamTier, "tier_a");
  assert.equal(privateSupply?.isCarrier, false);
  assert.equal(carrierSupply?.upstreamTier, "tier_c_carrier");
  assert.equal(carrierSupply?.isCarrier, true);

  // 5) 服务端插件上游采集解析（把找卡帖评论区里冒泡的机房直接收进上游池）
  const clippedUp = parseClippedUpstreamPayload({
    platform: "小红书",
    title: "求租 4 台 H200 算力机房推荐",
    url: "https://www.xiaohongshu.com/explore/up_demo",
    comments: [
      { nickname: "庆阳源头机房张工", text: "我们庆阳自家机房一手直出 6 台 H200 八卡整机，可实地看机房，含专票 6.7 万/台/月" },
      { nickname: "路人甲", text: "蹲一个同问" },
      { nickname: "空壳广告号", text: "全型号都有全网最低价欢迎私我" }
    ]
  });
  assert.equal(clippedUp.leads.length, 1);
  assert.equal(clippedUp.leads[0].leadRole, "upstream");
  assert.equal(clippedUp.leads[0].upstreamTier, "tier_a");
  assert.ok(clippedUp.filteredNoiseCount >= 2);

  // 6) 上游线索一键转正式货源库 + 一键存为上游合作同行
  const savedUp = saveFishpondLeads(parsedUp.leads.map((l) => ({ ...l, isDemo: false })));
  assert.equal(savedUp.length, 3);
  const resCreated = convertFishpondLeadToResource(savedUp[0].id, {
    supplierName: "庆阳一手智算机房",
    rentableMachines: 8,
    quoteAmount: 68000,
    priceMode: "含税",
    evidenceBasis: "人工已确认"
  });
  assert.ok(resCreated.id);
  assert.equal(resCreated.supplierName, "庆阳一手智算机房");
  assert.equal(resCreated.ownership, "一手直签");
  assert.equal(savedUp[0].status, "converted");
  assert.equal(savedUp[0].convertedResourceId, resCreated.id);

  const peerCreated = convertFishpondLeadToIntermediary(savedUp[1].id);
  assert.ok(peerCreated.id);
  assert.equal(peerCreated.channelRole, "上游找货同行");
  assert.equal(savedUp[1].status, "converted");
  assert.equal(savedUp[1].convertedIntermediaryId, peerCreated.id);
});

test("27. 上游逻辑深度优化：4路公开硬源(20入口) + 配置自洽与红黄灯排雷 + 运营商过审机房不折叠 + 需求缺口与内部行情带(n>=3)", () => {
  reseedDemoState();
  resetDemo();

  // 1) 5 组 30 个上游寻源入口（含工信部IDC新牌、10大枢纽政府公示、国家算力互联网、政采成交商、运营商入围、上市金租公告）
  const groups = buildUpstreamPlatformLinks("H200");
  assert.equal(groups.length, 5);
  const links = groups.flatMap((g) => g.links);
  assert.ok(links.length >= 30, `应覆盖至少 30 个上游硬源、枢纽与社媒入口，实际 ${links.length}`);
  assert.ok(links.some((l) => l.url.includes("dxzhgl.miit.gov.cn")));
  assert.ok(links.some((l) => l.url.includes("stateioc.cn")));
  assert.ok(links.some((l) => l.url.includes("ccgp.gov.cn")));
  assert.ok(links.some((l) => l.url.includes("b2b.10086.cn")));
  assert.ok(links.some((l) => l.url.includes("cninfo.com.cn")));

  // 2) 配置自洽排雷 + 行话红黄灯 + 期货识别 + 清仓信号
  assert.ok(detectUpstreamSpecConflicts("H200 八卡 80G 显存整机").length >= 1, "H200 误写 80G 必须触发配置矛盾");
  assert.ok(detectUpstreamSpecConflicts("RTX 4090 八卡 支持 400G IB 和 NVLink").length >= 1, "4090 吹 NVLink/400G IB 必须触发配置矛盾");
  assert.ok(detectUpstreamSpecConflicts("8558 CPU + 32条 DDR5-5600 内存").length >= 1, "8558 满插 5600 必须触发配置存疑");

  const redRisk = evaluateUpstreamRiskSignals("H200 80G 整机 预付全款 拒绝视频看机");
  assert.equal(redRisk.riskLevel, "red");
  assert.ok(redRisk.riskFlags.length >= 3);

  const yellowFutures = evaluateUpstreamRiskSignals("乌鲁木齐 H200 8台 一月期货 先付定金 月底甩卖清仓");
  assert.equal(yellowFutures.riskLevel, "yellow");
  assert.equal(yellowFutures.deliveryType, "远期期货");
  assert.equal(yellowFutures.isClearance, true);

  // 期货即使四要素齐备也不得进第一档置顶
  const futuresGraded = classifyUpstreamCandidate({
    nickname: "新疆某算力科技",
    rawText: "乌鲁木齐机房 8 台 H200 一月期货 6.8万/台/月 可看机"
  });
  assert.equal(futuresGraded.accepted, true);
  assert.equal(futuresGraded.upstreamTier, "tier_b");
  assert.equal(futuresGraded.deliveryType, "远期期货");

  // 3) 服务端：工信部新牌名单标「白·新牌机房」；运营商合作机房入围名单里第三方机房不折叠，运营商本尊仍折叠
  const miitRows = splitVoucherSupplyTableCompanies(
    "工信部 2026年第36批 互联网数据中心业务 许可证发放名单\n1 新疆若瑾数字产业有限公司 乌鲁木齐\n2 青海星算科技有限公司 西宁",
    {
      title: "2026年第36批互联网数据中心业务许可证发放名单",
      leadSubKind: "miit_idc_new",
      platform: "工信部IDC新牌",
      today: "2026-12-03"
    }
  );
  assert.equal(miitRows.length, 2);
  assert.equal(miitRows[0].upstreamTier, "tier_a");
  assert.equal(miitRows[0].upstreamTierLabel, "白·新牌机房");
  assert.equal(miitRows[0].isNewLicense, true);

  const partnerRows = splitVoucherSupplyTableCompanies(
    "2026年移动智算合作机房寻源入围公示\n1 昌吉云盛智算数据有限公司 昌吉 0994-2223333\n2 中国移动通信集团新疆有限公司 乌鲁木齐",
    {
      title: "2026年智算IDC合作机房寻源入围公示",
      leadSubKind: "carrier_partner_dc",
      platform: "运营商过审机房",
      today: "2026-12-03"
    }
  );
  const thirdPartyDc = partnerRows.find((r) => r.nickname.includes("昌吉云盛"));
  const carrierItself = partnerRows.find((r) => r.nickname.includes("中国移动"));
  assert.equal(thirdPartyDc?.upstreamTier, "tier_a");
  assert.equal(thirdPartyDc?.upstreamTierLabel, "运营商过审机房");
  assert.equal(thirdPartyDc?.isCarrier, false, "运营商过审第三方机房应进主列表，不得折叠");
  assert.equal(carrierItself?.isCarrier, true, "运营商本尊继续保持默认折叠");

  // 4) 升级版「三句话灵魂核验狠话术」+ 企业核验直达链接 + 零违禁词
  for (let i = 0; i < 3; i++) {
    const out = buildUpstreamOutreachTexts({ lead: { nickname: "昌吉云盛智算", modelText: "H200 八卡整机", regionHint: "昌吉" }, variantIndex: i });
    assert.equal(scanCopyCompliance(out.text).hasBusinessRisk, false);
  }
  const sharp1 = buildUpstreamOutreachTexts({ lead: { nickname: "昌吉云盛智算", modelText: "H200 八卡整机", regionHint: "昌吉" }, variantIndex: 0 });
  assert.match(sharp1.text, /nvidia-smi/);
  const corpLinks = buildUpstreamEnterpriseLinks("昌吉云盛智算数据有限公司");
  assert.equal(corpLinks.length, 4);
  assert.ok(corpLinks.some((l) => l.url.includes("qcc.com")));
  assert.ok(corpLinks.some((l) => l.url.includes("tianyancha.com")));
  assert.ok(corpLinks.some((l) => l.url.includes("zhongdengwang.org.cn")));

  // 5) 轻量上下游联动：需求缺口热力 + 内部行情带(n<3不出数、n>=3出P25-P75) + 上游反向匹配活跃需求
  const gaps = computeUpstreamDemandGaps(
    [
      { id: "d1", customerName: "上海视觉AI", modelText: "H200 八卡", machineCount: 6, region: { city: "上海" }, status: "需求确认中", isDemo: false },
      { id: "d2", customerName: "杭州多模态", modelText: "4090 八卡", machineCount: 4, region: { city: "杭州" }, status: "待核验", isDemo: false }
    ],
    [{ id: "r1", modelText: "H200 八卡", rentableMachines: 2, listingStatus: "上架可用", isDemo: false }],
    { hideDemo: true }
  );
  assert.ok(gaps.length >= 2);
  assert.equal(gaps[0].modelFamily, "H200");
  assert.equal(gaps[0].gapMachines, 4);

  const notEnoughBand = computeInternalUpstreamPriceBand(
    [{ leadRole: "upstream", modelText: "H200 八卡", quoteAmount: 68000, quoteUnit: "元/台/月", priceMode: "含税", isDemo: false }],
    [],
    { modelText: "H200" }
  );
  assert.equal(notEnoughBand.ready, false, "样本不足 3 条时绝不出内部行情带");

  const readyBand = computeInternalUpstreamPriceBand(
    [
      { leadRole: "upstream", modelText: "H200 八卡", quoteAmount: 64000, quoteUnit: "元/台/月", priceMode: "含税", isDemo: false },
      { leadRole: "upstream", modelText: "H200 八卡", quoteAmount: 68000, quoteUnit: "元/台/月", priceMode: "含税", isDemo: false },
      { leadRole: "upstream", modelText: "H200 八卡", quoteAmount: 72000, quoteUnit: "元/台/月", priceMode: "含税", isDemo: false }
    ],
    [],
    { modelText: "H200" }
  );
  assert.equal(readyBand.ready, true);
  assert.equal(readyBand.sampleCount, 3);
  assert.ok(readyBand.p25 >= 64000 && readyBand.p75 <= 72000);

  const matchedDemands = matchUpstreamLeadToActiveDemands(
    { modelText: "H200 八卡整机" },
    [{ id: "d1", customerName: "上海视觉AI", modelText: "H200 整机", machineCount: 4, status: "需求确认中", isDemo: false }],
    { hideDemo: true }
  );
  assert.equal(matchedDemands.length, 1);
  assert.equal(matchedDemands[0].customerName, "上海视觉AI");
});

test("28. 实战干货四份黄金验收：3大黄金用例(8.5万H200远期溢价/8558+DDR5-5600/14人吹万卡) + 裸价折算全包月价 + 5大防坑条款零违禁词", () => {
  assert.equal(UPSTREAM_KB_META.queriedAt, "2026-12-03");
  assert.ok(UPSTREAM_SPEC_RULES.length >= 16);
  assert.equal(BROKERAGE_ANTI_PITFALL_PLAYBOOK.length, 5);
  for (const pit of BROKERAGE_ANTI_PITFALL_PLAYBOOK) {
    assert.equal(scanCopyCompliance(pit.clause).hasBusinessRisk, false, `防坑条款 ${pit.id} 严禁含违禁词`);
    assert.match(pit.clause, /律师审核/);
  }

  // 黄金用例 1：8.5 万 H200 报盘 + 一月交付 → 必须触发「远期溢价」红灯 + 高于西部挂牌参考 8.0 万提示
  const gold1 = classifyUpstreamCandidate({
    nickname: "某远期算力商",
    rawText: "新疆 H200 141G 8卡整机 2 台 含税 8.5 万/台/月 一月交付"
  });
  assert.equal(gold1.accepted, true);
  assert.equal(gold1.deliveryType, "远期期货");
  assert.equal(gold1.riskLevel, "red", "8.5万 H200 + 一月交付必须亮远期溢价红灯");
  assert.ok(gold1.riskFlags.some((f) => f.includes("远期溢价") && f.includes("80,000")));

  // 黄金用例 2：8558×2 + DDR5-5600 × 32 → 必须触发「8558 与 5600/2DPC 矛盾」红灯
  const gold2 = evaluateUpstreamRiskSignals("H100 8卡 8558×2 内存 DDR5-5600 ×32");
  assert.equal(gold2.riskLevel, "red");
  assert.ok(gold2.riskFlags.some((f) => f.includes("8558") && f.includes("5600")));

  // 黄金用例 3：参保 14 人 + 宣称 10000 卡 → 必须触发「工商规模偏差 >10 倍」红灯
  const gold3 = checkCorpScaleMismatch({ insuredCount: 14, claimedCards: 10000 });
  assert.equal(gold3.mismatched, true);
  assert.match(gold3.warning, />10 倍/);

  // 裸价折算实例校验：新疆 H100 6.5 万裸价 → 含税 73,450 + 西部电 2,500 + IB 4,500 + 运维 1,000 = 81,450（吻合 SMM 西部均价 8.1 万）
  const calcH100 = calculateUpstreamAllInMonthly({
    quoteAmount: 65000,
    quoteUnit: "元/台/月",
    priceMode: "未税",
    allInFlags: { tax: false, power: false, ib: false, ops: false },
    modelText: "H100 80G 8卡",
    regionHint: "新疆",
    deliveryType: "现货"
  });
  assert.equal(calcH100.valid, true);
  assert.equal(calcH100.allInMonthly, 81450);
  assert.equal(calcH100.additions.length, 4);

  // 异常低价排雷：4090 整机全包 5,000 → 触发异常低价预警
  const calcLow4090 = calculateUpstreamAllInMonthly({
    quoteAmount: 5000,
    quoteUnit: "元/台/月",
    priceMode: "含税",
    allInFlags: { tax: true, power: true, ib: true, ops: true },
    modelText: "RTX 4090 8卡",
    regionHint: "四川",
    deliveryType: "现货"
  });
  assert.ok(calcLow4090.priceAlerts.some((a) => a.text.includes("异常低价排雷")));

  // 16条规则抽测：910B 24G、B200 288G、H800 900GB/s、拆机 SXM
  assert.equal(evaluateUpstreamRiskSignals("昇腾 910B 24G 八卡整机").riskLevel, "red");
  assert.equal(evaluateUpstreamRiskSignals("B200 288G 8卡整机").riskLevel, "red");
  assert.equal(evaluateUpstreamRiskSignals("H800 NVLink 900 GB/s").riskLevel, "red");
  assert.equal(evaluateUpstreamRiskSignals("拆机 SXM 单卡出").riskLevel, "red");
});

test("29. 四大底层逻辑全打通：跨单位折算+行情带、鱼塘转货源传承、跨平台去重降价追踪、90天保鲜与已有库去重", async () => {
  // 1) 跨单位折算（卡/时 与 卡/月）进入全包折算器与内部行情带
  const hrCalc = calculateUpstreamAllInMonthly({
    quoteAmount: 11.5,
    quoteUnit: "元/卡/小时",
    priceMode: "含税",
    allInFlags: { tax: true, power: true, ib: true, ops: true },
    modelText: "H100 80G 8卡",
    regionHint: "庆阳"
  });
  assert.equal(hrCalc.valid, true);
  assert.equal(hrCalc.unitConverted, true);
  assert.equal(hrCalc.baseMonthly, 66240); // 11.5 * 8 * 720
  assert.equal(hrCalc.allInMonthly, 66240);

  const mixedBand = computeInternalUpstreamPriceBand(
    [
      { leadRole: "upstream", modelText: "H100 8卡", quoteAmount: 78000, quoteUnit: "元/台/月", priceMode: "含税", isDemo: false },
      { leadRole: "upstream", modelText: "H100 8卡", quoteAmount: 10000, quoteUnit: "元/卡/月", priceMode: "含税", isDemo: false },
      { leadRole: "upstream", modelText: "H100 8卡", quoteAmount: 14, quoteUnit: "元/卡/小时", priceMode: "含税", isDemo: false }
    ],
    [],
    { modelText: "H100" }
  );
  assert.equal(mixedBand.ready, true, "元/台/月、元/卡/月、元/卡/小时应共同参与内部行情带");
  assert.equal(mixedBand.sampleCount, 3);

  // 2) 跨平台同一家机房归并 + 降价追踪 + 优先级抬升 + 转入正式货源库完整传承全包字段
  resetDemo();
  const firstSaved = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "工信部IDC新牌",
    nickname: "甘肃庆阳星云智算有限公司",
    winnerCompany: "甘肃庆阳星云智算有限公司",
    regionHint: "庆阳",
    modelText: "H100 80G 8卡整机",
    machineCount: 6,
    quoteAmount: 76000,
    quoteUnit: "元/台/月",
    priceMode: "未税",
    handTier: "一手",
    deliveryType: "现货",
    insuredCount: 95,
    allInFlags: { tax: false, power: false, ib: true, ops: true },
    isDemo: false
  }]);
  assert.equal(firstSaved.length, 1);

  const secondSaved = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "微信群聊",
    nickname: "甘肃庆阳星云智算-王经理",
    regionHint: "庆阳",
    modelText: "H100 80G 8卡整机",
    phone: "13800001234",
    quoteAmount: 70000,
    quoteUnit: "元/台/月",
    priceMode: "未税",
    allInFlags: { tax: false, power: false, ib: true, ops: true },
    isDemo: false
  }]);
  assert.equal(secondSaved.length, 0, "同一家机房跨平台应自动归并，不产生重复卡片");
  assert.equal(secondSaved.mergedCount, 1);
  const mergedLead = secondSaved.mergedLeads[0];
  assert.ok(mergedLead.signalChannels.includes("工信部IDC新牌") && mergedLead.signalChannels.includes("微信群聊"));
  assert.equal(mergedLead.phone, "13800001234");
  assert.ok(mergedLead.priceDropInfo && mergedLead.priceDropInfo.dropAmount >= 6000, "明显降价应自动记录降价幅度和信号");
  assert.equal(mergedLead.quoteAmount, 70000);
  assert.ok(Array.isArray(mergedLead.priceHistory) && mergedLead.priceHistory.length >= 2);

  // 转入正式货源库必须完整传承未税、含电/IB/运维、手数、参保人数与全包说明（人工确认后才按一手直签入库）
  const formalRes = convertFishpondLeadToResource(mergedLead.id, { evidenceBasis: "人工已确认" });
  assert.equal(formalRes.ownership, "一手直签");
  assert.equal(formalRes.feeInclusions.electricityIncluded, false);
  assert.equal(formalRes.feeInclusions.ibIncluded, true);
  assert.equal(formalRes.feeInclusions.opsIncluded, true);
  assert.equal(formalRes.insuredCount, 95);
  assert.equal(formalRes.quotes[0].priceMode, "未税");
  assert.equal(formalRes.quotes[0].taxIncluded, false);
  assert.match(formalRes.quotes[0].note, /全包同口径/);

  // 已有货源库再录同一家应标出 matchedLibraryName（且 skipExistingLibrary=true 直接跳过）
  const dupSaved = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "小红书",
    nickname: "庆阳某新号",
    phone: "13800001234",
    modelText: "H200",
    isDemo: false
  }], { skipExistingLibrary: true });
  assert.equal(dupSaved.length, 0);

  // 3) 搜狗搜索容灾解析 + 90 天保鲜拦截 + 已有库去重巡源
  const sogouHtml = `<div class="vrwrap"><h3><a href="https://example.com/dc1">庆阳智算中心 H200 8卡整机直租 2026-11-28</a></h3><p>现货 8 台含税包电可看机房</p></div>`;
  const parsedSogou = parseSogouSearchHtml(sogouHtml);
  assert.equal(parsedSogou.length, 1);
  assert.match(parsedSogou[0].title, /庆阳智算中心/);

  assert.equal(isUpstreamPatrolItemStale("2024-06-01", "旧算力放盘", "2026-12-04", 90), true);
  assert.equal(isUpstreamPatrolItemStale("120天前", "旧帖", "2026-12-04", 90), true);
  assert.equal(isUpstreamPatrolItemStale("2026-11-20", "新放盘", "2026-12-04", 90), false);
  assert.equal(isUpstreamPatrolItemStale("3天前", "刚发", "2026-12-04", 90), false);

  const libKeys = buildExistingLibraryKeySet({
    resources: [{ supplierName: "甘肃庆阳星云智算有限公司", isDemo: false, contacts: [{ phone: "13800001234" }] }]
  });
  assert.equal(isLeadInExistingLibrary({ winnerCompany: "甘肃庆阳星云智算有限公司" }, libKeys), true);
  assert.equal(isLeadInExistingLibrary({ nickname: "新机房", phone: "13800001234" }, libKeys), true);
  assert.equal(isLeadInExistingLibrary({ winnerCompany: "宁夏中卫新辉算力有限公司" }, libKeys), false);

  const sweep = await runUpstreamDiscoverySweep({
    keyword: "H200",
    today: "2026-12-04",
    existingLibraryKeys: libKeys,
    runUnifiedWebSearch: async (q) => {
      if (!q.includes("v2ex")) return { items: [] };
      return {
        items: [
          { title: "2024年老帖 H200 8卡机房出租", snippet: "庆阳 4台 含税 7万/台/月", url: "https://v2ex.com/t/old1", pubDate: "2024-08-01" },
          { title: "甘肃庆阳星云智算有限公司 H200 直租", snippet: "庆阳 6台 含税 7.2万/台/月 支持看机房", url: "https://v2ex.com/t/dup1", pubDate: "2026-12-01" },
          { title: "宁夏中卫新辉算力有限公司 H200 8卡整机直租", snippet: "中卫 8台 含税 7.4万/台/月 可实地看机房", url: "https://v2ex.com/t/fresh1", pubDate: "2026-12-02" }
        ]
      };
    }
  });
  assert.ok(sweep.staleFilteredCount >= 1, "超过 90 天的旧帖必须被保鲜规则过滤");
  assert.ok(sweep.skippedExistingCount >= 1, "已在正式货源库的机房必须被自动跳过");
  assert.equal(sweep.leads.length, 1);
  assert.match(sweep.leads[0].nickname, /中卫新辉算力/);

  resetDemo();
});

test("30. 真实业务实测 8 大短板回归锁死：nvidia-smi防误抓微信、政采成交公告原文直提、巡视组/新闻零误判、UTF-8 链接与单位对齐", async () => {
  // 1) nvidia-smi 绝不能被误抓为微信号 idia-smi
  const nvParse = parseUpstreamSocialInput(
    "庆阳星云智算：庆阳机房现货 4 台 H100 80G 八卡整机，未税 12 元/卡/小时，支持远程测 nvidia-smi 看机房"
  );
  assert.equal(nvParse.leads.length, 1);
  assert.equal(nvParse.leads[0].wechat, "", "nvidia-smi 绝不能被误提取为微信号");
  assert.equal(nvParse.leads[0].quoteUnit, "元/卡/时", "报价单位应与转库下拉选项无空格严格对齐");

  // 2) 原汁原味多行高校政采成交公告粘贴必须精准提取中标供应商（含民营直进第一档与运营商自动折叠）
  const dlnuRaw = `大连民族大学高性能算力租用服务采购项目成交公告(XNJZ-F-2026-011)
发布日期：2026-05-19
一、项目编号：XNJZ-F-2026-011
二、项目名称：大连民族大学高性能算力租用服务采购项目
三、中标（成交）信息
供应商名称：中电信数智科技有限公司大连分公司
供应商地址：辽宁省大连市沙河口区数码路北段17.19号（1-5）`;
  const dlnuParsed = parseUpstreamSocialInput(dlnuRaw);
  assert.equal(dlnuParsed.leads.length, 1, "原汁原味多行政采成交公告不得被按行切碎误杀");
  assert.equal(dlnuParsed.leads[0].nickname, "中电信数智科技有限公司大连分公司");
  assert.equal(dlnuParsed.leads[0].regionHint, "大连");
  assert.equal(dlnuParsed.leads[0].isCarrier, true, "中电信数智应自动识别为运营商并折叠");

  const privateAwardRaw = `某大学大模型训推算力租赁服务成交公告
二、项目名称：视觉大模型 H200 算力租赁项目
三、中标（成交）信息
供应商名称：甘肃庆阳星云智算科技有限公司
供应商地址：甘肃省庆阳市西峰区东数西算产业园
成交金额：156.00万元`;
  const privParsed = parseUpstreamSocialInput(privateAwardRaw);
  assert.equal(privParsed.leads.length, 1);
  assert.equal(privParsed.leads[0].nickname, "甘肃庆阳星云智算科技有限公司");
  assert.equal(privParsed.leads[0].upstreamTier, "tier_a");
  assert.equal(privParsed.leads[0].isCarrier, false);

  // 3) 工商银行巡视新闻与京报网新闻绝不能被误判为工信部新牌/白名单机房
  const icbcRows = splitVoucherSupplyTableCompanies(
    "中央第十巡视组巡视中国工商银行股份有限公司工作动员会召开",
    { title: "中国工商银行中国网站", leadSubKind: "miit_idc_new", platform: "工信部IDC新牌" }
  );
  assert.equal(icbcRows.length, 0, "银行巡视新闻绝不能误入工信部 IDC 新牌池");

  const sweepClean = await runUpstreamDiscoverySweep({
    keyword: "H200",
    today: "2026-12-04",
    runUnifiedWebSearch: async (q) => {
      if (q.includes("stateioc")) {
        return { items: [{ title: "国家算力互联网服务平台跨域体系正式发布_京报网", snippet: "四川枢纽节点正式上线", url: "https://news.bjd.com.cn/1", pubDate: "2026-12-03" }] };
      }
      if (q.includes("ccgp.gov.cn")) {
        return { items: [{ title: "某高校 算力 租用 采购 成交公告", snippet: "评审专家：李某、刘某", url: "https://edu.example.cn/award/1", pubDate: "2026-11-28" }] };
      }
      return { items: [] };
    },
    fetchSafeHtml: async () => "<html><body><p>供应商名称：成都极光智算科技有限公司</p><p>供应商地址：四川省成都市高新区</p></body></html>"
  });
  assert.ok(!sweepClean.leads.some((l) => /正式发布|京报网/.test(l.nickname + l.postTitle)), "纯新闻报道必须被拦截");
  assert.ok(sweepClean.leads.some((l) => l.nickname === "成都极光智算科技有限公司"), "政采成交必须抓取详情页抽中真实中标机房");

  // 4) 30 入口全部告别 GBK 乱码 1688 与失效 360 链接
  const groups = buildUpstreamPlatformLinks("H200");
  const allUrls = groups.flatMap((g) => g.links.map((x) => x.url));
  assert.ok(!allUrls.some((u) => u.includes("s.1688.com/selloffer/offer_search.htm")), "不应再使用 GBK 乱码 1688 链接");
  assert.ok(!allUrls.some((u) => u.includes("www.so.com/s?")), "不应再使用易阻断的 so.com 链接");
});

test("31. 鱼塘底层第一批修复（F1-1~F1-5）：公开来源待核转库、强弱一手信号拆分、巡源解耦、改字段排雷重算、未核验新鲜度与归并不刷新", () => {
  reseedDemoState();
  resetDemo();

  // F1-1: 公开来源待核（默认）转正式货源库，不得自动获得确认日期、7天有效期、专票、一手直签
  const savedPublic = saveFishpondLeads([{
    leadRole: "upstream",
    upstreamTier: "tier_a",
    upstreamTierLabel: "疑似一手实盘",
    handTier: "一手",
    platform: "小红书",
    nickname: "庆阳公开源机房",
    regionHint: "庆阳",
    modelText: "H200 141G 8卡整机",
    machineCount: 8,
    quoteAmount: 68000,
    quoteUnit: "元/台/月",
    priceMode: "含税",
    phone: "13800001122",
    isDemo: false
  }]);
  const unconfirmedRes = convertFishpondLeadToResource(savedPublic[0].id);
  assert.equal(unconfirmedRes.stockConfirmMethod, "待确认");
  assert.equal(unconfirmedRes.stock.confirmedAt, "");
  assert.equal(unconfirmedRes.stock.validUntil, "");
  assert.equal(unconfirmedRes.stock.sourceType, "公开来源（待核验）");
  assert.equal(unconfirmedRes.quotes[0].sourceType, "公开来源（待核验）");
  assert.equal(unconfirmedRes.quotes[0].validUntil, "");
  assert.equal(unconfirmedRes.quotes[0].invoiceType, "待补");
  assert.equal(unconfirmedRes.ownership, "待确认", "未勾选人工确认不得因 tier_a 自动写入一手直签");
  assert.equal(savedPublic[0].lastVerifiedAt, "", "未勾选人工确认不得刷新核验时间");

  // F1-1: 人工勾选已确认后，才按确认日起算 7 天有效期并刷新 lastVerifiedAt
  const confirmedRes = convertFishpondLeadToResource(savedPublic[0].id, {
    evidenceBasis: "人工已确认",
    confirmedAt: "2026-12-04",
    forceNew: true
  });
  assert.equal(confirmedRes.stockConfirmMethod, "口头确认");
  assert.equal(confirmedRes.stock.confirmedAt, "2026-12-04");
  assert.equal(confirmedRes.stock.validUntil, "2026-12-11");
  assert.equal(confirmedRes.quotes[0].sourceType, "人工确认");
  assert.equal(confirmedRes.quotes[0].validUntil, "2026-12-11");
  assert.equal(confirmedRes.quotes[0].invoiceType, "专票");
  assert.equal(confirmedRes.ownership, "一手直签");
  assert.ok(savedPublic[0].lastVerifiedAt, "人工确认转库应写入核验时间");

  // F1-2: 只有「智算中心 / 13%专票」等弱信号、无自持/看机证据时，不得直入第一档疑似一手实盘
  const weakOnly = classifyUpstreamCandidate({
    nickname: "庆阳某算力节点",
    rawText: "智算中心 13%专票 H200 8台 庆阳 65000元/台/月"
  });
  assert.equal(weakOnly.accepted, true);
  assert.equal(weakOnly.upstreamTier, "tier_b", "仅含弱信号不得直入 tier_a 第一档");

  const strongReal = classifyUpstreamCandidate({
    nickname: "庆阳某自持节点",
    rawText: "自有机房 13%专票 H200 8台 庆阳 65000元/台/月 可实地看机房"
  });
  assert.equal(strongReal.accepted, true);
  assert.equal(strongReal.upstreamTier, "tier_a", "强一手信号+四要素齐备可入 tier_a");

  // F1-3: 「巡新盘」与左列搜索彻底解耦，POST 请求体不携带 queueSearch
  const fishpondVuePath = path.resolve(process.cwd(), "src-platform/views/GrowthFishpondView.vue");
  const fishpondVueSrc = fs.readFileSync(fishpondVuePath, "utf8");
  const discoverFnMatch = fishpondVueSrc.match(/async function runUpstreamDiscoverNow\(\)[\s\S]{0,600}/);
  assert.ok(discoverFnMatch, "应能定位 runUpstreamDiscoverNow");
  assert.ok(!discoverFnMatch[0].includes("queueSearch"), "全量巡新盘请求体不得携带左列搜索词 queueSearch");

  // F1-4: 人工改字段（卡型/报价）后，排雷结果立即重算（新红灯立刻亮、修正后旧红灯立刻消）
  const [riskLead] = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "小红书",
    nickname: "排雷重测机房",
    regionHint: "庆阳",
    modelText: "H200 141G 8卡",
    machineCount: 4,
    quoteAmount: 68000,
    quoteUnit: "元/台/月",
    priceMode: "含税",
    rawText: "庆阳 H200 141G 8卡 4台 68000",
    phone: "13900001122",
    isDemo: false
  }]);
  assert.equal(riskLead.riskLevel, "none");
  updateFishpondLeadFields(riskLead.id, { modelText: "H200 80G 8卡" });
  assert.equal(riskLead.riskLevel, "red", "改成 H200 80G 矛盾卡型后应立即亮红灯");
  assert.ok(riskLead.specConflicts.length >= 1);
  updateFishpondLeadFields(riskLead.id, { modelText: "H200 141G 8卡" });
  assert.equal(riskLead.riskLevel, "none", "修正回正确卡型后旧红灯应立即消除");
  assert.equal(riskLead.specConflicts.length, 0);

  updateFishpondLeadFields(riskLead.id, {
    modelText: "RTX 4090 8卡",
    quoteAmount: 5000,
    priceMode: "含税",
    allInFlags: { tax: true, power: true, ib: true, ops: true }
  });
  assert.ok(riskLead.riskFlags.some((f) => f.includes("异常低价排雷")), "改成异常低价后应立即触发低价排雷");
  updateFishpondLeadFields(riskLead.id, { quoteAmount: 21000 });
  assert.ok(!riskLead.riskFlags.some((f) => f.includes("异常低价排雷")), "恢复合理报价后低价排雷应立即消除");

  // F1-5: 自动巡源归并不能刷新 lastVerifiedAt；超 14 天未核验降权，人工联系/备注后恢复新鲜
  const [staleLead] = saveFishpondLeads([{
    leadRole: "upstream",
    upstreamTier: "tier_a",
    platform: "工信部IDC新牌",
    nickname: "新疆天山算力有限公司",
    winnerCompany: "新疆天山算力有限公司",
    regionHint: "乌鲁木齐",
    modelText: "H200 8卡",
    quoteAmount: 76000,
    quoteUnit: "元/台/月",
    priceMode: "含税",
    phone: "13811112222",
    lastVerifiedAt: "2026-11-10",
    createdAt: "2026-11-10T08:00:00.000Z",
    isDemo: false
  }]);
  // 模拟跨平台自动巡源归并 + 降价
  saveFishpondLeads([{
    leadRole: "upstream",
    platform: "微信群聊",
    nickname: "新疆天山算力-李工",
    regionHint: "乌鲁木齐",
    modelText: "H200 8卡",
    quoteAmount: 72000,
    quoteUnit: "元/台/月",
    priceMode: "含税",
    phone: "13811112222",
    isDemo: false
  }]);
  assert.equal(staleLead.lastVerifiedAt, "2026-11-10", "自动巡源归并与降价更新绝不能刷新 lastVerifiedAt");
  assert.equal(computeLeadStaleDays(staleLead, { today: "2026-12-04" }), 24);
  const freshCopy = { ...staleLead, lastVerifiedAt: "2026-12-03" };
  assert.ok(
    scoreUpstreamLeadPriority(freshCopy, { today: "2026-12-04" }) > scoreUpstreamLeadPriority(staleLead, { today: "2026-12-04" }),
    "超过 14 天未核验应明显降权"
  );
  addFishpondLeadNote(staleLead.id, { text: "已致电确认在架现货" });
  assert.ok(staleLead.lastVerifiedAt > "2026-11-10", "保存人工核验备注后应刷新 lastVerifiedAt");

  resetDemo();
});

test("32. 鱼塘底层第二三批升级（F2-1~F2-4 + F3-1~F3-5）：联系方式四选一与分层排序、QQ安全提取与透传、运营商不扣分、新疆主场与同城排序、台数地域提示与金租开关", () => {
  reseedDemoState();
  resetDemo();

  // F2-1: hasAnyContact & contactTier 统一分层
  assert.equal(hasAnyContact({}), false);
  assert.equal(contactTier({}), 0);
  assert.equal(contactTier({ phone: "13800138000" }), 2);
  assert.equal(contactTier({ email: "bd@example.com" }), 2);
  assert.equal(contactTier({ wechat: "dc_boss88" }), 1);
  assert.equal(contactTier({ qq: "88776655" }), 1);
  assert.equal(hasAnyContact({ qq: "88776655" }), true);

  // F2-1: 电话/邮箱排序高于只有微信/QQ；且有微信/QQ仍保留主队列加分
  const baseLead = {
    leadRole: "upstream",
    upstreamTier: "tier_b",
    regionHint: "庆阳",
    modelText: "H200 8卡",
    quoteAmount: 68000,
    lastVerifiedAt: "2026-12-04"
  };
  const scorePhone = scoreUpstreamLeadPriority({ ...baseLead, phone: "13800138000" }, { today: "2026-12-04" });
  const scoreEmail = scoreUpstreamLeadPriority({ ...baseLead, email: "bd@idc.cn" }, { today: "2026-12-04" });
  const scoreWechat = scoreUpstreamLeadPriority({ ...baseLead, wechat: "qy_dc01" }, { today: "2026-12-04" });
  const scoreQq = scoreUpstreamLeadPriority({ ...baseLead, qq: "66778899" }, { today: "2026-12-04" });
  assert.equal(scorePhone, scoreEmail, "电话与邮箱同属 tier 2 最高联系权重");
  assert.equal(scoreWechat, scoreQq, "纯微信与纯 QQ 同属 tier 1 权重");
  assert.ok(scoreEmail > scoreWechat, "邮箱应排在纯微信前面，修复旧版微信高于邮箱的倒挂");

  // F2-1 + F2-2: 四者皆无阻断转正式货源/正式需求；任一存在允许转库且 QQ 独立透传不塞进微信
  const [noContactUp] = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "小红书",
    nickname: "无号机房测试",
    regionHint: "乌鲁木齐",
    modelText: "H200 8卡",
    machineCount: 4,
    quoteAmount: 72000,
    isDemo: false
  }]);
  assert.throws(() => convertFishpondLeadToResource(noContactUp.id), /电话、邮箱、微信号或 QQ 号/);

  const [noContactDown] = saveFishpondLeads([{
    leadRole: "downstream",
    platform: "知乎",
    nickname: "无号客户测试",
    modelText: "H200 8卡",
    machineCount: 2,
    isDemo: false
  }]);
  assert.throws(() => convertFishpondLeadToDemand(noContactDown.id), /电话、邮箱、微信号或 QQ 号/);

  // 仅填 QQ 即可正常转库，且 QQ 落在独立字段 contacts[0].qq，不污染 wechat
  const qqRes = convertFishpondLeadToResource(noContactUp.id, { qq: "33445566" });
  assert.equal(qqRes.contacts[0].qq, "33445566");
  assert.equal(qqRes.contacts[0].wechat, "");
  assert.equal(qqRes.contacts[0].preferredChannel, "QQ");

  const qqDemand = convertFishpondLeadToDemand(noContactDown.id, { qq: "77889900" });
  assert.equal(qqDemand.contacts[0].qq, "77889900");
  assert.equal(qqDemand.contacts[0].wechat, "");
  assert.equal(qqDemand.contacts[0].preferredChannel, "QQ");

  // 仅填 email / wechat / phone 任一均可正常转库
  const [emailOnlyLead] = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "官网",
    nickname: "邮箱机房测试",
    email: "sales@xjdc.cn",
    modelText: "H100 8卡",
    isDemo: false
  }]);
  const emailRes = convertFishpondLeadToResource(emailOnlyLead.id);
  assert.equal(emailRes.contacts[0].email, "sales@xjdc.cn");
  assert.equal(emailRes.contacts[0].preferredChannel, "邮箱");

  // F2-2: QQ 安全提取（识别个人 QQ，不把 QQ 群号或报价数字误判成 QQ）
  assert.equal(extractSafeQq("机房直出 8 台 H200，联系 QQ：987654321"), "987654321");
  assert.equal(extractSafeQq("欢迎加算力交流QQ群：665544332 讨论行情"), "");
  assert.equal(extractSafeQq("月租 68000 元/台/月，现货 12 台"), "");
  assert.equal(extractSafeQq("企鹅号 55667788，联系张工"), "55667788");

  const parsedQq = parseUpstreamSocialInput(
    "乌鲁木齐星算机房：自有机房 8 台 H200 八卡整机，乌鲁木齐节点可看机房，含税 72000 元/台/月，QQ 812345678",
    { platform: "贴吧", today: "2026-12-04" }
  );
  assert.equal(parsedQq.leads.length, 1);
  assert.equal(parsedQq.leads[0].qq, "812345678");
  assert.equal(parsedQq.leads[0].wechat, "", "QQ 号绝不得塞进微信号字段");

  // F2-4: 运营商不再额外扣 -400 分，同条件下按规则公平排序
  const carrierSameSpec = {
    leadRole: "upstream",
    upstreamTier: "tier_c_carrier",
    isCarrier: true,
    regionHint: "乌鲁木齐",
    quoteAmount: 72000,
    phone: "0991-8881122",
    canVisitDc: true,
    lastVerifiedAt: "2026-12-04"
  };
  const normalTierB = {
    ...carrierSameSpec,
    upstreamTier: "tier_b",
    isCarrier: false
  };
  assert.equal(
    scoreUpstreamLeadPriority(carrierSameSpec, { today: "2026-12-04" }),
    scoreUpstreamLeadPriority(normalTierB, { today: "2026-12-04" }),
    "运营商折叠仅作展示收纳，不得再做额外扣分降级"
  );

  // F3-1: 新疆主场加分（+80）、全国其它地区不扣分（0）、在谈需求同城额外加分（+40）、同城+看机额外加分（+60）
  const leadUrumqi = { ...baseLead, regionHint: "乌鲁木齐", phone: "13800001111" };
  const leadHami = { ...baseLead, regionHint: "哈密", phone: "13800001111" };
  const leadShanghai = { ...baseLead, regionHint: "上海", phone: "13800001111" };
  const leadNoRegion = { ...baseLead, regionHint: "", phone: "13800001111" };

  const sUrumqi = scoreUpstreamLeadPriority(leadUrumqi, { today: "2026-12-04", activeDemandCities: [] });
  const sHami = scoreUpstreamLeadPriority(leadHami, { today: "2026-12-04", activeDemandCities: [] });
  const sShanghaiNoDemand = scoreUpstreamLeadPriority(leadShanghai, { today: "2026-12-04", activeDemandCities: [] });
  const sNoRegion = scoreUpstreamLeadPriority(leadNoRegion, { today: "2026-12-04", activeDemandCities: [] });
  assert.equal(sUrumqi - sShanghaiNoDemand, 80, "新疆主场应比外地多 +80 分");
  assert.equal(sHami, sUrumqi, "哈密/昌吉/克拉玛依/乌鲁木齐均享新疆主场加分");
  assert.ok(sShanghaiNoDemand > sNoRegion, "全国其它地区只享正常有地区加分，绝不扣分");

  const sShanghaiWithDemand = scoreUpstreamLeadPriority(leadShanghai, { today: "2026-12-04", activeDemandCities: ["上海市"] });
  assert.equal(sShanghaiWithDemand - sShanghaiNoDemand, 40, "与在谈需求同城应额外 +40 分");

  const sShanghaiVisitWithDemand = scoreUpstreamLeadPriority(
    { ...leadShanghai, canVisitDc: true },
    { today: "2026-12-04", activeDemandCities: ["上海"] }
  );
  const sShanghaiVisitNoDemand = scoreUpstreamLeadPriority(
    { ...leadShanghai, canVisitDc: true },
    { today: "2026-12-04", activeDemandCities: [] }
  );
  assert.equal(sShanghaiVisitWithDemand - sShanghaiVisitNoDemand, 100, "同城(+40)且可看机(+60)合计多 +100 分");

  // F3-3: 上游反推下游需求带台数、地域与交付日提示，同城同规模排前面
  const matched = matchUpstreamLeadToActiveDemands(
    { modelText: "H200 八卡整机", machineCount: 4, regionHint: "乌鲁木齐", deliveryType: "远期期货", deliveryDate: "2026-12-25" },
    [
      { id: "d_far_big", customerName: "上海大厂", modelText: "H200 整机", machineCount: 16, region: { city: "上海" }, startDate: "2026-12-15", status: "需求确认中", isDemo: false },
      { id: "d_local_fit", customerName: "新疆本地AI", modelText: "H200 整机", machineCount: 4, region: { city: "乌鲁木齐" }, status: "需求确认中", isDemo: false }
    ],
    { hideDemo: true }
  );
  assert.equal(matched.length, 2);
  assert.equal(matched[0].id, "d_local_fit", "同城且台数匹配的需求应排第一");
  assert.ok(matched[0].hints.includes("同城"));
  assert.equal(matched[1].id, "d_far_big");
  assert.equal(matched[1].qtyMismatch, true);
  assert.equal(matched[1].regionMismatch, true);
  assert.equal(matched[1].dateConflict, true);
  assert.ok(matched[1].hints.includes("同型号·台数不符"));
  assert.ok(matched[1].hints.includes("异地"));
  assert.ok(matched[1].hints.includes("交付晚于需货日"));

  // F3-4: 产权选择「融资租赁」立即亮黄灯，改回「自有」立即消除
  const [leaseLead] = saveFishpondLeads([{
    leadRole: "upstream",
    platform: "社媒",
    nickname: "金租开关测试机房",
    regionHint: "昌吉",
    modelText: "H200 141G 8卡",
    phone: "13822223333",
    isDemo: false
  }]);
  assert.equal(leaseLead.riskLevel, "none");
  updateFishpondLeadFields(leaseLead.id, { assetOwnership: "融资租赁" });
  assert.equal(leaseLead.riskLevel, "yellow");
  assert.ok(leaseLead.riskFlags.some((f) => f.includes("金租机器") && f.includes("中登网")));
  updateFishpondLeadFields(leaseLead.id, { assetOwnership: "自有" });
  assert.equal(leaseLead.riskLevel, "none");
  assert.ok(!leaseLead.riskFlags.some((f) => f.includes("金租机器")));

  // F3-5: 定时巡源文案标清「北京时间 08:30 / 13:30」，且下游底部具备吸底类
  const fishpondVuePath = path.resolve(process.cwd(), "src-platform/views/GrowthFishpondView.vue");
  const fishpondVueSrc = fs.readFileSync(fishpondVuePath, "utf8");
  assert.ok(fishpondVueSrc.includes("北京时间 08:30 / 13:30"), "定时巡源文案应明确标出北京时间");
  assert.ok((fishpondVueSrc.match(/fp-detail-foot is-sticky-upstream/g) || []).length >= 2, "上下游详情底部都应具备吸底样式");

  resetDemo();
});

test("33. 鱼塘精简终版：主队列「今日精选」默认最多 10 条、需求匹配置顶、单句人话推荐理由（无分数黑盒）", () => {
  const demands = [
    {
      id: "d_xj_h200",
      customerName: "乌鲁木齐AI视觉",
      modelText: "H200 八卡整机",
      machineCount: 8,
      region: { city: "乌鲁木齐" },
      status: "需求确认中",
      isDemo: false
    }
  ];

  // 构造 13 条上游线索：1 条无联系方式（应被排除出精选）+ 12 条可联系（应仅精选前 10 条，且新疆匹配需求带电话排第一）
  const pool = [
    {
      id: "no_contact_1",
      leadRole: "upstream",
      nickname: "无联系方式机房",
      regionHint: "乌鲁木齐",
      modelText: "H200 8卡",
      machineCount: 8,
      status: "fresh"
    },
    {
      id: "best_xj_fit",
      leadRole: "upstream",
      upstreamTier: "tier_a",
      nickname: "乌鲁木齐自持智算",
      regionHint: "乌鲁木齐",
      modelText: "H200 141G 8卡",
      machineCount: 8,
      quoteAmount: 72000,
      phone: "13800991122",
      canVisitDc: true,
      lastVerifiedAt: "2026-12-01",
      status: "fresh"
    }
  ];
  for (let i = 1; i <= 11; i++) {
    pool.push({
      id: `other_${i}`,
      leadRole: "upstream",
      upstreamTier: "tier_b",
      nickname: `华东机房${i}`,
      regionHint: "杭州",
      modelText: "RTX 4090 8卡",
      machineCount: 4,
      wechat: `wx_dc_${i}`,
      lastVerifiedAt: "2026-12-02",
      status: "fresh"
    });
  }

  const curatedRes = selectTodayCuratedLeads(pool, {
    limit: 10,
    today: "2026-12-04",
    activeDemandCities: ["乌鲁木齐"],
    demands,
    hideDemo: false
  });
  assert.equal(curatedRes.curated.length, 10, "默认今日精选最多 10 条");
  assert.equal(curatedRes.totalCount, 12, "应排除四无联系方式线索并保留全部 12 条可联系线索");
  assert.equal(curatedRes.hiddenCount, 2, "超出 10 条的 2 条应收纳到查看全部而不删除");
  assert.equal(curatedRes.curated[0].id, "best_xj_fit", "新疆主场+需求匹配+有电话+近期已核应排第 1");
  assert.ok(curatedRes.curated.every((l) => hasAnyContact(l)), "今日精选每条都必须至少有 1 种联系方式");

  // 单句人话推荐理由（清晰无分数黑盒）
  const reason = buildFishpondCuratedReason(pool[1], { demands, today: "2026-12-04" });
  assert.match(reason, /乌鲁木齐/);
  assert.match(reason, /H200 8台匹配/);
  assert.match(reason, /有电话/);
  assert.match(reason, /3天前已核/);
  assert.ok(!/分|score/i.test(reason), "人话推荐理由不得展示复杂分数");
});
