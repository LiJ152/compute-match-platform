import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  UNIFIED_OUTREACH_SCRIPTS,
  createEmptyPublicProjectsStore,
  upsertPublicProject,
  queryPublicProjects,
  hydrateProjectView,
  confirmProjectMerge,
  undoProjectMerge,
  appendVerificationLog,
  validateConvertToFormal,
  importSeedProjects,
  adjustProjectQueueManually,
  buildPublicProjectIndexes
} from "../../server/public-projects.mjs";
import {
  NATIONAL_PATROL_REGIONS,
  pickNextPatrolRegions,
  extractStructuredProjectFromWebItem,
  runNationalPublicProjectsPatrol,
  linkSocialLeadToPublicProject
} from "../../server/public-projects-patrol.mjs";
import { createPlatformServer } from "../../server/index.mjs";

const FORBIDDEN_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/;
const TODAY = "2026-12-05";

test("验收用例 1~4：联系方式准入（仅邮箱/仅微信QQ可进主队列、四类全无入待补、掩码手机号绝不从邮箱数字还原）", () => {
  const store = createEmptyPublicProjectsStore();

  // 用例 1：只有公开邮箱 -> 满足联系准入进入主队列 priority
  const r1 = upsertPublicProject(store, {
    projectName: "克拉玛依云谷智算中心一期",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "克拉玛依市",
    contacts: [{ contactType: "email", contactValue: "bd@klmy-dc.cn", sourceContext: "官网商务" }],
    evidences: [{ title: "克拉玛依智算中心正式投运点亮", sourceType: "authoritative_media", publishedAt: "2026-11-20", purpose: "stage" }]
  }, { today: TODAY });
  assert.equal(r1.project.contactSummary.hasValidContact, true);
  assert.equal(r1.project.contactSummary.availableTypes.email, true);
  assert.equal(r1.project.queue, "priority");

  // 用例 2：只有微信或 QQ -> 不得被踢出主队列
  const r2 = upsertPublicProject(store, {
    projectName: "庆阳东数西算智算集群项目",
    direction: "upstream",
    province: "甘肃省",
    city: "庆阳市",
    contacts: [{ contactType: "wechat", contactValue: "qy_idc_biz", sourceContext: "社媒公开账号" }],
    evidences: [{ title: "庆阳某智算集群设备上架联调完成", sourceType: "authoritative_media", publishedAt: "2026-11-25", purpose: "stage" }]
  }, { today: TODAY });
  assert.equal(r2.project.contactSummary.hasValidContact, true);
  assert.equal(r2.project.contactSummary.availableTypes.wechat, true);
  assert.equal(r2.project.queue, "priority");

  const r2b = upsertPublicProject(store, {
    projectName: "芜湖某智算中心二期",
    direction: "upstream",
    province: "安徽省",
    city: "芜湖市",
    contacts: [{ contactType: "qq", contactValue: "289103456", sourceContext: "社媒公开QQ" }],
    evidences: [{ title: "芜湖智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-22", purpose: "stage" }]
  }, { today: TODAY });
  assert.equal(r2b.project.contactSummary.availableTypes.qq, true);
  assert.equal(r2b.project.queue, "priority");

  // 用例 3：四类联系方式均无 -> 自动进入 needs_contact
  const r3 = upsertPublicProject(store, {
    projectName: "乌兰察布草原智算中心",
    direction: "upstream",
    province: "内蒙古自治区",
    city: "乌兰察布市",
    contacts: [],
    evidences: [{ title: "乌兰察布智算中心正式投入运营", sourceType: "authoritative_media", publishedAt: "2026-11-18", purpose: "stage" }]
  }, { today: TODAY });
  assert.equal(r3.project.contactSummary.hasValidContact, false);
  assert.equal(r3.project.queue, "needs_contact");

  // 用例 4：掩码手机号 + 数字邮箱 -> 仅用公开邮箱，手机号原样保留掩码标记绝不猜补
  const r4 = upsertPublicProject(store, {
    projectName: "哈密绿色算力基地项目",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "哈密市",
    contacts: [
      { contactType: "phone", contactValue: "139****6688", sourceContext: "2025年报" },
      { contactType: "email", contactValue: "13988776688@163.com", sourceContext: "2025年报" }
    ],
    evidences: [{ title: "哈密绿色算力基地一期正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-10", purpose: "stage" }]
  }, { today: TODAY });
  const phoneRec = r4.project.contacts.find((c) => c.contactType === "phone");
  assert.equal(phoneRec.contactValue, "139****6688", "掩码手机号必须保持原文，严禁从数字邮箱猜补");
  assert.equal(phoneRec.isMasked, true);
  assert.equal(r4.project.contactSummary.availableTypes.phone, false);
  assert.equal(r4.project.contactSummary.availableTypes.email, true);
  assert.equal(r4.project.queue, "priority");
});

test("验收用例 5~8 & 19：阶段上限防越权（备案规划/EPC建设/公开投运/官网自述）与独立日期/冲突检测", () => {
  const store = createEmptyPublicProjectsStore();

  // 用例 5：H100/H200 备案规划 -> 最高 planned 且入 reserve，不得显示现货
  const r5 = upsertPublicProject(store, {
    projectName: "某新区H200智算中心项目",
    direction: "upstream",
    province: "四川省",
    city: "成都市",
    modelHints: "H200 / H100",
    contacts: [{ contactType: "phone", contactValue: "028-88881234", sourceContext: "项目联系人" }],
    evidences: [{
      title: "某新区H200万卡智算中心正式投运规划备案公示",
      sourceType: "gov_filing",
      publishedAt: "2026-10-01",
      fetchedAt: "2026-12-05",
      purpose: "stage"
    }]
  }, { today: TODAY });
  assert.equal(r5.project.projectStage, "planned");
  assert.equal(r5.project.queue, "reserve");
  assert.notEqual(r5.project.verifyStatus, "verified_available");

  // 用例 6：EPC 中标 / 施工许可 -> 最高 construction，不得显示投运
  const r6 = upsertPublicProject(store, {
    projectName: "贵安某智算中心EPC总承包项目",
    direction: "upstream",
    province: "贵州省",
    city: "贵阳市",
    contacts: [{ contactType: "email", contactValue: "epc@guian-dc.cn", sourceContext: "招标联系人" }],
    evidences: [{
      title: "贵安智算中心EPC中标及施工许可公示（拟投运）",
      sourceType: "tender_epc",
      publishedAt: "2026-10-15",
      fetchedAt: "2026-12-05",
      purpose: "stage"
    }]
  }, { today: TODAY });
  assert.equal(r6.project.projectStage, "construction");
  assert.equal(r6.project.queue, "reserve");

  // 用例 7 & 19：公开投运报道 -> 截至证据日期公开投运（待核现货），且发布日期与抓取日期独立保存展示
  const r7 = upsertPublicProject(store, {
    projectName: "中卫西部算力港一期",
    direction: "upstream",
    province: "宁夏回族自治区",
    city: "中卫市",
    contacts: [{ contactType: "phone", contactValue: "0955-7654321", sourceContext: "官网商务" }],
    evidences: [{
      title: "中卫西部算力港一期正式投运点亮仪式",
      sourceType: "authoritative_media",
      publishedAt: "2026-09-10",
      fetchedAt: "2026-12-05",
      purpose: "stage"
    }]
  }, { today: TODAY });
  assert.equal(r7.project.projectStage, "operating_public");
  assert.match(r7.project.stageDisplayText, /2026-09-10.*公开投运（待核现货）/);
  assert.equal(r7.project.evidences[0].publishedAt, "2026-09-10");
  assert.equal(r7.project.evidences[0].fetchedAt, "2026-12-05");
  assert.notEqual(r7.project.verifyStatus, "verified_available");

  // 用例 8：企业官网自述规模 -> 标记 isSelfClaimed=true，不等同独立投运证据
  const r8 = upsertPublicProject(store, {
    projectName: "某民营算力自述万卡中心",
    direction: "upstream",
    province: "广东省",
    city: "深圳市",
    contacts: [{ contactType: "phone", contactValue: "0755-82345678", sourceContext: "官网商务" }],
    evidences: [{
      title: "本公司自有万卡智算中心正式投运全系现货",
      sourceType: "official_site",
      publishedAt: "2026-11-30",
      purpose: "business"
    }]
  }, { today: TODAY });
  assert.equal(r8.project.evidences[0].isSelfClaimed, true);
  assert.equal(r8.project.projectStage, "unknown", "企业官网自述不得单独抬升为独立公开投运");
  assert.equal(r8.project.queue, "reserve");

  // 附加检查：新旧独立证据冲突标 stageConflict，不静默覆盖
  const conflictRes = upsertPublicProject(store, {
    id: r7.project.id,
    direction: "upstream",
    projectName: r7.project.projectName,
    evidences: [{
      title: "中卫西部算力港一期重新施工招标补充公告",
      sourceType: "tender_epc",
      publishedAt: "2026-11-28",
      purpose: "stage"
    }]
  }, { today: TODAY });
  assert.equal(conflictRes.project.stageConflict, true);
});

test("验收用例 9~11 & 18：母子公司归并/撤销、共用邮箱仅生成候选不删任一方、社媒补证不改阶段、重跑幂等", () => {
  const store = createEmptyPublicProjectsStore();

  // 用例 9：母公司和项目公司同时出现 -> 生成归并候选，确认后归并为一个项目并保留两主体和各自联系人，支持撤销
  const pParent = upsertPublicProject(store, {
    projectName: "昌吉丝路智算中心",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "昌吉市",
    park: "昌吉高新区算力园",
    entities: [{ name: "新疆丝路数字集团股份有限公司", role: "业主" }],
    contacts: [{ contactType: "phone", contactValue: "0994-2223333", sourceContext: "集团项目办" }],
    evidences: [{ title: "昌吉丝路智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-01", sourceUrl: "https://gov.example.cn/cj-1", purpose: "stage" }]
  }, { today: TODAY });

  const pSpv = upsertPublicProject(store, {
    projectName: "昌吉高新区丝路算力运营项目",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "昌吉市",
    park: "昌吉高新区算力园",
    entities: [{ name: "昌吉丝路算力运营有限公司", role: "项目公司", parentCompany: "新疆丝路数字集团股份有限公司" }],
    contacts: [{ contactType: "email", contactValue: "ops@cj-silu.cn", sourceContext: "运营方官网" }],
    evidences: [{ title: "昌吉丝路算力运营公司承接机房运维", sourceType: "authoritative_media", publishedAt: "2026-11-05", sourceUrl: "https://gov.example.cn/cj-2", purpose: "existence" }]
  }, { today: TODAY });

  assert.ok(pSpv.newMergeCandidates.length >= 1, "母公司与项目公司同时出现应触发归并候选");
  const cand = pSpv.newMergeCandidates[0];
  const merged = confirmProjectMerge(store, {
    primaryProjectId: cand.primaryProjectId,
    secondaryProjectId: cand.secondaryProjectId,
    candidateId: cand.candidateId,
    operator: "admin"
  });
  const afterMergeView = hydrateProjectView(store, store.projects.find((p) => p.id === merged.primaryProjectId), { today: TODAY });
  assert.equal(afterMergeView.entities.length, 2, "归并后应保留母公司与项目公司两个主体");
  assert.equal(afterMergeView.contacts.length, 2, "归并后应保留两方各自联系人");

  // 撤销归并验证可完整恢复
  undoProjectMerge(store, { mergeAuditId: merged.mergeAuditId, operator: "admin" });
  const restoredSpv = store.projects.find((p) => p.id === merged.secondaryProjectId);
  assert.equal(restoredSpv.mergedIntoId, "");

  // 用例 10：两家公司共用邮箱 -> 仅生成归并候选，未经确认绝不自动删除任一方
  const cA = upsertPublicProject(store, {
    projectName: "合肥滨湖智算一期",
    direction: "upstream",
    province: "安徽省",
    city: "合肥市",
    entities: [{ name: "合肥甲算力有限公司", role: "运营方" }],
    contacts: [{ contactType: "email", contactValue: "shared-agency@park.cn", sourceContext: "园区招商" }],
    evidences: [{ title: "合肥甲项目投运", sourceType: "authoritative_media", publishedAt: "2026-11-12", purpose: "stage" }]
  }, { today: TODAY });
  const cB = upsertPublicProject(store, {
    projectName: "合肥高新智算二期",
    direction: "upstream",
    province: "安徽省",
    city: "合肥市",
    entities: [{ name: "合肥乙算力有限公司", role: "运营方" }],
    contacts: [{ contactType: "email", contactValue: "shared-agency@park.cn", sourceContext: "园区招商" }],
    evidences: [{ title: "合肥乙项目投运", sourceType: "authoritative_media", publishedAt: "2026-11-15", purpose: "stage" }]
  }, { today: TODAY });
  assert.ok(cB.newMergeCandidates.some((m) => m.reasons.some((r) => r.includes("共用公开邮箱"))));
  assert.equal(store.projects.find((p) => p.id === cA.project.id).mergedIntoId, "");
  assert.equal(store.projects.find((p) => p.id === cB.project.id).mergedIntoId, "");

  // 用例 11：社媒帖子指向已有项目 -> 只补充联系/宣传证据，不重复建卡且不改核验状态与阶段
  const beforeProjLen = store.projects.length;
  const socialAttach = upsertPublicProject(store, {
    id: pParent.project.id,
    direction: "upstream",
    projectName: pParent.project.projectName,
    contacts: [{ contactType: "wechat", contactValue: "silu_gpu_2026", sourceContext: "小红书公开账号" }],
    evidences: [{ title: "全系现货低价直出", sourceType: "social_public", publishedAt: "2026-12-04", purpose: "business" }]
  }, { today: TODAY });
  assert.equal(socialAttach.isNew, false);
  assert.equal(store.projects.length, beforeProjLen);
  assert.equal(socialAttach.project.verifyStatus, "uncontacted");

  // 用例 18：相同任务重复执行幂等 -> 不重复生成项目、主体、证据和联系人
  const snapCounts = {
    p: store.projects.length,
    e: store.entities.length,
    c: store.contacts.length,
    ev: store.evidences.length
  };
  const rerun = upsertPublicProject(store, {
    projectName: "昌吉丝路智算中心",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "昌吉市",
    entities: [{ name: "新疆丝路数字集团股份有限公司", role: "业主" }],
    contacts: [{ contactType: "phone", contactValue: "0994-2223333", sourceContext: "集团项目办" }],
    evidences: [{ title: "昌吉丝路智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-01", sourceUrl: "https://gov.example.cn/cj-1", purpose: "stage" }]
  }, { today: TODAY });
  assert.equal(rerun.isNew, false);
  assert.equal(store.projects.length, snapCounts.p);
  assert.equal(store.entities.length, snapCounts.e);
  assert.equal(store.contacts.length, snapCounts.c);
  assert.equal(store.evidences.length, snapCounts.ev);
});

test("验收用例 12~16 & 20：小微0参保不误杀、高风险隔离禁转库、新疆同条件优先不扣外省、14天降权、7天复核与主队列日限10条", () => {
  const store = createEmptyPublicProjectsStore();

  // 用例 12：参保 0 人或小微企业 -> 仅出核验提示，不得判无效
  const micro = upsertPublicProject(store, {
    projectName: "杭州余杭新设算力SPV项目",
    direction: "upstream",
    province: "浙江省",
    city: "杭州市",
    entities: [{ name: "杭州算力特设项目有限公司", role: "项目公司", insuredCount: 0, isMicroOrSpv: true }],
    contacts: [{ contactType: "email", contactValue: "spv@hz-ai.cn", sourceContext: "官网商务" }],
    evidences: [{ title: "杭州余杭智算项目正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-28", purpose: "stage" }]
  }, { today: TODAY });
  assert.notEqual(micro.project.queue, "invalid");
  assert.equal(micro.project.queue, "priority");
  assert.equal(micro.project.riskLevel, "notice");
  assert.ok(micro.project.verifyTips.length >= 1);

  // 用例 13：失信 / 限高 / 股权冻结 -> 进入 risk 队列，不能直接进入正式现货库
  const risky = upsertPublicProject(store, {
    projectName: "某高风险算力中心",
    direction: "upstream",
    province: "江苏省",
    city: "南京市",
    entities: [{ name: "南京风险科技有限公司", role: "运营方" }],
    contacts: [{ contactType: "phone", contactValue: "025-88889999", sourceContext: "官网" }],
    evidences: [
      { title: "南京某算力中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-10-01", purpose: "stage" },
      { title: "法院失信被执行人与股权冻结公告", sourceType: "public_registry", publishedAt: "2026-11-20", sourceUrl: "https://zxgk.court.gov.cn/demo", purpose: "risk" }
    ]
  }, { today: TODAY });
  assert.equal(risky.project.riskLevel, "high");
  assert.equal(risky.project.queue, "risk");
  const riskConvert = validateConvertToFormal(risky.project, {
    entities: risky.project.entities,
    contacts: risky.project.contacts,
    evidences: risky.project.evidences,
    verificationLogs: [],
    payload: { verifiedAt: TODAY, verifyConclusion: "verified_available", contactReached: true },
    today: TODAY
  });
  assert.equal(riskConvert.ok, false);
  assert.ok(riskConvert.errors.some((e) => e.includes("高风险")));

  // 用例 14：新疆与其他省份同条件项目 -> 新疆优先展示，其他省不扣分、不隐藏
  const xj = upsertPublicProject(store, {
    projectName: "乌鲁木齐同条件智算中心",
    direction: "upstream",
    province: "新疆维吾尔自治区",
    city: "乌鲁木齐市",
    contacts: [{ contactType: "phone", contactValue: "0991-6661111", sourceContext: "项目联系人" }],
    evidences: [{ title: "乌鲁木齐智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-28", purpose: "stage" }]
  }, { today: TODAY });
  const zj = upsertPublicProject(store, {
    projectName: "宁波同条件智算中心",
    direction: "upstream",
    province: "浙江省",
    city: "宁波市",
    contacts: [{ contactType: "phone", contactValue: "0574-6661111", sourceContext: "项目联系人" }],
    evidences: [{ title: "宁波智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-28", purpose: "stage" }]
  }, { today: TODAY });

  // 用例 15：超过 14 天未核 -> 自动降权并显示未核天数
  const oldProj = upsertPublicProject(store, {
    projectName: "青岛老旧未核智算中心",
    direction: "upstream",
    province: "山东省",
    city: "青岛市",
    contacts: [{ contactType: "phone", contactValue: "0532-88881111", sourceContext: "项目联系人" }],
    evidences: [{ title: "青岛智算中心正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-28", purpose: "stage" }]
  }, { today: TODAY });
  store.projects.find((p) => p.id === oldProj.project.id).createdAt = "2026-11-10T08:00:00Z";

  // 用例 16：现货核验超过 7 天 -> 自动转为 stale 待复核，不再显示有效现货
  appendVerificationLog(store, zj.project.id, {
    contactedAt: "2026-11-20",
    verifiedAt: "2026-11-20",
    contactReached: true,
    contactResult: "已确认可租",
    verifyConclusion: "verified_available",
    isFullVerification: true,
    counterpartRole: "运营方",
    deliverySchedule: "现货",
    modelText: "H200",
    machineCount: 4,
    datacenterName: "宁波机房",
    ownershipOrAuth: "自有产权",
    contractEntity: "宁波智算有限公司",
    trialCondition: "支持远程试机"
  }, { today: "2026-11-20" });
  const zjNow = hydrateProjectView(store, store.projects.find((p) => p.id === zj.project.id), { today: TODAY });
  assert.equal(zjNow.verifyStatus, "stale");
  assert.equal(zjNow.isExpiredSpot, true);

  // 用例 20：主队列超过 10 条候选 -> 主队列精选 10 条，其余留在原队列不丢失
  for (let i = 1; i <= 10; i += 1) {
    upsertPublicProject(store, {
      projectName: `华东公开智算中心项目${i}号`,
      direction: "upstream",
      province: "上海市",
      city: "上海市",
      contacts: [{ contactType: "email", contactValue: `dc${i}@sh-ai.cn`, sourceContext: "官网商务" }],
      evidences: [{ title: `上海智算中心${i}号正式投运`, sourceType: "authoritative_media", publishedAt: "2026-11-26", purpose: "stage" }]
    }, { today: TODAY });
  }

  const qRes = queryPublicProjects(store, { direction: "upstream", queue: "priority" }, { today: TODAY });
  assert.equal(qRes.items.length, 10, "主队列每日精选应严格限制最多 10 条");
  assert.ok(qRes.totalMatched >= 13);
  assert.equal(qRes.hiddenCount, qRes.totalMatched - 10);
  // 验证新疆项目排在同条件外省项目之前，且 14 天未核项目被降权到最后
  const allPri = queryPublicProjects(store, { direction: "upstream", queue: "priority", includeAllPriority: true }, { today: TODAY });
  const idxXj = allPri.items.findIndex((p) => p.id === xj.project.id);
  const idxZj = allPri.items.findIndex((p) => p.id === zj.project.id);
  const idxOld = allPri.items.findIndex((p) => p.id === oldProj.project.id);
  assert.ok(idxXj >= 0 && idxZj >= 0 && idxXj < idxZj, "同条件下新疆项目应优先展示且外省未被隐藏");
  assert.equal(allPri.items[idxOld].isOverdue14d, true);
  assert.ok(allPri.items[idxOld].unverifiedDays > 14);
  assert.equal(idxOld, allPri.items.length - 1, "超过 14 天未核项目应自动降权到队列末尾");

  // 确认索引构建器与统一话术零违禁词
  const idx = buildPublicProjectIndexes(store);
  assert.ok(idx.byProvince.size >= 4);
  assert.equal(FORBIDDEN_RE.test(UNIFIED_OUTREACH_SCRIPTS.upstream), false);
  assert.equal(FORBIDDEN_RE.test(UNIFIED_OUTREACH_SCRIPTS.downstream), false);
});

test("验收用例 17 & 后端端到端 API：未填人工核验直接转库被后端 HTTP 400 硬拦截，核验齐备通过，支持种子导入统计与功能开关隔离", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-pp-test-"));
  const server = createPlatformServer({
    dataDir: tmpDir,
    adminUser: "admin",
    adminPass: "TestPass123!"
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 登录拿到 Cookie
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "TestPass123!" })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];
    const headers = { "Content-Type": "application/json", Cookie: cookie, Origin: base };

    // 1. 种子批量导入 + 统计报告（含强制 lastVerifiedAt 为空与非新疆+新疆多省数据）
    const seedRes = await fetch(`${base}/api/public-projects/import-seed`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rows: [
          {
            projectName: "克拉玛依云算中心一期",
            direction: "upstream",
            province: "新疆维吾尔自治区",
            city: "克拉玛依市",
            entities: [{ name: "克拉玛依云算有限公司", role: "运营方" }],
            contacts: [{ contactType: "phone", contactValue: "0990-6668888", sourceContext: "官网商务" }],
            evidences: [{ title: "克拉玛依云算中心一期正式投运", sourceType: "authoritative_media", publishedAt: "2026-11-15", purpose: "stage" }]
          },
          {
            projectName: "庆阳算力枢纽规划项目",
            direction: "upstream",
            province: "甘肃省",
            city: "庆阳市",
            entities: [{ name: "庆阳某数科有限公司", role: "业主" }],
            contacts: [{ contactType: "email", contactValue: "biz@qy-hub.cn", sourceContext: "备案联系人" }],
            evidences: [{ title: "庆阳算力枢纽备案公示", sourceType: "gov_filing", publishedAt: "2026-11-20", purpose: "stage" }]
          }
        ]
      })
    });
    assert.equal(seedRes.status, 200);
    const seedData = await seedRes.json();
    assert.equal(seedData.report.createdProjects, 2);
    assert.equal(seedData.report.contactCoverageRate, 100);
    assert.equal(seedData.report.stageBreakdown.operating_public, 1);
    assert.equal(seedData.report.stageBreakdown.planned, 1);

    // 查出主队列项目 id
    const listRes = await fetch(`${base}/api/public-projects?direction=upstream&queue=priority`, { headers });
    const listData = await listRes.json();
    assert.equal(listData.items.length, 1);
    const projId = listData.items[0].id;
    assert.equal(listData.items[0].lastVerifiedAt, "", "种子导入默认 lastVerifiedAt 必须为空");

    // 2. 用例 17：未填人工核验直接调转库接口 -> 后端必须 HTTP 400 拒绝
    const badConvert = await fetch(`${base}/api/public-projects/${projId}/convert`, {
      method: "POST",
      headers,
      body: JSON.stringify({})
    });
    assert.equal(badConvert.status, 400);
    const badJson = await badConvert.json();
    assert.equal(badJson.ok, false);
    assert.ok(Array.isArray(badJson.errors) && badJson.errors.length >= 4);

    // 3. 人工补录完整 8 要素核验后，再调转库接口 -> 200 通过且无报价时标「待报价 / 面议」不伪装专票
    const verRes = await fetch(`${base}/api/public-projects/${projId}/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        isFullVerification: true,
        contactMethod: "电话",
        contactValueUsed: "0990-6668888",
        contactReached: true,
        contactResult: "已接通运营方确认在架空机与试机流程",
        verifyConclusion: "verified_available",
        counterpartRole: "运营方",
        deliverySchedule: "在运，5天内交付",
        modelText: "H200 141G 8卡整机",
        machineCount: 4,
        datacenterName: "克拉玛依云计算产业园A栋",
        ownershipOrAuth: "自有产权",
        contractEntity: "克拉玛依云算有限公司",
        trialCondition: "支持远程测卡24小时"
      })
    });
    assert.equal(verRes.status, 200);

    const okConvert = await fetch(`${base}/api/public-projects/${projId}/convert`, {
      method: "POST",
      headers,
      body: JSON.stringify({})
    });
    assert.equal(okConvert.status, 200);
    const okJson = await okConvert.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.formalDraft.quoteStatusLabel, "待报价 / 面议");
    assert.equal(okJson.formalDraft.priceMode, "待确认");

    // 4. 人工调整队列必须填原因，否则 400；填原因成功写审计
    const badQueue = await fetch(`${base}/api/public-projects/${projId}/queue`, {
      method: "POST",
      headers,
      body: JSON.stringify({ queue: "reserve", reason: "" })
    });
    assert.equal(badQueue.status, 400);

    // 5. 独立功能开关关闭后接口返回 503 隔离，重新打开立即恢复
    const offRes = await fetch(`${base}/api/public-projects/config`, {
      method: "POST",
      headers,
      body: JSON.stringify({ enabled: false })
    });
    assert.equal(offRes.status, 200);
    const blockedRes = await fetch(`${base}/api/public-projects`, { headers });
    assert.equal(blockedRes.status, 503);
    await fetch(`${base}/api/public-projects/config`, {
      method: "POST",
      headers,
      body: JSON.stringify({ enabled: true })
    });
    const backRes = await fetch(`${base}/api/public-projects`, { headers });
    assert.equal(backRes.status, 200);

    // 6. 第二阶段端到端：社媒线索归并到已有公开项目只补联系与未核宣传，绝不篡改既有阶段与核验态
    const socialRes = await fetch(`${base}/api/public-projects/link-social`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        targetProjectId: projId,
        lead: {
          id: "flead_xhs_1",
          leadRole: "upstream",
          platform: "小红书",
          nickname: "克拉玛依云算小陈",
          wechat: "klmy_chen_88",
          postTitle: "全系现货低价直出",
          summary: "大量H200现货低价直出"
        }
      })
    });
    assert.equal(socialRes.status, 200);
    const socialJson = await socialRes.json();
    assert.equal(socialJson.mode, "attached");
    assert.equal(socialJson.addedContacts, 1);
    assert.equal(socialJson.project.projectStage, "operating_public");
    assert.equal(socialJson.project.verifyStatus, "verified_available");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("第二阶段：全国省份公平轮换、至少2个非新疆省任务幂等、抓取失败不凭空建档、社媒归并不改阶段与在谈需求实时匹配置顶", async () => {
  const store = createEmptyPublicProjectsStore();

  // 1. 验证全国轮换池覆盖 >= 20 个省份且游标持续推进非新疆省份
  assert.ok(NATIONAL_PATROL_REGIONS.length >= 20);
  const r1 = pickNextPatrolRegions({ cursorIndex: 0 }, { batchSize: 2 });
  const r2 = pickNextPatrolRegions({ cursorIndex: r1.nextCursor }, { batchSize: 2 });
  assert.equal(r1.selected[0].province, "新疆维吾尔自治区");
  assert.notEqual(r1.selected[1].province, "新疆维吾尔自治区");
  assert.ok(r2.selected.every((x) => x.province !== "新疆维吾尔自治区"), "后续轮换应公平覆盖非新疆全国省份");

  // 2. 验证「仅公司名含智算」绝不单独建档，低质百科页过滤
  assert.equal(
    extractStructuredProjectFromWebItem(
      { title: "某某智算科技有限公司简介", snippet: "公司成立于2024年，主营软件开发", url: "https://example.cn/about" },
      { direction: "upstream", province: "浙江省", city: "杭州", today: TODAY }
    ),
    null,
    "仅公司名含智算且无实质项目与阶段证据，绝不可建档"
  );

  // 3. 至少 2 个非新疆省份（甘肃省、贵州省）执行找源任务：验证异常不凭空建档 + 正常解析 + 重跑 100% 幂等
  let searchCallCount = 0;
  const mockSearch = async (query) => {
    searchCallCount += 1;
    if (query.includes("庆阳") && query.includes("投运")) {
      return {
        providerUsed: "mock",
        items: [
          {
            title: "庆阳东数西算绿色智算中心一期正式投运点亮",
            snippet: "由庆阳云谷算力科技有限公司运营，配备H200集群，官网商务邮箱 bd@qy-yungu.cn，电话 138****5566",
            url: "https://gov.gansu.example.cn/qy-phase1",
            pubDate: "2026-11-18"
          },
          {
            title: "算（汉语文字）_百度百科",
            snippet: "汉字释义",
            url: "https://baike.baidu.com/item/suan"
          }
        ]
      };
    }
    if (query.includes("贵安") && query.includes("投运")) {
      return {
        providerUsed: "mock",
        items: [
          {
            title: "贵安新区超算智算基地二期设备上架联调完成",
            snippet: "贵州贵安智算运营有限公司负责运维，联系电话 0851-8886666",
            url: "https://gov.guizhou.example.cn/ga-phase2",
            pubDate: "2026-11-22"
          }
        ]
      };
    }
    // 模拟部分查询超时异常，验证绝不凭空建档
    if (query.includes("EPC")) throw new Error("network timeout");
    return { providerUsed: "mock", items: [] };
  };

  const run1 = await runNationalPublicProjectsPatrol(store, {
    provinces: ["甘肃省", "贵州省"],
    direction: "upstream",
    runUnifiedWebSearch: mockSearch,
    today: TODAY
  });
  assert.deepEqual(run1.provinces, ["甘肃省", "贵州省"]);
  assert.equal(run1.createdProjects, 2);
  assert.ok(run1.fetchErrors >= 1, "异常应被记录而非抛崩任务");
  assert.equal(run1.filteredLowQuality, 1, "低质词典页应被拦截");

  // 验证掩码号码未被补全且两省均正常入主队列 priority（外省零扣分）
  const q1 = queryPublicProjects(store, { direction: "upstream", queue: "priority" }, { today: TODAY });
  assert.equal(q1.items.length, 2);
  const qyProj = q1.items.find((p) => p.province === "甘肃省");
  const gzProj = q1.items.find((p) => p.province === "贵州省");
  assert.ok(qyProj && gzProj);
  assert.equal(qyProj.contacts.find((c) => c.contactType === "phone").isMasked, true);
  assert.equal(qyProj.contacts.find((c) => c.contactType === "phone").contactValue, "138****5566");

  // 验证重跑完全幂等：0 新增项目、0 新增证据、命中幂等跳过
  const snapBefore = { p: store.projects.length, e: store.entities.length, c: store.contacts.length, ev: store.evidences.length };
  const run2 = await runNationalPublicProjectsPatrol(store, {
    provinces: ["甘肃省", "贵州省"],
    direction: "upstream",
    runUnifiedWebSearch: mockSearch,
    today: TODAY
  });
  assert.equal(run2.createdProjects, 0);
  assert.equal(run2.addedEvidences, 0);
  assert.ok(run2.idempotentSkipped >= 2);
  assert.equal(store.projects.length, snapBefore.p);
  assert.equal(store.evidences.length, snapBefore.ev);

  // 4. 在谈需求匹配联动：在谈需求求租贵州 H200 / 贵阳时，贵州项目 demandMatchLevel > 0 并排在同条件其他项目之前
  const withDemand = queryPublicProjects(store, { direction: "upstream", queue: "priority" }, {
    today: TODAY,
    activeDemands: [{ modelText: "H200 8卡整机", region: { province: "甘肃省", city: "庆阳市" } }]
  });
  assert.equal(withDemand.items[0].province, "甘肃省");
  assert.equal(withDemand.items[0].demandMatchLevel, 3);

  // 5. 社媒归并到规划/调试项目：不抬升阶段，不改 verifyStatus；纯社媒新建下游主档未补独立证据前默认入 reserve
  const linkOut = linkSocialLeadToPublicProject(store, {
    targetProjectId: gzProj.id,
    lead: { id: "s1", leadRole: "upstream", platform: "V2EX", nickname: "贵安机房直出", wechat: "guian_gpu", summary: "现货秒开" },
    today: TODAY
  });
  assert.equal(linkOut.mode, "attached");
  assert.equal(linkOut.project.projectStage, "commissioning");
  assert.equal(linkOut.project.verifyStatus, "uncontacted");

  const socialNewDownstream = linkSocialLeadToPublicProject(store, {
    lead: { id: "s2", leadRole: "downstream", platform: "小红书", nickname: "某高校实验室", phone: "021-66668888", summary: "算力租赁询价求租H200" },
    today: TODAY
  });
  assert.equal(socialNewDownstream.mode, "created_pending_evidence");
  assert.equal(socialNewDownstream.project.queue, "reserve", "纯社媒新建主档未补独立项目证据前必须默认进入项目储备");
  assert.ok(searchCallCount >= 4);
});

test("公网实战防坑回归：屏蔽新闻热线/天眼查客服假联系人、合并高亮空格不乱拼项目名、政采上游不把甲方电话当供应商电话", async () => {
  const {
    extractCcgpAwardSupplierContact,
    isValidUpstreamEntityName,
    extractGithubOrgCandidates
  } = await import("../../server/outbound-research.mjs");

  // 1. 新闻页脚热线、天眼查 400 客服、举报邮箱严禁被抽成项目联系人
  const fakeMedia = extractStructuredProjectFromWebItem(
    {
      title: "超24.75亿元! 新疆 两大AI 算力中心 项目( EPC )总承包 中标 结果揭晓 - 天眼查",
      snippet: "丝路新云绿色 算力中心 一期 投运，新闻热线 0991-8557237，客服 400-608-0000，举报邮箱 jubao@tianyancha.com，kf@tianyancha.com",
      url: "https://mnews.tianyancha.com/ll_pa1lj2t04v.html"
    },
    { direction: "upstream", province: "新疆维吾尔自治区", city: "克拉玛依", today: TODAY }
  );
  assert.ok(fakeMedia);
  assert.equal(fakeMedia.contacts.length, 0, "天眼查客服与新闻热线绝不可作为项目联系人入库");
  assert.ok(!fakeMedia.projectName.includes(" "), "搜索引擎高亮空格应自动合并");

  // 2. 跨界新闻（车企交付+算力点亮）与阿克苏地市识别准确，绝不拼出车企算力项目
  const aksu = extractStructuredProjectFromWebItem(
    {
      title: "新疆 纺织云 算力 集群阿克苏绿色低碳 算力 产业园中科智算项目工程总承包( EPC ) 中标 结果公示",
      snippet: "阿克苏绿色低碳算力产业园中科智算项目已完成EPC中标公示",
      url: "https://www.fzzhaobiao.com/view/520/test.html"
    },
    { direction: "upstream", province: "新疆维吾尔自治区", city: "克拉玛依", today: TODAY }
  );
  assert.ok(aksu);
  assert.equal(aksu.city, "阿克苏", "标题明确含阿克苏时应覆盖默认城市克拉玛依");

  // 3. 政采成交上游严防甲方高校招标办电话/代理邮箱张冠李戴
  const ccgpNoSupplierPhone = extractCcgpAwardSupplierContact(
    "中标供应商：北京并行科技股份有限公司，中标金额 93.8 万元。采购单位：天津大学，采购单位联系方式：郝老师 022-27407559（招标办），邮箱 tender@xjtu.edu.cn，代理机构邮箱 wll@zbbmcc.com"
  );
  assert.equal(ccgpNoSupplierPhone.phone, "", "公告未写供应商本人电话时必须留空，绝不可抓取天津大学甲方座机");
  assert.equal(ccgpNoSupplierPhone.email, "", "高校/代理邮箱绝不可张冠李戴给中标算力商");
  assert.ok(ccgpNoSupplierPhone.buyerOrAgentPhones.includes("022-27407559"));

  const ccgpHasSupplierPhone = extractCcgpAwardSupplierContact(
    "三、中标（成交）信息 供应商名称：南昌迈拓实业有限公司 供应商联系人：边姗姗 供应商联系电话：17370063919 采购代理机构联系方式：0791-86212719"
  );
  assert.equal(ccgpHasSupplierPhone.phone, "17370063919", "明确标注的供应商联系电话应精准提取");

  // 4. 拦截把宣传语/新闻问句错当机房名或项目名 & 跳过魔搭大厂官方账号 iic
  assert.equal(isValidUpstreamEntityName("并以互联网的思维运营超算中心"), false);
  assert.equal(isValidUpstreamEntityName("超算互联网不仅要在各算力中心"), false);
  assert.equal(isValidUpstreamEntityName("上海蓝旗信息科技有限公司"), true);
  assert.equal(
    extractStructuredProjectFromWebItem(
      {
        title: "庆阳，凭什么跻身全国八大算力枢纽前列？",
        snippet: "庆阳打造全国算力枢纽节点规划",
        url: "https://www.szzg.gov.cn/2026/test.htm"
      },
      { direction: "upstream", province: "甘肃省", city: "庆阳", today: TODAY }
    ),
    null,
    "新闻评论问句绝不可建档为算力项目"
  );
  const ghFiltered = extractGithubOrgCandidates([
    { title: "CosyVoice 语音生成大模型 -300M", snippet: "开源语音模型", url: "https://www.modelscope.cn/models/iic/CosyVoice-300M" }
  ], { today: TODAY });
  assert.equal(ghFiltered.length, 0, "阿里通义官方库 iic 应跳过，且不得把模型名当公司名");

  // 5. 跨省串省自动纠偏（搜新疆混入北京石景山自动归正北京市）+ 剥离残数字 + 过滤园林/项目管理/医疗非算力公司
  const crossProv = extractStructuredProjectFromWebItem(
    {
      title: "石景山区超智算智能算力中心投运_北京时间",
      snippet: "石景山区超智算智能算力中心正式投运点亮",
      url: "https://item.btime.com/test123"
    },
    { direction: "upstream", province: "新疆维吾尔自治区", city: "克拉玛依", today: TODAY }
  );
  assert.ok(crossProv);
  assert.equal(crossProv.province, "北京市", "北京石景山项目绝不可错挂新疆，应自动纠偏归属北京市");
  assert.ok(["北京", "石景山"].includes(crossProv.city));

  const cleanNumName = extractStructuredProjectFromWebItem(
    {
      title: "陕建股份:中标11.56亿元云境智算中心EPC项目-顶端新闻",
      snippet: "庆阳云境智算中心完成EPC总承包中标",
      url: "https://www.topnews.cn/news/test"
    },
    { direction: "upstream", province: "甘肃省", city: "庆阳", today: TODAY }
  );
  assert.ok(cleanNumName);
  assert.ok(!/^\d/.test(cleanNumName.projectName), `项目名不应带残数字前缀，实际为: ${cleanNumName.projectName}`);

  assert.equal(isValidUpstreamEntityName("湖南祥泰园林建设有限公司"), false);
  assert.equal(isValidUpstreamEntityName("湖南省鑫泰利项目管理有限公司"), false);
  assert.equal(isValidUpstreamEntityName("上海垚山智医疗科技有限公司"), false);
  assert.equal(isValidUpstreamEntityName("主流服务商依托大规模数据中心"), false);
  assert.equal(isValidUpstreamEntityName("永州潇湘算力中心"), true);
});
