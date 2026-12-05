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
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
