import { reactive, watch } from "vue";
import { DEFAULT_TAX_CONFIG, calculateProfit, calculateQuoteGross, calculateQuoteNetAndTax } from "./calculations.js";

const STORAGE_KEY = "算力整合平台-v2.2";
const LEGACY_KEY = "cuohe-test-v1";
const STAGES = ["有需求", "找货源", "上游报价", "报给下游", "试机/看机房", "谈判", "签约", "交付", "服务费结算"];
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

// 字典版本：v3 补全主流品牌（AMD/Intel/景嘉微/象帝先/平头哥 + 整机品牌字典）；v2 按知识库核验修正层级与型号
export const CATALOG_VERSION = 3;
export const DEFAULT_MODEL_CATALOG = {
  GPU: {
    NVIDIA: {
      Hopper: ["H200 SXM 141G", "H200 NVL 141G", "H100 SXM 80G", "H100 PCIe 80G", "H100 NVL 94G", "H800 SXM 80G", "H800 PCIe 80G", "H20 96G", "H20 141G"],
      Blackwell: ["B200 180G", "B100 192G", "GB200 NVL72", "RTX 5090"],
      Ampere: ["A100 40G SXM", "A100 80G SXM", "A100 80G PCIe", "A800 40G", "A800 80G", "A30", "A10"],
      Ada: ["RTX 4090 24G", "RTX 4090D", "L20 48G", "L40 48G", "L40S", "L4"],
      消费级: ["RTX 3090 24G", "RTX 3080", "RTX 4080"]
    },
    AMD: { Instinct: ["MI355X 288G", "MI350X 288G", "MI325X 256G", "MI300X 192G", "MI250 128G", "MI210 64G"] },
    Intel: { Gaudi: ["Gaudi 3 128G", "Gaudi 2 96G"], "数据中心 GPU": ["Flex 170 16G", "Max 1100 48G"] },
    景嘉微: { JM9: ["JM9271", "JM9231"], JM7: ["JM7200"], JM11: ["JY1032 64G", "JY1008 16G"] },
    象帝先: { 天钧: ["天钧一号", "天钧二号", "天钧三号"] },
    其他: { 其他: ["其他"] }
  },
  NPU: {
    华为昇腾: {
      "Atlas A2（910B）": ["Atlas 800T A2 训练服务器", "Atlas 800I A2 推理服务器 32G", "Atlas 800I A2 推理服务器 64G", "Atlas 300I A2", "910B 32G", "910B 64G"],
      "Atlas A3（910C）": ["Atlas 800T A3 超节点", "Atlas 800I A3 超节点", "Atlas 900 A3 SuperPoD", "910C"],
      "Atlas 训练（910）": ["Atlas 800 训练服务器 9000", "Atlas 800 训练服务器 9010", "Atlas 300T 训练卡", "910"],
      "Atlas 推理（310P）": ["Atlas 300I Pro", "Atlas 300I Duo", "Atlas 300V Pro", "310P"]
    },
    寒武纪: { 思元: ["思元 590", "思元 370-S4 24G", "思元 370-S8 48G", "思元 270"] },
    海光: { 深算: ["K100", "K100-AI 64G", "BW1000 64G"] },
    沐曦: { 曦云: ["C500", "C550"], 曦思: ["N100"] },
    摩尔线程: { MTT: ["S4000", "S3000", "S80"] },
    天数智芯: { 天垓: ["天垓 100", "天垓 150"], 智铠: ["智铠 100"] },
    燧原: { 云燧: ["T20", "T21", "i20", "S60 48G"] },
    壁仞: { 壁砺: ["BR100", "BR104"] },
    昆仑芯: { 昆仑: ["P800 96G", "R200"] },
    平头哥: { 含光: ["含光 800"] },
    其他: { 其他: ["其他"] }
  }
};

// 算力服务器整机 / 板卡品牌（市面主流，可选填）
export const SERVER_BRANDS = ["浪潮", "新华三", "联想", "中科曙光", "超聚变", "中兴", "华为", "宝德", "同方", "长城", "技嘉", "华硕", "微星", "戴尔", "慧与", "超微", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台", "其他"];

// 客户口径品牌（芯片品牌 + 整机/板卡品牌合并去重；客户沟通以品牌为主）
export const CUSTOMER_BRANDS = [...new Set(["NVIDIA", "AMD", "Intel", "华为昇腾", "寒武纪", "海光", "沐曦", "摩尔线程", "天数智芯", "燧原", "壁仞", "昆仑芯", "平头哥", "景嘉微", "象帝先", ...SERVER_BRANDS])];

// 旧记录型号 → 新字典映射（迁移用；未命中者落「其他+自定义文本」，原文不丢）
const MODEL_UPGRADE_RENAMES = {
  NVIDIA: {
    A100: { model: "A100 80G SXM" }, A800: { model: "A800 80G" },
    B200: { model: "B200 180G" }, B100: { model: "B100 192G" },
    "RTX 4090": { model: "RTX 4090 24G" }, "RTX 3090": { model: "RTX 3090 24G" },
    L20: { model: "L20 48G" }, L40: { model: "L40 48G" },
    "RTX 5090": { model: "RTX 5090", productLine: "Blackwell" }
  },
  华为昇腾: {
    "910B": { model: "910B 64G", productLine: "Atlas A2（910B）" },
    "910C": { model: "910C", productLine: "Atlas A3（910C）" },
    "310P": { model: "310P", productLine: "Atlas 推理（310P）" },
    "910": { model: "910", productLine: "Atlas 训练（910）" }
  },
  寒武纪: { 590: { model: "思元 590" } },
  摩尔线程: { S4000: { model: "S4000", productLine: "MTT" } },
  天数智芯: { 天垓: { model: "天垓 100", productLine: "天垓" } },
  燧原: { 云燧: { model: "T20", productLine: "云燧" } }
};

// 地域字典（省市 + 自定义标签；地域中立，不预设业务重心）
export const REGION_CATALOG = {
  北京市: ["北京市"], 上海市: ["上海市"], 天津市: ["天津市"], 重庆市: ["重庆市"],
  广东省: ["广州市", "深圳市", "东莞市", "佛山市"], 江苏省: ["南京市", "苏州市", "无锡市"],
  浙江省: ["杭州市", "宁波市", "温州市"], 山东省: ["济南市", "青岛市"],
  四川省: ["成都市", "绵阳市"], 湖北省: ["武汉市"], 湖南省: ["长沙市"],
  陕西省: ["西安市"], 河南省: ["郑州市"], 河北省: ["石家庄市", "张家口市", "廊坊市"],
  福建省: ["福州市", "厦门市"], 安徽省: ["合肥市"], 辽宁省: ["沈阳市", "大连市"],
  吉林省: ["长春市"], 黑龙江省: ["哈尔滨市"], 山西省: ["太原市"], 江西省: ["南昌市"],
  广西壮族自治区: ["南宁市"], 云南省: ["昆明市"], 贵州省: ["贵阳市"], 甘肃省: ["兰州市"],
  海南省: ["海口市", "三亚市"], 内蒙古自治区: ["呼和浩特市", "包头市", "乌兰察布市"],
  宁夏回族自治区: ["银川市", "中卫市"], 新疆维吾尔自治区: ["乌鲁木齐市", "克拉玛依市", "哈密市"],
  西藏自治区: ["拉萨市"], 青海省: ["西宁市"],
  港澳台: ["香港", "澳门", "台北"], 海外: ["新加坡", "其他海外"]
};

// 业务线统一命名（跨页一致）
export const SERVICE_TYPES = ["裸金属整机", "服务器租赁", "卡时服务", "卡月服务", "算力机柜租赁"];
export const DEMAND_SOURCES = ["手动", "公开采购", "聊天文本", "转介绍", "中介介绍"];
export const INTERMEDIARY_FEE_STATUSES = ["未约定", "已约定·待支付", "部分支付", "已付清", "争议"];
export const QUOTE_UNITS = ["元 / 台 / 月", "元 / 卡 / 月", "元 / 卡 / 小时", "元 / 柜 / 月", "元 / 一次性"];
export const FEE_UNITS = ["元 / 单", "元 / 月", "元 / 一次性"];

function catalogHas(catalog, category, brand, line, model) {
  const models = catalog?.[category]?.[brand]?.[line];
  return Array.isArray(models) && models.includes(model);
}

function upgradeRecordModel(record, catalog) {
  if (!record || !record.model || record.model === "其他") return;
  const category = record.category || "GPU";
  const brand = record.brand || "";
  if (catalogHas(catalog, category, brand, record.productLine, record.model)) return;
  const rename = MODEL_UPGRADE_RENAMES[brand]?.[record.model];
  if (rename) {
    const line = rename.productLine || record.productLine;
    if (catalogHas(catalog, category, brand, line, rename.model)) {
      record.productLine = line;
      record.model = rename.model;
      return;
    }
  }
  record.customModel = record.customModel || record.model;
  record.productLine = "其他";
  record.model = "其他";
}

function renameSubstitutes(list, brand) {
  if (!Array.isArray(list)) return list;
  return list.map((name) => MODEL_UPGRADE_RENAMES[brand]?.[name]?.model || name);
}

// 升级字典：新默认为基；旧字典里「默认没有的品牌」（老板自定义）原样保留
function upgradeCatalog(oldCatalog) {
  const merged = clone(DEFAULT_MODEL_CATALOG);
  for (const [category, brands] of Object.entries(oldCatalog || {})) {
    for (const [brand, lines] of Object.entries(brands || {})) {
      if (!merged[category]?.[brand]) {
        merged[category] = { ...(merged[category] || {}), [brand]: clone(lines) };
      }
    }
  }
  return merged;
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();
const dateToday = () => now().slice(0, 10);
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
    settings: { demoBanner: true, migratedFrom: null, saveStatus: "saved", modelCatalog: clone(DEFAULT_MODEL_CATALOG), catalogVersion: CATALOG_VERSION, defaultRegion: "" },
    taxConfig: clone(DEFAULT_TAX_CONFIG),
    role: "me"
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
  result.role = legacy.role === "boss" ? "boss" : "me";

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
  ["demands", "resources", "deals", "intermediaries", "matches", "followups", "evidence", "attachments", "fieldHistory"].forEach((key) => {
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
    catalogVersion: CATALOG_VERSION
  };
  result.taxConfig = {
    ...clone(DEFAULT_TAX_CONFIG),
    ...(value.taxConfig || {}),
    defaults: { ...clone(DEFAULT_TAX_CONFIG.defaults), ...(value.taxConfig?.defaults || {}) }
  };
  result.role = value.role === "boss" ? "boss" : "me";
  return result;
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
  return migrateLegacy(readLegacy());
}

export const state = reactive(initialState());

function persist() {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    if (state.settings.saveStatus === "failed") state.settings.saveStatus = "saved";
  } catch {
    state.settings.saveStatus = "failed";
  }
}

export function retryPersist() {
  persist();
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
  const attachment = {
    id: input.id || makeId("attachment"),
    entityType,
    entityId,
    name: String(input.name || "未命名附件").slice(0, 180),
    size: Number(input.size) || 0,
    type: input.type || "application/octet-stream",
    contentDataUrl: String(input.contentDataUrl || ""),
    uploadedBy: actor(),
    uploadedAt: now(),
    isDemo: entity.isDemo
  };
  if (attachment.size > MAX_ATTACHMENT_BYTES) throw new Error("演示工作台附件上限为2MB，请压缩文件后重试。");
  if (!attachment.contentDataUrl.startsWith("data:")) throw new Error("附件内容读取失败，请重新选择文件。");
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
  entity.fieldChanges = [...(old.fieldChanges || []), ...list];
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
  const currentQuote = (resource.quotes || []).find((item) => item.status === "有效" && !item.supersededAt);
  if (resource.stockConfirmationStatus === "书面已确认" && currentQuote && currentQuote.sourceType === "书面证明") return "已书面核验";
  return "待书面材料";
}

export function saveDemand(input = {}) {
  const { list, old, entity } = prepare("demand", input);
  entity.contacts = Array.isArray(input.contacts) ? clone(input.contacts) : clone(old?.contacts || []);
  entity.modelSubstitutable = Array.isArray(input.modelSubstitutable) ? input.modelSubstitutable.slice() : clone(old?.modelSubstitutable || []);
  entity.regionAcceptance = { mode: "未询问", rules: [], ...(old?.regionAcceptance || {}), ...(input.regionAcceptance || {}) };
  entity.checklist = { ...(old?.checklist || {}), ...(input.checklist || {}) };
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
  changes("deal", entity, old, input);
  update(list, entity);
  if (!old && Object.keys(entity.fee).length) entity.profit = dealProfit(entity);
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

export function updateDealStage(id, stage, reason = "") {
  const deal = state.deals.find((item) => item.id === id);
  if (!deal) throw new Error("找不到撮合单。");
  if (stage === "closed" || stage === "已关闭") {
    const why = typeof reason === "string" ? reason : reason?.reason;
    if (!String(why || "").trim()) throw new Error("关闭撮合单必须填写原因。");
    deal.status = "已关闭";
    deal.closedReason = String(why).trim();
    deal.closedAt = now();
    log(deal, "撮合单已关闭：" + deal.closedReason);
    return deal;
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
  log(deal, "撮合阶段推进至" + STAGES[next]);
  addFollowUp("deal", id, { channel: "系统", content: "撮合阶段推进至" + STAGES[next], origin: "阶段推进" });
  return deal;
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
  if (!Array.isArray(deal.quotes)) deal.quotes = [];
  const previous = deal.quotes.filter((item) => item.side === side);
  const version = previous.reduce((max, item) => Math.max(max, Number(item.version) || 0), 0) + 1;
  previous.forEach((item) => {
    if (item.status !== "已过期") {
      item.status = "已被新版本取代";
      item.supersededAt = now();
    }
  });
  const rate = input.taxRate ?? defaultQuoteRate(deal);
  const quote = {
    ...input, id: input.id || makeId("quote"), side, version,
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
  return quote;
}

export function saveFee(dealId, input = {}) {
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到服务费对应的撮合单。");
  const old = deal.fee || {};
  const rate = input.taxRate ?? old.taxRate ?? state.taxConfig.defaults.brokerage;
  deal.fee = {
    ...old, ...input, id: input.id || old.id || makeId("fee"),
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
  return deal.fee;
}

export function saveIntermediaryFee(dealId, input = {}) {
  const deal = state.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error("找不到中介费用对应的撮合单。");
  if (!Array.isArray(deal.intermediaryFees)) deal.intermediaryFees = [];
  const fee = input.fee || {};
  const intermediary = state.intermediaries.find((item) => item.id === (input.intermediaryId || fee.intermediaryId));
  const intermediaryRate = intermediary?.defaultTaxRate
    ?? (intermediary?.type === "公司" ? state.taxConfig.defaults.companyIntermediary : null);
  const rate = fee.taxRate ?? input.taxRate ?? intermediaryRate;
  const taxBearer = fee.taxBearer ?? input.taxBearer ?? "中介";
  const pointRate = fee.pointRate
    ?? input.pointRate
    ?? (intermediary?.type === "个人" && fee.invoiceType === "无票" && taxBearer === "平台"
      ? state.taxConfig.defaults.individualWithInvoiceMax
      : 0);
  const entry = {
    id: input.id || makeId("intermediary-fee"), ...input,
    fee: {
      ...fee,
      amount: fee.amount ?? input.amount ?? null,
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
  const { list, old, entity } = prepare("match", input);
  entity.dimensions = Array.isArray(input.dimensions) ? clone(input.dimensions) : clone(old?.dimensions || []);
  entity.diffReasons = Array.isArray(input.diffReasons) ? clone(input.diffReasons) : clone(old?.diffReasons || []);
  entity.missingFields = Array.isArray(input.missingFields) ? clone(input.missingFields) : clone(old?.missingFields || []);
  entity.conclusion = input.conclusion || old?.conclusion || "待补资料";
  entity.evaluatedAt = input.evaluatedAt || now();
  entity.evaluatedBy = input.evaluatedBy || actor();
  return update(list, entity);
}

export function createDealFromMatch(matchId, input = {}) {
  const match = state.matches.find((item) => item.id === matchId);
  if (!match) throw new Error("找不到供需匹配评估。");
  if (!match.demandId) throw new Error("匹配评估缺少需求。");
  const deal = saveDeal({
    title: input.title || "新撮合单", demandId: match.demandId,
    candidateResourceIds: input.candidateResourceIds || (match.resourceId ? [match.resourceId] : []),
    primaryResourceId: input.primaryResourceId || match.resourceId || "",
    owner: input.owner || actor(), stage: 0,
    nextStep: input.nextStep || "核对供需资料并推进报价",
    nextStepDue: input.nextStepDue || "", nextFollowUpAt: input.nextFollowUpAt || "",
    quotes: [], intentEvents: [], contract: input.contract || {}, delivery: {},
    fee: {}, intermediaryFees: [], logs: [], matchId, isDemo: input.isDemo ?? match.isDemo
  });
  match.dealId = deal.id;
  match.updatedAt = now();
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

export function saveSettings(patch = {}) {
  if (typeof patch.defaultRegion === "string") state.settings.defaultRegion = patch.defaultRegion;
  if (typeof patch.demoBanner === "boolean") state.settings.demoBanner = patch.demoBanner;
  return state.settings;
}

export function changeTaxConfig(patch = {}) {
  if (state.role !== "boss") throw new Error("只有老板或财务视角可以修改税率参数。");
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
  const fresh = migrateLegacy(readLegacy());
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

export { calculateProfit };
export { STAGES };

export const platformData = {
  state,
  makeId,
  saveDemand,
  saveResource,
  saveAttachment,
  saveDeal,
  updateDealStage,
  addFollowUp,
  saveQuote,
  saveFee,
  saveIntermediaryFee,
  saveIntermediary,
  saveMatch,
  createDealFromMatch,
  addEvidence,
  calculateProfit,
  changeTaxConfig,
  saveModelCatalog,
  retryPersist,
  resetDemo,
  getDealProfit,
  getStockStatus,
  getQuoteStatus
};
