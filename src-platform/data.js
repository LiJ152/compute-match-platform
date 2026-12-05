import { reactive, ref, watch } from "vue";
import { DEFAULT_TAX_CONFIG, calculateProfit, calculateQuoteGross, calculateQuoteNetAndTax, reverseCalculateDeal } from "./calculations.js";
import { REGION_CATALOG, REGION_TREE, REGION_STATS, XINJIANG_BINGTUAN_CITIES, normalizeRegionName, normalizeRegionRecord, formatRegionDisplay, searchRegions } from "./regions.js";
import {
  STAGES,
  CATALOG_VERSION,
  DEFAULT_MODEL_CATALOG,
  SERVER_BRANDS,
  CUSTOMER_BRANDS,
  MODEL_UPGRADE_RENAMES,
  SERVICE_TYPES,
  DEMAND_SOURCES,
  INTERMEDIARY_FEE_STATUSES,
  QUOTE_UNITS,
  FEE_UNITS,
  PAYMENT_METHODS,
  DELIVERY_MODES,
  CLUSTER_NETWORK_TYPES,
  DEMAND_NETWORK_NEEDS,
  DEMAND_PAYMENT_PREFS,
  DEFAULT_QUICK_PHRASES,
  catalogHas,
  upgradeRecordModel,
  renameSubstitutes,
  upgradeCatalog
} from "./store/catalog.js";
import { evaluateMatch, computeSpreadHint, computeResourceSpreadMetric } from "./store/match.js";
import {
  formatLocalDate,
  dateToday,
  formatFieldValue,
  getResourceMissingFields,
  getDemandMissingFields,
  buildResourceFollowUpText,
  buildDemandFollowUpText,
  buildCustomerQuoteText,
  buildGroupSourcingText,
  buildMultiNodeCompareText,
  buildInternalSettlementText,
  buildIntermediarySettlementText,
  buildDealFollowUpText,
  computeQuickFollowUpDate,
  convertComputeUnitPrices
} from "./store/templates.js";
import { createBuiltinDemoState as buildBuiltinDemoState } from "./store/seed.js";
import {
  DEFAULT_SPEC_BENCHMARKS,
  RIG_SCENARIO_PRESETS,
  getMergedBenchmarks,
  evaluateLlmCapability,
  estimateRigPrice,
  buildRigShareText,
  buildRigCompareText
} from "./store/spec-kb.js";
import {
  RADAR_ENGINES,
  RADAR_TIME_RANGES,
  LIVE_DISCOVERY_SCENES,
  LIVE_DISCOVERY_SCENES_V2,
  FISHPOND_FEEDBACK_REASONS,
  OUTREACH_ANGLES,
  TENDER_CALL_ANGLES,
  B2B_CALL_ANGLES,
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
  buildPeerMatchmakingText,
  fishpondLeadChannel,
  buildFishpondWeeklyStats,
  getDueFishpondFollowups,
  addDaysIso,
  checkXhsRepeat,
  UPSTREAM_OUTREACH_ANGLES,
  UPSTREAM_PLATFORM_GROUPS,
  buildUpstreamPlatformLinks,
  extractUpstreamQuoteInfo,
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
  UPSTREAM_ALLIN_BENCHMARKS,
  BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  UPSTREAM_VERIFY_TRIO,
  runUpstreamSpecAudit,
  checkCorpScaleMismatch,
  normalizeQuoteToMonthlyMachine,
  calculateUpstreamAllInMonthly,
  evaluateResourceAllInMonthly,
  normalizeUpstreamEntityKey,
  isUpstreamCarrierLead
} from "./store/growth.js";

export {
  REGION_CATALOG, REGION_TREE, REGION_STATS, XINJIANG_BINGTUAN_CITIES,
  normalizeRegionName, normalizeRegionRecord, formatRegionDisplay, searchRegions, reverseCalculateDeal,
  STAGES, CATALOG_VERSION, DEFAULT_MODEL_CATALOG, SERVER_BRANDS, CUSTOMER_BRANDS,
  SERVICE_TYPES, DEMAND_SOURCES, INTERMEDIARY_FEE_STATUSES, QUOTE_UNITS, FEE_UNITS,
  PAYMENT_METHODS, DELIVERY_MODES, CLUSTER_NETWORK_TYPES, DEMAND_NETWORK_NEEDS,
  DEMAND_PAYMENT_PREFS, DEFAULT_QUICK_PHRASES,
  evaluateMatch, computeSpreadHint, computeResourceSpreadMetric,
  formatLocalDate, dateToday, formatFieldValue,
  getResourceMissingFields, getDemandMissingFields,
  buildResourceFollowUpText, buildDemandFollowUpText, buildCustomerQuoteText,
  buildGroupSourcingText, buildMultiNodeCompareText,
  buildInternalSettlementText, buildIntermediarySettlementText, buildDealFollowUpText,
  computeQuickFollowUpDate, convertComputeUnitPrices,
  DEFAULT_SPEC_BENCHMARKS, RIG_SCENARIO_PRESETS, getMergedBenchmarks,
  evaluateLlmCapability, estimateRigPrice, buildRigShareText, buildRigCompareText,
  RADAR_ENGINES, RADAR_TIME_RANGES, LIVE_DISCOVERY_SCENES, LIVE_DISCOVERY_SCENES_V2, FISHPOND_FEEDBACK_REASONS, OUTREACH_ANGLES, TENDER_CALL_ANGLES, B2B_CALL_ANGLES,
  UPSTREAM_OUTREACH_ANGLES, UPSTREAM_PLATFORM_GROUPS,
  scanCopyCompliance, sanitizePublicCopy,
  splitCopyHighlightSegments, buildFishpondRadarLinks, buildCommunityDirectLinks,
  extractCanonicalModelFamily, hasAnyContact, contactTier, extractSafeQq, buildFishpondLeadIdentity, isSameFishpondBuyer, parseFishpondInput,
  formatRangeLivePrice, resolveLeadPlaybookMode, buildEnterpriseLookupLinks, describeLeadIdentityBadge,
  isInvalidBrokerageTarget, isStaleOrMediaDirtyLead, scoreFishpondLeadPriority,
  matchFishpondLeadToInventory, buildAntiBypassSourcingText, analyzeWechatGroupForFishpond,
  cleanLeadDisplayExcerpt, healFishpondLeadRecord,
  buildFishpondOutreachTexts, getXhsRecommendedSources,
  buildXhsCopyPack, resolveChineseRelativeDate, matchActiveDealFromPrivateChat,
  evaluateBatchResourcePriceTruth, buildPeerMatchmakingText,
  fishpondLeadChannel, buildFishpondWeeklyStats, getDueFishpondFollowups, addDaysIso, checkXhsRepeat,
  buildUpstreamPlatformLinks, extractUpstreamQuoteInfo, classifyUpstreamCandidate,
  parseUpstreamSocialInput, computeLeadStaleDays, scoreUpstreamLeadPriority, buildUpstreamOutreachTexts,
  detectUpstreamSpecConflicts, evaluateUpstreamRiskSignals, buildUpstreamEnterpriseLinks,
  computeUpstreamDemandGaps, computeInternalUpstreamPriceBand, matchUpstreamLeadToActiveDemands, buildFishpondCuratedReason, selectTodayCuratedLeads,
  UPSTREAM_KB_META, UPSTREAM_ALLIN_BENCHMARKS, BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  UPSTREAM_VERIFY_TRIO, runUpstreamSpecAudit, checkCorpScaleMismatch,
  normalizeQuoteToMonthlyMachine, calculateUpstreamAllInMonthly, evaluateResourceAllInMonthly, normalizeUpstreamEntityKey, isUpstreamCarrierLead
};

const STORAGE_KEY = "算力整合平台-v2.2";
const LEGACY_KEY = "cuohe-test-v1";
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

const clone = (value) => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();
const dateOffset = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
};
const idPart = () => globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10));

export function makeId(prefix = "item") {
  return prefix + "_" + idPart();
}

function emptyState() {
  return {
    demands: [],
    resources: [],
    deals: [],
    intermediaries: [],
    matches: [],
    followups: [],
    evidence: [],
    attachments: [],
    fieldHistory: [],
    contacts: [],
    quoteDispatchLogs: [],
    fishpondPosts: [],
    fishpondLeads: [],
    fishpondXhsLogs: [],
    settings: {
      demoBanner: true,
      migratedFrom: null,
      saveStatus: "saved",
      modelCatalog: clone(DEFAULT_MODEL_CATALOG),
      catalogVersion: CATALOG_VERSION,
      defaultRegion: "",
      hideDemo: false,
      netIncomeTarget: 1000000,
      lowBudgetThreshold: 100000,
      lowBudgetBasis: "monthly",
      fontSize: 15,
      quickPhrases: clone(DEFAULT_QUICK_PHRASES),
      specBenchmarks: {},
      enablePublicProjectsChannel: true
    },
    taxConfig: clone(DEFAULT_TAX_CONFIG),
    role: "boss"
  };
}

function readLegacy() {
  try {
    const raw = globalThis.localStorage?.getItem(LEGACY_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function modelFrom(value) {
  const match = String(value || "").match(/\b(H\d{2,3}|A\d{2,3}|RTX\s?\d{4}[A-Z]?)\b/i);
  if (!match) return "";
  const bare = match[1].replace(/\s/g, "").toUpperCase();
  const legacyMap = { H200: "H200 SXM 141G", H100: "H100 SXM 80G", H800: "H800 SXM 80G", H20: "H20 96G", A100: "A100 80G SXM", A800: "A800 80G", RTX4090: "RTX 4090 24G", RTX3090: "RTX 3090 24G" };
  return legacyMap[bare] || bare;
}

function migrateLegacy(legacy) {
  const result = emptyState();
  if (!legacy || typeof legacy !== "object") return result;
  result.settings.migratedFrom = LEGACY_KEY;
  result.role = legacy.role === "me" ? "me" : "boss";

  const stageMap = [0, 1, 2, 3, 5, 6, 7];
  (legacy.up || []).forEach((item) => {
    const model = modelFrom(String(item.stock || "") + " " + String(item.price || ""));
    result.resources.push({
      id: item.id || makeId("resource"),
      supplierName: item.name || "",
      serviceType: /卡时/.test(item.price || "") ? "卡时服务" : "裸金属整机",
      category: /国产/.test(item.stock || "") ? "NPU" : "GPU",
      brand: model.startsWith("H") ? "NVIDIA" : "",
      productLine: model.startsWith("H") ? "Hopper" : "",
      model: model,
      customModel: "",
      contacts: item.who ? [{ name: item.who, phone: "" }] : [],
      region: item.place || "",
      machineSpec: {},
      rentableMachines: null,
      stock: { qty: null, confirmedAt: item.checked || "", validUntil: "", evidenceId: "", note: "旧测试版演示数据，待书面核验", status: "待确认" },
      stockStatus: "待确认",
      quotes: [],
      evidenceIds: [],
      verifiedStatus: "待核验",
      changeLog: [],
      missingFields: ["整机配置", "书面库存凭据", "报价有效期"],
      isDemo: true,
      createdAt: now(),
      updatedAt: now()
    });
  });

  (legacy.down || []).forEach((item) => {
    const model = modelFrom(item.need);
    result.demands.push({
      id: item.id || makeId("demand"),
      customerName: item.name || "",
      region: "",
      source: "手动",
      intermediaryId: "",
      owner: result.role === "boss" ? "老板视角" : "当前用户",
      contacts: item.who ? [{ name: item.who, phone: "" }] : [],
      serviceType: /卡时|卡月/.test(item.need || "") ? "卡时服务" : "服务器租赁",
      purpose: "",
      category: model.startsWith("910") ? "NPU" : "GPU",
      brand: model.startsWith("H") ? "NVIDIA" : "",
      productLine: model.startsWith("H") ? "Hopper" : "",
      model: model,
      modelSubstitutable: [],
      totalCards: null,
      machineCount: null,
      cardsPerMachine: null,
      rentMonths: Number(String(item.need || "").match(/(\d+)\s*个月/)?.[1]) || null,
      startDate: "",
      budget: null,
      budgetPeriod: "月",
      budgetTaxIncluded: null,
      bidDeadline: "",
      invoiceRequirement: "不限",
      regionAcceptance: { mode: "未询问", rules: [] },
      checklist: {},
      status: "待核验",
      invalidReason: "",
      logs: [],
      fieldChanges: [],
      missingFields: ["数量单位", "预算口径", "地域要求", "发票要求"],
      isDemo: true,
      createdAt: now(),
      updatedAt: now()
    });
  });

  (legacy.deals || []).forEach((item) => {
    const stage = stageMap[Number(item.stage)] ?? 0;
    const deal = {
      id: item.id || makeId("deal"),
      title: "演示撮合单 " + String(item.id || ""),
      demandId: item.down || "",
      candidateResourceIds: Array.isArray(item.up) ? item.up.slice() : [],
      primaryResourceId: Array.isArray(item.up) ? (item.up[0] || "") : "",
      owner: result.role === "boss" ? "老板视角" : "当前用户",
      stage: Math.min(8, stage),
      nextStep: item.next || "",
      nextStepDue: item.due || "",
      nextFollowUpAt: item.due || "",
      closedReason: "",
      closedAt: "",
      quotes: [],
      intentEvents: [],
      contract: {},
      delivery: {},
      fee: {},
      intermediaryFees: [],
      profit: null,
      logs: [],
      fieldChanges: [],
      isDemo: true,
      createdAt: now(),
      updatedAt: now()
    };
    if (Number.isFinite(Number(item.buy)) && item.buy !== null) {
      deal.quotes.push({
        id: makeId("quote"), side: "upstream", amount: Number(item.buy), amountCents: undefined,
        unit: item.unit || "", priceMode: "含税", taxRate: result.taxConfig.defaults.serverRental,
        taxRateSnapshot: result.taxConfig.defaults.serverRental, taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
        invoiceType: "待补", validUntil: "", evidenceId: "", version: 1, status: "草稿", isDemo: true
      });
    }
    if (Number.isFinite(Number(item.sell)) && item.sell !== null) {
      deal.quotes.push({
        id: makeId("quote"), side: "customer", amount: Number(item.sell), amountCents: undefined,
        unit: item.unit || "", priceMode: "含税", taxRate: result.taxConfig.defaults.serverRental,
        taxRateSnapshot: result.taxConfig.defaults.serverRental, taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
        invoiceType: "待补", validUntil: "", evidenceId: "", version: 1, status: "草稿", isDemo: true
      });
    }
    result.deals.push(deal);
  });
  return result;
}

function normalizeLoaded(value) {
  const base = emptyState();
  const result = { ...base, ...value };
  ["demands", "resources", "deals", "intermediaries", "matches", "followups", "evidence", "attachments", "fieldHistory", "contacts", "quoteDispatchLogs", "fishpondPosts", "fishpondLeads", "fishpondXhsLogs"].forEach((key) => {
    result[key] = Array.isArray(value[key]) ? value[key] : [];
  });
  const savedCatalogVersion = Number(value.settings?.catalogVersion) || 1;
  let modelCatalog = clone(value.settings?.modelCatalog || DEFAULT_MODEL_CATALOG);
  // 版本号可能被热更新提前写入而内容未升级：以「缺失默认品牌」为准兜底，保证升级幂等
  const needsUpgrade = savedCatalogVersion < CATALOG_VERSION
    || !modelCatalog?.GPU?.AMD
    || !modelCatalog?.NPU?.平头哥;
  if (needsUpgrade) {
    modelCatalog = upgradeCatalog(modelCatalog);
    result.resources.forEach((record) => {
      upgradeRecordModel(record, modelCatalog);
      record.replacementModels = renameSubstitutes(record.replacementModels, record.brand);
    });
    result.demands.forEach((record) => {
      upgradeRecordModel(record, modelCatalog);
      record.modelSubstitutable = renameSubstitutes(record.modelSubstitutable, record.brand);
    });
  }
  result.settings = {
    ...base.settings,
    ...(value.settings || {}),
    modelCatalog,
    catalogVersion: CATALOG_VERSION,
    quickPhrases: Array.isArray(value.settings?.quickPhrases) && value.settings.quickPhrases.length
      ? clone(value.settings.quickPhrases)
      : clone(DEFAULT_QUICK_PHRASES),
    specBenchmarks: value.settings?.specBenchmarks && typeof value.settings.specBenchmarks === "object" && !Array.isArray(value.settings.specBenchmarks)
      ? clone(value.settings.specBenchmarks)
      : {}
  };
  result.taxConfig = {
    ...clone(DEFAULT_TAX_CONFIG),
    ...(value.taxConfig || {}),
    defaults: { ...clone(DEFAULT_TAX_CONFIG.defaults), ...(value.taxConfig?.defaults || {}) }
  };
  result.demands.forEach((d) => {
    if (d && d.region) d.region = normalizeRegionRecord(d.region);
  });
  result.resources.forEach((r) => {
    if (r && r.region) r.region = normalizeRegionRecord(r.region);
  });
  result.fishpondLeads = result.fishpondLeads
    .filter((l) => l && (l.status === "converted" || l.status === "contacted" || !isStaleOrMediaDirtyLead(l)))
    .map((l) => healFishpondLeadRecord(l));
  if (result.fieldHistory.length > 500) result.fieldHistory = result.fieldHistory.slice(0, 500);
  result.role = value.role === "me" ? "me" : "boss";
  return result;
}

function createBuiltinDemoState() {
  return buildBuiltinDemoState({
    emptyState,
    dateToday,
    dateOffset,
    now,
    stockStatus,
    stockConfirmationStatus,
    quoteStatus,
    resourceVerifyStatus
  });
}

function initialState() {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") return normalizeLoaded(parsed);
    }
  } catch {
    // Keep the existing snapshot untouched if it cannot be parsed.
  }
  const legacy = readLegacy();
  return legacy ? migrateLegacy(legacy) : createBuiltinDemoState();
}

export const state = reactive(initialState());

export const cloudSyncStatus = ref("idle");
let cloudSyncEnabled = false;
let skipNextCloudPush = false;
let cloudSyncTimer = null;
let localPersistTimer = null;
let cloudRev = null;
let lastSavedFingerprint = "";
let lastSyncedFingerprint = "";
let cloudSyncInFlight = null;
let pendingCloudSync = false;
let lastBeaconFingerprint = "";
let beaconSentSinceLastRevCheck = false;
const KEEPALIVE_SAFE_BYTES = 60_000;

function businessFingerprint() {
  return JSON.stringify(state, function (key, value) {
    if (key === "saveStatus" && this && typeof this === "object" && "hideDemo" in this) {
      return "saved";
    }
    return value;
  });
}

function writeLocalStorageNow(serialized = null) {
  clearTimeout(localPersistTimer);
  try {
    const raw = serialized ?? JSON.stringify(state);
    globalThis.localStorage?.setItem(STORAGE_KEY, raw);
    if (state.settings.saveStatus === "failed") state.settings.saveStatus = "saved";
    return true;
  } catch {
    state.settings.saveStatus = "failed";
    return false;
  }
}

export async function flushCloudSync() {
  if (!cloudSyncEnabled || typeof fetch !== "function") return false;
  if (cloudSyncInFlight) {
    pendingCloudSync = true;
    return cloudSyncInFlight;
  }
  const run = (async () => {
    let lastOk = true;
    do {
      pendingCloudSync = false;
      if (!cloudSyncEnabled) return false;
      const fp = businessFingerprint();
      if (lastSyncedFingerprint && fp === lastSyncedFingerprint && cloudSyncStatus.value !== "error" && cloudSyncStatus.value !== "conflict") {
        cloudSyncStatus.value = "synced";
        lastOk = true;
        continue;
      }
      cloudSyncStatus.value = "syncing";
      try {
        const res = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state, baseRev: cloudRev })
        });
        if (res.status === 401) {
          cloudSyncEnabled = false;
          cloudSyncStatus.value = "authExpired";
          pendingCloudSync = false;
          return false;
        }
        if (res.status === 409) {
          cloudSyncStatus.value = "conflict";
          pendingCloudSync = false;
          return false;
        }
        if (!res.ok) throw new Error("云端同步失败");
        const data = await res.json().catch(() => null);
        if (data && data.rev != null) cloudRev = data.rev;
        lastSyncedFingerprint = fp;
        lastBeaconFingerprint = "";
        beaconSentSinceLastRevCheck = false;
        cloudSyncStatus.value = "synced";
        lastOk = true;
      } catch {
        cloudSyncStatus.value = "error";
        pendingCloudSync = false;
        return false;
      }
    } while (pendingCloudSync && cloudSyncEnabled);
    return lastOk;
  })();
  cloudSyncInFlight = run;
  try {
    return await run;
  } finally {
    if (cloudSyncInFlight === run) cloudSyncInFlight = null;
  }
}

// 冲突时加载云端最新版本（丢弃本机未同步修改，由用户确认后调用）
export async function loadCloudLatest() {
  try {
    const res = await fetch("/api/state");
    if (!res.ok) return false;
    const data = await res.json();
    if (data.exists && data.state) {
      hydrateFromCloud(data.state, data.rev);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// 冲突时以本机版本强制覆盖云端（由用户确认后调用）
export async function forceCloudPush() {
  if (typeof fetch !== "function") return false;
  const fp = businessFingerprint();
  cloudSyncStatus.value = "syncing";
  try {
    const res = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state })
    });
    if (!res.ok) throw new Error("强制同步失败");
    const data = await res.json().catch(() => null);
    if (data && data.rev != null) cloudRev = data.rev;
    lastSyncedFingerprint = fp;
    lastBeaconFingerprint = "";
    beaconSentSinceLastRevCheck = false;
    cloudSyncStatus.value = "synced";
    return true;
  } catch {
    cloudSyncStatus.value = "error";
    return false;
  }
}

export function hasUnsyncedLocalChanges() {
  if (!cloudSyncEnabled && cloudSyncStatus.value !== "conflict" && cloudSyncStatus.value !== "error") return false;
  const fp = businessFingerprint();
  return Boolean(lastSyncedFingerprint && fp !== lastSyncedFingerprint);
}

export function setCloudSyncEnabled(enabled) {
  cloudSyncEnabled = Boolean(enabled);
  if (cloudSyncEnabled) {
    skipNextCloudPush = false;
  } else {
    clearTimeout(cloudSyncTimer);
    pendingCloudSync = false;
    cloudSyncStatus.value = "idle";
  }
}

export function isCloudSyncEnabled() {
  return cloudSyncEnabled;
}

export function getCloudRev() {
  return cloudRev;
}

export function flushCloudSyncKeepalive() {
  const fp = businessFingerprint();
  writeLocalStorageNow(fp);
  if (!cloudSyncEnabled) return false;
  clearTimeout(cloudSyncTimer);
  if (lastSyncedFingerprint && fp === lastSyncedFingerprint) return true;
  const payload = JSON.stringify({ state, baseRev: cloudRev });
  const byteLen = typeof Blob !== "undefined"
    ? new Blob([payload]).size
    : (typeof Buffer !== "undefined" ? Buffer.byteLength(payload, "utf8") : payload.length * 2);
  if (byteLen <= KEEPALIVE_SAFE_BYTES) {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const ok = navigator.sendBeacon("/api/state/beacon", new Blob([payload], { type: "application/json" }));
        if (ok) {
          lastBeaconFingerprint = fp;
          beaconSentSinceLastRevCheck = true;
          return true;
        }
      }
    } catch {}
    if (typeof fetch !== "function") return false;
    try {
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true
      }).catch(() => {});
      lastBeaconFingerprint = fp;
      beaconSentSinceLastRevCheck = true;
      return true;
    } catch {
      return false;
    }
  }
  // 超过浏览器 64KB keepalive 上限时改走普通 PUT（切回前台时也会由 syncAfterVisibilityReturn 兜底校准）
  if (typeof fetch !== "function") return false;
  flushCloudSync().catch(() => {});
  return true;
}

export async function syncAfterVisibilityReturn() {
  if (!cloudSyncEnabled || typeof fetch !== "function") return false;
  if (beaconSentSinceLastRevCheck) {
    beaconSentSinceLastRevCheck = false;
    try {
      const res = await fetch("/api/state/rev");
      if (res.ok) {
        const info = await res.json().catch(() => null);
        const currentFp = businessFingerprint();
        if (info?.exists && info.rev != null && lastBeaconFingerprint && currentFp === lastBeaconFingerprint && cloudRev != null && Number(info.rev) === Number(cloudRev) + 1) {
          cloudRev = Number(info.rev);
          lastSyncedFingerprint = lastBeaconFingerprint;
          lastBeaconFingerprint = "";
          cloudSyncStatus.value = "synced";
          return true;
        }
      }
    } catch {}
  }
  if (hasUnsyncedLocalChanges()) {
    return flushCloudSync();
  }
  return true;
}

export function clearLocalBusinessState() {
  setCloudSyncEnabled(false);
  clearTimeout(localPersistTimer);
  clearTimeout(cloudSyncTimer);
  cloudRev = null;
  lastSyncedFingerprint = "";
  lastBeaconFingerprint = "";
  beaconSentSinceLastRevCheck = false;
  skipNextCloudPush = true;
  const empty = emptyState();
  Object.keys(state).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(empty, key)) delete state[key];
  });
  Object.assign(state, empty);
  // 立即更新已保存指纹为当前空态，防止 post-flush watcher 把空态重新写回 localStorage
  lastSavedFingerprint = businessFingerprint();
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
    globalThis.localStorage?.removeItem("算力整合平台-v2.2:new-deal-draft");
    globalThis.localStorage?.removeItem("算力整合平台-v2.2:record-drawer-draft");
  } catch {}
}

export function hydrateFromCloud(remoteState, rev = null) {
  if (!remoteState || typeof remoteState !== "object") return false;
  skipNextCloudPush = true;
  if (rev != null) cloudRev = rev;
  const normalized = normalizeLoaded(remoteState);
  Object.keys(state).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(normalized, key)) delete state[key];
  });
  Object.assign(state, normalized);
  const fp = businessFingerprint();
  lastSavedFingerprint = fp;
  lastSyncedFingerprint = fp;
  lastBeaconFingerprint = "";
  beaconSentSinceLastRevCheck = false;
  writeLocalStorageNow(fp);
  cloudSyncStatus.value = "synced";
  return true;
}

function persist() {
  const shouldSkipPush = skipNextCloudPush;
  skipNextCloudPush = false;
  const fp = businessFingerprint();
  if (lastSavedFingerprint && fp === lastSavedFingerprint) {
    return;
  }
  lastSavedFingerprint = fp;
  if (typeof window !== "undefined") {
    clearTimeout(localPersistTimer);
    localPersistTimer = setTimeout(() => {
      writeLocalStorageNow(fp);
    }, 250);
  } else {
    writeLocalStorageNow(fp);
  }
  if (cloudSyncEnabled && !shouldSkipPush && fp !== lastSyncedFingerprint) {
    cloudSyncStatus.value = "syncing";
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => { flushCloudSync(); }, 800);
  }
}

export function retryPersist() {
  lastSavedFingerprint = "";
  writeLocalStorageNow();
  if (cloudSyncEnabled) {
    cloudSyncStatus.value = "syncing";
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => { flushCloudSync(); }, 200);
  }
  return state.settings.saveStatus !== "failed";
}

watch(state, persist, { deep: true, flush: "post" });
try {
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
} catch {
  state.settings.saveStatus = "failed";
}

function actor() {
  return state.role === "boss" ? "老板视角" : "当前用户";
}

function listFor(type) {
  const lists = {
    demand: state.demands,
    resource: state.resources,
    deal: state.deals,
    intermediary: state.intermediaries,
    match: state.matches
  };
  if (!lists[type]) throw new Error("未知记录类型: " + type);
  return lists[type];
}

function find(type, id) {
  return listFor(type).find((item) => item.id === id) || null;
}

export function saveAttachment(entityType, entityId, input = {}) {
  const entity = find(entityType, entityId);
  if (!entity) throw new Error("找不到附件关联记录。");
  const url = String(input.url || "");
  const contentDataUrl = url ? "" : String(input.contentDataUrl || "");
  const attachment = {
    id: input.id || makeId("attachment"),
    entityType,
    entityId,
    name: String(input.name || "未命名附件").slice(0, 180),
    size: Number(input.size) || 0,
    type: input.type || "application/octet-stream",
    url,
    uploadId: String(input.uploadId || ""),
    contentDataUrl,
    uploadedBy: actor(),
    uploadedAt: now(),
    isDemo: entity.isDemo
  };
  if (attachment.size > MAX_ATTACHMENT_BYTES && !url) throw new Error("演示工作台附件上限为2MB，请压缩文件后重试。");
  if (!url && !attachment.contentDataUrl.startsWith("data:")) throw new Error("附件内容读取失败，请重新选择文件。");
  state.attachments.unshift(attachment);
  entity.updatedAt = now();
  return attachment;
}

function prepare(type, input) {
  const list = listFor(type);
  const old = input.id ? find(type, input.id) : null;
  const time = now();
  const entity = {
    ...(old || {}),
    ...input,
    id: input.id || makeId(type),
    createdAt: old?.createdAt || time,
    updatedAt: time,
    createdBy: old?.createdBy || actor(),
    isDemo: input.isDemo ?? old?.isDemo ?? false
  };
  if (!Array.isArray(entity.fieldChanges)) entity.fieldChanges = [];
  return { list, old, entity };
}

function update(list, entity) {
  const index = list.findIndex((item) => item.id === entity.id);
  if (index < 0) list.unshift(entity);
  else list.splice(index, 1, entity);
  return entity;
}

function missing(entity, fields) {
  return fields.filter((field) => {
    const value = entity[field];
    return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  });
}

function changes(type, entity, old, input) {
  if (!old) return [];
  const list = [];
  Object.keys(input).forEach((field) => {
    if (["fieldChanges", "changeLog", "logs"].includes(field)) return;
    if (JSON.stringify(old[field]) === JSON.stringify(input[field])) return;
    const record = {
      id: makeId("change"), entityType: type, entityId: entity.id, field,
      oldValue: clone(old[field] ?? null), newValue: clone(input[field] ?? null),
      by: actor(), at: now(), isDemo: entity.isDemo
    };
    list.push(record);
    state.fieldHistory.unshift(record);
  });
  if (state.fieldHistory.length > 500) state.fieldHistory.length = 500;
  entity.fieldChanges = [...(old.fieldChanges || []), ...list].slice(-80);
  return list;
}

function log(entity, content) {
  if (!Array.isArray(entity.logs)) entity.logs = [];
  entity.logs.unshift({
    id: makeId("log"), at: now(), by: actor(), origin: "手动", content, isDemo: entity.isDemo
  });
}

function stockStatus(stock) {
  if (stock.validUntil && stock.validUntil < dateToday()) return "已过期";
  if (stock.status === "暂不可用") return "暂不可用";
  if (stock.status === "建议复核") return "建议复核";
  if (!stock.confirmedAt) return "待确认";
  if (stock.sourceType === "书面证明") return "可租";
  return "待确认";
}

function stockConfirmationStatus(stock) {
  if (stock.validUntil && stock.validUntil < dateToday()) return "确认已过期";
  if (stock.confirmedAt && stock.sourceType === "书面证明") return "书面已确认";
  if (stock.confirmedAt && stock.sourceType === "人工确认") return "口头确认待书面";
  return "待确认";
}

function quoteStatus(quote) {
  if (quote.supersededAt || quote.status === "已被新版本取代") return "已被新版本取代";
  if (quote.validUntil && quote.validUntil < dateToday()) return "已过期";
  if (quote.sourceType !== "书面证明") return "待书面";
  if (!quote.validUntil) return "待补有效期";
  const days = Math.floor((new Date(quote.validUntil).getTime() - Date.now()) / 86_400_000);
  return days <= 7 ? "临近到期" : "有效";
}

function resourceVerifyStatus(resource) {
  if (resource.authValidUntil && resource.authValidUntil < dateToday()) return "过期·暂不可用";
  if (resource.stockStatus === "已过期") return "过期·暂不可用";
  const currentQuote = (resource.quotes || []).find((item) => ["有效", "临近到期"].includes(item.status) && !item.supersededAt);
  if (resource.stockConfirmationStatus === "书面已确认" && currentQuote && currentQuote.sourceType === "书面证明") return "已书面核验";
  return "待书面材料";
}

export function saveDemand(input = {}) {
  const { list, old, entity } = prepare("demand", input);
  if (entity.status === "无效·暂停" && !String(entity.invalidReason || "").trim()) {
    throw new Error("标记为无效·暂停必须填写原因。");
  }
  entity.contacts = Array.isArray(input.contacts) ? clone(input.contacts) : clone(old?.contacts || []);
  entity.modelSubstitutable = Array.isArray(input.modelSubstitutable) ? input.modelSubstitutable.slice() : clone(old?.modelSubstitutable || []);
  entity.regionAcceptance = { mode: "未询问", rules: [], ...(old?.regionAcceptance || {}), ...(input.regionAcceptance || {}) };
  entity.checklist = { ...(old?.checklist || {}), ...(input.checklist || {}) };
  entity.intentEvents = Array.isArray(input.intentEvents) ? clone(input.intentEvents) : clone(old?.intentEvents || []);
  entity.logs = clone(old?.logs || []);
  const required = ["customerName", "serviceType", "rentMonths", "budget", "budgetPeriod", "budgetTaxIncluded", "invoiceRequirement"];
  entity.missingFields = missing(entity, required);
  // 客户口径：品牌或型号原话任一即可，芯片级联为可选精化
  if (!entity.model && !entity.modelText && !entity.customerBrand) entity.missingFields.push("model/brand");
  entity.completeness = Math.round(((required.length + 1 - entity.missingFields.length) / (required.length + 1)) * 100);
  entity.status = input.status || old?.status || (entity.missingFields.length ? "待核验" : "需求确认中");
  changes("demand", entity, old, input);
  return update(list, entity);
}

const FIELD_LABELS = {
  customerName: "客户名称",
  supplierName: "供应方名称",
  ownership: "资源归属",
  serviceType: "业务线",
  purpose: "用途",
  source: "需求来源",
  sourceGroup: "来源群聊",
  intermediaryId: "介绍中介",
  owner: "负责人",
  customerBrand: "客户口径品牌",
  customerBrandCustom: "自定义品牌",
  machineBrand: "整机/板卡品牌",
  machineBrandCustom: "自定义品牌",
  modelText: "型号/规格原话",
  category: "算力类别",
  brand: "芯片品牌",
  productLine: "系列/产品线",
  model: "精确型号",
  customModel: "自定义型号",
  vram: "显存",
  totalCards: "总卡数",
  machineCount: "整机台数",
  cardsPerMachine: "单机卡数",
  rentableMachines: "可租台数",
  rentableCards: "可租卡数",
  minRentalUnit: "最小起租",
  rentMonths: "租期（月）",
  rentTerm: "租期要求",
  startDate: "期望起租日",
  availableFrom: "可租起始日",
  budget: "预算金额",
  budgetPeriod: "预算周期",
  budgetTaxIncluded: "预算含税",
  bidDeadline: "投标/响应截止",
  invoiceRequirement: "发票要求",
  invoiceType: "发票类型",
  contractEntity: "签约主体",
  paymentMethod: "付款方式",
  deliveryMode: "交付状态",
  clusterNetwork: "跨节点组网",
  feeInclusions: "费用包含说明",
  networkNeed: "组网需求",
  paymentPreference: "付款偏好",
  region: "地域",
  regionAcceptance: "地域接受规则",
  status: "状态",
  invalidReason: "无效/暂停原因",
  listingStatus: "资源上架状态",
  stockConfirmMethod: "库存确认方式",
  stock: "库存确认",
  quotes: "报价列表",
  contacts: "联系人",
  stage: "撮合阶段",
  nextStep: "下一步",
  nextStepDue: "下一步期限"
};

export function formatFieldLabel(field) {
  return FIELD_LABELS[field] || field || "字段变更";
}

export function saveResource(input = {}) {
  const { list, old, entity } = prepare("resource", input);
  entity.contacts = Array.isArray(input.contacts) ? clone(input.contacts) : clone(old?.contacts || []);
  entity.machineSpec = { ...(old?.machineSpec || {}), ...(input.machineSpec || {}) };
  entity.stock = { ...(old?.stock || {}), ...(input.stock || {}) };
  entity.stock.sourceType = entity.stockConfirmMethod === "书面材料" ? "书面证明"
    : entity.stockConfirmMethod === "口头确认" ? "人工确认"
    : (entity.stock.sourceType || "");
  entity.stock.status = stockStatus(entity.stock);
  entity.stockStatus = entity.stock.status;
  entity.stockConfirmationStatus = stockConfirmationStatus(entity.stock);
  entity.quotes = Array.isArray(input.quotes) ? clone(input.quotes) : clone(old?.quotes || []);
  entity.quotes.forEach((quote) => { quote.status = quoteStatus(quote); });
  const currentQuote = [...entity.quotes].reverse().find((quote) => quote.status !== "已被新版本取代");
  entity.quoteStatus = currentQuote?.status || "待报价";
  entity.evidenceIds = Array.isArray(input.evidenceIds) ? input.evidenceIds.slice() : clone(old?.evidenceIds || []);
  entity.missingFields = [];
  [
    ["supplierName", entity.supplierName],
    ["serviceType", entity.serviceType],
    ["category", entity.category],
    ["brand", entity.brand],
    ["productLine", entity.productLine],
    ["model", entity.model || entity.customModel],
    ["vram", entity.vram],
    ["cardsPerMachine", entity.cardsPerMachine],
    ["machineSpec.cpu", entity.machineSpec.cpu],
    ["machineSpec.memory", entity.machineSpec.memory],
    ["machineSpec.storage", entity.machineSpec.storage],
    ["machineSpec.interconnect", entity.machineSpec.interconnect],
    ["machineSpec.bandwidth", entity.machineSpec.bandwidth],
    ["rentableMachines", entity.rentableMachines],
    ["rentableCards", entity.rentableCards],
    ["minRentalUnit", entity.minRentalUnit],
    ["rentTerm", entity.rentTerm],
    ["stock.qty", entity.stock.qty],
    ["stock.confirmedAt", entity.stock.confirmedAt]
  ].forEach(([field, value]) => {
    if (value === undefined || value === null || value === "") entity.missingFields.push(field);
  });
  if (!entity.quotes.some((quote) => quote.validUntil)) entity.missingFields.push("quotes.validUntil");
  entity.verifiedStatus = resourceVerifyStatus(entity);
  entity.changeLog = clone(old?.changeLog || []);
  const changed = changes("resource", entity, old, input);
  if (changed.length) entity.changeLog.unshift(...changed);
  return update(list, entity);
}

function parseOptionalRate(value, label = "税率") {
  if (value === undefined || value === null || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new Error(`${label}须在 0 至 100 之间。`);
  }
  return parsed;
}

function parseOptionalAmount(value, label = "金额", { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error(`请填写有效的${label}。`);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${label}不能为负数或非法数值。`);
  }
  return parsed;
}

export function deriveContractQuantity(demand, manualQuantity) {
  if (manualQuantity !== undefined && manualQuantity !== null && manualQuantity !== "") {
    const parsed = Number(manualQuantity);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (Number(demand?.machineCount) > 0) return Number(demand.machineCount);
  const totalCards = Number(demand?.totalCards || demand?.cardCount);
  if (totalCards > 0 && Number(demand?.cardsPerMachine) > 0) {
    return Math.ceil(totalCards / Number(demand.cardsPerMachine));
  }
  if (totalCards > 0) return totalCards;
  return 1;
}

function dealProfit(deal, config = deal.taxConfigSnapshot || state.taxConfig) {
  return calculateProfit({
    serviceFee: deal.fee || {},
    fee: deal.fee || {},
    intermediaries: deal.intermediaryFees || [],
    intermediaryFees: deal.intermediaryFees || [],
    taxConfig: config,
    contract: deal.contract || {}
  });
}

export function saveDeal(input = {}) {
  const { list, old, entity } = prepare("deal", input);
  const stage = Number(input.stage ?? old?.stage ?? 0);
  if (!Number.isInteger(stage) || stage < 0 || stage > 8) throw new Error("撮合阶段须为0至8。");
  entity.stage = stage;
  entity.candidateResourceIds = Array.isArray(input.candidateResourceIds) ? [...new Set(input.candidateResourceIds)] : clone(old?.candidateResourceIds || []);
  entity.quotes = Array.isArray(input.quotes) ? clone(input.quotes) : clone(old?.quotes || []);
  entity.intentEvents = Array.isArray(input.intentEvents) ? clone(input.intentEvents) : clone(old?.intentEvents || []);
  entity.intermediaryFees = Array.isArray(input.intermediaryFees) ? clone(input.intermediaryFees) : clone(old?.intermediaryFees || []);
  entity.contract = { ...(old?.contract || {}), ...(input.contract || {}) };
  entity.delivery = { ...(old?.delivery || {}), ...(input.delivery || {}) };
  entity.fee = { ...(old?.fee || {}), ...(input.fee || {}) };
  entity.logs = clone(old?.logs || []);
  entity.taxConfigSnapshot = input.taxConfigSnapshot || old?.taxConfigSnapshot || clone(state.taxConfig);
  const shouldComputeProfit = Object.keys(entity.fee).length > 0
    || entity.intermediaryFees.length > 0
    || Object.keys(entity.contract).length > 0
    || Boolean(old?.profit);
  if (shouldComputeProfit) {
    entity.profit = dealProfit(entity, entity.taxConfigSnapshot);
  }
  changes("deal", entity, old, input);
  update(list, entity);
  if (entity.status !== "已关闭") {
    if (entity.delivery?.status === "交付中" || entity.delivery?.status === "已验收" || entity.delivery?.acceptedAt) {
      autoAdvanceDealStage(entity, 7, "核对验收结果并推进服务费结算");
    } else if (entity.contract?.number || entity.contract?.signedAt) {
      autoAdvanceDealStage(entity, 6, "跟进机房交付与开机验收");
    }
  }
  return entity;
}

export function saveIntermediary(input = {}) {
  if (!String(input.name || "").trim()) throw new Error("中介名称为必填项。");
  const { list, old, entity } = prepare("intermediary", input);
  entity.name = String(input.name).trim();
  entity.type = input.type || old?.type || "公司";
  entity.invoiceCapability = input.invoiceCapability || old?.invoiceCapability || "待确认";
  const defaultRate = entity.type === "公司" ? state.taxConfig.defaults.companyIntermediary : null;
  const suppliedRate = input.defaultTaxRate !== undefined && input.defaultTaxRate !== "" ? Number(input.defaultTaxRate) : undefined;
  const retainedRate = old?.type === entity.type ? old?.defaultTaxRate : undefined;
  entity.defaultTaxRate = suppliedRate ?? retainedRate ?? defaultRate;
  if (entity.type !== "公司") {
    entity.defaultTaxRateRange = {
      min: state.taxConfig.defaults.individualWithInvoiceMin,
      max: state.taxConfig.defaults.individualWithInvoiceMax,
      confirmationStatus: state.taxConfig.confirmationStatus
    };
  } else {
    delete entity.defaultTaxRateRange;
  }
  entity.taxConfirmationSnapshot = input.taxConfirmationSnapshot || old?.taxConfirmationSnapshot || state.taxConfig.confirmationStatus;
  entity.fieldChanges = clone(old?.fieldChanges || []);
  changes("intermediary", entity, old, input);
  return update(list, entity);
}

const SYSTEM_NEXT_STEP_HINTS = new Set([
  "核对供需资料并推进报价",
  "核对上游底价并向客户报价",
  "跟进客户报价反馈并安排试机",
  "跟踪试机与验卡结论",
  "试机已通过，推进谈判与签约",
  "跟进机房交付与开机验收",
  "核对验收结果并推进服务费结算",
  "跟进服务费开票与尾款结清",
  "服务费已结清，可归档复盘或跟进续租"
]);

function autoAdvanceDealStage(deal, minStage, nextStepHint = "") {
  if (!deal || deal.status === "已关闭") return deal;
  if (!Number.isInteger(minStage) || minStage < 0 || minStage > 8) return deal;
  if (nextStepHint && (!String(deal.nextStep || "").trim() || SYSTEM_NEXT_STEP_HINTS.has(String(deal.nextStep || "").trim()))) {
    deal.nextStep = nextStepHint;
  }
  if (Number(deal.stage || 0) < minStage) {
    return updateDealStage(deal.id, minStage);
  }
  return deal;
}

export function updateDealStage(id, stage, reason = "") {
  const deal = state.deals.find((item) => item.id === id);
  if (!deal) throw new Error("找不到撮合单。");
  if (stage === "reopen" || stage === "重新打开") {
    deal.status = "进行中";
    deal.closedReason = "";
    deal.closedAt = "";
    deal.updatedAt = now();
    addFollowUp("deal", id, { channel: "系统", content: "撮合单已重新打开", origin: "状态变更" });
    return deal;
  }
  if (stage === "closed" || stage === "已关闭") {
    const why = typeof reason === "string" ? reason : reason?.reason;
    const restoreDemand = typeof reason === "object" && reason !== null ? Boolean(reason.restoreDemand) : false;
    if (!String(why || "").trim()) throw new Error("关闭撮合单必须填写原因。");
    deal.status = "已关闭";
    deal.closedReason = String(why).trim();
    deal.closedAt = now();
    log(deal, "撮合单已关闭：" + deal.closedReason);
    if (restoreDemand && deal.demandId) {
      const demand = state.demands.find((d) => d.id === deal.demandId);
      const hasOtherOpenDeal = state.deals.some((d) => d.id !== deal.id && d.demandId === deal.demandId && d.status !== "已关闭" && d.leaseState !== "retired" && d.leaseState !== "renewed");
      if (demand && !hasOtherOpenDeal && demand.status === "已转撮合单") {
        demand.status = (demand.missingFields && demand.missingFields.length) ? "待核验" : "需求确认中";
        demand.updatedAt = now();
        addFollowUp("demand", demand.id, {
          channel: "系统",
          content: `原商机「${deal.title}」已关闭（${deal.closedReason}），需求已放回撮合大厅重新配对`,
          origin: "状态变更"
        });
      }
    }
    persist();
    return deal;
  }
  if (deal.status === "已关闭") {
    throw new Error("已关闭的商机不可直接推进阶段，请先重新打开。");
  }
  const next = Number(stage);
  if (!Number.isInteger(next) || next < 0 || next > 8) throw new Error("撮合阶段须为0至8。");
  if (next === deal.stage) return deal;
  const previous = deal.stage;
  deal.stage = next;
  deal.updatedAt = now();
  const change = {
    id: makeId("change"), entityType: "deal", entityId: id, field: "stage",
    oldValue: previous, newValue: next, by: actor(), at: deal.updatedAt, isDemo: deal.isDemo
  };
  state.fieldHistory.unshift(change);
  deal.fieldChanges = [...(deal.fieldChanges || []), change];
  addFollowUp("deal", id, { channel: "系统", content: "撮合阶段推进至" + STAGES[next], origin: "阶段推进" });
  return deal;
}

export function reopenDeal(id) {
  return updateDealStage(id, "reopen");
}

export function addFollowUp(entityType, entityId, input = {}) {
  const entity = find(entityType, entityId);
  if (!entity) throw new Error("找不到跟进记录所属对象。");
  const item = {
    id: makeId("followup"), entityType, entityId, at: input.at || now(),
    channel: input.channel || "手动", content: String(input.content || input.note || ""),
    customerFeedback: input.customerFeedback || "", nextFollowUpAt: input.nextFollowUpAt || "",
    nextFollowUpNote: input.nextFollowUpNote || "", by: input.by || actor(),
    origin: input.origin || "手动", isDemo: input.isDemo ?? entity.isDemo
  };
  state.followups.unshift(item);
  if (!Array.isArray(entity.logs)) entity.logs = [];
  entity.logs.unshift(item);
  if (entityType === "deal" && item.nextFollowUpAt) {
    entity.nextFollowUpAt = item.nextFollowUpAt;
    entity.nextStepDue = item.nextFollowUpAt;
    entity.nextStep = item.nextFollowUpNote || entity.nextStep;
  } else if (entityType === "demand" && item.nextFollowUpAt) {
    entity.nextFollowUpAt = item.nextFollowUpAt;
  }
  entity.updatedAt = now();
  return item;
}

function defaultQuoteRate(deal) {
  const demand = state.demands.find((item) => item.id === deal.demandId);
  if (/卡时|卡月|智算/.test(demand?.serviceType || "")) return state.taxConfig.defaults.computeService;
  if (/机柜/.test(demand?.serviceType || "")) return state.taxConfig.defaults.cabinetRental;
  return state.taxConfig.defaults.serverRental;
}

export function saveQuote(dealId, side, input = {}) {
  if (side !== "upstream" && side !== "customer") throw new Error("报价方向只能为 upstream 或 customer。");
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到报价对应的撮合单。");
  const validatedAmount = input.amount !== undefined ? parseOptionalAmount(input.amount, "报价金额") : undefined;
  const validatedTaxRate = parseOptionalRate(input.taxRate, "报价税率");
  if (!Array.isArray(deal.quotes)) deal.quotes = [];
  const previous = deal.quotes.filter((item) => item.side === side);
  const version = previous.reduce((max, item) => Math.max(max, Number(item.version) || 0), 0) + 1;
  previous.forEach((item) => {
    if (item.status !== "已过期") {
      item.status = "已被新版本取代";
      item.supersededAt = now();
    }
  });
  const rate = validatedTaxRate ?? defaultQuoteRate(deal);
  const quote = {
    ...input,
    ...(validatedAmount !== undefined ? { amount: validatedAmount } : {}),
    id: input.id || makeId("quote"), side, version,
    priceMode: input.priceMode || "含税", taxRate: rate, taxRateSnapshot: input.taxRateSnapshot ?? rate,
    taxConfirmationSnapshot: input.taxConfirmationSnapshot || state.taxConfig.confirmationStatus,
    invoiceType: input.invoiceType || "待补", createdAt: now(), createdBy: actor(),
    isDemo: input.isDemo ?? deal.isDemo
  };
  quote.grossAmountCents = calculateQuoteGross(quote);
  quote.tax = calculateQuoteNetAndTax(quote);
  quote.status = quoteStatus(quote);
  deal.quotes.push(quote);
  deal.updatedAt = now();
  log(deal, "新增" + (side === "upstream" ? "上游" : "对客") + "报价版本 " + version);
  autoAdvanceDealStage(
    deal,
    side === "upstream" ? 2 : 3,
    side === "upstream" ? "核对上游底价并向客户报价" : "跟进客户报价反馈并安排试机"
  );
  return quote;
}

export function saveFee(dealId, input = {}) {
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到服务费对应的撮合单。");
  const old = deal.fee || {};
  const validatedAmount = input.amount !== undefined ? parseOptionalAmount(input.amount, "服务费金额") : old.amount;
  const validatedTaxRate = parseOptionalRate(input.taxRate, "服务费税率");
  const rate = validatedTaxRate ?? old.taxRate ?? state.taxConfig.defaults.brokerage;
  deal.fee = {
    ...old, ...input,
    amount: validatedAmount,
    id: input.id || old.id || makeId("fee"),
    status: input.status || old.status || "未约定",
    taxRate: rate, taxRateSnapshot: input.taxRateSnapshot ?? old.taxRateSnapshot ?? rate,
    taxConfirmationSnapshot: input.taxConfirmationSnapshot || old.taxConfirmationSnapshot || state.taxConfig.confirmationStatus,
    nodes: Array.isArray(input.nodes) ? clone(input.nodes) : clone(old.nodes || []),
    updatedAt: now()
  };
  deal.taxConfigSnapshot = deal.taxConfigSnapshot || clone(state.taxConfig);
  deal.profit = dealProfit(deal, deal.taxConfigSnapshot);
  deal.updatedAt = now();
  log(deal, "更新服务费与收益测算");
  if (deal.fee.status === "已结清") {
    autoAdvanceDealStage(deal, 8, "服务费已结清，可归档复盘或跟进续租");
  } else if (["部分结算"].includes(deal.fee.status) || (deal.fee.nodes || []).some((n) => ["部分收付", "已收付"].includes(n.status))) {
    autoAdvanceDealStage(deal, 8, "跟进服务费开票与尾款结清");
  }
  return deal.fee;
}

export function saveIntermediaryFee(dealId, input = {}) {
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到中介费用对应的撮合单。");
  if (!Array.isArray(deal.intermediaryFees)) deal.intermediaryFees = [];
  const fee = input.fee || {};
  const hasCents = fee.amountCents !== undefined || input.amountCents !== undefined;
  const rawAmount = fee.amount ?? input.amount;
  const validatedAmount = hasCents ? rawAmount : parseOptionalAmount(rawAmount, "中介费金额", { required: true });
  const intermediary = state.intermediaries.find((item) => item.id === (input.intermediaryId || fee.intermediaryId));
  const intermediaryRate = intermediary?.defaultTaxRate
    ?? (intermediary?.type === "公司" ? state.taxConfig.defaults.companyIntermediary : null);
  const validatedTaxRate = parseOptionalRate(fee.taxRate ?? input.taxRate, "中介税率");
  const rate = validatedTaxRate ?? intermediaryRate;
  const taxBearer = fee.taxBearer ?? input.taxBearer ?? "中介";
  const validatedPointRate = parseOptionalRate(fee.pointRate ?? input.pointRate, "中介税点");
  const pointRate = validatedPointRate
    ?? (intermediary?.type === "个人" && fee.invoiceType === "无票" && taxBearer === "平台"
      ? state.taxConfig.defaults.individualWithInvoiceMax
      : 0);
  const entry = {
    id: input.id || makeId("intermediary-fee"), ...input,
    fee: {
      ...fee,
      amount: validatedAmount ?? null,
      amountCents: fee.amountCents ?? input.amountCents,
      method: fee.method ?? input.method ?? "固定",
      priceMode: fee.priceMode ?? input.priceMode ?? "含税",
      taxRate: rate,
      taxRateSnapshot: fee.taxRateSnapshot ?? rate,
      invoiceType: fee.invoiceType ?? input.invoiceType ?? "待补",
      taxBearer,
      pointRate,
      taxConfirmationSnapshot: fee.taxConfirmationSnapshot || state.taxConfig.confirmationStatus
    },
    payer: input.payer || "平台",
    reportAt: input.reportAt || dateToday(),
    status: input.status || "未约定",
    nodes: Array.isArray(input.nodes) ? clone(input.nodes) : [],
    isDemo: input.isDemo ?? deal.isDemo,
    createdAt: input.createdAt || now(),
    updatedAt: now()
  };
  const index = deal.intermediaryFees.findIndex((item) => item.id === entry.id);
  if (index < 0) deal.intermediaryFees.push(entry);
  else deal.intermediaryFees.splice(index, 1, entry);
  deal.taxConfigSnapshot = deal.taxConfigSnapshot || clone(state.taxConfig);
  deal.profit = dealProfit(deal, deal.taxConfigSnapshot);
  deal.updatedAt = now();
  return entry;
}

export function saveMatch(input = {}) {
  const existing = !input.id && input.demandId && input.resourceId
    ? state.matches.find((item) => item.demandId === input.demandId && item.resourceId === input.resourceId)
    : null;
  const { list, old, entity } = prepare("match", existing ? { ...input, id: existing.id } : input);
  entity.dimensions = Array.isArray(input.dimensions) ? clone(input.dimensions) : clone(old?.dimensions || []);
  entity.diffReasons = Array.isArray(input.diffReasons) ? clone(input.diffReasons) : clone(old?.diffReasons || []);
  entity.missingFields = Array.isArray(input.missingFields) ? clone(input.missingFields) : clone(old?.missingFields || []);
  entity.conclusion = input.conclusion || old?.conclusion || "待补资料";
  entity.evaluatedAt = input.evaluatedAt || now();
  entity.evaluatedBy = input.evaluatedBy || actor();
  return update(list, entity);
}

export function attachResourceToDeal(dealId, resourceId, matchId = "") {
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到目标撮合单。");
  const resource = state.resources.find((item) => item.id === resourceId);
  if (!resource) throw new Error("找不到要并入的资源。");
  if (!Array.isArray(deal.candidateResourceIds)) deal.candidateResourceIds = [];
  if (!deal.candidateResourceIds.includes(resourceId)) deal.candidateResourceIds.push(resourceId);
  if (!deal.primaryResourceId) deal.primaryResourceId = resourceId;
  if (matchId) {
    const match = state.matches.find((item) => item.id === matchId);
    if (match) {
      match.dealId = deal.id;
      match.updatedAt = now();
    }
  }
  deal.updatedAt = now();
  log(deal, "并入候选资源：" + (resource.supplierName || resource.id));
  addFollowUp("deal", deal.id, { channel: "系统", content: "并入候选资源：" + (resource.supplierName || resource.id), origin: "匹配并单" });
  return deal;
}

function parseIsoMs(val) {
  if (!val) return 0;
  const s = String(val).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s;
  const ms = new Date(normalized).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function getDealLastActivityAt(deal = {}, followups = state.followups) {
  let maxMs = Math.max(parseIsoMs(deal.updatedAt), parseIsoMs(deal.createdAt));
  let maxStr = deal.updatedAt || deal.createdAt || "";
  const candidates = [
    ...(Array.isArray(deal.logs) ? deal.logs : []),
    ...((Array.isArray(followups) ? followups : []).filter((f) => f.entityType === "deal" && f.entityId === deal.id))
  ];
  candidates.forEach((item) => {
    const t = item?.at || item?.createdAt || "";
    const ms = parseIsoMs(t);
    if (ms > maxMs) {
      maxMs = ms;
      maxStr = t;
    }
  });
  return maxStr;
}

export function isStaleDeal(deal = {}, days = 3, referenceDate = new Date(), followups = state.followups) {
  if (!deal || deal.status === "已关闭" || Number(deal.stage) >= 8) return false;
  const lastAt = getDealLastActivityAt(deal, followups);
  const lastMs = parseIsoMs(lastAt);
  if (!lastMs) return false;
  const refMs = referenceDate instanceof Date ? referenceDate.getTime() : parseIsoMs(referenceDate);
  if (!refMs) return false;
  return (refMs - lastMs) >= days * 86400000;
}

export function getStaleDeals(deals = state.deals, { days = 3, hideDemo = false, referenceDate = new Date(), followups = state.followups } = {}) {
  const refMs = referenceDate instanceof Date ? referenceDate.getTime() : parseIsoMs(referenceDate);
  return (Array.isArray(deals) ? deals : [])
    .filter((d) => (!hideDemo || !d.isDemo) && isStaleDeal(d, days, referenceDate, followups))
    .map((deal) => {
      const lastActivityAt = getDealLastActivityAt(deal, followups);
      const staleDays = Math.max(days, Math.floor((refMs - parseIsoMs(lastActivityAt)) / 86400000));
      return { deal, staleDays, lastActivityAt };
    })
    .sort((a, b) => b.staleDays - a.staleDays);
}

export function isDemandUntouched(demand = {}, days = 3, referenceDate = new Date(), followups = state.followups) {
  if (!demand || demand.status === "已转撮合单" || demand.status === "无效·暂停") return false;
  let maxMs = Math.max(parseIsoMs(demand.updatedAt), parseIsoMs(demand.createdAt));
  const candidates = [
    ...(Array.isArray(demand.logs) ? demand.logs : []),
    ...((Array.isArray(followups) ? followups : []).filter((f) => f.entityType === "demand" && f.entityId === demand.id))
  ];
  candidates.forEach((item) => {
    const ms = parseIsoMs(item?.at || item?.createdAt || "");
    if (ms > maxMs) maxMs = ms;
  });
  if (!maxMs) return false;
  const refMs = referenceDate instanceof Date ? referenceDate.getTime() : parseIsoMs(referenceDate);
  return (refMs - maxMs) >= days * 86400000;
}

function normStr(v) {
  return String(v || "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function findDuplicateRecords(kind, draft = {}, {
  excludeId = "",
  hideDemo = false,
  demands = state.demands,
  resources = state.resources,
  intermediaries = state.intermediaries
} = {}) {
  const results = [];
  const extractWays = (contacts = [], obj = {}) => {
    const phones = new Set();
    const wechats = new Set();
    const qqs = new Set();
    if (obj.phone) phones.add(String(obj.phone).trim());
    if (obj.wechat) wechats.add(normStr(obj.wechat));
    if (obj.qq) qqs.add(String(obj.qq).trim());
    for (const c of (contacts || [])) {
      if (!c || typeof c !== "object") continue;
      if (c.phone) phones.add(String(c.phone).trim());
      if (c.wechat) wechats.add(normStr(c.wechat));
      if (c.qq) qqs.add(String(c.qq).trim());
    }
    return { phones, wechats, qqs };
  };
  const hasSameContactWay = (a, b) => {
    for (const p of a.phones) { if (p && b.phones.has(p)) return true; }
    for (const w of a.wechats) { if (w && w.length >= 4 && b.wechats.has(w)) return true; }
    for (const q of a.qqs) { if (q && q.length >= 5 && b.qqs.has(q)) return true; }
    return false;
  };

  if (kind === "demand") {
    const name = normStr(draft.customerName);
    const draftWays = extractWays(draft.contacts, draft);
    if (name.length < 2 && !draftWays.phones.size && !draftWays.wechats.size && !draftWays.qqs.size) return [];
    const model = normStr(draft.modelText || draft.model);
    for (const d of (demands || [])) {
      if (d.id === excludeId || (hideDemo && d.isDemo)) continue;
      const targetName = normStr(d.customerName);
      const targetWays = extractWays(d.contacts, d);
      const nameHit = name.length >= 2 && targetName && (targetName === name || targetName.includes(name) || name.includes(targetName));
      const contactHit = hasSameContactWay(draftWays, targetWays);
      if (nameHit || contactHit) {
        const targetModel = normStr(d.modelText || d.model);
        const sameModel = Boolean(model && targetModel && (targetModel.includes(model) || model.includes(targetModel)));
        const curBudget = Number(d.budget) || 0;
        const nextBudget = Number(draft.budget) || 0;
        const priceChanged = Boolean(sameModel && nextBudget > 0 && curBudget > 0 && nextBudget !== curBudget);
        const curQty = Number(d.machineCount) || 0;
        const nextQty = Number(draft.machineCount) || 0;
        const qtyChanged = Boolean(sameModel && nextQty > 0 && curQty > 0 && nextQty !== curQty);
        const exactSame = Boolean(sameModel && !priceChanged && !qtyChanged);
        results.push({
          id: d.id,
          title: d.customerName,
          subtitle: d.modelText || d.model || d.serviceType || "待补型号",
          reason: sameModel ? "同客户 + 相似型号" : (contactHit && !nameHit ? "同联系方式" : "客户名称相似"),
          sameModel,
          priceChanged,
          qtyChanged,
          exactSame,
          currentAmount: curBudget || null,
          currentQty: curQty || null,
          priority: sameModel ? 0 : 1
        });
      }
    }
    results.sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
  } else if (kind === "resource") {
    const supplier = normStr(draft.supplierName);
    const draftWays = extractWays(draft.contacts, draft);
    if (supplier.length < 2 && !draftWays.phones.size && !draftWays.wechats.size && !draftWays.qqs.size) return [];
    const model = normStr(draft.modelText || draft.model);
    for (const r of (resources || [])) {
      if (r.id === excludeId || (hideDemo && r.isDemo)) continue;
      const targetSupplier = normStr(r.supplierName);
      const targetWays = extractWays(r.contacts, r);
      const nameHit = supplier.length >= 2 && targetSupplier && (targetSupplier === supplier || targetSupplier.includes(supplier) || supplier.includes(targetSupplier));
      const contactHit = hasSameContactWay(draftWays, targetWays);
      if (nameHit || contactHit) {
        const targetModel = normStr(r.modelText || r.model);
        const sameModel = Boolean(model && targetModel && (targetModel.includes(model) || model.includes(targetModel)));
        const latestQuote = [...(r.quotes || [])].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
        const curQuoteAmt = Number(latestQuote?.amount) || 0;
        const nextQuoteAmt = Number(draft.quoteAmount) || 0;
        const priceChanged = Boolean(sameModel && nextQuoteAmt > 0 && (curQuoteAmt === 0 || nextQuoteAmt !== curQuoteAmt));
        const curQty = Number(r.rentableMachines) || 0;
        const nextQty = Number(draft.rentableMachines) || 0;
        const qtyChanged = Boolean(sameModel && nextQty > 0 && curQty > 0 && nextQty !== curQty);
        const exactSame = Boolean(sameModel && !priceChanged && !qtyChanged);
        results.push({
          id: r.id,
          title: r.supplierName,
          subtitle: r.modelText || r.model || r.serviceType || "待补型号",
          reason: sameModel ? "同供应方 + 同型号" : (contactHit && !nameHit ? "同联系方式" : "供应方名称相似"),
          sameModel,
          priceChanged,
          qtyChanged,
          exactSame,
          currentAmount: curQuoteAmt || null,
          currentQty: curQty || null,
          priority: sameModel ? 0 : 1
        });
      }
    }
    results.sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
  } else if (kind === "intermediary") {
    const name = normStr(draft.name);
    const draftWays = extractWays([], draft);
    if (name.length < 2 && !draftWays.phones.size && !draftWays.wechats.size && !draftWays.qqs.size) return [];
    for (const p of (intermediaries || [])) {
      if (p.id === excludeId || (hideDemo && p.isDemo)) continue;
      const targetName = normStr(p.name);
      const targetContactText = normStr(p.contact || "");
      const targetWays = extractWays([], p);
      const wayInText = [...draftWays.phones, ...draftWays.wechats, ...draftWays.qqs].some((w) => w && w.length >= 4 && targetContactText.includes(w));
      const nameHit = name.length >= 2 && targetName && (targetName === name || targetName.includes(name) || name.includes(targetName));
      const contactHit = hasSameContactWay(draftWays, targetWays) || wayInText;
      if (nameHit || contactHit) {
        results.push({
          id: p.id,
          title: p.name,
          subtitle: p.channelRole || p.contact || "合作同行",
          reason: contactHit ? "同联系方式" : "同行名称相似",
          sameModel: true,
          priceChanged: false,
          exactSame: true,
          priority: contactHit ? 0 : 1
        });
      }
    }
    results.sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
  }
  return results.slice(0, 5);
}

export function mergeBatchLeadIntoExisting(kind, targetId, draft = {}, { sourceGroup = "" } = {}) {
  const cleanGroup = String(sourceGroup || draft.sourceGroup || "").trim();
  const mergeContactList = (oldContacts = [], newContacts = []) => {
    const merged = clone(oldContacts || []);
    for (const nc of (newContacts || [])) {
      if (!nc || typeof nc !== "object") continue;
      const phone = String(nc.phone || "").trim();
      const wechat = String(nc.wechat || "").trim();
      const qq = String(nc.qq || "").trim();
      const name = String(nc.name || "").trim();
      if (!phone && !wechat && !qq && (!name || name === "联系人")) continue;
      if (!merged.length) {
        merged.push({ name: name || "联系人", phone, wechat, qq, preferredChannel: nc.preferredChannel || "微信" });
      } else {
        const first = merged[0];
        if (phone && !first.phone) first.phone = phone;
        if (wechat && !first.wechat) first.wechat = wechat;
        if (qq && !first.qq) first.qq = qq;
        if (name && name !== "联系人" && (!first.name || first.name === "联系人")) first.name = name;
      }
    }
    return merged;
  };

  if (kind === "resource") {
    const old = state.resources.find((r) => r.id === targetId);
    if (!old) return null;
    const next = clone(old);
    const todayStr = dateToday();
    const renewDate = new Date(todayStr + "T00:00:00");
    renewDate.setDate(renewDate.getDate() + 7);
    const renewUntil = `${renewDate.getFullYear()}-${String(renewDate.getMonth() + 1).padStart(2, "0")}-${String(renewDate.getDate()).padStart(2, "0")}`;

    if (draft.model && !next.model) next.model = draft.model;
    if (draft.vram && !next.vram) next.vram = draft.vram;
    if (Number(draft.rentableMachines) > 0) {
      next.rentableMachines = Number(draft.rentableMachines);
      const cpm = Math.max(1, Number(draft.cardsPerMachine || next.cardsPerMachine) || 8);
      next.rentableCards = next.rentableMachines * cpm;
    }
    next.stock = {
      ...(next.stock || {}),
      qty: next.rentableMachines || next.stock?.qty || 0,
      confirmedAt: todayStr,
      validUntil: (next.stock?.validUntil && next.stock.validUntil > renewUntil) ? next.stock.validUntil : renewUntil
    };
    if (draft.paymentMethod && draft.paymentMethod !== "待确认") next.paymentMethod = draft.paymentMethod;
    if (draft.deliveryMode && draft.deliveryMode !== "待确认") next.deliveryMode = draft.deliveryMode;
    if (cleanGroup) next.sourceGroup = cleanGroup;
    next.contacts = mergeContactList(next.contacts, draft.contacts);

    if (Number(draft.quoteAmount) > 0) {
      const nowIso = now();
      next.quotes = clone(next.quotes || []);
      next.quotes.forEach((q) => {
        if (!q.supersededAt && q.status !== "已过期") {
          q.status = "已被新版本取代";
          q.supersededAt = nowIso;
        }
      });
      const maxVer = next.quotes.reduce((m, q) => Math.max(m, Number(q.version) || 0), 0);
      next.quotes.push({
        id: makeId("quote"),
        amount: Number(draft.quoteAmount),
        unit: draft.quoteUnit || "元 / 台 / 月",
        priceMode: draft.priceMode || "含税",
        taxRate: draft.taxRate ?? (state.taxConfig.defaults.serverRental ?? 13),
        invoiceType: draft.invoiceType || "待补",
        sourceType: "人工确认",
        validUntil: (draft.validUntil && draft.validUntil > renewUntil) ? draft.validUntil : renewUntil,
        version: maxVer + 1,
        status: "草稿",
        createdAt: nowIso
      });
    } else if (Array.isArray(next.quotes) && next.quotes.length) {
      const activeQ = [...next.quotes].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
      if (activeQ && (!activeQ.validUntil || activeQ.validUntil < renewUntil)) {
        activeQ.validUntil = renewUntil;
      }
    }
    return saveResource(next);
  }

  if (kind === "demand") {
    const old = state.demands.find((d) => d.id === targetId);
    if (!old) return null;
    const next = clone(old);
    if (Number(draft.machineCount) > 0) next.machineCount = Number(draft.machineCount);
    if (Number(draft.totalCards) > 0) next.totalCards = Number(draft.totalCards);
    if (Number(draft.rentMonths) > 0) next.rentMonths = Number(draft.rentMonths);
    if (Number(draft.budget) > 0) next.budget = Number(draft.budget);
    if (draft.invoiceRequirement && draft.invoiceRequirement !== "不限") next.invoiceRequirement = draft.invoiceRequirement;
    if (cleanGroup) next.sourceGroup = cleanGroup;
    next.contacts = mergeContactList(next.contacts, draft.contacts);
    return saveDemand(next);
  }

  if (kind === "intermediary") {
    const old = state.intermediaries.find((p) => p.id === targetId);
    if (!old) return null;
    const next = clone(old);
    if (draft.phone && !next.phone) next.phone = draft.phone;
    if (draft.wechat && !next.wechat) next.wechat = draft.wechat;
    if (draft.qq && !next.qq) next.qq = draft.qq;
    if (draft.contact && !next.contact) next.contact = draft.contact;
    if (draft.specialtyTags && !next.specialtyTags) next.specialtyTags = draft.specialtyTags;
    if (cleanGroup) next.sourceGroup = cleanGroup;
    return saveIntermediary(next);
  }
  return null;
}

export function getEntityProfile(query = {}, { hideDemo = false, dataState = state } = {}) {
  const qCompany = normStr(query.company);
  const qName = normStr(query.name);
  const qPhone = normStr(query.phone);
  const qWechat = normStr(query.wechat);
  const qIntId = String(query.intermediaryId || "").trim();
  const qKeyword = normStr(query.keyword);

  const matchText = (val) => {
    const n = normStr(val);
    if (!n) return false;
    if (qCompany && (n === qCompany || (qCompany.length >= 2 && n.length >= 2 && (n.includes(qCompany) || qCompany.includes(n))))) return true;
    if (qName && (n === qName || (qName.length >= 2 && n.length >= 2 && (n.includes(qName) || qName.includes(n))))) return true;
    if (qKeyword && (n === qKeyword || (qKeyword.length >= 2 && n.includes(qKeyword)))) return true;
    return false;
  };
  const matchContactObj = (c) => {
    if (!c) return false;
    if (typeof c === "string") return matchText(c);
    const cName = normStr(c.name);
    if (qName && cName && (cName === qName || (qName.length >= 2 && cName.length >= 2 && (cName.includes(qName) || qName.includes(cName))))) return true;
    if (qPhone && c.phone && (String(c.phone) === qPhone || (qPhone.length >= 4 && (String(c.phone).includes(qPhone) || String(c.phone).endsWith(qPhone))))) return true;
    const cWechat = normStr(c.wechat);
    if (qWechat && cWechat && (cWechat === qWechat || (qWechat.length >= 2 && cWechat.includes(qWechat)))) return true;
    if (qKeyword && [c.name, c.phone, c.wechat, c.company].some((v) => {
      const nv = normStr(v);
      return nv && (nv === qKeyword || (qKeyword.length >= 2 && nv.includes(qKeyword)));
    })) return true;
    return false;
  };

  const demands = [];
  const demandIds = new Set();
  for (const d of (dataState.demands || [])) {
    if (hideDemo && d.isDemo) continue;
    const hit = matchText(d.customerName)
      || (qIntId && d.intermediaryId === qIntId)
      || (d.contacts || []).some(matchContactObj);
    if (hit && !demandIds.has(d.id)) {
      demandIds.add(d.id);
      demands.push(d);
    }
  }

  const resources = [];
  const resourceIds = new Set();
  for (const r of (dataState.resources || [])) {
    if (hideDemo && r.isDemo) continue;
    const hit = matchText(r.supplierName)
      || (qIntId && r.intermediaryId === qIntId)
      || (r.contacts || []).some(matchContactObj);
    if (hit && !resourceIds.has(r.id)) {
      resourceIds.add(r.id);
      resources.push(r);
    }
  }

  const deals = [];
  const dealIds = new Set();
  for (const deal of (dataState.deals || [])) {
    if (hideDemo && deal.isDemo) continue;
    const hitDemand = demandIds.has(deal.demandId);
    const resIds = deal.candidateResourceIds || (deal.primaryResourceId ? [deal.primaryResourceId] : []);
    const hitRes = resIds.some((id) => resourceIds.has(id));
    const hitInt = qIntId && (deal.intermediaryFees || []).some((f) => f.intermediaryId === qIntId);
    const hitTitle = matchText(deal.title);
    if ((hitDemand || hitRes || hitInt || hitTitle) && !dealIds.has(deal.id)) {
      dealIds.add(deal.id);
      deals.push(deal);
    }
  }

  const allContacts = [];
  const contactKeys = new Set();
  const pushContact = (c) => {
    const key = `${normStr(c.name)}|${normStr(c.phone)}|${normStr(c.wechat)}|${normStr(c.company)}`;
    if (!contactKeys.has(key)) {
      contactKeys.add(key);
      allContacts.push(c);
    }
  };
  (dataState.contacts || []).forEach((c) => {
    if (hideDemo && c.isDemo) return;
    if (matchText(c.company) || matchContactObj(c)) pushContact(c);
  });
  demands.forEach((d) => (d.contacts || []).forEach((c) => pushContact({ ...(typeof c === "string" ? { name: c } : c), company: d.customerName, channelType: "下游客户" })));
  resources.forEach((r) => (r.contacts || []).forEach((c) => pushContact({ ...(typeof c === "string" ? { name: c } : c), company: r.supplierName, channelType: "上游机房" })));
  const visibleIntermediaries = (dataState.intermediaries || []).filter((i) => !hideDemo || !i.isDemo);
  let partner = qIntId ? (visibleIntermediaries.find((i) => i.id === qIntId) || null) : null;
  if (!partner && (qCompany || qName || qPhone || qWechat || qKeyword)) {
    partner = visibleIntermediaries.find((i) => matchText(i.name) || matchContactObj({ name: i.contact, phone: i.phone, wechat: i.wechat, company: i.name })) || null;
  }
  if (partner) {
    pushContact({
      name: partner.contact || partner.name,
      phone: partner.phone || "",
      wechat: partner.wechat || "",
      qq: partner.qq || "",
      company: partner.name,
      channelType: partner.channelRole || "同行渠道"
    });
  }

  const matchedCustomerNames = new Set(demands.map((d) => normStr(d.customerName)).filter(Boolean));
  const matchedSupplierNames = new Set(resources.map((r) => normStr(r.supplierName)).filter(Boolean));
  const quoteLogs = (dataState.quoteDispatchLogs || []).filter((q) => {
    if (hideDemo && q.isDemo) return false;
    return matchText(q.customerName)
      || matchText(q.resourceName)
      || matchedCustomerNames.has(normStr(q.customerName))
      || matchedSupplierNames.has(normStr(q.resourceName));
  }).slice(0, 10);

  const title = query.company || query.name || query.keyword || query.phone || query.wechat || partner?.name || "关联实体全貌";
  const subtitleParts = [];
  if (demands.length) subtitleParts.push(`需求 ${demands.length}`);
  if (resources.length) subtitleParts.push(`货源 ${resources.length}`);
  if (deals.length) subtitleParts.push(`商机 ${deals.length}`);

  return {
    title,
    subtitle: subtitleParts.join(" · ") || "暂无直接业务记录",
    intermediaryRole: partner ? (partner.channelRole || "双向合作同行") : "",
    contacts: allContacts,
    demands,
    resources,
    deals,
    quoteLogs,
    stats: {
      demands: demands.length,
      resources: resources.length,
      deals: deals.length,
      quoteLogs: quoteLogs.length
    }
  };
}

export function buildDailyBriefText({
  hideDemo = false,
  includeMoney = true,
  referenceDate = new Date(),
  dataState = state
} = {}) {
  const todayStr = formatLocalDate(referenceDate);
  const demands = (dataState.demands || []).filter((d) => !hideDemo || !d.isDemo);
  const resources = (dataState.resources || []).filter((r) => !hideDemo || !r.isDemo);
  const deals = (dataState.deals || []).filter((d) => !hideDemo || !d.isDemo);

  const todayDemands = demands.filter((d) => formatLocalDate(d.createdAt) === todayStr).length;
  const todayResources = resources.filter((r) => formatLocalDate(r.createdAt) === todayStr).length;
  const activeDeals = deals.filter((d) => d.status !== "已关闭" && Number(d.stage) < 8);
  const stageGroups = {
    quoting: activeDeals.filter((d) => Number(d.stage) <= 3).length,
    testing: activeDeals.filter((d) => Number(d.stage) === 4).length,
    closing: activeDeals.filter((d) => [5, 6].includes(Number(d.stage))).length,
    settling: activeDeals.filter((d) => Number(d.stage) === 7).length
  };
  const overdueDeals = activeDeals.filter((d) => d.nextStepDue && d.nextStepDue < todayStr);
  const staleDeals = getStaleDeals(deals, { days: 3, hideDemo, referenceDate, followups: dataState.followups || [] });

  const lines = [
    `【算力撮合每日战报 · ${todayStr}】`,
    `• 今日新增：需求 ${todayDemands} 条 · 货源 ${todayResources} 批（在库总需求 ${demands.length} / 总货源 ${resources.length}）`,
    `• 推进中商机 ${activeDeals.length} 笔：配货报价 ${stageGroups.quoting} / 试机看机房 ${stageGroups.testing} / 谈判签约 ${stageGroups.closing} / 交付中 ${stageGroups.settling}`,
    `• 重点预警：已超期 ${overdueDeals.length} 笔 · 沉睡（>3天未更新）${staleDeals.length} 笔`
  ];
  if (staleDeals.length) {
    lines.push(`  沉睡提醒：${staleDeals.slice(0, 3).map((s) => `${s.deal.title}（${s.staleDays}天）`).join("、")}`);
  }
  if (includeMoney) {
    let totalNet = 0;
    let totalReceivable = 0;
    const SETTLED = new Set(["已收付", "已收款", "已付清", "已支付", "已结清"]);
    activeDeals.forEach((d) => {
      try {
        totalNet += Number(calculateProfit({ fee: d.fee, intermediaryFees: d.intermediaryFees, taxConfig: d.taxConfigSnapshot || dataState.taxConfig, role: "boss" }).netIncome || 0);
      } catch {
        totalNet += Number(d.profit?.netIncome || 0);
      }
      const feeNodes = d.fee?.nodes || [];
      totalReceivable += feeNodes.length
        ? feeNodes.filter((n) => !SETTLED.has(n.status)).reduce((s, n) => s + (Number(n.amount) || 0), 0)
        : (SETTLED.has(d.fee?.status) ? 0 : Number(d.fee?.amount || 0));
    });
    lines.push(`• 在推预计税后净利：¥${Math.round(totalNet).toLocaleString("zh-CN")} · 待收服务费 ¥${Math.round(totalReceivable).toLocaleString("zh-CN")}`);
  }
  return lines.join("\n");
}

export function saveIntentEvent(entityType, entityId, input = {}) {
  if (entityType !== "deal" && entityType !== "demand") throw new Error("意向事件仅支持关联撮合单或需求。");
  const entity = find(entityType, entityId);
  if (!entity) throw new Error("找不到关联记录。");
  if (!Array.isArray(entity.intentEvents)) entity.intentEvents = [];
  const time = now();
  const idx = input.id ? entity.intentEvents.findIndex((item) => item.id === input.id) : -1;
  const oldItem = idx >= 0 ? entity.intentEvents[idx] : null;
  const event = {
    ...(oldItem || {}),
    id: input.id || makeId("intent"),
    type: input.type || oldItem?.type || "要报价",
    status: input.status || oldItem?.status || "提出",
    proposedAt: input.proposedAt || oldItem?.proposedAt || dateToday(),
    scheduledAt: input.scheduledAt ?? oldItem?.scheduledAt ?? "",
    note: input.note ?? oldItem?.note ?? "",
    by: input.by || oldItem?.by || actor(),
    origin: input.origin || oldItem?.origin || "手动",
    createdAt: oldItem?.createdAt || time,
    updatedAt: time
  };
  if (idx >= 0) entity.intentEvents.splice(idx, 1, event);
  else entity.intentEvents.unshift(event);
  entity.updatedAt = time;
  log(entity, `${oldItem ? "更新" : "登记"}客户意向：${event.type} · ${event.status}`);
  return event;
}

export function createDealFromMatch(matchId, input = {}) {
  const match = state.matches.find((item) => item.id === matchId);
  if (!match) throw new Error("找不到供需匹配评估。");
  if (!match.demandId) throw new Error("匹配评估缺少需求。");
  const demand = state.demands.find((item) => item.id === match.demandId);
  const candidateResourceIds = input.candidateResourceIds || (match.resourceId ? [match.resourceId] : []);
  const primaryResourceId = input.primaryResourceId || match.resourceId || candidateResourceIds[0] || "";
  const primaryResource = state.resources.find((item) => item.id === primaryResourceId);
  const resQuote = [...(primaryResource?.quotes || [])]
    .reverse()
    .find((q) => !q.supersededAt && q.status !== "已被新版本取代" && Number(q.amount) > 0);
  const initialQuotes = [];
  if (resQuote) {
    const rate = resQuote.taxRate ?? defaultQuoteRate({ demandId: match.demandId });
    const q = {
      id: makeId("quote"),
      side: "upstream",
      version: 1,
      amount: Number(resQuote.amount),
      unit: resQuote.unit || "元 / 台 / 月",
      priceMode: resQuote.priceMode || "含税",
      taxRate: rate,
      taxRateSnapshot: rate,
      taxConfirmationSnapshot: state.taxConfig.confirmationStatus,
      invoiceType: resQuote.invoiceType || primaryResource?.invoiceType || "待补",
      validUntil: resQuote.validUntil || "",
      sourceType: resQuote.sourceType || "人工确认",
      evidenceId: resQuote.evidenceId || "",
      changeReason: "建单自动带入机房现有报价",
      createdAt: now(),
      createdBy: actor(),
      isDemo: input.isDemo ?? match.isDemo
    };
    q.grossAmountCents = calculateQuoteGross(q);
    q.tax = calculateQuoteNetAndTax(q);
    q.status = quoteStatus(q);
    initialQuotes.push(q);
  }
  const initialStage = input.stage != null ? Number(input.stage) : (initialQuotes.length > 0 ? 2 : (primaryResourceId ? 1 : 0));
  const defaultScale = [
    demand?.machineCount ? `${demand.machineCount} 台` : (demand?.totalCards ? `${demand.totalCards} 卡` : ""),
    demand?.rentMonths ? `${demand.rentMonths} 个月` : ""
  ].filter(Boolean).join(" × ");
  const defaultNextStep = initialStage >= 2 ? "核对上游底价并向客户报价" : "核对供需资料并推进报价";
  const deal = saveDeal({
    title: input.title || "新撮合单", demandId: match.demandId,
    scale: input.scale || defaultScale,
    candidateResourceIds,
    primaryResourceId,
    owner: input.owner || actor(), stage: initialStage,
    nextStep: input.nextStep || defaultNextStep,
    nextStepDue: input.nextStepDue || "", nextFollowUpAt: input.nextFollowUpAt || "",
    quotes: initialQuotes, intentEvents: [],
    contract: {
      customerEntity: demand?.customerName || "",
      supplierEntity: primaryResource?.supplierName || "",
      quantity: deriveContractQuantity(demand),
      rentMonths: Number(demand?.rentMonths) || 1,
      ...(Number(demand?.rentMonths) > 0 ? { leaseMonths: Number(demand.rentMonths) } : {}),
      ...(input.contract || {})
    },
    delivery: {},
    fee: {}, intermediaryFees: [], logs: [], matchId, isDemo: input.isDemo ?? match.isDemo
  });
  match.dealId = deal.id;
  match.updatedAt = now();
  if (demand && demand.status !== "无效·暂停" && demand.status !== "已转撮合单") {
    demand.status = "已转撮合单";
    demand.updatedAt = now();
  }
  log(deal, "根据已保存的匹配评估创建撮合单");
  addFollowUp("deal", deal.id, { channel: "系统", content: "建单", origin: "建单", nextFollowUpAt: deal.nextFollowUpAt });
  return deal;
}

export function addEvidence(entityType, entityId, input = {}) {
  const entity = find(entityType, entityId);
  if (!entity) throw new Error("找不到凭据关联记录。");
  const fileIds = Array.isArray(input.fileIds)
    ? input.fileIds.filter((id) => state.attachments.some((attachment) => attachment.id === id && attachment.entityType === entityType && attachment.entityId === entityId))
    : [];
  const sourceType = input.sourceType === "书面证明" && fileIds.length === 0 ? "人工确认" : input.sourceType || "公开来源";
  const evidence = {
    id: input.id || makeId("evidence"), kind: input.kind || "资质",
    sourceType, fileIds,
    sourceUrl: input.sourceUrl || "", notedBy: input.notedBy || actor(),
    confirmedAt: sourceType === "书面证明" ? (input.confirmedAt || dateToday()) : "",
    validUntil: input.validUntil || "", note: input.note || "",
    entityType, entityId, createdAt: now(), isDemo: input.isDemo ?? entity.isDemo
  };
  state.evidence.unshift(evidence);
  if (!Array.isArray(entity.evidenceIds)) entity.evidenceIds = [];
  entity.evidenceIds.push(evidence.id);
  if (entityType === "resource") {
    entity.stock = entity.stock || {};
    if (evidence.kind === "库存") {
      entity.stock.evidenceId = evidence.id;
      entity.stock.sourceType = evidence.sourceType;
    } else if (evidence.kind === "授权") {
      entity.authEvidenceId = evidence.id;
      entity.authValidUntil = evidence.validUntil;
    } else if (evidence.kind === "报价" && entity.quotes?.length) {
      const quote = input.quoteId
        ? entity.quotes.find((item) => item.id === input.quoteId)
        : entity.quotes[entity.quotes.length - 1];
      if (quote) {
        quote.evidenceId = evidence.id;
        quote.sourceType = evidence.sourceType;
        quote.status = quoteStatus(quote);
      }
    }
    entity.stockStatus = stockStatus(entity.stock);
    entity.stockConfirmationStatus = stockConfirmationStatus(entity.stock);
    entity.verifiedStatus = resourceVerifyStatus(entity);
  }
  entity.updatedAt = now();
  return evidence;
}

function purgeEntityChildren(entityType, entityId) {
  state.followups = (state.followups || []).filter((f) => !(f.entityType === entityType && f.entityId === entityId));
  state.evidence = (state.evidence || []).filter((e) => !(e.entityType === entityType && e.entityId === entityId));
  state.attachments = (state.attachments || []).filter((a) => !(a.entityType === entityType && a.entityId === entityId));
  state.fieldHistory = (state.fieldHistory || []).filter((h) => !(h.entityType === entityType && h.entityId === entityId));
}

export function deleteDemand(id) {
  const activeDeal = state.deals.find((d) => d.status !== "已关闭" && d.demandId === id);
  if (activeDeal) throw new Error("该需求已关联进行中商机，请先关闭或删除对应商机后再删除。");
  state.demands = state.demands.filter((d) => d.id !== id);
  state.matches = state.matches.filter((m) => m.demandId !== id);
  purgeEntityChildren("demand", id);
  persist();
  return true;
}

export function deleteResource(id) {
  const activeDeal = state.deals.find((d) => d.status !== "已关闭" && d.primaryResourceId === id);
  if (activeDeal) throw new Error("该货源正作为进行中商机的主货源，请先调整或关闭商机后再删除。");
  state.resources = state.resources.filter((r) => r.id !== id);
  state.deals.forEach((d) => {
    if (Array.isArray(d.candidateResourceIds)) {
      d.candidateResourceIds = d.candidateResourceIds.filter((rid) => rid !== id);
    }
  });
  state.matches = state.matches.filter((m) => m.resourceId !== id);
  purgeEntityChildren("resource", id);
  persist();
  return true;
}

export function deleteDeal(id) {
  state.deals = state.deals.filter((d) => d.id !== id);
  state.matches.forEach((m) => {
    if (m.dealId === id) m.dealId = "";
  });
  purgeEntityChildren("deal", id);
  persist();
  return true;
}

export function deleteIntermediary(id) {
  const SETTLED = new Set(["已付清", "已支付", "已收付", "已收款", "已结清"]);
  const hasUnsettled = state.deals.some((d) =>
    d.status !== "已关闭" &&
    (d.intermediaryFees || []).some((entry) => entry.intermediaryId === id && !SETTLED.has(entry.status || entry.fee?.status))
  );
  if (hasUnsettled) throw new Error("该同行存在未结清返佣的活跃商机，暂不可删除。");
  state.intermediaries = state.intermediaries.filter((i) => i.id !== id);
  state.demands.forEach((d) => { if (d.intermediaryId === id) d.intermediaryId = ""; });
  state.resources.forEach((r) => { if (r.intermediaryId === id) r.intermediaryId = ""; });
  persist();
  return true;
}

export function renewResourceValidity(id, days = 7, options = {}) {
  const resource = state.resources.find((r) => r.id === id);
  if (!resource) throw new Error("找不到该货源。");
  const ALLOWED_BASIS = ["书面材料", "口头确认", "退租回流"];
  const hasExplicitBasis = options && Object.prototype.hasOwnProperty.call(options, "basis");
  const basis = hasExplicitBasis ? String(options.basis || "").trim() : "";
  if (hasExplicitBasis && !ALLOWED_BASIS.includes(basis)) {
    throw new Error("请选择有效的续期依据（书面材料 / 口头确认）。");
  }
  const effectiveBasis = basis || (resource.stock?.sourceType === "书面证明" ? "书面材料" : "口头确认");
  const allowRecoverUnavailable = effectiveBasis === "书面材料" || effectiveBasis === "退租回流";

  const todayStr = dateToday();
  const addDays = (baseStr, offset) => {
    const base = baseStr && baseStr > todayStr ? new Date(baseStr + "T00:00:00") : new Date(todayStr + "T00:00:00");
    base.setDate(base.getDate() + Math.max(1, Number(offset) || 7));
    return base.toISOString().slice(0, 10);
  };
  const latestQuote = [...(resource.quotes || [])].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
  const oldQuoteValid = latestQuote?.validUntil || "";
  if (latestQuote) {
    latestQuote.validUntil = addDays(latestQuote.validUntil, days);
    latestQuote.status = quoteStatus(latestQuote);
  }
  resource.stock = resource.stock || {};
  const oldStockValid = resource.stock.validUntil || "";
  resource.stock.validUntil = addDays(resource.stock.validUntil, days);
  resource.stock.confirmedAt = todayStr;
  if (effectiveBasis === "书面材料" || effectiveBasis === "退租回流") {
    resource.stock.sourceType = "书面证明";
  } else if (!resource.stock.sourceType) {
    resource.stock.sourceType = "人工确认";
  }
  resource.stockConfirmMethod = effectiveBasis;
  if (allowRecoverUnavailable && resource.stock.status === "暂不可用" && Number(resource.rentableMachines ?? resource.stock.qty ?? 0) > 0) {
    resource.stock.status = "";
  }
  resource.stock.status = stockStatus(resource.stock);
  resource.stockStatus = resource.stock.status;
  resource.stockConfirmationStatus = stockConfirmationStatus(resource.stock);
  resource.quoteStatus = latestQuote?.status || resource.quoteStatus || "待报价";
  resource.verifiedStatus = resourceVerifyStatus(resource);
  resource.renewCount = (Number(resource.renewCount) || 0) + 1;
  resource.lastRenewBasis = effectiveBasis;
  resource.lastRenewAt = todayStr;
  const changeEntry = {
    id: makeId("change"),
    entityType: "resource",
    entityId: resource.id,
    field: "renew",
    oldValue: { quoteValidUntil: oldQuoteValid, stockValidUntil: oldStockValid },
    newValue: { quoteValidUntil: latestQuote?.validUntil || "", stockValidUntil: resource.stock.validUntil, basis: effectiveBasis, renewCount: resource.renewCount },
    by: actor(),
    at: now(),
    isDemo: resource.isDemo
  };
  state.fieldHistory.unshift(changeEntry);
  if (state.fieldHistory.length > 500) state.fieldHistory.length = 500;
  resource.fieldChanges = [...(resource.fieldChanges || []), changeEntry].slice(-80);
  resource.updatedAt = now();
  persist();
  return resource;
}

export function setResourceListingStatus(id, listingStatus) {
  const resource = state.resources.find((r) => r.id === id);
  if (!resource) throw new Error("找不到该货源。");
  resource.listingStatus = listingStatus || "上架";
  resource.updatedAt = now();
  persist();
  return resource;
}

export function saveScreenshotEvidence(entityType, entityId, { dataUrl, url = "", uploadId = "", size = 0, mimeType = "image/jpeg", note = "微信截图留档", fileName = "" } = {}) {
  const raw = String(dataUrl || "");
  const cleanUrl = String(url || "");
  if (!cleanUrl && !raw.startsWith("data:image/")) throw new Error("请粘贴或选择有效的图片截图。");
  const attachment = saveAttachment(entityType, entityId, {
    name: fileName || `微信截图-${dateToday()}.jpg`,
    size: cleanUrl ? (Number(size) || 0) : raw.length,
    type: mimeType || "image/jpeg",
    url: cleanUrl,
    uploadId,
    contentDataUrl: cleanUrl ? "" : raw
  });
  const evidence = addEvidence(entityType, entityId, {
    kind: "截图留档",
    sourceType: "书面证明",
    fileIds: [attachment.id],
    note: note || "微信截图留档"
  });
  persist();
  return { evidence, attachment };
}

export async function uploadScreenshotEvidence(entityType, entityId, { dataUrl, note = "微信截图留档", fileName = "", cloudMode = isCloudSyncEnabled() } = {}) {
  const raw = String(dataUrl || "");
  if (!raw.startsWith("data:image/")) throw new Error("请粘贴或选择有效的图片截图。");
  if (cloudMode && typeof fetch === "function") {
    const res = await fetch("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl: raw, fileName })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "截图上传服务器失败");
    }
    const uploaded = await res.json();
    return saveScreenshotEvidence(entityType, entityId, {
      url: uploaded.url,
      uploadId: uploaded.id,
      size: uploaded.size,
      mimeType: uploaded.mimeType,
      note,
      fileName: uploaded.fileName || fileName
    });
  }
  return saveScreenshotEvidence(entityType, entityId, { dataUrl: raw, note, fileName });
}

export function deleteEvidence(evidenceId) {
  const target = state.evidence.find((e) => e.id === evidenceId);
  if (!target) return false;
  state.evidence = state.evidence.filter((e) => e.id !== evidenceId);
  const entity = find(target.entityType, target.entityId);
  if (entity && Array.isArray(entity.evidenceIds)) {
    entity.evidenceIds = entity.evidenceIds.filter((id) => id !== evidenceId);
  }
  const fileIds = target.fileIds || [];
  fileIds.forEach((fid) => {
    const stillUsed = state.evidence.some((e) => (e.fileIds || []).includes(fid));
    if (!stillUsed) state.attachments = state.attachments.filter((a) => a.id !== fid);
  });
  persist();
  return true;
}

export function saveSettings(patch = {}) {
  if (typeof patch.defaultRegion === "string") state.settings.defaultRegion = patch.defaultRegion;
  if (typeof patch.demoBanner === "boolean") state.settings.demoBanner = patch.demoBanner;
  if (typeof patch.hideDemo === "boolean") state.settings.hideDemo = patch.hideDemo;
  if (patch.netIncomeTarget !== undefined && Number(patch.netIncomeTarget) > 0) {
    state.settings.netIncomeTarget = Number(patch.netIncomeTarget);
  }
  if (patch.lowBudgetThreshold !== undefined && Number(patch.lowBudgetThreshold) >= 0) {
    state.settings.lowBudgetThreshold = Number(patch.lowBudgetThreshold);
  }
  if (patch.lowBudgetBasis === "monthly" || patch.lowBudgetBasis === "total") {
    state.settings.lowBudgetBasis = patch.lowBudgetBasis;
  }
  if (patch.fontSize !== undefined && Number.isFinite(Number(patch.fontSize))) {
    state.settings.fontSize = Math.min(18, Math.max(12, Math.round(Number(patch.fontSize))));
  }
  if (typeof patch.enablePublicProjectsChannel === "boolean") {
    state.settings.enablePublicProjectsChannel = patch.enablePublicProjectsChannel;
  }
  return state.settings;
}

export function saveSpecBenchmark(modelKey, patch = {}) {
  if (state.role !== "boss") throw new Error("只有老板或财务视角可以维护装机行情基准价。");
  const key = String(modelKey || patch.key || patch.model || "").trim();
  if (!key) throw new Error("请指定机型标识或名称。");
  if (!state.settings.specBenchmarks || typeof state.settings.specBenchmarks !== "object") {
    state.settings.specBenchmarks = {};
  }
  const prev = state.settings.specBenchmarks[key] || {};
  const next = { ...prev, ...clone(patch), key, updatedAt: now() };
  if (next.baseMonthly8Card !== undefined) {
    const num = Number(next.baseMonthly8Card);
    if (!Number.isFinite(num) || num <= 0) throw new Error("8 卡基准月租必须大于 0。");
    next.baseMonthly8Card = Math.round(num);
  }
  state.settings.specBenchmarks = { ...state.settings.specBenchmarks, [key]: next };
  persist();
  return state.settings.specBenchmarks[key];
}

export function resetSpecBenchmark(modelKey = "") {
  if (state.role !== "boss") throw new Error("只有老板或财务视角可以恢复默认行情基准。");
  if (!state.settings.specBenchmarks || typeof state.settings.specBenchmarks !== "object") {
    state.settings.specBenchmarks = {};
    persist();
    return state.settings.specBenchmarks;
  }
  if (!modelKey) {
    state.settings.specBenchmarks = {};
  } else {
    const copy = { ...state.settings.specBenchmarks };
    delete copy[modelKey];
    state.settings.specBenchmarks = copy;
  }
  persist();
  return state.settings.specBenchmarks;
}

export function changeTaxConfig(patch = {}, options = {}) {
  if (state.role !== "boss" && !options.allowInPrivacyMode) throw new Error("只有老板或财务视角可以修改税率参数。");
  state.taxConfig = {
    ...state.taxConfig, ...patch,
    defaults: { ...state.taxConfig.defaults, ...(patch.defaults || {}) },
    confirmationStatus: "待财务确认",
    updatedAt: now(), updatedBy: actor()
  };
  return state.taxConfig;
}

export function saveModelCatalog(catalog) {
  if (state.role !== "boss") throw new Error("只有老板或财务视角可以维护型号字典。");
  if (!catalog || typeof catalog !== "object" || !catalog.GPU || !catalog.NPU) {
    throw new Error("型号字典必须同时包含 GPU 和 NPU 类别。");
  }
  for (const category of ["GPU", "NPU"]) {
    const brands = catalog[category];
    if (!brands || typeof brands !== "object" || Array.isArray(brands) || !Object.keys(brands).length) {
      throw new Error(category + "类别至少需要一个品牌。");
    }
    for (const [brand, series] of Object.entries(brands)) {
      if (!brand.trim() || !series || typeof series !== "object" || Array.isArray(series) || !Object.keys(series).length) {
        throw new Error(category + "品牌和系列不能为空。");
      }
      for (const [line, models] of Object.entries(series)) {
        if (!line.trim() || !Array.isArray(models) || !models.length || models.some((model) => typeof model !== "string" || !model.trim())) {
          throw new Error(category + "系列必须包含至少一个非空型号。");
        }
      }
    }
  }
  state.settings.modelCatalog = clone(catalog);
  return state.settings.modelCatalog;
}

export function resetDemo() {
  // 只清除演示记录，真实数据一律保留（云端模式下避免整份演示种子覆盖服务器真实数据）
  BACKUP_COLLECTION_KEYS.forEach((key) => {
    if (Array.isArray(state[key])) state[key] = state[key].filter((item) => !item?.isDemo);
  });
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    state.settings.saveStatus = "failed";
  }
  return state;
}

// 完整重建演示种子（仅供测试与本地演示初始化使用；云端业务界面不得调用）
export function reseedDemoState() {
  const legacy = readLegacy();
  const fresh = legacy ? migrateLegacy(legacy) : createBuiltinDemoState();
  Object.keys(state).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(fresh, key)) delete state[key];
  });
  Object.assign(state, fresh);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    state.settings.saveStatus = "failed";
  }
  return state;
}

const BACKUP_COLLECTION_KEYS = ["demands", "resources", "deals", "intermediaries", "matches", "followups", "evidence", "attachments", "fieldHistory", "contacts", "quoteDispatchLogs", "fishpondPosts", "fishpondLeads", "fishpondXhsLogs"];

export function exportBackupData({ includeDemo = true } = {}) {
  const snapshot = clone(state);
  if (!includeDemo) {
    BACKUP_COLLECTION_KEYS.forEach((key) => {
      snapshot[key] = (snapshot[key] || []).filter((item) => !item?.isDemo);
    });
  }
  return {
    format: "compute-match-platform-backup",
    version: "2.2",
    catalogVersion: CATALOG_VERSION,
    exportedAt: now(),
    includeDemo,
    state: snapshot
  };
}

export function importBackupData(raw) {
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  const payload = parsed && typeof parsed === "object" ? (parsed.state && typeof parsed.state === "object" ? parsed.state : parsed) : null;
  if (!payload || (!Array.isArray(payload.demands) && !Array.isArray(payload.resources) && !Array.isArray(payload.deals))) {
    throw new Error("备份文件格式无效，缺少核心业务数据数组。");
  }
  const normalized = normalizeLoaded(payload);
  Object.keys(state).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(normalized, key)) delete state[key];
  });
  Object.assign(state, normalized);
  persist();
  return {
    demands: state.demands.length,
    resources: state.resources.length,
    deals: state.deals.length,
    intermediaries: state.intermediaries.length
  };
}

export function getDealProfit(id) {
  const deal = state.deals.find((item) => item.id === id);
  if (!deal) throw new Error("找不到撮合单。");
  return dealProfit(deal);
}

export function getStockStatus(resourceId) {
  const resource = state.resources.find((item) => item.id === resourceId);
  if (!resource) throw new Error("找不到资源。");
  return stockStatus(resource.stock || {});
}

export function getQuoteStatus(quote) {
  return quoteStatus(quote || {});
}

export function saveContact(input = {}) {
  const name = String(input.name || "").trim();
  if (!name) throw new Error("联系人姓名为必填项。");
  if (!Array.isArray(state.contacts)) state.contacts = [];
  const old = input.id ? state.contacts.find((c) => c.id === input.id) : null;
  const entry = {
    id: old?.id || input.id || makeId("contact"),
    name,
    company: String(input.company || old?.company || "").trim(),
    channelType: input.channelType || old?.channelType || "调货同行",
    roleTitle: String(input.roleTitle || old?.roleTitle || "").trim(),
    wechat: String(input.wechat || old?.wechat || "").trim(),
    qq: String(input.qq || old?.qq || "").trim(),
    phone: String(input.phone || old?.phone || "").trim(),
    tags: String(input.tags || old?.tags || "").trim(),
    notes: String(input.notes || old?.notes || "").trim(),
    isDemo: input.isDemo ?? old?.isDemo ?? false,
    createdAt: old?.createdAt || now(),
    updatedAt: now()
  };
  if (old) {
    const idx = state.contacts.findIndex((c) => c.id === old.id);
    if (idx !== -1) state.contacts[idx] = entry;
  } else {
    state.contacts.unshift(entry);
  }
  persist();
  return entry;
}

export function deleteContact(id) {
  state.contacts = (state.contacts || []).filter((c) => c.id !== id);
  persist();
  return true;
}

export function getAllContacts({ hideDemo = false } = {}) {
  const list = [];
  (state.contacts || []).forEach((c) => {
    if (hideDemo && c.isDemo) return;
    list.push({
      ...c,
      sourceKind: "contact",
      sourceId: c.id,
      sourceLabel: c.company || "独立联系人",
      isStandalone: true
    });
  });
  (state.demands || []).forEach((d) => {
    if (hideDemo && d.isDemo) return;
    (d.contacts || []).forEach((c, idx) => {
      const name = typeof c === "string" ? c : c?.name;
      if (!name && !c?.wechat && !c?.phone) return;
      list.push({
        id: `dem_${d.id}_${idx}`,
        name: name || c?.wechat || c?.phone || "未命名",
        company: d.customerName || "",
        channelType: "下游客户",
        roleTitle: c?.title || "客户联系人",
        wechat: c?.wechat || "",
        qq: c?.qq || "",
        phone: c?.phone || "",
        tags: d.modelText || d.model || "",
        notes: d.purpose || "",
        isDemo: Boolean(d.isDemo),
        sourceKind: "demand",
        sourceId: d.id,
        sourceLabel: d.customerName || "需求客户",
        isStandalone: false
      });
    });
  });
  (state.resources || []).forEach((r) => {
    if (hideDemo && r.isDemo) return;
    (r.contacts || []).forEach((c, idx) => {
      const name = typeof c === "string" ? c : c?.name;
      if (!name && !c?.wechat && !c?.phone) return;
      list.push({
        id: `res_${r.id}_${idx}`,
        name: name || c?.wechat || c?.phone || "未命名",
        company: r.supplierName || "",
        channelType: "上游机房",
        roleTitle: c?.title || "机房对接人",
        wechat: c?.wechat || "",
        qq: c?.qq || "",
        phone: c?.phone || "",
        tags: r.modelText || r.model || "",
        notes: typeof r.region === "string" ? r.region : [r.region?.province, r.region?.city].filter(Boolean).join(" "),
        isDemo: Boolean(r.isDemo),
        sourceKind: "resource",
        sourceId: r.id,
        sourceLabel: r.supplierName || "货源机房",
        isStandalone: false
      });
    });
  });
  (state.intermediaries || []).forEach((i) => {
    if (hideDemo && i.isDemo) return;
    if (!i.contact && !i.name) return;
    const phoneMatch = String(i.contact || "").match(/1[3-9]\d{9}/);
    list.push({
      id: `int_${i.id}`,
      name: i.contact || i.name,
      company: i.name,
      channelType: "调货同行",
      roleTitle: i.channelRole || i.type || "同行渠道",
      wechat: "",
      qq: "",
      phone: phoneMatch ? phoneMatch[0] : "",
      tags: i.specialtyTags || "",
      notes: i.notes || "",
      isDemo: Boolean(i.isDemo),
      sourceKind: "intermediary",
      sourceId: i.id,
      sourceLabel: i.name,
      isStandalone: false
    });
  });
  return list;
}

export function recordQuoteDispatch(input = {}) {
  if (!Array.isArray(state.quoteDispatchLogs)) state.quoteDispatchLogs = [];
  const logEntry = {
    id: makeId("qlog"),
    customerName: String(input.customerName || "").trim() || "未指定客户",
    resourceName: String(input.resourceName || "").trim(),
    spec: String(input.spec || "").trim(),
    price: input.price === "" || input.price == null ? null : Number(input.price),
    unit: input.unit || "元 / 台 / 月",
    priceMode: input.priceMode || "含税",
    invoiceType: input.invoiceType || "专票",
    channel: input.channel || "微信报价图",
    sentAt: now(),
    isDemo: Boolean(input.isDemo)
  };
  state.quoteDispatchLogs.unshift(logEntry);
  if (state.quoteDispatchLogs.length > 200) state.quoteDispatchLogs.length = 200;
  persist();
  return logEntry;
}

export function getRecentQuotesForCustomer(customerName, limit = 5) {
  const needle = String(customerName || "").trim().toLowerCase();
  if (!needle) return [];
  return (state.quoteDispatchLogs || [])
    .filter((q) => String(q.customerName || "").trim().toLowerCase() === needle)
    .slice(0, limit);
}

export function saveDealPoc(dealId, poc = {}) {
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) throw new Error("找不到对应商机。");
  deal.poc = {
    status: poc.status || "未安排",
    startAt: poc.startAt || "",
    endAt: poc.endAt || "",
    opsContact: String(poc.opsContact || "").trim(),
    accountNote: String(poc.accountNote || "").trim(),
    resultNote: String(poc.resultNote || "").trim(),
    checklist: {
      accountReady: Boolean(poc.checklist?.accountReady),
      gpuVramVerified: Boolean(poc.checklist?.gpuVramVerified),
      bandwidthMeasured: Boolean(poc.checklist?.bandwidthMeasured),
      customerSigned: Boolean(poc.checklist?.customerSigned)
    }
  };
  deal.updatedAt = now();
  log(deal, `更新试机状态：${deal.poc.status}${deal.poc.endAt ? "（截至 " + deal.poc.endAt + "）" : ""}`);
  if (deal.poc.status === "验收通过") {
    autoAdvanceDealStage(deal, 5, "试机已通过，推进谈判与签约");
  } else if (["预约中", "试机中"].includes(deal.poc.status)) {
    autoAdvanceDealStage(deal, 4, "跟踪试机与验卡结论");
  }
  persist();
  return deal.poc;
}

export function saveDealRegistration(dealId, reg = {}) {
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) throw new Error("找不到对应商机。");
  deal.registration = {
    firstRecommendedAt: reg.firstRecommendedAt || "",
    reportedTo: String(reg.reportedTo || "").trim(),
    protectionDays: reg.protectionDays === "" || reg.protectionDays == null ? 90 : Math.max(0, Number(reg.protectionDays) || 0),
    note: String(reg.note || "").trim(),
    updatedAt: now()
  };
  deal.updatedAt = now();
  log(deal, `更新防跳单报备留痕：报备对象「${deal.registration.reportedTo || "待补"}」· 保护期 ${deal.registration.protectionDays} 天`);
  persist();
  return deal.registration;
}

export function saveResourceCredit(resourceId, credit = {}) {
  const resource = state.resources.find((r) => r.id === resourceId);
  if (!resource) throw new Error("找不到对应货源。");
  resource.supplierCredit = {
    supplyChain: credit.supplyChain || "待确认",
    pocPassRate: credit.pocPassRate || "待确认",
    deliveryPunctuality: credit.deliveryPunctuality || "待确认",
    invoiceCooperation: credit.invoiceCooperation || "待确认"
  };
  resource.updatedAt = now();
  persist();
  return resource.supplierCredit;
}

export function deductResourceStockForDeal(dealId, { resourceId = "", machines = null } = {}) {
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) throw new Error("找不到对应商机。");
  deal.contract = deal.contract || {};
  if (deal.contract.stockDeducted) {
    return {
      skipped: true,
      reason: "already_deducted",
      deducted: Number(deal.contract.stockDeductedQty || 0),
      resourceId: deal.contract.stockDeductedResourceId || ""
    };
  }
  const targetResId = resourceId || deal.primaryResourceId || deal.candidateResourceIds?.[0] || "";
  const resource = state.resources.find((r) => r.id === targetResId);
  if (!resource) return { skipped: true, reason: "no_resource", deducted: 0 };
  const demand = state.demands.find((d) => d.id === deal.demandId);
  const reqQty = Number(machines) > 0
    ? Math.round(Number(machines))
    : Math.max(1, Math.round(deriveContractQuantity(demand, deal.contract.quantity)));
  const before = Math.max(0, Number(resource.rentableMachines ?? resource.stock?.qty ?? 0));
  if (before <= 0) return { skipped: true, reason: "no_stock", deducted: 0, before: 0, after: 0, supplierName: resource.supplierName || "" };

  const deducted = Math.min(before, reqQty);
  const after = Math.max(0, before - deducted);
  const cpm = Math.max(1, Number(resource.cardsPerMachine) || 8);

  resource.rentableMachines = after;
  resource.rentableCards = after * cpm;
  resource.stock = resource.stock || {};
  resource.stock.qty = after;
  if (after === 0) {
    resource.stock.status = "暂不可用";
    resource.stockStatus = "暂不可用";
  }
  resource.updatedAt = now();

  deal.contract.stockDeducted = true;
  deal.contract.stockDeductedQty = deducted;
  deal.contract.stockDeductedResourceId = resource.id;
  deal.contract.stockDeductedAt = dateToday();
  deal.updatedAt = now();

  const supplierName = resource.supplierName || "主货源";
  addFollowUp("deal", deal.id, {
    channel: "系统",
    content: `机器验收交付，已同步从「${supplierName}」可租台数扣减 ${deducted} 台（剩余 ${after} 台）`,
    origin: "库存联动"
  });
  persist();
  return { skipped: false, deducted, before, after, resourceId: resource.id, supplierName };
}

export function computeLeaseEndDate(startDate, months) {
  if (!startDate || !(Number(months) > 0)) return "";
  const match = String(startDate).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let year, month, day;
  if (match) {
    year = Number(match[1]);
    month = Number(match[2]) - 1;
    day = Number(match[3]);
  } else {
    const d = new Date(startDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) return "";
    year = d.getUTCFullYear();
    month = d.getUTCMonth();
    day = d.getUTCDate();
  }
  const totalMonths = year * 12 + month + Math.round(Number(months));
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDay);
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function buildFinancialCsv({ includeDemo = false, role } = {}) {
  const canSeeNet = !role || role === "boss";
  const SETTLED = new Set(["已收付", "已收款", "已付清", "已支付", "已结清"]);
  const esc = (v) => {
    let s = String(v ?? "");
    if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return /[,"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = ["商机名称", "客户", "配对货源", "当前阶段", "状态", "起租日", "租期(月)", "服务费含税(元)", "服务费税率(%)", "待收服务费(元)", "居间人", "同行返佣总额(元)", "待付返佣(元)", "预计税后净收入(元)", "合同到期日", "创建时间"];
  const rows = [headers.map(esc).join(",")];
  (state.deals || []).filter((d) => includeDemo || !d.isDemo).forEach((d) => {
    const customer = state.demands.find((x) => x.id === d.demandId)?.customerName || "";
    const resNames = (d.candidateResourceIds || (d.primaryResourceId ? [d.primaryResourceId] : []))
      .map((id) => state.resources.find((r) => r.id === id)?.supplierName)
      .filter(Boolean)
      .join(" / ");
    const leaseStart = d.contract?.leaseStartAt || "";
    const leaseMonths = d.contract?.leaseMonths || d.contract?.rentMonths || "";
    const feeTaxRate = d.fee?.taxRate ?? "";
    const feeGross = Number(d.fee?.amount || 0);
    const feeNodes = d.fee?.nodes || [];
    const feeReceivable = feeNodes.length
      ? feeNodes.filter((n) => !SETTLED.has(n.status)).reduce((s, n) => s + (Number(n.amount) || 0), 0)
      : (SETTLED.has(d.fee?.status) ? 0 : feeGross);
    const intermediaryNames = (d.intermediaryFees || [])
      .map((e) => state.intermediaries.find((i) => i.id === e.intermediaryId)?.name)
      .filter(Boolean)
      .join(" / ");
    const intGross = (d.intermediaryFees || []).reduce((s, e) => s + (Number(e.fee?.amount ?? e.amount) || 0), 0);
    const intPayable = (d.intermediaryFees || []).reduce((s, e) => {
      const nodes = e.nodes || e.fee?.nodes || [];
      if (nodes.length) return s + nodes.filter((n) => !SETTLED.has(n.status)).reduce((ns, n) => ns + (Number(n.amount) || 0), 0);
      return SETTLED.has(e.status || e.fee?.status) ? s : s + (Number(e.fee?.amount ?? e.amount) || 0);
    }, 0);
    let net = 0;
    try {
      net = Number(dealProfit(d)?.netIncome || 0);
    } catch {
      net = Number(d.profit?.netIncome || 0);
    }
    const leaseEnd = d.contract?.leaseEndAt || computeLeaseEndDate(d.contract?.leaseStartAt, d.contract?.leaseMonths || d.contract?.rentMonths);
    rows.push([
      d.title, customer, resNames, STAGES[d.stage] || d.stage, d.status || "进行中",
      leaseStart, leaseMonths,
      canSeeNet ? feeGross : "***",
      canSeeNet ? feeTaxRate : "***",
      canSeeNet ? feeReceivable : "***",
      intermediaryNames,
      canSeeNet ? intGross : "***",
      canSeeNet ? intPayable : "***",
      canSeeNet ? net : "***",
      leaseEnd, String(d.createdAt || "").slice(0, 10)
    ].map(esc).join(","));
  });
  return "\uFEFF" + rows.join("\r\n");
}

export function saveFishpondPost(input = {}) {
  if (!Array.isArray(state.fishpondPosts)) state.fishpondPosts = [];
  const title = String(input.title || "").trim();
  if (!title) throw new Error("请填写鱼塘帖标题。");
  const old = input.id ? state.fishpondPosts.find((p) => p.id === input.id) : null;
  const time = now();
  const entry = {
    id: old?.id || input.id || makeId("fpost"),
    title: title.slice(0, 120),
    platform: String(input.platform || old?.platform || "小红书").trim(),
    url: String(input.url ?? old?.url ?? "").trim(),
    model: String(input.model ?? old?.model ?? "").trim(),
    note: String(input.note ?? old?.note ?? "").trim(),
    lastCheckedAt: input.lastCheckedAt ?? old?.lastCheckedAt ?? "",
    isDemo: input.isDemo ?? old?.isDemo ?? false,
    createdAt: old?.createdAt || time,
    updatedAt: time
  };
  if (old) {
    const idx = state.fishpondPosts.findIndex((p) => p.id === old.id);
    if (idx !== -1) state.fishpondPosts.splice(idx, 1, entry);
  } else {
    state.fishpondPosts.unshift(entry);
  }
  persist();
  return entry;
}

export function deleteFishpondPost(id) {
  state.fishpondPosts = (state.fishpondPosts || []).filter((p) => p.id !== id);
  persist();
  return true;
}

export function touchFishpondPostChecked(id) {
  const post = (state.fishpondPosts || []).find((p) => p.id === id);
  if (!post) return null;
  post.lastCheckedAt = dateToday();
  post.updatedAt = now();
  persist();
  return post;
}

export function saveFishpondLeads(leads = [], { postId = "", skipExistingLibrary = false } = {}) {
  if (!Array.isArray(state.fishpondLeads)) state.fishpondLeads = [];
  const list = Array.isArray(leads) ? leads : [leads];
  const saved = [];
  const mergedLeads = [];
  let skippedLibraryCount = 0;
  const time = now();
  const todayStr = dateToday();

  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const item = {
      id: raw.id || makeId("flead"),
      leadRole: raw.leadRole === "upstream" ? "upstream" : "downstream",
      upstreamTier: String(raw.upstreamTier || "").trim(),
      upstreamTierLabel: String(raw.upstreamTierLabel || "").trim(),
      isCarrier: Boolean(raw.isCarrier || raw.upstreamTier === "tier_c_carrier"),
      isNewLicense: Boolean(raw.isNewLicense),
      isCarrierPartnerDc: Boolean(raw.isCarrierPartnerDc),
      isClearance: Boolean(raw.isClearance),
      handTier: String(raw.handTier || "").trim(),
      assetOwnership: String(raw.assetOwnership || "待确认").trim() || "待确认",
      deliveryType: String(raw.deliveryType || "").trim(),
      deliveryDate: String(raw.deliveryDate || "").trim(),
      allInFlags: raw.allInFlags && typeof raw.allInFlags === "object"
        ? {
          tax: Boolean(raw.allInFlags.tax),
          power: Boolean(raw.allInFlags.power),
          ib: Boolean(raw.allInFlags.ib),
          ops: Boolean(raw.allInFlags.ops)
        }
        : { tax: raw.priceMode === "含税", power: false, ib: false, ops: false },
      riskLevel: String(raw.riskLevel || "none").trim(),
      riskFlags: Array.isArray(raw.riskFlags) ? raw.riskFlags.slice(0, 8) : [],
      specConflicts: Array.isArray(raw.specConflicts) ? raw.specConflicts.slice(0, 6) : [],
      corpCheckNote: String(raw.corpCheckNote || "").trim(),
      insuredCount: raw.insuredCount != null && Number(raw.insuredCount) > 0 ? Number(raw.insuredCount) : null,
      claimedCards: raw.claimedCards != null && Number(raw.claimedCards) > 0 ? Number(raw.claimedCards) : null,
      regionHint: String(raw.regionHint || "").trim(),
      canVisitDc: Boolean(raw.canVisitDc),
      quoteAmount: raw.quoteAmount != null && Number(raw.quoteAmount) > 0 ? Number(raw.quoteAmount) : null,
      quoteUnit: String(raw.quoteUnit || "").trim(),
      priceMode: String(raw.priceMode || "").trim(),
      taxIncludedEst: raw.taxIncludedEst != null && Number(raw.taxIncludedEst) > 0 ? Number(raw.taxIncludedEst) : null,
      sourceKind: raw.sourceKind || "comment",
      leadSubKind: String(raw.leadSubKind || "").trim(),
      postId: raw.postId || postId || "",
      postTitle: String(raw.postTitle || "").trim(),
      platform: String(raw.platform || "小红书").trim(),
      nickname: String(raw.nickname || raw.contactName || (raw.leadRole === "upstream" ? "上游机房" : "潜客")).trim(),
      buyerUnit: String(raw.buyerUnit || "").trim(),
      winnerCompany: String(raw.winnerCompany || "").trim(),
      agentName: String(raw.agentName || "").trim(),
      contactName: String(raw.contactName || raw.nickname || "").trim(),
      contactRole: String(raw.contactRole || "").trim(),
      contactSource: String(raw.contactSource || "").trim(),
      phone: String(raw.phone || "").trim(),
      wechat: String(raw.wechat || "").trim(),
      email: String(raw.email || "").trim(),
      qq: String(raw.qq || "").trim(),
      whyNowHook: String(raw.whyNowHook || "").trim(),
      signalChannels: Array.isArray(raw.signalChannels) && raw.signalChannels.length
        ? [...new Set(raw.signalChannels.map((s) => String(s || "").trim()).filter(Boolean))]
        : (raw.platform ? [String(raw.platform).trim()] : []),
      isNewArrival: Boolean(raw.isNewArrival),
      matchedResourceId: String(raw.matchedResourceId || "").trim(),
      matchedResourceLabel: String(raw.matchedResourceLabel || "").trim(),
      modelText: String(raw.modelText || "").trim() || "待沟通卡型",
      inheritedFromPost: Boolean(raw.inheritedFromPost),
      machineCount: raw.machineCount != null && Number(raw.machineCount) > 0 ? Number(raw.machineCount) : null,
      totalCards: raw.totalCards != null && Number(raw.totalCards) > 0 ? Number(raw.totalCards) : null,
      rentMonths: raw.rentMonths != null && Number(raw.rentMonths) > 0 ? Number(raw.rentMonths) : null,
      budget: raw.budget != null && Number(raw.budget) > 0 ? Number(raw.budget) : null,
      deadline: String(raw.deadline || "").trim(),
      daysLeft: raw.daysLeft ?? null,
      isExpired: Boolean(raw.isExpired),
      hostReplied: Boolean(raw.hostReplied),
      daysAgo: Number(raw.daysAgo) || 0,
      publishedAt: String(raw.publishedAt || "").trim(),
      metaTime: String(raw.metaTime || "").trim(),
      reachabilityLevel: String(raw.reachabilityLevel || "").trim(),
      reachabilityLabel: String(raw.reachabilityLabel || "").trim(),
      needLevel: raw.needLevel || "normal",
      status: raw.status || "fresh",
      rawText: String(raw.rawText || "").trim(),
      summary: String(raw.summary || raw.rawText || "").trim().slice(0, 140),
      sourceGroup: String(raw.sourceGroup || "").trim(),
      sourceUrl: String(raw.sourceUrl || "").trim(),
      reasonWhyReal: String(raw.reasonWhyReal || "").trim(),
      note: String(raw.note || "").trim(),
      nextFollowAt: String(raw.nextFollowAt || "").trim(),
      contactedAt: String(raw.contactedAt || "").trim(),
      lastVerifiedAt: String(raw.lastVerifiedAt || "").trim(),
      convertedAt: String(raw.convertedAt || "").trim(),
      followLogs: Array.isArray(raw.followLogs) ? clone(raw.followLogs) : [],
      convertedDemandId: String(raw.convertedDemandId || ""),
      convertedResourceId: String(raw.convertedResourceId || ""),
      convertedIntermediaryId: String(raw.convertedIntermediaryId || ""),
      capturedDate: raw.capturedDate || todayStr,
      manualImported: Boolean(raw.manualImported),
      isDemo: Boolean(raw.isDemo),
      createdAt: raw.createdAt || time,
      updatedAt: time
    };

    const existing = state.fishpondLeads.find((cur) => isSameFishpondBuyer(cur, item, postId));
    if (existing) {
      if (item.leadRole === "upstream") {
        existing.leadRole = "upstream";
        if (item.upstreamTier === "tier_a" || !existing.upstreamTier) {
          existing.upstreamTier = item.upstreamTier;
          existing.upstreamTierLabel = item.upstreamTierLabel;
        }
        if (item.isCarrier && !existing.upstreamTier) existing.isCarrier = true;
        if (item.isNewLicense) existing.isNewLicense = true;
        if (item.isCarrierPartnerDc) existing.isCarrierPartnerDc = true;
        if (item.isClearance) existing.isClearance = true;
        if (!existing.regionHint && item.regionHint) existing.regionHint = item.regionHint;
        if (item.canVisitDc) existing.canVisitDc = true;
        if ((!existing.handTier || existing.handTier === "未知") && item.handTier && item.handTier !== "未知") {
          existing.handTier = item.handTier;
        }
        if ((!existing.assetOwnership || existing.assetOwnership === "待确认") && item.assetOwnership && item.assetOwnership !== "待确认") {
          existing.assetOwnership = item.assetOwnership;
        }
        if (item.deliveryType && item.deliveryType !== "现货") existing.deliveryType = item.deliveryType;
        if (!existing.insuredCount && item.insuredCount) existing.insuredCount = item.insuredCount;
        if (!existing.claimedCards && item.claimedCards) existing.claimedCards = item.claimedCards;
        if (item.allInFlags && typeof item.allInFlags === "object") {
          existing.allInFlags = {
            tax: Boolean(existing.allInFlags?.tax || item.allInFlags.tax),
            power: Boolean(existing.allInFlags?.power || item.allInFlags.power),
            ib: Boolean(existing.allInFlags?.ib || item.allInFlags.ib),
            ops: Boolean(existing.allInFlags?.ops || item.allInFlags.ops)
          };
        }
        if (Array.isArray(item.riskFlags) && item.riskFlags.length) {
          existing.riskFlags = [...new Set([...(Array.isArray(existing.riskFlags) ? existing.riskFlags : []), ...item.riskFlags])];
        }
        if (Array.isArray(item.specConflicts) && item.specConflicts.length) {
          existing.specConflicts = [...new Set([...(Array.isArray(existing.specConflicts) ? existing.specConflicts : []), ...item.specConflicts])];
        }
        if (item.riskLevel === "red" || (!existing.riskLevel && item.riskLevel)) {
          existing.riskLevel = item.riskLevel;
        }

        // 跨平台 / 多次报价变动追踪：同口径折算发现明显降价（≥500元/台/月）时自动更新报价并标降价信号
        if (item.quoteAmount != null && Number(item.quoteAmount) > 0) {
          const prevCalc = existing.quoteAmount > 0
            ? calculateUpstreamAllInMonthly({
              quoteAmount: existing.quoteAmount,
              quoteUnit: existing.quoteUnit || "元/台/月",
              priceMode: existing.priceMode || "",
              allInFlags: existing.allInFlags || {},
              modelText: existing.modelText || "",
              regionHint: existing.regionHint || ""
            })
            : { valid: false };
          const nextCalc = calculateUpstreamAllInMonthly({
            quoteAmount: item.quoteAmount,
            quoteUnit: item.quoteUnit || "元/台/月",
            priceMode: item.priceMode || "",
            allInFlags: item.allInFlags || existing.allInFlags || {},
            modelText: item.modelText || existing.modelText || "",
            regionHint: item.regionHint || existing.regionHint || ""
          });
          if (!Array.isArray(existing.priceHistory)) existing.priceHistory = [];
          if (prevCalc.valid && existing.priceHistory.length === 0) {
            existing.priceHistory.push({
              date: existing.capturedDate || todayStr,
              quoteAmount: existing.quoteAmount,
              quoteUnit: existing.quoteUnit || "元/台/月",
              allInMonthly: prevCalc.allInMonthly,
              platform: existing.platform || ""
            });
          }
          if (nextCalc.valid) {
            const lastPt = existing.priceHistory[existing.priceHistory.length - 1];
            if (!lastPt || lastPt.allInMonthly !== nextCalc.allInMonthly || lastPt.date !== todayStr) {
              existing.priceHistory.push({
                date: todayStr,
                quoteAmount: item.quoteAmount,
                quoteUnit: item.quoteUnit || "元/台/月",
                allInMonthly: nextCalc.allInMonthly,
                platform: item.platform || ""
              });
              if (existing.priceHistory.length > 6) existing.priceHistory = existing.priceHistory.slice(-6);
            }
          }
          if (existing.quoteAmount == null) {
            existing.quoteAmount = item.quoteAmount;
            existing.quoteUnit = item.quoteUnit;
            existing.priceMode = item.priceMode;
            existing.taxIncludedEst = item.taxIncludedEst;
          } else if (prevCalc.valid && nextCalc.valid && (prevCalc.allInMonthly - nextCalc.allInMonthly) >= 500) {
            const dropAmount = prevCalc.allInMonthly - nextCalc.allInMonthly;
            const dropPct = Math.round((dropAmount / prevCalc.allInMonthly) * 1000) / 10;
            existing.priceDropInfo = {
              prevAllIn: prevCalc.allInMonthly,
              nextAllIn: nextCalc.allInMonthly,
              dropAmount,
              dropPct,
              updatedAt: todayStr
            };
            existing.quoteAmount = item.quoteAmount;
            existing.quoteUnit = item.quoteUnit;
            existing.priceMode = item.priceMode;
            existing.taxIncludedEst = item.taxIncludedEst;
            existing.isClearance = true;
            const dropHook = `较上次降价 ¥${dropAmount.toLocaleString("zh-CN")}/台/月（-${dropPct}%）`;
            existing.whyNowHook = existing.whyNowHook
              ? `${dropHook}；${existing.whyNowHook}`.slice(0, 120)
              : dropHook;
          }
        }
      }
      if (!existing.phone && item.phone) existing.phone = item.phone;
      if ((!existing.wechat || /^(?:idia-smi|nvidia|smi|vram|nvlink)/i.test(existing.wechat)) && item.wechat && !/^(?:idia-smi|nvidia|smi|vram|nvlink)/i.test(item.wechat)) {
        existing.wechat = item.wechat;
      }
      if (!existing.email && item.email) existing.email = item.email;
      if (!existing.qq && item.qq) existing.qq = item.qq;
      if (!existing.contactRole && item.contactRole) existing.contactRole = item.contactRole;
      if (!existing.contactSource && item.contactSource) existing.contactSource = item.contactSource;
      if (!existing.matchedResourceId && item.matchedResourceId) {
        existing.matchedResourceId = item.matchedResourceId;
        existing.matchedResourceLabel = item.matchedResourceLabel;
      }
      if (Array.isArray(item.signalChannels) && item.signalChannels.length) {
        const mergedCh = [...new Set([...(Array.isArray(existing.signalChannels) ? existing.signalChannels : []), ...item.signalChannels])];
        if (mergedCh.length >= 2) existing.needLevel = "high";
        existing.signalChannels = mergedCh;
      }
      if (item.whyNowHook) {
        if (!existing.whyNowHook) existing.whyNowHook = item.whyNowHook;
        else if (!existing.whyNowHook.includes(item.whyNowHook.slice(0, 12))) {
          existing.whyNowHook = `${existing.whyNowHook}；${item.whyNowHook}`.slice(0, 110);
        }
      }
      if (item.isNewArrival) existing.isNewArrival = true;
      if (!existing.leadSubKind && item.leadSubKind) existing.leadSubKind = item.leadSubKind;
      if (!existing.buyerUnit && item.buyerUnit) existing.buyerUnit = item.buyerUnit;
      if (!existing.winnerCompany && item.winnerCompany) existing.winnerCompany = item.winnerCompany;
      if (!existing.agentName && item.agentName) existing.agentName = item.agentName;
      if (item.reachabilityLevel === "direct_contact" || !existing.reachabilityLevel) {
        existing.reachabilityLevel = item.reachabilityLevel;
        existing.reachabilityLabel = item.reachabilityLabel;
      }
      if ((!existing.contactName || existing.contactName === existing.nickname) && item.contactName) {
        existing.contactName = item.contactName;
      }
      const genericModel = existing.modelText === "待沟通卡型" || existing.modelText === "待确认";
      const incomingSpecific = item.modelText && item.modelText !== "待沟通卡型" && item.modelText !== "待确认";
      if (incomingSpecific && (genericModel || item.modelText.length > existing.modelText.length)) {
        existing.modelText = item.modelText;
        existing.inheritedFromPost = false;
      }
      if (existing.machineCount == null && item.machineCount != null) existing.machineCount = item.machineCount;
      if (existing.totalCards == null && item.totalCards != null) existing.totalCards = item.totalCards;
      if (existing.rentMonths == null && item.rentMonths != null) existing.rentMonths = item.rentMonths;
      if (existing.budget == null && item.budget != null) existing.budget = item.budget;
      if (!existing.deadline && item.deadline) existing.deadline = item.deadline;
      if (existing.daysLeft == null && item.daysLeft != null) existing.daysLeft = item.daysLeft;
      if (!existing.sourceUrl && item.sourceUrl) existing.sourceUrl = item.sourceUrl;
      if (!existing.reasonWhyReal && item.reasonWhyReal) existing.reasonWhyReal = item.reasonWhyReal;
      if (item.needLevel === "high") existing.needLevel = "high";
      if (item.summary && (!existing.summary || existing.summary === existing.rawText.slice(0, 140))) {
        existing.summary = item.summary;
      }
      if (existing.status === "archived" && !item.isExpired && item.status === "fresh") {
        existing.status = "fresh";
        existing.capturedDate = item.capturedDate;
      }
      existing.isDemo = Boolean(existing.isDemo && item.isDemo);
      existing.updatedAt = time;
      if (!mergedLeads.includes(existing)) mergedLeads.push(existing);
      continue;
    }

    // 核对是否已在正式货源库 / 同行库中存在（防重复录源）
    if (item.leadRole === "upstream" && !item.isDemo) {
      const phoneDig = String(item.phone || "").replace(/\D/g, "");
      const wxNorm = String(item.wechat || "").trim().toLowerCase();
      const qqDig = String(item.qq || "").replace(/\D/g, "");
      const entKey = normalizeUpstreamEntityKey(item.winnerCompany || item.nickname || item.contactName);
      let matchedLib = null;
      for (const r of (state.resources || [])) {
        if (!r || r.isDemo) continue;
        const rKey = normalizeUpstreamEntityKey(r.supplierName || "");
        const hitEnt = entKey && entKey.length >= 4 && rKey && rKey === entKey;
        const hitContact = (r.contacts || []).some((c) => {
          const cp = String(c?.phone || "").replace(/\D/g, "");
          const cw = String(c?.wechat || "").trim().toLowerCase();
          const cq = String(c?.qq || "").replace(/\D/g, "");
          return (phoneDig.length >= 7 && cp === phoneDig)
            || (wxNorm.length >= 3 && cw === wxNorm)
            || (qqDig.length >= 5 && cq === qqDig);
        });
        if (hitEnt || hitContact) {
          matchedLib = { type: "resource", name: r.supplierName || "已有货源" };
          break;
        }
      }
      if (!matchedLib) {
        for (const peer of (state.intermediaries || [])) {
          if (!peer || peer.isDemo) continue;
          const pKey = normalizeUpstreamEntityKey(peer.name || "");
          const pp = String(peer.phone || "").replace(/\D/g, "");
          const pw = String(peer.wechat || "").trim().toLowerCase();
          const pq = String(peer.qq || "").replace(/\D/g, "");
          if ((entKey && entKey.length >= 4 && pKey && pKey === entKey)
            || (phoneDig.length >= 7 && pp === phoneDig)
            || (wxNorm.length >= 3 && pw === wxNorm)
            || (qqDig.length >= 5 && pq === qqDig)) {
            matchedLib = { type: "intermediary", name: peer.name || "已有同行" };
            break;
          }
        }
      }
      if (matchedLib) {
        if (skipExistingLibrary) {
          skippedLibraryCount += 1;
          continue;
        }
        item.matchedLibraryType = matchedLib.type;
        item.matchedLibraryName = matchedLib.name;
      }
    }

    state.fishpondLeads.unshift(item);
    saved.push(item);
  }
  if (saved.length || mergedLeads.length) persist();
  Object.defineProperty(saved, "mergedCount", { value: mergedLeads.length, enumerable: false });
  Object.defineProperty(saved, "mergedLeads", { value: mergedLeads, enumerable: false });
  Object.defineProperty(saved, "skippedLibraryCount", { value: skippedLibraryCount, enumerable: false });
  return saved;
}

export function updateFishpondLeadStatus(id, status, patch = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === id);
  if (!lead) return null;
  if (status) lead.status = status;
  if (status === "contacted") {
    const todayStr = dateToday();
    if (!lead.contactedAt) lead.contactedAt = todayStr;
    lead.lastVerifiedAt = todayStr;
  }
  if (patch && typeof patch === "object") {
    Object.assign(lead, patch);
  }
  lead.updatedAt = now();
  persist();
  return lead;
}

export function updateFishpondLeadFields(id, patch = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === id);
  if (!lead) throw new Error("找不到该鱼塘买家记录。");
  if (!patch || typeof patch !== "object") return lead;

  if (Object.prototype.hasOwnProperty.call(patch, "nickname")) {
    const nick = String(patch.nickname ?? "").trim();
    if (!nick) throw new Error("买家称呼不能为空。");
    lead.nickname = nick.slice(0, 80);
  }
  const strKeys = ["contactName", "modelText", "phone", "wechat", "email", "qq", "deadline", "regionHint", "quoteUnit", "priceMode", "upstreamTier", "upstreamTierLabel", "handTier", "assetOwnership", "deliveryType", "deliveryDate", "corpCheckNote"];
  for (const key of strKeys) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      const val = String(patch[key] ?? "").trim();
      lead[key] = key === "modelText" ? (val || "待沟通卡型") : val;
      if (key === "modelText") lead.inheritedFromPost = false;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "canVisitDc")) {
    lead.canVisitDc = Boolean(patch.canVisitDc);
  }
  if (patch.allInFlags && typeof patch.allInFlags === "object") {
    lead.allInFlags = {
      tax: Boolean(patch.allInFlags.tax),
      power: Boolean(patch.allInFlags.power),
      ib: Boolean(patch.allInFlags.ib),
      ops: Boolean(patch.allInFlags.ops)
    };
  }
  const numKeys = [
    ["machineCount", "台数"],
    ["totalCards", "卡数"],
    ["rentMonths", "租期"],
    ["budget", "预算"],
    ["quoteAmount", "报价"],
    ["insuredCount", "参保人数"],
    ["claimedCards", "宣称卡数"]
  ];
  for (const [key, label] of numKeys) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      const raw = patch[key];
      if (raw === "" || raw === null || raw === undefined) {
        lead[key] = null;
      } else {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) throw new Error(`${label}需填写非负数字。`);
        lead[key] = n === 0 ? null : n;
      }
    }
  }
  if (lead.leadRole === "upstream") {
    lead.taxIncludedEst = lead.priceMode === "未税" && Number(lead.quoteAmount) > 0
      ? Math.round(Number(lead.quoteAmount) * 1.13)
      : null;
    const rawComposite = [lead.rawText, lead.summary, lead.note, lead.corpCheckNote].filter(Boolean).join(" ");
    const hasEditedModel = Boolean(lead.modelText && lead.modelText !== "待沟通卡型" && lead.modelText !== "待确认");
    const recalculated = evaluateUpstreamRiskSignals(rawComposite, {
      specText: hasEditedModel ? lead.modelText : rawComposite,
      insuredCount: lead.insuredCount,
      claimedCards: lead.claimedCards || lead.totalCards,
      claimedMachines: lead.machineCount,
      quoteAmount: lead.quoteAmount,
      quoteUnit: lead.quoteUnit || "元/台/月",
      priceMode: lead.priceMode || "",
      allInFlags: lead.allInFlags || {},
      modelText: lead.modelText || "",
      regionHint: lead.regionHint || "",
      deliveryType: lead.deliveryType || undefined,
      assetOwnership: lead.assetOwnership || "待确认"
    });
    lead.riskLevel = recalculated.riskLevel;
    lead.riskFlags = recalculated.riskFlags;
    lead.specConflicts = recalculated.specConflicts;
  }
  lead.updatedAt = now();
  persist();
  return lead;
}

export function addFishpondLeadNote(id, { text = "", nextFollowAt } = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === id);
  if (!lead) throw new Error("找不到该鱼塘买家记录。");
  const cleanText = String(text || "").trim();
  const hasNext = nextFollowAt !== undefined;
  if (!cleanText && !hasNext) throw new Error("请填写跟进备注或选择下次回访日期。");

  if (!Array.isArray(lead.followLogs)) lead.followLogs = [];
  const todayStr = dateToday();
  if (cleanText) {
    lead.note = cleanText.slice(0, 300);
    lead.followLogs.unshift({
      id: makeId("flog"),
      text: cleanText.slice(0, 300),
      date: todayStr,
      createdAt: now()
    });
    if (lead.followLogs.length > 30) lead.followLogs.length = 30;
    lead.lastVerifiedAt = todayStr;
  }
  if (hasNext) {
    const cleanDate = String(nextFollowAt || "").trim();
    if (cleanDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      throw new Error("回访日期格式不正确。");
    }
    lead.nextFollowAt = cleanDate;
  }
  lead.updatedAt = now();
  persist();
  return lead;
}

export function markFishpondLeadContacted(id, { followInDays = 2, today = dateToday() } = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === id);
  if (!lead) return null;
  const prevSnapshot = {
    status: lead.status || "fresh",
    contactedAt: lead.contactedAt || "",
    lastVerifiedAt: lead.lastVerifiedAt || "",
    nextFollowAt: lead.nextFollowAt || ""
  };
  if (lead.status !== "converted") {
    lead.status = "contacted";
  }
  if (!lead.contactedAt) {
    lead.contactedAt = today;
  }
  lead.lastVerifiedAt = today;
  if (!lead.nextFollowAt && Number(followInDays) > 0) {
    lead.nextFollowAt = addDaysIso(today, followInDays);
  }
  lead.updatedAt = now();
  persist();
  return { lead, prevSnapshot };
}

export function deleteFishpondLead(id) {
  state.fishpondLeads = (state.fishpondLeads || []).filter((l) => l.id !== id);
  persist();
  return true;
}

export function purgeDirtyFishpondLeads({ today = dateToday(), blockedNames = null } = {}) {
  const before = Array.isArray(state.fishpondLeads) ? state.fishpondLeads.length : 0;
  if (!before) return 0;
  let healedAny = false;
  const kept = [];
  for (const raw of state.fishpondLeads) {
    if (!raw) continue;
    if (raw.status === "converted" || raw.status === "contacted") {
      kept.push(raw);
      continue;
    }
    if (isStaleOrMediaDirtyLead(raw, { today, blockedNames })) continue;
    const healed = healFishpondLeadRecord(raw, { today });
    if (healed.phone !== raw.phone || healed.deadline !== raw.deadline) healedAny = true;
    kept.push(healed);
  }
  const removed = before - kept.length;
  if (removed > 0 || healedAny) {
    state.fishpondLeads = kept;
    persist();
  }
  return removed;
}

export function linkFishpondLeadToDemand(leadId, demandId, overrides = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === leadId);
  if (!lead) throw new Error("找不到该鱼塘潜客线索。");
  const demand = (state.demands || []).find((d) => d.id === demandId);
  if (!demand) throw new Error("找不到要归并的目标客户需求。");

  const finalContactName = String(overrides.contactName ?? lead.contactName ?? lead.nickname ?? "").trim();
  const finalPhone = String(overrides.phone ?? lead.phone ?? "").trim();
  const finalWechat = String(overrides.wechat ?? lead.wechat ?? "").trim();
  const finalEmail = String(overrides.email ?? lead.email ?? "").trim();
  const finalQq = String(overrides.qq ?? lead.qq ?? "").trim();
  const finalModel = String(overrides.modelText ?? lead.modelText ?? "").trim();
  const finalMachines = overrides.machineCount !== undefined ? (Number(overrides.machineCount) || null) : lead.machineCount;
  const finalBudget = overrides.budget !== undefined ? (Number(overrides.budget) || null) : lead.budget;

  if (!Array.isArray(demand.contacts)) demand.contacts = [];
  const hasPhone = finalPhone && demand.contacts.some((c) => c.phone === finalPhone);
  const hasWechat = finalWechat && demand.contacts.some((c) => c.wechat === finalWechat);
  const hasEmail = finalEmail && demand.contacts.some((c) => c.email === finalEmail);
  const hasQq = finalQq && demand.contacts.some((c) => c.qq === finalQq);
  if ((finalPhone && !hasPhone) || (finalWechat && !hasWechat) || (finalEmail && !hasEmail) || (finalQq && !hasQq)) {
    demand.contacts.push({
      name: finalContactName || "联系人",
      phone: finalPhone,
      wechat: finalWechat,
      email: finalEmail,
      qq: finalQq,
      preferredChannel: finalPhone ? "电话" : (finalEmail ? "邮箱" : (finalWechat ? "微信" : "QQ"))
    });
  }
  demand.updatedAt = now();

  const noteBits = [
    `【鱼塘归并 · ${fishpondLeadChannel(lead)}】`,
    finalModel ? `咨询 ${finalModel}` : "",
    finalMachines ? `${finalMachines}台` : "",
    finalBudget ? `预算 ¥${Number(finalBudget).toLocaleString("zh-CN")}` : "",
    lead.note || lead.summary || lead.rawText || ""
  ].filter(Boolean).join(" ");

  addFollowUp("demand", demand.id, {
    channel: "鱼塘归并",
    content: noteBits.slice(0, 260),
    origin: "鱼塘归并"
  });

  lead.status = "converted";
  lead.convertedDemandId = demand.id;
  lead.convertedAt = dateToday();
  lead.nextFollowAt = "";
  lead.updatedAt = now();
  persist();
  return demand;
}

export function convertFishpondLeadToDemand(leadId, overrides = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === leadId);
  if (!lead) throw new Error("找不到该鱼塘潜客线索。");
  if (lead.convertedDemandId && !overrides.forceNew) {
    const existing = state.demands.find((d) => d.id === lead.convertedDemandId);
    if (existing) return existing;
  }
  const isPublicProcurement = lead.sourceKind === "tender"
    || lead.sourceKind === "web_lead"
    || lead.leadSubKind === "bid_winner"
    || lead.leadSubKind === "gov_tender"
    || /ccgp\.gov\.cn|招采|中标|公开采购|算力券/.test(`${lead.sourceUrl || ""} ${lead.platform || ""}`);
  const sourceLabel = isPublicProcurement
    ? "公开采购"
    : (lead.sourceKind === "group_warm" ? "聊天文本" : "社媒鱼塘");
  const finalContactName = String(overrides.contactName ?? lead.contactName ?? "").trim();
  const finalPhone = String(overrides.phone ?? lead.phone ?? "").trim();
  const finalWechat = String(overrides.wechat ?? lead.wechat ?? "").trim();
  const finalEmail = String(overrides.email ?? lead.email ?? "").trim();
  const finalQq = String(overrides.qq ?? lead.qq ?? "").trim();
  if (!hasAnyContact({ phone: finalPhone, email: finalEmail, wechat: finalWechat, qq: finalQq })) {
    throw new Error("请先补全电话、邮箱、微信号或 QQ 号后再转入正式需求。");
  }
  const contacts = [{
    name: finalContactName,
    phone: finalPhone,
    wechat: finalWechat,
    email: finalEmail,
    qq: finalQq,
    preferredChannel: finalPhone ? "电话" : (finalEmail ? "邮箱" : (finalWechat ? "微信" : "QQ"))
  }];
  const demand = saveDemand({
    customerName: String(overrides.customerName || lead.nickname || lead.contactName || "鱼塘潜客").trim(),
    source: sourceLabel,
    sourceGroup: lead.sourceGroup || lead.platform || "",
    modelText: overrides.modelText ?? lead.modelText ?? "",
    machineCount: overrides.machineCount !== undefined ? (Number(overrides.machineCount) || null) : (lead.machineCount ?? null),
    totalCards: overrides.totalCards !== undefined ? (Number(overrides.totalCards) || null) : (lead.totalCards ?? null),
    rentMonths: overrides.rentMonths !== undefined ? (Number(overrides.rentMonths) || null) : (lead.rentMonths ?? null),
    budget: overrides.budget !== undefined ? (Number(overrides.budget) || null) : (lead.budget ?? null),
    budgetPeriod: overrides.budgetPeriod || ((lead.sourceKind === "tender" || lead.sourceKind === "web_lead") ? "总价" : "月"),
    budgetTaxIncluded: true,
    bidDeadline: overrides.deadline ?? lead.deadline ?? "",
    invoiceRequirement: lead.sourceKind === "tender" ? "专票" : "不限",
    purpose: overrides.purpose || [lead.platform ? `来自${lead.platform}` : "", lead.note || lead.summary || lead.rawText].filter(Boolean).join("：").slice(0, 140),
    contacts,
    status: "待核验",
    isDemo: Boolean(lead.isDemo)
  });
  lead.status = "converted";
  lead.convertedDemandId = demand.id;
  lead.convertedAt = dateToday();
  lead.nextFollowAt = "";
  lead.updatedAt = now();
  persist();
  return demand;
}

export function convertFishpondLeadToResource(leadId, overrides = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === leadId);
  if (!lead) throw new Error("找不到该上游机房线索。");
  if (lead.convertedResourceId && !overrides.forceNew) {
    const existing = state.resources.find((r) => r.id === lead.convertedResourceId);
    if (existing) return existing;
  }
  const supplierName = String(overrides.supplierName || lead.nickname || lead.contactName || "上游机房").trim();
  const modelText = String(overrides.modelText ?? lead.modelText ?? "").trim() || "待核实型号";
  const finalContactName = String(overrides.contactName ?? lead.contactName ?? lead.nickname ?? "").trim();
  const finalPhone = String(overrides.phone ?? lead.phone ?? "").trim();
  const finalWechat = String(overrides.wechat ?? lead.wechat ?? "").trim();
  const finalEmail = String(overrides.email ?? lead.email ?? "").trim();
  const finalQq = String(overrides.qq ?? lead.qq ?? "").trim();
  if (!hasAnyContact({ phone: finalPhone, email: finalEmail, wechat: finalWechat, qq: finalQq })) {
    throw new Error("请先补全电话、邮箱、微信号或 QQ 号后再转入正式货源库。");
  }
  const contacts = [{
    name: finalContactName || "机房对接人",
    phone: finalPhone,
    wechat: finalWechat,
    email: finalEmail,
    qq: finalQq,
    preferredChannel: finalPhone ? "电话" : (finalEmail ? "邮箱" : (finalWechat ? "微信" : "QQ"))
  }];
  const regionRaw = String(overrides.region ?? lead.regionHint ?? "").trim();
  const regionObj = typeof overrides.region === "object" && overrides.region
    ? overrides.region
    : normalizeRegionRecord(regionRaw || "");
  const machines = overrides.rentableMachines !== undefined
    ? (Number(overrides.rentableMachines) || null)
    : (Number(lead.machineCount) || null);
  const cardsPerMachine = Number(overrides.cardsPerMachine) || 8;
  const totalCards = overrides.rentableCards !== undefined
    ? (Number(overrides.rentableCards) || null)
    : (Number(lead.totalCards) || (machines ? machines * cardsPerMachine : null));
  const isWrittenConfirmed = overrides.evidenceBasis === "书面材料" || overrides.stockConfirmMethod === "书面材料";
  const isManuallyConfirmed = Boolean(overrides.manuallyConfirmed) || overrides.evidenceBasis === "人工已确认" || isWrittenConfirmed;
  const quoteAmount = overrides.quoteAmount !== undefined
    ? (Number(overrides.quoteAmount) || null)
    : (Number(lead.quoteAmount) || null);
  const quoteUnit = String(overrides.quoteUnit || lead.quoteUnit || "元/台/月").trim();
  const rawPriceMode = overrides.priceMode !== undefined ? overrides.priceMode : lead.priceMode;
  const priceMode = String(rawPriceMode || (isManuallyConfirmed ? "含税" : "待确认")).trim();
  const taxIncluded = priceMode === "含税";
  const invoiceType = String(overrides.invoiceType || (isManuallyConfirmed ? (taxIncluded ? "专票" : "待补") : "待补")).trim();
  const feeInclusions = overrides.feeInclusions && typeof overrides.feeInclusions === "object"
    ? { ...overrides.feeInclusions }
    : {
      electricityIncluded: Boolean(lead.allInFlags?.power),
      ibIncluded: Boolean(lead.allInFlags?.ib),
      opsIncluded: Boolean(lead.allInFlags?.ops)
    };
  const allInPreview = quoteAmount
    ? calculateUpstreamAllInMonthly({
      quoteAmount,
      quoteUnit,
      priceMode,
      allInFlags: {
        tax: taxIncluded,
        power: feeInclusions.electricityIncluded,
        ib: feeInclusions.ibIncluded,
        ops: feeInclusions.opsIncluded
      },
      modelText,
      regionHint: regionRaw,
      deliveryType: lead.deliveryType || "现货",
      cardsPerMachine
    })
    : { valid: false };
  // 证据等级分流：公开来源待核默认不得凭 tier_a 自动写入「一手直签」
  const ownershipDefault = isManuallyConfirmed
    ? (lead.handTier === "一手" ? "一手直签" : (lead.handTier === "二手" || lead.handTier === "三手" ? "渠道代维" : "待确认"))
    : (lead.handTier === "二手" || lead.handTier === "三手" ? "渠道代维" : "待确认");
  const todayStr = dateToday();
  const stockConfirmMethod = isWrittenConfirmed ? "书面材料" : (isManuallyConfirmed ? "口头确认" : "待确认");
  const confirmedAt = isManuallyConfirmed ? String(overrides.confirmedAt || todayStr) : "";
  const validUntil = isManuallyConfirmed ? String(overrides.validUntil || addDaysIso(confirmedAt, 7)) : "";
  const stockSourceType = isWrittenConfirmed ? "书面证明" : (isManuallyConfirmed ? "人工确认" : "公开来源（待核验）");
  const quoteSourceType = isWrittenConfirmed ? "书面证明" : (isManuallyConfirmed ? "人工确认" : "公开来源（待核验）");
  const autoQuoteNote = allInPreview.valid && (allInPreview.additions.length > 0 || allInPreview.unitConverted)
    ? `鱼塘原报 ${quoteAmount}${quoteUnit}（${priceMode}），折全包同口径约 ¥${allInPreview.allInMonthly.toLocaleString("zh-CN")}/台/月`
    : (isManuallyConfirmed ? "来自鱼塘上游寻源（已核实）" : "来自鱼塘公开来源（待核验）");
  const quotes = quoteAmount ? [{
    id: makeId("quote"),
    amount: quoteAmount,
    unit: quoteUnit,
    priceMode,
    taxIncluded,
    taxRate: taxIncluded ? 13 : 0,
    invoiceType,
    sourceType: quoteSourceType,
    validUntil,
    note: overrides.quoteNote || autoQuoteNote
  }] : [];

  const finalOwnership = overrides.ownership || ownershipDefault;
  const finalSourceTier = overrides.sourceTier
    || (finalOwnership === "一手直签"
      ? "一手直签"
      : (finalOwnership === "渠道代维" ? "核心渠道" : "公开来源待核"));

  const resource = saveResource({
    supplierName,
    ownership: finalOwnership,
    sourceTier: finalSourceTier,
    handTier: lead.handTier || "未知",
    assetOwnership: overrides.assetOwnership || lead.assetOwnership || "待确认",
    deliveryType: lead.deliveryType || "现货",
    insuredCount: lead.insuredCount ?? null,
    claimedCards: lead.claimedCards ?? null,
    upstreamRiskLevel: lead.riskLevel || "none",
    upstreamRiskFlags: Array.isArray(lead.riskFlags) ? [...lead.riskFlags] : [],
    feeInclusions,
    sourceGroup: lead.sourceGroup || lead.platform || "找客鱼塘上游",
    serviceType: overrides.serviceType || "GPU整机租赁",
    modelText,
    region: regionObj,
    cardsPerMachine,
    rentableMachines: machines,
    rentableCards: totalCards,
    stockConfirmMethod,
    stock: {
      qty: machines ? `${machines}台` : (totalCards ? `${totalCards}卡` : "待核实空机数"),
      confirmedAt,
      validUntil,
      sourceType: stockSourceType,
      note: [
        lead.upstreamTierLabel || "",
        lead.deliveryType === "远期期货" ? "远期期货" : "",
        lead.canVisitDc ? "支持实地看机房" : "",
        lead.insuredCount ? `参保${lead.insuredCount}人` : "",
        lead.note || lead.summary || ""
      ].filter(Boolean).join(" · ").slice(0, 180)
    },
    quotes,
    contacts,
    listingStatus: "上架可用",
    isDemo: Boolean(lead.isDemo)
  });

  lead.status = "converted";
  lead.convertedResourceId = resource.id;
  lead.convertedAt = todayStr;
  if (isManuallyConfirmed) lead.lastVerifiedAt = todayStr;
  lead.nextFollowAt = "";
  lead.updatedAt = now();
  persist();
  return resource;
}

export function convertFishpondLeadToIntermediary(leadId, overrides = {}) {
  const lead = (state.fishpondLeads || []).find((l) => l.id === leadId);
  if (!lead) throw new Error("找不到该上游渠道线索。");
  if (lead.convertedIntermediaryId && !overrides.forceNew) {
    const existing = state.intermediaries.find((i) => i.id === lead.convertedIntermediaryId);
    if (existing) return existing;
  }
  const name = String(overrides.name || lead.nickname || lead.contactName || "上游合作同行").trim();
  const contact = String(overrides.contact || lead.contactName || lead.nickname || "").trim();
  const phone = String(overrides.phone ?? lead.phone ?? "").trim();
  const wechat = String(overrides.wechat ?? lead.wechat ?? "").trim();
  const email = String(overrides.email ?? lead.email ?? "").trim();
  const qq = String(overrides.qq ?? lead.qq ?? "").trim();
  const specialtyTags = String(overrides.specialtyTags || [lead.modelText, lead.regionHint].filter(Boolean).join(" / ")).trim();
  const peer = saveIntermediary({
    name,
    type: overrides.type || (/(?:公司|中心|智算|科技|数据|算力|网络)/.test(name) ? "公司" : "个人"),
    channelRole: overrides.channelRole || "上游找货同行",
    contact,
    phone,
    wechat,
    email,
    qq,
    specialtyTags,
    sourceGroup: lead.sourceGroup || lead.platform || "找客鱼塘上游",
    notes: String(overrides.notes || [lead.upstreamTierLabel, lead.note || lead.summary || lead.rawText].filter(Boolean).join("：")).slice(0, 200),
    isDemo: Boolean(lead.isDemo)
  });
  lead.status = "converted";
  lead.convertedIntermediaryId = peer.id;
  lead.convertedAt = dateToday();
  lead.nextFollowAt = "";
  lead.updatedAt = now();
  persist();
  return peer;
}

export function saveXhsPublishLog(entry = {}) {
  if (!Array.isArray(state.fishpondXhsLogs)) state.fishpondXhsLogs = [];
  const record = {
    id: entry.id || makeId("xhslog"),
    sourceId: String(entry.sourceId || "").trim(),
    modelText: String(entry.modelText || "算力整机").trim(),
    template: String(entry.template || "memo").trim(),
    theme: String(entry.theme || "paper").trim(),
    title: String(entry.title || "").trim().slice(0, 120),
    publishedAt: String(entry.publishedAt || dateToday()).slice(0, 10),
    isDemo: Boolean(entry.isDemo),
    createdAt: now()
  };
  state.fishpondXhsLogs.unshift(record);
  if (state.fishpondXhsLogs.length > 100) state.fishpondXhsLogs.length = 100;
  persist();
  return record;
}

export function deleteXhsPublishLog(id) {
  state.fishpondXhsLogs = (state.fishpondXhsLogs || []).filter((item) => item.id !== id);
  persist();
  return true;
}

export { calculateProfit };

export const platformData = {
  state,
  makeId,
  saveDemand,
  saveResource,
  saveAttachment,
  saveDeal,
  updateDealStage,
  reopenDeal,
  addFollowUp,
  saveQuote,
  saveFee,
  saveIntermediaryFee,
  saveIntermediary,
  saveMatch,
  evaluateMatch,
  computeSpreadHint,
  computeResourceSpreadMetric,
  attachResourceToDeal,
  saveIntentEvent,
  getResourceMissingFields,
  getDemandMissingFields,
  buildResourceFollowUpText,
  buildDemandFollowUpText,
  buildGroupSourcingText,
  buildMultiNodeCompareText,
  buildInternalSettlementText,
  buildIntermediarySettlementText,
  buildDealFollowUpText,
  buildCustomerQuoteText,
  computeQuickFollowUpDate,
  getDealLastActivityAt,
  isStaleDeal,
  getStaleDeals,
  isDemandUntouched,
  findDuplicateRecords,
  mergeBatchLeadIntoExisting,
  getEntityProfile,
  buildDailyBriefText,
  convertComputeUnitPrices,
  DEFAULT_QUICK_PHRASES,
  createDealFromMatch,
  addEvidence,
  deleteDemand,
  deleteResource,
  deleteDeal,
  deleteIntermediary,
  renewResourceValidity,
  setResourceListingStatus,
  saveScreenshotEvidence,
  uploadScreenshotEvidence,
  deleteEvidence,
  clearLocalBusinessState,
  flushCloudSyncKeepalive,
  isCloudSyncEnabled,
  saveContact,
  deleteContact,
  getAllContacts,
  recordQuoteDispatch,
  getRecentQuotesForCustomer,
  saveDealPoc,
  saveDealRegistration,
  saveResourceCredit,
  deductResourceStockForDeal,
  computeLeaseEndDate,
  deriveContractQuantity,
  formatLocalDate,
  dateToday,
  buildFinancialCsv,
  calculateProfit,
  reverseCalculateDeal,
  getCloudRev,
  changeTaxConfig,
  saveModelCatalog,
  saveSpecBenchmark,
  resetSpecBenchmark,
  retryPersist,
  resetDemo,
  exportBackupData,
  importBackupData,
  formatFieldLabel,
  formatFieldValue,
  getDealProfit,
  getStockStatus,
  getQuoteStatus,
  saveFishpondPost,
  deleteFishpondPost,
  touchFishpondPostChecked,
  saveFishpondLeads,
  updateFishpondLeadStatus,
  updateFishpondLeadFields,
  addFishpondLeadNote,
  markFishpondLeadContacted,
  linkFishpondLeadToDemand,
  deleteFishpondLead,
  purgeDirtyFishpondLeads,
  convertFishpondLeadToDemand,
  convertFishpondLeadToResource,
  convertFishpondLeadToIntermediary,
  saveXhsPublishLog,
  deleteXhsPublishLog
};
