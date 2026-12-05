import crypto from "node:crypto";

// ==================== 全国公开算力项目拓客 · 核心领域引擎（零外部依赖） ====================

export const PUBLIC_PROJECT_SCHEMA_VERSION = 1;

export const PROJECT_DIRECTIONS = new Set(["upstream", "downstream"]);
export const PROJECT_STAGES = new Set(["planned", "construction", "commissioning", "operating_public", "unknown"]);
export const PROJECT_QUEUES = new Set(["priority", "reserve", "needs_contact", "risk", "invalid"]);
export const RISK_LEVELS = new Set(["none", "notice", "high"]);
export const VERIFY_STATUSES = new Set([
  "uncontacted",
  "contacting",
  "verifying",
  "verified_available",
  "verified_unavailable",
  "stale",
  "unreachable"
]);
export const CONTACT_TYPES = new Set(["phone", "email", "wechat", "qq"]);
export const CONTACT_LEVELS = new Set([
  "direct_project",
  "official_business",
  "public_registry",
  "public_social",
  "switchboard"
]);
export const EVIDENCE_SOURCE_TYPES = new Set([
  "official_site",
  "gov_filing",
  "tender_epc",
  "authoritative_media",
  "miit_license",
  "public_registry",
  "social_public"
]);
export const EVIDENCE_PURPOSES = new Set([
  "existence",
  "stage",
  "business",
  "contact",
  "qualification",
  "risk",
  "demand"
]);

export const STAGE_LABEL_MAP = {
  planned: "备案 / 规划",
  construction: "在建 / 招标中标",
  commissioning: "进场 / 上架调试",
  operating_public: "公开投运（待核现货）",
  unknown: "阶段待查"
};

export const QUEUE_LABEL_MAP = {
  priority: "优先联系",
  reserve: "项目储备",
  needs_contact: "待补联系方式",
  risk: "风险备查",
  invalid: "无效"
};

export const VERIFY_STATUS_LABEL_MAP = {
  uncontacted: "未联系",
  contacting: "已尝试联系·待回复",
  verifying: "已接通·核验中",
  verified_available: "人工已核·当前可推进",
  verified_unavailable: "已核·暂无可租/无需求",
  stale: "核验已过期·待复核",
  unreachable: "暂未触达·可补联系"
};

export const UNIFIED_OUTREACH_SCRIPTS = {
  upstream:
    "您好，我们做全国算力租赁居间撮合，目前有具体的卡型、台数和交付需求。看到贵司某项目的公开信息，想确认：项目现在是否投运，当前是否有可租设备；贵司是业主、运营方还是集成方；能否提供卡型台数、权属或授权、全包价构成及试机条件；是否接受纯居间合作。",
  downstream:
    "您好，我们在做全国算力资源撮合。看到贵方相关项目／采购信息，想确认目前是自用、集成还是转售需求；具体卡型、台数、租期、交付地和启用时间是什么；预算及采购流程是否明确；方便由哪位负责人进一步对接。"
};

const FORBIDDEN_COPY_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/g;
const XINJIANG_RE = /(?:新疆|乌鲁木齐|昌吉|克拉玛依|哈密|伊犁|阿克苏|喀什|库尔勒|吐鲁番|石河子|博乐|阿勒泰|塔城|兵团)/;
const MASKED_PHONE_RE = /(?:\*{2,}|x{3,}|X{3,}|×{2,}|#{2,})/;
const MASKED_EMAIL_RE = /(?:\*{2,}|x{3,}|X{3,})@|@(?:\*{2,}|x{3,})/;
const SWITCHBOARD_VALUE_RE = /^(?:400|800|10000|10086|10010|95\d{3,4}|96\d{3,4})/;
const SWITCHBOARD_CTX_RE = /(?:总机|客服|热线|前台|服务电话|统一热线|转接|值班电话)/;
const HIGH_RISK_RE = /(?:失信被执行|失信人|限制高消费|限高|股权冻结|重大被执行|强制执行|严重欠税|欠税公告|重大行政处罚|吊销营业执照|经营异常严重违法|破产重整)/;
const INVALID_STATUS_RE = /(?:注销|吊销|撤销登记|已清算)/;
const SELF_CLAIMED_SOURCES = new Set(["official_site", "social_public"]);

const STAGE_RANK = {
  unknown: 0,
  planned: 1,
  construction: 2,
  commissioning: 3,
  operating_public: 4
};

const CONTACT_LEVEL_RANK = {
  switchboard: 1,
  public_social: 2,
  public_registry: 3,
  official_business: 4,
  direct_project: 5
};

const DAY_MS = 86_400_000;

export function beijingDateNow() {
  const now = new Date();
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  return bj.toISOString().slice(0, 10);
}

export function beijingIsoNow() {
  return new Date().toISOString();
}

export function addDaysDate(dateStr = "", days = 7) {
  const base = String(dateStr || beijingDateNow()).slice(0, 10);
  const ms = Date.parse(`${base}T00:00:00Z`);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10);
}

export function diffDays(fromDate = "", toDate = "") {
  const a = Date.parse(`${String(fromDate || "").slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${String(toDate || "").slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / DAY_MS);
}

export function sanitizeNoForbidden(str = "") {
  return String(str || "").replace(FORBIDDEN_COPY_RE, "按排期核实").trim();
}

export function makeEntityId(prefix = "pp") {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

export function normalizeUrl(url = "") {
  const s = String(url || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    u.hash = "";
    return u.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return s.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
  }
}

export function computeContentHash({ sourceUrl = "", title = "", excerpt = "", publishedAt = "" } = {}) {
  const payload = [
    normalizeUrl(sourceUrl),
    String(title || "").replace(/\s+/g, " ").trim().toLowerCase(),
    String(excerpt || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 320),
    String(publishedAt || "").slice(0, 10)
  ].join("|");
  return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 24);
}

export function normalizeNameKey(raw = "") {
  return String(raw || "")
    .replace(/[（(][^）)]{0,16}[）)]/g, "")
    .replace(/(?:有限责任公司|股份有限公司|集团有限公司|有限公司|分公司|项目|一期|二期|三期|工程)$/g, "")
    .replace(/[\s·\-—_.,，。:：/\\|｜]/g, "")
    .trim()
    .toLowerCase();
}

export function createEmptyPublicProjectsStore() {
  return {
    schemaVersion: PUBLIC_PROJECT_SCHEMA_VERSION,
    config: {
      enabled: true,
      dailyPriorityLimit: 10,
      staleVerifyDays: 7,
      unverifiedDemoteDays: 14,
      patrolTimezone: "Asia/Shanghai",
      patrolScheduleText: "每日北京时间 08:30 / 13:30 轮换巡检（新疆高频优先，全国省份公平轮换）"
    },
    projects: [],
    entities: [],
    contacts: [],
    evidences: [],
    verificationLogs: [],
    mergeCandidates: [],
    auditLogs: [],
    patrolState: {
      cursorIndex: 0,
      lastRunAt: "",
      lastRunSummary: null
    }
  };
}

export function normalizePublicProjectsStore(raw = null) {
  const base = createEmptyPublicProjectsStore();
  if (!raw || typeof raw !== "object") return base;
  return {
    schemaVersion: Number(raw.schemaVersion) || PUBLIC_PROJECT_SCHEMA_VERSION,
    config: { ...base.config, ...(raw.config && typeof raw.config === "object" ? raw.config : {}) },
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    entities: Array.isArray(raw.entities) ? raw.entities : [],
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    evidences: Array.isArray(raw.evidences) ? raw.evidences : [],
    verificationLogs: Array.isArray(raw.verificationLogs) ? raw.verificationLogs : [],
    mergeCandidates: Array.isArray(raw.mergeCandidates) ? raw.mergeCandidates : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(0, 1000) : [],
    patrolState: { ...base.patrolState, ...(raw.patrolState && typeof raw.patrolState === "object" ? raw.patrolState : {}) }
  };
}

// ==================== 1. 联系方式掩码校验与准入 ====================

export function isMaskedContactValue(type = "", value = "") {
  const v = String(value || "").trim();
  if (!v) return false;
  if (type === "email") return MASKED_EMAIL_RE.test(v) || /\*{2,}/.test(v);
  return MASKED_PHONE_RE.test(v);
}

export function isValidUnmaskedContact(contact = {}) {
  const type = String(contact.contactType || "").trim();
  const value = String(contact.contactValue || "").trim();
  if (!CONTACT_TYPES.has(type) || !value) return false;
  if (contact.isMasked || isMaskedContactValue(type, value)) return false;
  if (type === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  if (type === "phone") {
    const digits = value.replace(/[^\d]/g, "");
    return digits.length >= 7 && digits.length <= 15;
  }
  if (type === "qq") {
    const digits = value.replace(/[^\d]/g, "");
    return digits.length >= 5 && digits.length <= 12;
  }
  if (type === "wechat") {
    return value.length >= 3 && !/^(?:未知|暂无|无|-|null)$/i.test(value);
  }
  return false;
}

export function inferContactLevel(contact = {}) {
  const rawLevel = String(contact.contactLevel || "").trim();
  const val = String(contact.contactValue || "").trim();
  const ctx = String(contact.sourceContext || "").trim();
  if (SWITCHBOARD_VALUE_RE.test(val.replace(/[\s-]/g, "")) || SWITCHBOARD_CTX_RE.test(ctx)) {
    return "switchboard";
  }
  if (CONTACT_LEVELS.has(rawLevel)) return rawLevel;
  if (/项目联系人|招标联系人|商务负责|直联|采购联系人/.test(ctx)) return "direct_project";
  if (/官网商务|官方商务|官网联系|商务邮箱/.test(ctx)) return "official_business";
  if (/年报|工商|企查查|天眼查|信用中国/.test(ctx)) return "public_registry";
  if (/小红书|知乎|微信群|社媒|论坛|贴吧|抖音|V2EX|NodeSeek/i.test(ctx)) return "public_social";
  return contact.contactType === "wechat" || contact.contactType === "qq" ? "public_social" : "public_registry";
}

export function normalizeContactRecord(input = {}, { projectId = "", entityId = "" } = {}) {
  const contactType = CONTACT_TYPES.has(String(input.contactType || "").trim())
    ? String(input.contactType).trim()
    : "phone";
  // 严禁对掩码原文做任何推测补全，原样保存
  const contactValue = String(input.contactValue || "").trim();
  const isMasked = Boolean(input.isMasked) || isMaskedContactValue(contactType, contactValue);
  const contactLevel = inferContactLevel({ ...input, contactType, contactValue });
  return {
    contactId: String(input.contactId || makeEntityId("pc")).trim(),
    projectId: String(input.projectId || projectId || "").trim(),
    entityId: String(input.entityId || entityId || "").trim(),
    contactType,
    contactValue,
    contactLevel,
    sourceUrl: String(input.sourceUrl || "").trim(),
    sourceContext: String(input.sourceContext || "").trim(),
    sourcePublishedAt: String(input.sourcePublishedAt || "").trim(),
    isMasked,
    verifiedAt: String(input.verifiedAt || "").trim(),
    createdAt: String(input.createdAt || beijingIsoNow())
  };
}

export function evaluateContactAccess(contacts = []) {
  const list = Array.isArray(contacts) ? contacts : [];
  const valid = list.filter((c) => isValidUnmaskedContact(c));
  const sorted = [...list].sort((a, b) => {
    const aValid = isValidUnmaskedContact(a) ? 1 : 0;
    const bValid = isValidUnmaskedContact(b) ? 1 : 0;
    if (aValid !== bValid) return bValid - aValid;
    const rankDiff = (CONTACT_LEVEL_RANK[b.contactLevel] || 0) - (CONTACT_LEVEL_RANK[a.contactLevel] || 0);
    if (rankDiff !== 0) return rankDiff;
    const typeOrder = { phone: 4, email: 3, wechat: 2, qq: 1 };
    return (typeOrder[b.contactType] || 0) - (typeOrder[a.contactType] || 0);
  });
  const availableTypes = {
    phone: valid.some((c) => c.contactType === "phone"),
    email: valid.some((c) => c.contactType === "email"),
    wechat: valid.some((c) => c.contactType === "wechat"),
    qq: valid.some((c) => c.contactType === "qq")
  };
  const bestValid = valid.sort((a, b) => (CONTACT_LEVEL_RANK[b.contactLevel] || 0) - (CONTACT_LEVEL_RANK[a.contactLevel] || 0))[0] || null;
  return {
    hasValidContact: valid.length > 0,
    validCount: valid.length,
    maskedCount: list.filter((c) => c.isMasked || isMaskedContactValue(c.contactType, c.contactValue)).length,
    availableTypes,
    bestLevel: bestValid?.contactLevel || "",
    bestLevelRank: bestValid ? (CONTACT_LEVEL_RANK[bestValid.contactLevel] || 0) : 0,
    isDirectProject: bestValid ? (bestValid.contactLevel === "direct_project" || bestValid.contactLevel === "official_business") : false,
    sortedContacts: sorted
  };
}

// ==================== 2. 证据规范化与项目阶段判定（严格上限 + 冲突保留） ====================

export function inferStageCeilingFromEvidence(ev = {}) {
  const srcType = String(ev.sourceType || "official_site").trim();
  const isSelfClaimed = Boolean(ev.isSelfClaimed || SELF_CLAIMED_SOURCES.has(srcType));
  const text = `${ev.title || ""} ${ev.excerpt || ""} ${ev.claimedStage || ""}`;

  // 企业自述 / 社媒宣传绝不能作为独立投运或现货证据
  if (isSelfClaimed) {
    return { stage: "unknown", isSelfClaimed: true, isIndependentStageEvidence: false };
  }

  // 政府备案 / 项目清单：最高只能为 planned
  if (srcType === "gov_filing") {
    return { stage: "planned", isSelfClaimed: false, isIndependentStageEvidence: true };
  }

  // 招标 / 中标 / EPC / 施工许可：最高只能为 construction
  if (srcType === "tender_epc") {
    if (/(?:规划|备案|拟建|可研|前期咨询)/.test(text) && !/(?:EPC|施工|建设|中标|采购|机电|安装|算力租赁|服务器)/.test(text)) {
      return { stage: "planned", isSelfClaimed: false, isIndependentStageEvidence: true };
    }
    return { stage: "construction", isSelfClaimed: false, isIndependentStageEvidence: true };
  }

  // 工信部许可 / 公开工商页：只能证明资质或主体存在，不能证明项目投运
  if (srcType === "miit_license" || srcType === "public_registry") {
    return { stage: "unknown", isSelfClaimed: false, isIndependentStageEvidence: false };
  }

  // 政府或权威媒体现场报道：可按报道内容判定到投运/调试/建设/规划
  if (srcType === "authoritative_media") {
    if (ev.claimedStage && PROJECT_STAGES.has(ev.claimedStage)) {
      return { stage: ev.claimedStage, isSelfClaimed: false, isIndependentStageEvidence: ev.claimedStage !== "unknown" };
    }
    if (/(?:正式投运|投入运营|正式运营|点亮|正式启用|机房运行|设备运行|上线运行|交付使用)/.test(text)) {
      return { stage: "operating_public", isSelfClaimed: false, isIndependentStageEvidence: true };
    }
    if (/(?:设备上架|组网调试|试运行|设备进场|联调|通电测试|调试阶段)/.test(text)) {
      return { stage: "commissioning", isSelfClaimed: false, isIndependentStageEvidence: true };
    }
    if (/(?:在建|开工|封顶|EPC|施工许可|机电安装|中标|招标)/.test(text)) {
      return { stage: "construction", isSelfClaimed: false, isIndependentStageEvidence: true };
    }
    if (/(?:备案|签约|招商|规划|拟建|立项)/.test(text)) {
      return { stage: "planned", isSelfClaimed: false, isIndependentStageEvidence: true };
    }
  }

  return { stage: "unknown", isSelfClaimed, isIndependentStageEvidence: false };
}

export function normalizeEvidenceRecord(input = {}, { projectId = "", today = beijingDateNow() } = {}) {
  const sourceType = EVIDENCE_SOURCE_TYPES.has(String(input.sourceType || "").trim())
    ? String(input.sourceType).trim()
    : "official_site";
  const purpose = EVIDENCE_PURPOSES.has(String(input.purpose || "").trim())
    ? String(input.purpose).trim()
    : "existence";
  const isSelfClaimed = input.isSelfClaimed !== undefined
    ? Boolean(input.isSelfClaimed)
    : SELF_CLAIMED_SOURCES.has(sourceType);
  const publishedAt = String(input.publishedAt || "").slice(0, 10);
  const fetchedAt = String(input.fetchedAt || today).slice(0, 10);
  const sourceUrl = String(input.sourceUrl || "").trim();
  const title = sanitizeNoForbidden(input.title || "");
  const excerpt = sanitizeNoForbidden(input.excerpt || "").slice(0, 600);
  const contentHash = String(input.contentHash || computeContentHash({ sourceUrl, title, excerpt, publishedAt })).trim();

  return {
    evidenceId: String(input.evidenceId || makeEntityId("pe")).trim(),
    projectId: String(input.projectId || projectId || "").trim(),
    sourceUrl,
    title,
    sourceType,
    publishedAt,
    fetchedAt,
    excerpt,
    purpose,
    claimedStage: PROJECT_STAGES.has(String(input.claimedStage || "").trim()) ? String(input.claimedStage).trim() : "",
    isSelfClaimed,
    contentHash,
    createdAt: String(input.createdAt || beijingIsoNow())
  };
}

export function computeProjectStageFromEvidences(evidences = []) {
  const list = Array.isArray(evidences) ? evidences : [];
  const independent = [];
  for (const ev of list) {
    const inferred = inferStageCeilingFromEvidence(ev);
    if (inferred.isIndependentStageEvidence && inferred.stage !== "unknown") {
      independent.push({
        evidenceId: ev.evidenceId,
        stage: inferred.stage,
        rank: STAGE_RANK[inferred.stage] || 0,
        date: ev.publishedAt || ev.fetchedAt || "",
        title: ev.title || ""
      });
    }
  }
  if (!independent.length) {
    const latestSelf = list
      .filter((e) => e.publishedAt || e.fetchedAt)
      .sort((a, b) => String(b.publishedAt || b.fetchedAt).localeCompare(String(a.publishedAt || a.fetchedAt)))[0];
    return {
      projectStage: "unknown",
      stageAsOf: latestSelf?.publishedAt || latestSelf?.fetchedAt || "",
      stageConflict: false,
      stageConflictReason: ""
    };
  }

  // 按证据日期升序检查：若较新日期的独立证据退回到更低阶段（或同日出现两档以上矛盾），不静默覆盖，标记 stage_conflict
  const sortedByDate = [...independent].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let maxSoFar = sortedByDate[0];
  let stageConflict = false;
  let stageConflictReason = "";

  for (let i = 1; i < sortedByDate.length; i += 1) {
    const cur = sortedByDate[i];
    if (cur.date && maxSoFar.date && cur.date > maxSoFar.date && cur.rank < maxSoFar.rank) {
      stageConflict = true;
      stageConflictReason = `新证据（${cur.date}，${STAGE_LABEL_MAP[cur.stage]}）与历史证据（${maxSoFar.date}，${STAGE_LABEL_MAP[maxSoFar.stage]}）存在阶段倒退冲突，待人工复核`;
    } else if (cur.date && maxSoFar.date && cur.date === maxSoFar.date && Math.abs(cur.rank - maxSoFar.rank) >= 2) {
      stageConflict = true;
      stageConflictReason = `同日证据（${cur.date}）同时出现「${STAGE_LABEL_MAP[maxSoFar.stage]}」与「${STAGE_LABEL_MAP[cur.stage]}」，待人工复核`;
    }
    if (cur.rank > maxSoFar.rank || (cur.rank === maxSoFar.rank && cur.date >= maxSoFar.date)) {
      maxSoFar = cur;
    }
  }

  return {
    projectStage: maxSoFar.stage,
    stageAsOf: maxSoFar.date,
    stageConflict,
    stageConflictReason
  };
}

// ==================== 3. 风险识别、防误杀提示与无效判定 ====================

export function evaluateRiskAndValidity(project = {}, entities = [], evidences = []) {
  const riskItems = [];
  const tips = [];

  if (project.mergedIntoId) {
    return { isInvalid: true, invalidReason: "已归并到主项目", riskLevel: "none", riskItems, tips };
  }
  if (project.manualInvalidReason) {
    return { isInvalid: true, invalidReason: project.manualInvalidReason, riskLevel: "none", riskItems, tips };
  }

  // 检查主体存续状态：全部主体注销/吊销且无有效承接主体时判无效
  if (entities.length > 0) {
    const activeEntities = entities.filter((e) => !INVALID_STATUS_RE.test(String(e.operatingStatus || "")));
    if (activeEntities.length === 0) {
      return { isInvalid: true, invalidReason: "关联主体均已注销/吊销且无新承接主体", riskLevel: "high", riskItems, tips };
    }
  }

  // 高风险必须来自真实证据（带来源与日期）
  for (const ev of evidences) {
    const text = `${ev.title || ""} ${ev.excerpt || ""}`;
    if (ev.purpose === "risk" || HIGH_RISK_RE.test(text)) {
      const matched = text.match(HIGH_RISK_RE);
      riskItems.push({
        label: matched ? matched[0] : "公开高风险事项",
        sourceUrl: ev.sourceUrl || "",
        publishedAt: ev.publishedAt || ev.fetchedAt || "",
        title: ev.title || ev.excerpt.slice(0, 48)
      });
    }
  }

  // 只提示不误杀：小微、参保 0 人、新设 SPV、低注册资本
  for (const ent of entities) {
    if (ent.insuredCount === 0 || (ent.insuredCount != null && Number(ent.insuredCount) < 5)) {
      tips.push(`主体「${ent.name}」参保人数较少（${ent.insuredCount}人），常见于项目SPV/新设运营公司，建议核验签约授权而非直接淘汰`);
    }
    if (ent.isMicroOrSpv || /项目公司|SPV/i.test(String(ent.role || ""))) {
      tips.push(`「${ent.name}」为项目公司/SPV或小微主体，核验时重点确认母公司授权与收款主体`);
    }
  }

  if (riskItems.length > 0) {
    return { isInvalid: false, invalidReason: "", riskLevel: "high", riskItems, tips };
  }
  if (tips.length > 0) {
    return { isInvalid: false, invalidReason: "", riskLevel: "notice", riskItems, tips };
  }
  return { isInvalid: false, invalidReason: "", riskLevel: "none", riskItems, tips };
}

// ==================== 4. 新鲜度（14天降权 / 7天复核）与五类队列分流 ====================

export function computeVerifyFreshness(project = {}, { today = beijingDateNow(), staleVerifyDays = 7, unverifiedDemoteDays = 14 } = {}) {
  let effectiveVerifyStatus = VERIFY_STATUSES.has(project.verifyStatus) ? project.verifyStatus : "uncontacted";
  const lastVerifiedAt = String(project.lastVerifiedAt || "").slice(0, 10);
  const validUntil = String(project.verifiedValidUntil || (lastVerifiedAt ? addDaysDate(lastVerifiedAt, staleVerifyDays) : "")).slice(0, 10);

  let isExpiredSpot = false;
  if (effectiveVerifyStatus === "verified_available") {
    if (!lastVerifiedAt || (validUntil && validUntil < today) || diffDays(lastVerifiedAt, today) > staleVerifyDays) {
      effectiveVerifyStatus = "stale";
      isExpiredSpot = true;
    }
  }

  // 未核天数仅看人工核验时间或建档时间，公开报道日期绝不能替代人工核验日期
  const refDate = lastVerifiedAt || String(project.createdAt || today).slice(0, 10);
  const unverifiedDays = Math.max(0, diffDays(refDate, today));
  const isOverdue14d = effectiveVerifyStatus !== "verified_available" && unverifiedDays > unverifiedDemoteDays;

  return {
    effectiveVerifyStatus,
    effectiveVerifyLabel: VERIFY_STATUS_LABEL_MAP[effectiveVerifyStatus] || "未联系",
    isExpiredSpot,
    validUntil,
    unverifiedDays,
    isOverdue14d
  };
}

export function hasExplicitDownstreamDemandEvidence(project = {}, evidences = []) {
  if (project.direction !== "downstream") return false;
  const hasDemandEv = evidences.some((ev) => {
    // 社媒未核自述线索先补项目证据，不得单独把新建主档抬进优先联系主队列
    if (ev.sourceType === "social_public") return false;
    if (ev.purpose === "demand") {
      // 普通 AI 公司介绍、招聘信息、产业新闻默认算潜在线索进储备，不算明确采购需求
      const text = `${ev.title || ""} ${ev.excerpt || ""}`;
      if (/(?:招聘|诚聘|岗位|公司简介|企业介绍|融资新闻|行业动态)/.test(text) && !/(?:采购|招标|询价|租赁|算力券|GPU服务器|模型训练|推理服务)/.test(text)) {
        return false;
      }
      return true;
    }
    if (ev.sourceType === "tender_epc") return true;
    const text = `${ev.title || ""} ${ev.excerpt || ""}`;
    return /(?:算力租赁|GPU服务器租赁|算力采购|智算采购|算力服务采购|公开招标|询价公告|竞争性磋商|算力券拟支持|算力合作需求)/.test(text);
  });
  return hasDemandEv;
}

export function computeProjectQueue(project = {}, {
  entities = [],
  contacts = [],
  evidences = [],
  today = beijingDateNow(),
  config = {}
} = {}) {
  const riskEval = evaluateRiskAndValidity(project, entities, evidences);
  const contactEval = evaluateContactAccess(contacts);
  const stageEval = computeProjectStageFromEvidences(evidences);
  const verifyEval = computeVerifyFreshness(project, {
    today,
    staleVerifyDays: config.staleVerifyDays || 7,
    unverifiedDemoteDays: config.unverifiedDemoteDays || 14
  });

  if (riskEval.isInvalid) {
    return { queue: "invalid", reason: riskEval.invalidReason, riskEval, contactEval, stageEval, verifyEval };
  }
  if (riskEval.riskLevel === "high") {
    return { queue: "risk", reason: "存在高风险公开记录，隔离至风险备查", riskEval, contactEval, stageEval, verifyEval };
  }

  // 允许人工带原因调整队列（但不得绕过高风险或强行把无联系方式塞入优先联系）
  if (project.manualQueueOverride && PROJECT_QUEUES.has(project.manualQueueOverride)) {
    const targetQ = project.manualQueueOverride;
    if (!(targetQ === "priority" && !contactEval.hasValidContact)) {
      return {
        queue: targetQ,
        reason: project.manualQueueReason ? `人工调整：${project.manualQueueReason}` : "人工调整队列",
        riskEval,
        contactEval,
        stageEval,
        verifyEval
      };
    }
  }

  if (!contactEval.hasValidContact) {
    return { queue: "needs_contact", reason: "电话/邮箱/微信/QQ均无有效非掩码公开联系方式", riskEval, contactEval, stageEval, verifyEval };
  }

  if (project.direction === "upstream") {
    const readyStage = stageEval.projectStage === "operating_public" || stageEval.projectStage === "commissioning";
    if (readyStage || verifyEval.effectiveVerifyStatus === "verified_available") {
      return {
        queue: "priority",
        reason: verifyEval.effectiveVerifyStatus === "verified_available"
          ? "人工已核当前可租且联系方式齐备"
          : `截至${stageEval.stageAsOf || "近期"}${STAGE_LABEL_MAP[stageEval.projectStage]}且可联系`,
        riskEval,
        contactEval,
        stageEval,
        verifyEval
      };
    }
    return {
      queue: "reserve",
      reason: `当前处于「${STAGE_LABEL_MAP[stageEval.projectStage]}」阶段，先入项目储备跟踪`,
      riskEval,
      contactEval,
      stageEval,
      verifyEval
    };
  }

  // 下游方向：明确采购/合作需求证据进优先联系，普通 AI 介绍/招聘/泛新闻进项目储备
  const explicitDemand = hasExplicitDownstreamDemandEvidence(project, evidences);
  if (explicitDemand || verifyEval.effectiveVerifyStatus === "verified_available") {
    return {
      queue: "priority",
      reason: verifyEval.effectiveVerifyStatus === "verified_available"
        ? "人工已核真实算力采购需求"
        : "存在明确算力采购/合作需求证据且可联系",
      riskEval,
      contactEval,
      stageEval,
      verifyEval
    };
  }
  return {
    queue: "reserve",
    reason: "潜在线索（待明确具体采购与预算），先入项目储备",
    riskEval,
    contactEval,
    stageEval,
    verifyEval
  };
}

// ==================== 5. 确定性排序（零黑盒分，新疆优先但不对其他省扣分） ====================

export function computeDemandMatchLevel(project = {}, activeDemands = []) {
  if (!Array.isArray(activeDemands) || !activeDemands.length) return 0;
  const pRegion = `${project.province || ""} ${project.city || ""} ${project.district || ""} ${project.park || ""}`;
  const pText = `${project.projectName || ""} ${project.modelHints || ""}`.toUpperCase();
  let best = 0;
  for (const d of activeDemands) {
    if (!d) continue;
    let level = 0;
    const dModel = String(d.modelText || d.model || "").toUpperCase();
    const modelHit = dModel && /(H200|H100|H800|H20|B200|A100|A800|910B|4090|5090|L40S?)/.test(dModel)
      && pText.includes((dModel.match(/(H200|H100|H800|H20|B200|A100|A800|910B|4090|5090|L40S?)/) || [""])[0]);
    const dCity = typeof d.region === "string" ? d.region : (d.region?.city || d.region?.province || "");
    const cleanCity = String(dCity || "").replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "").trim();
    const regionHit = cleanCity && !/^(?:不限|全国)$/.test(cleanCity) && pRegion.includes(cleanCity);
    if (modelHit && regionHit) level = 3;
    else if (modelHit) level = 2;
    else if (regionHit) level = 1;
    if (level > best) best = level;
  }
  return best;
}

export function isXinjiangProject(project = {}) {
  return XINJIANG_RE.test(`${project.province || ""} ${project.city || ""} ${project.district || ""} ${project.park || ""} ${project.projectName || ""}`);
}

export function compareProjectsDeterministic(a, b, { activeDemands = [] } = {}) {
  // 0. 超过 14 天未核自动降权（排在 14 天内新鲜项目之后）
  const aDemoted = a._computed?.verifyEval?.isOverdue14d ? 1 : 0;
  const bDemoted = b._computed?.verifyEval?.isOverdue14d ? 1 : 0;
  if (aDemoted !== bDemoted) return aDemoted - bDemoted;

  // 1. 与当前在谈需求的匹配程度（卡型/地域）
  const aMatch = computeDemandMatchLevel(a, activeDemands);
  const bMatch = computeDemandMatchLevel(b, activeDemands);
  if (aMatch !== bMatch) return bMatch - aMatch;

  // 2. 同等条件下新疆项目优先（其他省份均为 0，绝不扣分或隐藏）
  const aXj = isXinjiangProject(a) ? 1 : 0;
  const bXj = isXinjiangProject(b) ? 1 : 0;
  if (aXj !== bXj) return bXj - aXj;

  // 3. 有效人工确认可租/真实需求 > 公开投运 > 调试 > 建设 > 规划 > 未知
  const stagePriority = (item) => {
    if (item._computed?.verifyEval?.effectiveVerifyStatus === "verified_available") return 10;
    return STAGE_RANK[item._computed?.stageEval?.projectStage || item.projectStage || "unknown"] || 0;
  };
  const spDiff = stagePriority(b) - stagePriority(a);
  if (spDiff !== 0) return spDiff;

  // 4. 官方项目/商务直联 > 普通企业联系方式 > 微信/QQ > 总机转接
  const cDiff = (b._computed?.contactEval?.bestLevelRank || 0) - (a._computed?.contactEval?.bestLevelRank || 0);
  if (cDiff !== 0) return cDiff;

  // 5. 最近人工联系和核验时间
  const aHuman = String(a.lastVerifiedAt || a.lastContactedAt || "");
  const bHuman = String(b.lastVerifiedAt || b.lastContactedAt || "");
  if (aHuman !== bHuman) return bHuman.localeCompare(aHuman);

  // 6. 公开证据日期
  const aEvDate = String(a._computed?.stageEval?.stageAsOf || a.stageAsOf || a.updatedAt || "");
  const bEvDate = String(b._computed?.stageEval?.stageAsOf || b.stageAsOf || b.updatedAt || "");
  if (aEvDate !== bEvDate) return bEvDate.localeCompare(aEvDate);

  return String(a.id || "").localeCompare(String(b.id || ""));
}

// ==================== 6. 归并候选检测、确认归并与撤销 ====================

export function detectMergeCandidatesForProject(store, targetProjectId) {
  const target = store.projects.find((p) => p.id === targetProjectId);
  if (!target || target.mergedIntoId) return [];

  const targetEntities = store.entities.filter((e) => e.projectId === target.id);
  const targetContacts = store.contacts.filter((c) => c.projectId === target.id && isValidUnmaskedContact(c));
  const targetNameKey = normalizeNameKey(target.projectName);
  const targetEntityKeys = new Set(targetEntities.map((e) => normalizeNameKey(e.name)).filter((k) => k.length >= 3));
  const targetParents = new Set(targetEntities.map((e) => normalizeNameKey(e.parentCompany)).filter((k) => k.length >= 3));
  const targetCreditCodes = new Set(targetEntities.map((e) => String(e.creditCode || "").trim().toUpperCase()).filter((k) => k.length >= 15));
  const targetContactVals = new Set(targetContacts.map((c) => `${c.contactType}:${c.contactValue.toLowerCase().replace(/[\s-]/g, "")}`));
  const targetPark = normalizeNameKey(target.park);

  const created = [];
  for (const other of store.projects) {
    if (other.id === target.id || other.mergedIntoId || other.direction !== target.direction) continue;
    const pairKey = [target.id, other.id].sort().join("__");
    const alreadyExists = store.mergeCandidates.some((mc) => mc.pairKey === pairKey && mc.status !== "undone");
    if (alreadyExists) continue;

    const otherEntities = store.entities.filter((e) => e.projectId === other.id);
    const otherContacts = store.contacts.filter((c) => c.projectId === other.id && isValidUnmaskedContact(c));
    const reasons = [];

    // 1. 共用有效非掩码电话/邮箱/微信/QQ（可能来自代理/招商，必须人工确认，绝不自动删任一方）
    for (const oc of otherContacts) {
      const k = `${oc.contactType}:${oc.contactValue.toLowerCase().replace(/[\s-]/g, "")}`;
      if (targetContactVals.has(k)) {
        reasons.push(`共用公开${oc.contactType === "email" ? "邮箱" : oc.contactType === "phone" ? "电话" : oc.contactType}（${oc.contactValue}）`);
        break;
      }
    }

    // 2. 相同统一社会信用代码或母子公司/控股关系
    for (const oe of otherEntities) {
      const cc = String(oe.creditCode || "").trim().toUpperCase();
      if (cc.length >= 15 && targetCreditCodes.has(cc)) {
        reasons.push(`同一统一社会信用代码（${cc}）`);
        break;
      }
      const ek = normalizeNameKey(oe.name);
      const pk = normalizeNameKey(oe.parentCompany);
      if ((ek && (targetEntityKeys.has(ek) || targetParents.has(ek))) || (pk && (targetEntityKeys.has(pk) || targetParents.has(pk)))) {
        reasons.push(`母公司 / 项目公司 / 关联主体重合（${oe.name}）`);
        break;
      }
    }

    // 3. 同一园区且项目名称高度接近
    const otherPark = normalizeNameKey(other.park);
    const otherNameKey = normalizeNameKey(other.projectName);
    if (targetPark && otherPark && targetPark === otherPark) {
      if (targetNameKey && otherNameKey && (targetNameKey.includes(otherNameKey) || otherNameKey.includes(targetNameKey))) {
        reasons.push(`位于同一园区「${target.park}」且项目名称接近`);
      }
    } else if (target.city && other.city && target.city === other.city && targetNameKey.length >= 5 && otherNameKey.length >= 5) {
      if (targetNameKey === otherNameKey || targetNameKey.includes(otherNameKey) || otherNameKey.includes(targetNameKey)) {
        reasons.push(`同城「${target.city}」且项目名称高度接近`);
      }
    }

    if (reasons.length > 0) {
      const cand = {
        candidateId: makeEntityId("mc"),
        pairKey,
        primaryProjectId: other.createdAt <= target.createdAt ? other.id : target.id,
        secondaryProjectId: other.createdAt <= target.createdAt ? target.id : other.id,
        reasons,
        status: "pending", // pending | confirmed | dismissed | undone
        createdAt: beijingIsoNow(),
        resolvedAt: "",
        resolvedBy: "",
        resolveNote: ""
      };
      store.mergeCandidates.unshift(cand);
      created.push(cand);
    }
  }
  return created;
}

export function confirmProjectMerge(store, { primaryProjectId, secondaryProjectId, candidateId = "", operator = "admin", reason = "" } = {}) {
  const primary = store.projects.find((p) => p.id === primaryProjectId && !p.mergedIntoId);
  const secondary = store.projects.find((p) => p.id === secondaryProjectId && !p.mergedIntoId);
  if (!primary || !secondary || primary.id === secondary.id) {
    throw new Error("未找到有效的可归并项目对");
  }

  const movedEntityIds = [];
  const movedContactIds = [];
  const movedEvidenceIds = [];
  const movedLogIds = [];

  for (const e of store.entities) {
    if (e.projectId === secondary.id) {
      e.originalProjectId = e.originalProjectId || secondary.id;
      e.projectId = primary.id;
      movedEntityIds.push(e.entityId);
    }
  }
  for (const c of store.contacts) {
    if (c.projectId === secondary.id) {
      c.originalProjectId = c.originalProjectId || secondary.id;
      c.projectId = primary.id;
      movedContactIds.push(c.contactId);
    }
  }
  for (const ev of store.evidences) {
    if (ev.projectId === secondary.id) {
      ev.originalProjectId = ev.originalProjectId || secondary.id;
      ev.projectId = primary.id;
      movedEvidenceIds.push(ev.evidenceId);
    }
  }
  for (const vl of store.verificationLogs) {
    if (vl.projectId === secondary.id) {
      vl.originalProjectId = vl.originalProjectId || secondary.id;
      vl.projectId = primary.id;
      movedLogIds.push(vl.logId);
    }
  }

  const prevSecondarySnapshot = {
    queue: secondary.queue,
    manualQueueOverride: secondary.manualQueueOverride || "",
    manualQueueReason: secondary.manualQueueReason || "",
    canonicalProjectId: secondary.canonicalProjectId || secondary.id
  };

  secondary.mergedIntoId = primary.id;
  secondary.canonicalProjectId = primary.id;
  secondary.queue = "invalid";
  secondary.updatedAt = beijingIsoNow();
  primary.canonicalProjectId = primary.id;
  primary.updatedAt = beijingIsoNow();

  const mergeRecordId = makeEntityId("mr");
  const auditEntry = {
    auditId: mergeRecordId,
    action: "merge_confirm",
    operator,
    at: beijingIsoNow(),
    primaryProjectId: primary.id,
    secondaryProjectId: secondary.id,
    candidateId,
    reason: String(reason || "人工确认同一项目归并").trim(),
    snapshot: {
      movedEntityIds,
      movedContactIds,
      movedEvidenceIds,
      movedLogIds,
      prevSecondarySnapshot
    }
  };
  store.auditLogs.unshift(auditEntry);

  const pairKey = [primary.id, secondary.id].sort().join("__");
  for (const mc of store.mergeCandidates) {
    if ((candidateId && mc.candidateId === candidateId) || mc.pairKey === pairKey) {
      mc.status = "confirmed";
      mc.mergeAuditId = mergeRecordId;
      mc.resolvedAt = auditEntry.at;
      mc.resolvedBy = operator;
      mc.resolveNote = auditEntry.reason;
    }
  }

  return { ok: true, mergeAuditId: mergeRecordId, primaryProjectId: primary.id, secondaryProjectId: secondary.id };
}

export function undoProjectMerge(store, { mergeAuditId = "", secondaryProjectId = "", operator = "admin", reason = "" } = {}) {
  const entry = store.auditLogs.find((a) =>
    a.action === "merge_confirm" && !a.undoneAt && (
      (mergeAuditId && a.auditId === mergeAuditId)
      || (secondaryProjectId && a.secondaryProjectId === secondaryProjectId)
    )
  );
  if (!entry) throw new Error("找不到可撤销的归并记录");

  const secondary = store.projects.find((p) => p.id === entry.secondaryProjectId);
  if (!secondary) throw new Error("被归并的原始项目已不存在");

  const snap = entry.snapshot || {};
  const entSet = new Set(snap.movedEntityIds || []);
  const ctSet = new Set(snap.movedContactIds || []);
  const evSet = new Set(snap.movedEvidenceIds || []);
  const vlSet = new Set(snap.movedLogIds || []);

  for (const e of store.entities) {
    if (entSet.has(e.entityId)) e.projectId = secondary.id;
  }
  for (const c of store.contacts) {
    if (ctSet.has(c.contactId)) c.projectId = secondary.id;
  }
  for (const ev of store.evidences) {
    if (evSet.has(ev.evidenceId)) ev.projectId = secondary.id;
  }
  for (const vl of store.verificationLogs) {
    if (vlSet.has(vl.logId)) vl.projectId = secondary.id;
  }

  secondary.mergedIntoId = "";
  secondary.canonicalProjectId = secondary.id;
  secondary.queue = snap.prevSecondarySnapshot?.queue || "reserve";
  secondary.manualQueueOverride = snap.prevSecondarySnapshot?.manualQueueOverride || "";
  secondary.manualQueueReason = snap.prevSecondarySnapshot?.manualQueueReason || "";
  secondary.updatedAt = beijingIsoNow();

  entry.undoneAt = beijingIsoNow();
  for (const mc of store.mergeCandidates) {
    if (mc.mergeAuditId === entry.auditId) {
      mc.status = "undone";
      mc.resolvedAt = entry.undoneAt;
      mc.resolvedBy = operator;
      mc.resolveNote = reason || "人工撤销归并";
    }
  }
  store.auditLogs.unshift({
    auditId: makeEntityId("au"),
    action: "merge_undo",
    operator,
    at: entry.undoneAt,
    primaryProjectId: entry.primaryProjectId,
    secondaryProjectId: secondary.id,
    targetMergeAuditId: entry.auditId,
    reason: String(reason || "人工撤销归并").trim()
  });

  return { ok: true, restoredProjectId: secondary.id };
}

// ==================== 7. 转正式库服务端硬校验（豆包第 13 节） ====================

export function validateConvertToFormal(project = {}, {
  entities = [],
  contacts = [],
  evidences = [],
  verificationLogs = [],
  payload = {},
  today = beijingDateNow()
} = {}) {
  const errors = [];
  if (!project || !project.id) return { ok: false, errors: ["项目主档不存在"] };

  const riskEval = evaluateRiskAndValidity(project, entities, evidences);
  if (riskEval.isInvalid) errors.push(`无效项目禁止转正式库（${riskEval.invalidReason}）`);
  if (project.direction === "upstream" && riskEval.riskLevel === "high") {
    errors.push("高风险项目（失信/限高/股权冻结等）禁止直接转入正式现货库");
  }

  const verifyEval = computeVerifyFreshness(project, { today });
  const latestLog = [...verificationLogs].sort((a, b) => String(b.verifiedAt || b.contactedAt || "").localeCompare(String(a.verifiedAt || a.contactedAt || "")))[0] || null;
  const v = { ...(latestLog || {}), ...(payload || {}) };

  const verifiedAt = String(v.verifiedAt || project.lastVerifiedAt || "").slice(0, 10);
  if (!verifiedAt) {
    errors.push("缺少本次人工实际核验时间（不得用公网抓取或报道日期替代）");
  } else if (diffDays(verifiedAt, today) > 7) {
    errors.push("人工核验记录已超过 7 天，请先重新复核后再转正式库");
  }

  if (verifyEval.effectiveVerifyStatus !== "verified_available" && v.verifyConclusion !== "verified_available") {
    errors.push("核验结论尚未确认为「人工确认当前可租 / 真实需求」");
  }

  const contactEval = evaluateContactAccess(contacts);
  const contactReached = Boolean(v.contactReached || latestLog?.contactReached || project.lastContactedAt);
  if (!contactEval.hasValidContact || !contactReached) {
    errors.push("必须存在有效公开联系方式并由人工确认已实际触达");
  }

  if (project.direction === "upstream") {
    if (!String(v.deliverySchedule || v.availableTime || "").trim()) errors.push("缺少项目实际运营及可交付时间确认");
    if (!String(v.modelText || "").trim()) errors.push("缺少人工确认的可租卡型");
    if (!(Number(v.machineCount) > 0 || Number(v.totalCards) > 0)) errors.push("缺少人工确认的可租台数或卡数");
    if (!String(v.datacenterName || project.park || project.city || "").trim()) errors.push("缺少所在机房信息");
    if (!String(v.counterpartRole || "").trim()) errors.push("缺少对方角色确认（业主/运营方/集成商/代理）");
    if (!String(v.ownershipOrAuth || "").trim()) errors.push("缺少设备权属或合法授权情况确认");
    if (!String(v.contractEntity || "").trim()) errors.push("缺少合同及收款主体确认");
    if (!String(v.trialCondition || "").trim()) errors.push("缺少验机或试机条件确认");
  } else {
    if (!String(v.demandUsageType || "").trim()) errors.push("缺少下游用途性质确认（自用/集成/转售）");
    if (!String(v.modelText || "").trim()) errors.push("缺少下游具体卡型确认");
    if (!(Number(v.machineCount) > 0 || Number(v.totalCards) > 0)) errors.push("缺少下游需求数量确认");
    if (!String(v.rentMonths || v.leaseTerm || "").trim()) errors.push("缺少租期确认");
    if (!String(v.deliveryRegion || project.city || project.province || "").trim()) errors.push("缺少交付地域确认");
    if (!String(v.startTime || "").trim()) errors.push("缺少预计启用时间确认");
    if (!String(v.budgetStatus || "").trim()) errors.push("缺少预算状态及采购决策角色确认");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // 构建严格防伪装的标准转库载荷：价格未填就是“待报价/面议”，绝不自动写“全包价已核/默认专票/一手直签”
  const hasExplicitQuote = Number(v.quoteAmount) > 0;
  const priceMode = hasExplicitQuote ? String(v.priceMode || "待确认").trim() : "待确认";
  const quoteStatusLabel = hasExplicitQuote ? "已报待核全包口径" : "待报价 / 面议";
  const roleStr = String(v.counterpartRole || "").trim();
  const mappedSourceTier = roleStr === "业主" || roleStr === "运营方" || roleStr === "业主兼运营"
    ? "一手直签"
    : (roleStr === "集成商" || roleStr === "代理" ? "核心渠道" : "公开来源待核");

  const formalDraft = project.direction === "upstream"
    ? {
      kind: "resource",
      supplierName: String(v.contractEntity || entities[0]?.name || project.projectName).trim(),
      sourceTier: mappedSourceTier,
      ownership: mappedSourceTier === "一手直签" ? "一手直签" : (mappedSourceTier === "核心渠道" ? "渠道代维" : "待确认"),
      assetOwnership: String(v.ownershipOrAuth || "待确认").trim(),
      modelText: sanitizeNoForbidden(v.modelText),
      region: [project.province, project.city, project.district].filter(Boolean).join(" ") || String(v.datacenterName || ""),
      rentableMachines: Number(v.machineCount) || null,
      rentableCards: Number(v.totalCards) || null,
      stockConfirmMethod: "口头确认",
      confirmedAt: verifiedAt,
      validUntil: addDaysDate(verifiedAt, 7),
      quoteAmount: hasExplicitQuote ? Number(v.quoteAmount) : null,
      quoteUnit: String(v.quoteUnit || "元/台/月").trim(),
      priceMode,
      quoteStatusLabel,
      trialSupported: !/不支持|拒绝/.test(String(v.trialCondition || "")),
      trialCondition: sanitizeNoForbidden(v.trialCondition),
      deliverySchedule: sanitizeNoForbidden(v.deliverySchedule || v.availableTime),
      datacenterName: sanitizeNoForbidden(v.datacenterName || project.park || project.city),
      contacts: contactEval.sortedContacts.filter(isValidUnmaskedContact).slice(0, 3),
      sourceProjectId: project.id
    }
    : {
      kind: "demand",
      customerName: String(v.customerEntity || entities[0]?.name || project.projectName).trim(),
      source: "公开项目",
      demandUsageType: sanitizeNoForbidden(v.demandUsageType),
      modelText: sanitizeNoForbidden(v.modelText),
      machineCount: Number(v.machineCount) || null,
      totalCards: Number(v.totalCards) || null,
      rentMonths: Number(v.rentMonths) || null,
      region: sanitizeNoForbidden(v.deliveryRegion || [project.province, project.city].filter(Boolean).join(" ")),
      startTime: sanitizeNoForbidden(v.startTime),
      budget: Number(v.budget) > 0 ? Number(v.budget) : null,
      budgetStatus: sanitizeNoForbidden(v.budgetStatus),
      decisionRole: sanitizeNoForbidden(v.decisionRole || ""),
      contacts: contactEval.sortedContacts.filter(isValidUnmaskedContact).slice(0, 3),
      verifiedAt,
      sourceProjectId: project.id
    };

  return { ok: true, errors: [], formalDraft };
}

// ==================== 8. 内存二级索引与项目视图组装 ====================

export function buildPublicProjectIndexes(store) {
  const byQueue = new Map();
  const byDirection = new Map();
  const byProvince = new Map();
  const byCity = new Map();
  const byStage = new Map();
  const byRisk = new Map();
  const bySourceUrl = new Map();
  const byContentHash = new Map();
  const byCreditCode = new Map();
  const byCanonicalId = new Map();

  const pushMap = (map, key, val) => {
    if (!key) return;
    const arr = map.get(key);
    if (arr) arr.push(val);
    else map.set(key, [val]);
  };

  for (const p of store.projects) {
    pushMap(byQueue, p.queue, p.id);
    pushMap(byDirection, p.direction, p.id);
    pushMap(byProvince, p.province, p.id);
    pushMap(byCity, p.city, p.id);
    pushMap(byStage, p.projectStage, p.id);
    pushMap(byRisk, p.riskLevel, p.id);
    pushMap(byCanonicalId, p.canonicalProjectId || p.id, p.id);
  }
  for (const ev of store.evidences) {
    const nu = normalizeUrl(ev.sourceUrl);
    if (nu) pushMap(bySourceUrl, nu, ev.evidenceId);
    if (ev.contentHash) pushMap(byContentHash, ev.contentHash, ev.evidenceId);
  }
  for (const ent of store.entities) {
    const cc = String(ent.creditCode || "").trim().toUpperCase();
    if (cc) pushMap(byCreditCode, cc, ent.entityId);
  }

  return {
    byQueue,
    byDirection,
    byProvince,
    byCity,
    byStage,
    byRisk,
    bySourceUrl,
    byContentHash,
    byCreditCode,
    byCanonicalId
  };
}

export function hydrateProjectView(store, project, { today = beijingDateNow() } = {}) {
  const entities = store.entities.filter((e) => e.projectId === project.id);
  const contacts = store.contacts.filter((c) => c.projectId === project.id);
  const evidences = store.evidences
    .filter((ev) => ev.projectId === project.id)
    .sort((a, b) => String(b.publishedAt || b.fetchedAt || "").localeCompare(String(a.publishedAt || a.fetchedAt || "")));
  const verificationLogs = store.verificationLogs
    .filter((vl) => vl.projectId === project.id)
    .sort((a, b) => String(b.verifiedAt || b.contactedAt || b.createdAt || "").localeCompare(String(a.verifiedAt || a.contactedAt || a.createdAt || "")));
  const pendingMergeCandidates = store.mergeCandidates.filter(
    (mc) => mc.status === "pending" && (mc.primaryProjectId === project.id || mc.secondaryProjectId === project.id)
  );
  const confirmedMerges = store.auditLogs.filter(
    (a) => a.action === "merge_confirm" && !a.undoneAt && a.primaryProjectId === project.id
  );

  const computed = computeProjectQueue(project, {
    entities,
    contacts,
    evidences,
    today,
    config: store.config
  });

  // 同步回派生字段，确保列表/索引/API 一致
  const stage = computed.stageEval.projectStage;
  const stageAsOf = computed.stageEval.stageAsOf || project.stageAsOf || "";
  const stageDisplayText = stage === "unknown"
    ? "阶段待查"
    : `${stageAsOf ? `截至 ${stageAsOf} ` : ""}${STAGE_LABEL_MAP[stage]}`;

  return {
    ...project,
    projectStage: stage,
    stageAsOf,
    stageDisplayText,
    stageConflict: computed.stageEval.stageConflict,
    stageConflictReason: computed.stageEval.stageConflictReason,
    queue: computed.queue,
    queueReason: computed.reason,
    riskLevel: computed.riskEval.riskLevel,
    riskItems: computed.riskEval.riskItems,
    verifyTips: computed.riskEval.tips,
    verifyStatus: computed.verifyEval.effectiveVerifyStatus,
    verifyStatusLabel: computed.verifyEval.effectiveVerifyLabel,
    isExpiredSpot: computed.verifyEval.isExpiredSpot,
    unverifiedDays: computed.verifyEval.unverifiedDays,
    isOverdue14d: computed.verifyEval.isOverdue14d,
    contactSummary: {
      hasValidContact: computed.contactEval.hasValidContact,
      validCount: computed.contactEval.validCount,
      maskedCount: computed.contactEval.maskedCount,
      availableTypes: computed.contactEval.availableTypes,
      bestLevel: computed.contactEval.bestLevel,
      isDirectProject: computed.contactEval.isDirectProject
    },
    entities,
    contacts: computed.contactEval.sortedContacts,
    evidences,
    verificationLogs,
    pendingMergeCandidates,
    confirmedMerges,
    _computed: computed
  };
}

export function queryPublicProjects(store, filters = {}, { today = beijingDateNow(), activeDemands = [] } = {}) {
  const direction = String(filters.direction || "").trim();
  const province = String(filters.province || "").trim();
  const city = String(filters.city || "").trim();
  const stage = String(filters.stage || "").trim();
  const queue = String(filters.queue || "").trim();
  const contactType = String(filters.contactType || "").trim();
  const riskLevel = String(filters.riskLevel || "").trim();
  const verifyStatus = String(filters.verifyStatus || "").trim();
  const q = String(filters.q || "").trim().toLowerCase();
  const includeAllPriority = Boolean(filters.includeAllPriority);
  const dailyLimit = Number(store.config?.dailyPriorityLimit) || 10;

  const allHydrated = store.projects.map((p) => hydrateProjectView(store, p, { today }));
  // 更新主存储中的派生索引字段（仅内存同步）
  for (let i = 0; i < store.projects.length; i += 1) {
    store.projects[i].projectStage = allHydrated[i].projectStage;
    store.projects[i].stageAsOf = allHydrated[i].stageAsOf;
    store.projects[i].queue = allHydrated[i].queue;
    store.projects[i].riskLevel = allHydrated[i].riskLevel;
    store.projects[i].verifyStatus = allHydrated[i].verifyStatus;
  }

  // 先按 direction 算各队列全局计数（不统计已被归并的副卡，避免企业数冒充项目数）
  const dirScoped = direction ? allHydrated.filter((p) => p.direction === direction) : allHydrated;
  const canonicalActive = dirScoped.filter((p) => !p.mergedIntoId);
  const queueCounts = { priority: 0, reserve: 0, needs_contact: 0, risk: 0, invalid: 0 };
  for (const p of dirScoped) {
    if (queueCounts[p.queue] !== undefined) queueCounts[p.queue] += 1;
  }

  let list = dirScoped;
  if (province) list = list.filter((p) => String(p.province || "").includes(province));
  if (city) list = list.filter((p) => String(p.city || "").includes(city));
  if (stage) list = list.filter((p) => p.projectStage === stage);
  if (queue) list = list.filter((p) => p.queue === queue);
  if (contactType && CONTACT_TYPES.has(contactType)) {
    list = list.filter((p) => Boolean(p.contactSummary?.availableTypes?.[contactType]));
  }
  if (riskLevel) list = list.filter((p) => p.riskLevel === riskLevel);
  if (verifyStatus) list = list.filter((p) => p.verifyStatus === verifyStatus);
  if (q) {
    list = list.filter((p) => {
      const hay = [
        p.projectName,
        p.province,
        p.city,
        p.district,
        p.park,
        p.modelHints,
        ...p.entities.map((e) => `${e.name} ${e.creditCode || ""} ${e.parentCompany || ""}`),
        ...p.contacts.map((c) => `${c.contactValue} ${c.sourceContext || ""}`),
        ...p.evidences.map((ev) => `${ev.title} ${ev.excerpt}`)
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  list.sort((a, b) => compareProjectsDeterministic(a, b, { activeDemands }));

  const totalMatched = list.length;
  const shouldCap = queue === "priority" && !includeAllPriority && !q;
  const items = (shouldCap ? list.slice(0, dailyLimit) : list).map(({ _computed, ...pub }) => ({
    ...pub,
    demandMatchLevel: computeDemandMatchLevel(pub, activeDemands)
  }));
  const hiddenCount = Math.max(0, totalMatched - items.length);

  // 独立资源方数（按有效主体去重，避免把公司卡当项目数）
  const uniqueEntityKeys = new Set();
  for (const p of canonicalActive) {
    if (p.queue === "invalid") continue;
    for (const e of p.entities) {
      const k = String(e.creditCode || "").trim().toUpperCase() || normalizeNameKey(e.name);
      if (k) uniqueEntityKeys.add(k);
    }
  }

  return {
    items,
    totalMatched,
    hiddenCount,
    dailyPriorityLimit: dailyLimit,
    queueCounts,
    summaryStats: {
      canonicalProjectCount: canonicalActive.filter((p) => p.queue !== "invalid").length,
      independentPartyCount: uniqueEntityKeys.size,
      pendingMergeCount: store.mergeCandidates.filter((mc) => mc.status === "pending").length
    }
  };
}

// ==================== 9. 幂等写入主档 / 证据 / 联系方式 / 种子导入 ====================

export function upsertPublicProject(store, input = {}, { operator = "system", today = beijingDateNow() } = {}) {
  const direction = PROJECT_DIRECTIONS.has(String(input.direction || "").trim())
    ? String(input.direction).trim()
    : "upstream";
  const province = String(input.province || "").trim();
  const city = String(input.city || "").trim();
  const district = String(input.district || "").trim();
  const park = String(input.park || "").trim();
  const rawName = sanitizeNoForbidden(input.projectName || "");
  const fallbackEntityName = sanitizeNoForbidden(input.entities?.[0]?.name || input.entityName || "");
  const projectName = rawName || [city || province, fallbackEntityName, "算力项目"].filter(Boolean).join("");
  if (!projectName || projectName.length < 3) {
    throw new Error("请提供有效的项目名称或主体名称");
  }

  // 幂等查找：按 id、相同证据 URL/内容哈希、或同方向+同省市+同标准项目名去重
  const incomingEvidences = Array.isArray(input.evidences) ? input.evidences : [];
  const incomingUrls = new Set(incomingEvidences.map((e) => normalizeUrl(e.sourceUrl)).filter(Boolean));
  const incomingHashes = new Set(incomingEvidences.map((e) => computeContentHash(e)));
  const incomingNameKey = normalizeNameKey(projectName);

  let existing = input.id ? store.projects.find((p) => p.id === input.id) : null;
  if (!existing && (incomingUrls.size > 0 || incomingHashes.size > 0)) {
    const matchedEv = store.evidences.find((ev) =>
      (ev.sourceUrl && incomingUrls.has(normalizeUrl(ev.sourceUrl)))
      || (ev.contentHash && incomingHashes.has(ev.contentHash))
    );
    if (matchedEv) {
      const candidateProj = store.projects.find((p) => p.id === matchedEv.projectId && !p.mergedIntoId && p.direction === direction);
      if (candidateProj) existing = candidateProj;
    }
  }
  if (!existing && incomingNameKey.length >= 4) {
    existing = store.projects.find((p) =>
      !p.mergedIntoId
      && p.direction === direction
      && normalizeNameKey(p.projectName) === incomingNameKey
      && (!province || !p.province || p.province === province)
    ) || null;
  }

  const nowIso = beijingIsoNow();
  let isNew = false;
  let project = existing;

  if (!project) {
    isNew = true;
    project = {
      id: makeEntityId("proj"),
      projectName,
      direction,
      province,
      city,
      district,
      park,
      modelHints: sanitizeNoForbidden(input.modelHints || ""),
      projectStage: "unknown",
      stageAsOf: "",
      ownerEntityId: "",
      operatorEntityId: "",
      canonicalGroupId: String(input.canonicalGroupId || "").trim(),
      canonicalProjectId: "",
      mergedIntoId: "",
      resourceRole: String(input.resourceRole || "unknown").trim(),
      roleVerifyStatus: input.roleVerifyStatus === "human_verified" ? "human_verified" : "public_evidence",
      verifyStatus: "uncontacted",
      queue: "reserve",
      manualQueueOverride: "",
      manualQueueReason: "",
      manualInvalidReason: "",
      riskLevel: "none",
      lastContactedAt: "",
      lastVerifiedAt: "",
      verifiedValidUntil: "",
      nextAction: sanitizeNoForbidden(input.nextAction || (direction === "upstream" ? "核实项目当前投运状态与可租空机" : "确认采购用途、卡型预算与决策人")),
      nextActionAt: String(input.nextActionAt || "").slice(0, 10),
      convertedResourceId: "",
      convertedDemandId: "",
      createdAt: nowIso,
      updatedAt: nowIso
    };
    project.canonicalProjectId = project.id;
    store.projects.unshift(project);
  } else {
    if (province && !project.province) project.province = province;
    if (city && !project.city) project.city = city;
    if (district && !project.district) project.district = district;
    if (park && !project.park) project.park = park;
    if (input.modelHints && !project.modelHints) project.modelHints = sanitizeNoForbidden(input.modelHints);
    if (input.resourceRole && project.resourceRole === "unknown") project.resourceRole = String(input.resourceRole).trim();
    if (input.nextAction !== undefined) project.nextAction = sanitizeNoForbidden(input.nextAction);
    if (input.nextActionAt !== undefined) project.nextActionAt = String(input.nextActionAt || "").slice(0, 10);
    project.updatedAt = nowIso;
  }

  // 幂等添加主体（同信用代码或同项目下同名主体不重复生成）
  let addedEntities = 0;
  for (const rawEnt of (Array.isArray(input.entities) ? input.entities : [])) {
    if (!rawEnt || !String(rawEnt.name || "").trim()) continue;
    const cleanName = sanitizeNoForbidden(rawEnt.name);
    const creditCode = String(rawEnt.creditCode || "").trim().toUpperCase();
    const dup = store.entities.find((e) =>
      e.projectId === project.id && (
        (creditCode.length >= 15 && String(e.creditCode || "").toUpperCase() === creditCode)
        || normalizeNameKey(e.name) === normalizeNameKey(cleanName)
      )
    );
    if (dup) {
      if (creditCode && !dup.creditCode) dup.creditCode = creditCode;
      if (rawEnt.parentCompany && !dup.parentCompany) dup.parentCompany = sanitizeNoForbidden(rawEnt.parentCompany);
      if (rawEnt.operatingStatus && !dup.operatingStatus) dup.operatingStatus = String(rawEnt.operatingStatus).trim();
      continue;
    }
    const ent = {
      entityId: makeEntityId("ent"),
      projectId: project.id,
      name: cleanName,
      creditCode,
      role: String(rawEnt.role || "未知").trim(),
      parentCompany: sanitizeNoForbidden(rawEnt.parentCompany || ""),
      operatingStatus: String(rawEnt.operatingStatus || "存续").trim(),
      evidenceUrl: String(rawEnt.evidenceUrl || "").trim(),
      insuredCount: rawEnt.insuredCount !== undefined && rawEnt.insuredCount !== null && rawEnt.insuredCount !== "" ? Number(rawEnt.insuredCount) : null,
      isMicroOrSpv: Boolean(rawEnt.isMicroOrSpv),
      humanVerifiedRole: "",
      humanVerifiedAt: "",
      createdAt: nowIso
    };
    store.entities.push(ent);
    addedEntities += 1;
    if (!project.ownerEntityId && /业主/.test(ent.role)) project.ownerEntityId = ent.entityId;
    if (!project.operatorEntityId && /运营/.test(ent.role)) project.operatorEntityId = ent.entityId;
  }

  // 幂等添加联系方式（同项目下同类型同原文值不重复，绝不还原掩码）
  let addedContacts = 0;
  for (const rawCt of (Array.isArray(input.contacts) ? input.contacts : [])) {
    if (!rawCt || !String(rawCt.contactValue || "").trim()) continue;
    const ct = normalizeContactRecord(rawCt, { projectId: project.id, entityId: rawCt.entityId || "" });
    const normVal = ct.contactValue.toLowerCase().replace(/[\s-]/g, "");
    const dup = store.contacts.find((c) =>
      c.projectId === project.id
      && c.contactType === ct.contactType
      && c.contactValue.toLowerCase().replace(/[\s-]/g, "") === normVal
    );
    if (dup) continue;
    store.contacts.push(ct);
    addedContacts += 1;
  }

  // 幂等添加证据（同 URL 或同内容哈希不重复生成）
  let addedEvidences = 0;
  for (const rawEv of incomingEvidences) {
    if (!rawEv || (!String(rawEv.title || "").trim() && !String(rawEv.excerpt || "").trim() && !String(rawEv.sourceUrl || "").trim())) continue;
    const ev = normalizeEvidenceRecord(rawEv, { projectId: project.id, today });
    const normUrl = normalizeUrl(ev.sourceUrl);
    const dup = store.evidences.find((e) =>
      e.projectId === project.id && (
        (normUrl && normalizeUrl(e.sourceUrl) === normUrl && e.purpose === ev.purpose)
        || (ev.contentHash && e.contentHash === ev.contentHash)
      )
    );
    if (dup) continue;
    store.evidences.push(ev);
    addedEvidences += 1;
  }

  const newMergeCandidates = detectMergeCandidatesForProject(store, project.id);
  const view = hydrateProjectView(store, project, { today });
  project.projectStage = view.projectStage;
  project.stageAsOf = view.stageAsOf;
  project.queue = view.queue;
  project.riskLevel = view.riskLevel;
  project.verifyStatus = view.verifyStatus;

  if (isNew) {
    store.auditLogs.unshift({
      auditId: makeEntityId("au"),
      action: "project_create",
      operator,
      at: nowIso,
      projectId: project.id,
      projectName: project.projectName
    });
  }

  return {
    isNew,
    project: view,
    addedEntities,
    addedContacts,
    addedEvidences,
    newMergeCandidates
  };
}

export function appendVerificationLog(store, projectId, input = {}, { operator = "admin", today = beijingDateNow() } = {}) {
  const project = store.projects.find((p) => p.id === projectId && !p.mergedIntoId);
  if (!project) throw new Error("项目主档不存在或已被归并");

  const nowIso = beijingIsoNow();
  const contactedAt = String(input.contactedAt || today).slice(0, 10);
  const verifyConclusion = VERIFY_STATUSES.has(String(input.verifyConclusion || "").trim())
    ? String(input.verifyConclusion).trim()
    : "contacting";
  const isHumanVerified = verifyConclusion === "verified_available" || verifyConclusion === "verified_unavailable" || Boolean(input.isFullVerification);
  const verifiedAt = isHumanVerified ? String(input.verifiedAt || today).slice(0, 10) : "";

  const log = {
    logId: makeEntityId("vl"),
    projectId: project.id,
    contactedAt,
    verifiedAt,
    contactMethod: String(input.contactMethod || "电话").trim(),
    contactValueUsed: String(input.contactValueUsed || "").trim(),
    contactReached: Boolean(input.contactReached),
    contactResult: sanitizeNoForbidden(input.contactResult || ""),
    counterpartRole: sanitizeNoForbidden(input.counterpartRole || ""),
    // 上游结构化核验字段
    modelText: sanitizeNoForbidden(input.modelText || ""),
    machineCount: Number(input.machineCount) > 0 ? Number(input.machineCount) : null,
    totalCards: Number(input.totalCards) > 0 ? Number(input.totalCards) : null,
    datacenterName: sanitizeNoForbidden(input.datacenterName || ""),
    deliverySchedule: sanitizeNoForbidden(input.deliverySchedule || ""),
    ownershipOrAuth: sanitizeNoForbidden(input.ownershipOrAuth || ""),
    quoteAmount: Number(input.quoteAmount) > 0 ? Number(input.quoteAmount) : null,
    quoteUnit: String(input.quoteUnit || "元/台/月").trim(),
    priceMode: String(input.priceMode || "待确认").trim(),
    quoteStatus: sanitizeNoForbidden(input.quoteStatus || (Number(input.quoteAmount) > 0 ? "已报价·待核全包" : "待报价 / 面议")),
    trialCondition: sanitizeNoForbidden(input.trialCondition || ""),
    contractEntity: sanitizeNoForbidden(input.contractEntity || ""),
    // 下游结构化核验字段
    demandUsageType: sanitizeNoForbidden(input.demandUsageType || ""),
    rentMonths: Number(input.rentMonths) > 0 ? Number(input.rentMonths) : null,
    deliveryRegion: sanitizeNoForbidden(input.deliveryRegion || ""),
    startTime: sanitizeNoForbidden(input.startTime || ""),
    budget: Number(input.budget) > 0 ? Number(input.budget) : null,
    budgetStatus: sanitizeNoForbidden(input.budgetStatus || ""),
    decisionRole: sanitizeNoForbidden(input.decisionRole || ""),
    verifyConclusion,
    nextStep: sanitizeNoForbidden(input.nextStep || ""),
    note: sanitizeNoForbidden(input.note || ""),
    operator,
    createdAt: nowIso
  };
  store.verificationLogs.unshift(log);

  project.lastContactedAt = contactedAt;
  project.verifyStatus = verifyConclusion;
  if (isHumanVerified && verifiedAt) {
    project.lastVerifiedAt = verifiedAt;
    project.verifiedValidUntil = verifyConclusion === "verified_available"
      ? addDaysDate(verifiedAt, store.config?.staleVerifyDays || 7)
      : "";
    if (log.counterpartRole) {
      project.roleVerifyStatus = "human_verified";
    }
  }
  if (log.nextStep) project.nextAction = log.nextStep;
  if (input.nextActionAt) project.nextActionAt = String(input.nextActionAt).slice(0, 10);
  if (log.contactReached && log.contactValueUsed) {
    const ct = store.contacts.find((c) => c.projectId === project.id && c.contactValue === log.contactValueUsed);
    if (ct) ct.verifiedAt = contactedAt;
  }
  project.updatedAt = nowIso;

  store.auditLogs.unshift({
    auditId: makeEntityId("au"),
    action: isHumanVerified ? "human_verify" : "contact_log",
    operator,
    at: nowIso,
    projectId: project.id,
    verifyConclusion,
    logId: log.logId
  });

  const view = hydrateProjectView(store, project, { today });
  project.queue = view.queue;
  project.verifyStatus = view.verifyStatus;
  return { log, project: view };
}

export function adjustProjectQueueManually(store, projectId, { queue, reason = "", operator = "admin", today = beijingDateNow() } = {}) {
  const project = store.projects.find((p) => p.id === projectId);
  if (!project) throw new Error("项目主档不存在");
  if (!PROJECT_QUEUES.has(String(queue || "").trim())) throw new Error("不支持的目标队列");
  const cleanReason = String(reason || "").trim();
  if (!cleanReason) throw new Error("人工调整队列必须填写原因并保留审计记录");

  const prevQueue = project.queue;
  project.manualQueueOverride = queue;
  project.manualQueueReason = cleanReason;
  if (queue === "invalid") {
    project.manualInvalidReason = cleanReason;
  } else {
    project.manualInvalidReason = "";
  }
  project.updatedAt = beijingIsoNow();

  store.auditLogs.unshift({
    auditId: makeEntityId("au"),
    action: "queue_override",
    operator,
    at: project.updatedAt,
    projectId: project.id,
    fromQueue: prevQueue,
    toQueue: queue,
    reason: cleanReason
  });

  const view = hydrateProjectView(store, project, { today });
  project.queue = view.queue;
  return view;
}

export function importSeedProjects(store, rows = [], { operator = "admin", today = beijingDateNow() } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const beforeProjects = store.projects.filter((p) => !p.mergedIntoId).length;
  let createdProjects = 0;
  let mergedOrUpdatedProjects = 0;
  let failedRows = [];

  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i];
    if (!raw || typeof raw !== "object") {
      failedRows.push({ index: i, reason: "空行或格式非法" });
      continue;
    }
    try {
      // 强制种子铁律：所有种子默认 last_verified_at = ""，不得批量写成已核现货
      const safeRow = {
        ...raw,
        verifyStatus: "uncontacted",
        lastVerifiedAt: "",
        verifiedValidUntil: "",
        roleVerifyStatus: "public_evidence"
      };
      const res = upsertPublicProject(store, safeRow, { operator, today });
      if (res.isNew) createdProjects += 1;
      else mergedOrUpdatedProjects += 1;
    } catch (err) {
      failedRows.push({ index: i, reason: err?.message || "导入失败" });
    }
  }

  const hydratedAll = store.projects
    .filter((p) => !p.mergedIntoId)
    .map((p) => hydrateProjectView(store, p, { today }));

  const stageBreakdown = { planned: 0, construction: 0, commissioning: 0, operating_public: 0, unknown: 0 };
  const queueBreakdown = { priority: 0, reserve: 0, needs_contact: 0, risk: 0, invalid: 0 };
  let withContactCount = 0;
  let riskCount = 0;
  for (const p of hydratedAll) {
    if (stageBreakdown[p.projectStage] !== undefined) stageBreakdown[p.projectStage] += 1;
    if (queueBreakdown[p.queue] !== undefined) queueBreakdown[p.queue] += 1;
    if (p.contactSummary.hasValidContact) withContactCount += 1;
    if (p.riskLevel === "high") riskCount += 1;
  }

  const activeCount = hydratedAll.length;
  return {
    beforeProjects,
    afterProjects: activeCount,
    createdProjects,
    mergedOrUpdatedProjects,
    totalEntities: store.entities.length,
    contactCoverageRate: activeCount > 0 ? Math.round((withContactCount / activeCount) * 1000) / 10 : 0,
    withContactCount,
    stageBreakdown,
    queueBreakdown,
    pendingMergeCandidates: store.mergeCandidates.filter((mc) => mc.status === "pending").length,
    riskCount,
    failedRows
  };
}
