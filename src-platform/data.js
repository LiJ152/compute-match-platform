import { reactive, ref, watch } from "vue";
import { DEFAULT_TAX_CONFIG, calculateProfit, calculateQuoteGross, calculateQuoteNetAndTax, reverseCalculateDeal } from "./calculations.js";
import { REGION_CATALOG, REGION_TREE, REGION_STATS, XINJIANG_BINGTUAN_CITIES, normalizeRegionName, normalizeRegionRecord, formatRegionDisplay, searchRegions } from "./regions.js";

export { REGION_CATALOG, REGION_TREE, REGION_STATS, XINJIANG_BINGTUAN_CITIES, normalizeRegionName, normalizeRegionRecord, formatRegionDisplay, searchRegions, reverseCalculateDeal };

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

// 地域字典已迁移至 ./regions.js（省/地级/县级 + 新疆兵团 + 港澳台/海外）

// 业务线统一命名（跨页一致）
export const SERVICE_TYPES = ["裸金属整机", "服务器租赁", "卡时服务", "卡月服务", "算力机柜租赁"];
export const DEMAND_SOURCES = ["手动", "公开采购", "聊天文本", "转介绍", "中介介绍"];
export const INTERMEDIARY_FEE_STATUSES = ["未约定", "已约定·待支付", "部分支付", "已付清", "争议"];
export const QUOTE_UNITS = ["元 / 台 / 月", "元 / 卡 / 月", "元 / 卡 / 小时", "元 / 柜 / 月", "元 / 一次性"];
export const FEE_UNITS = ["元 / 单", "元 / 月", "元 / 一次性"];
export const PAYMENT_METHODS = ["待确认", "押一付一", "押一付三", "季付", "半年付", "年付", "月结后付", "其他"];
export const DELIVERY_MODES = ["待确认", "现货即时开机", "3天内交付", "1周内交付", "期货排期"];
export const CLUSTER_NETWORK_TYPES = ["待确认", "IB 组网（多机互联）", "RoCE 组网（多机互联）", "普通以太网（单机独立）", "不支持多机互联"];
export const DEMAND_NETWORK_NEEDS = ["待确认", "单机独立即可", "需多机高速互联（IB / RoCE）", "需打通专线 / VPC"];
export const DEMAND_PAYMENT_PREFS = ["待确认", "接受预付 / 押金", "月结", "需账期后付", "年付求折扣"];
export const DEFAULT_QUICK_PHRASES = [
  {
    id: "qp_reg",
    title: "防跳单书面报备",
    content: "【客户报备确认】您好，今向您报备意向客户（以我方登记编号及微信沟通记录为准），需求算力如期推进中，保护期按双方约定 90 天执行，请协助确认收到，谢谢！"
  },
  {
    id: "qp_poc",
    title: "催客户试机结论",
    content: "您好，这边测试机环境已经稳定运行一段时间了，麻烦问下贵司技术团队目前的压测/吞吐结果如何？如果测试符合预期，咱们这边可以尽快推进合同细节与排期确认。"
  },
  {
    id: "qp_up",
    title: "催上游回书面底价",
    content: "老板您好，下游客户这边方案已经进入比选阶段，麻烦今天方便的话发一份带有效期的含税书面底价和当前可租排期确认，我们好尽快帮您把这单往试机推进。"
  },
  {
    id: "qp_hello",
    title: "初次对接开场白",
    content: "您好，我们专注 GPU / 国产算力整机与集群居间撮合，供需直签、透明合规。您这边近期有算力租赁需求或机房空闲整机资源，随时发我型号与区域，我们快速为您匹配！"
  }
];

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
export function formatLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const dateToday = () => formatLocalDate();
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
      quickPhrases: clone(DEFAULT_QUICK_PHRASES)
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
  ["demands", "resources", "deals", "intermediaries", "matches", "followups", "evidence", "attachments", "fieldHistory", "contacts", "quoteDispatchLogs"].forEach((key) => {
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
      : clone(DEFAULT_QUICK_PHRASES)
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
  result.role = value.role === "me" ? "me" : "boss";
  return result;
}

function createBuiltinDemoState() {
  const result = emptyState();
  const todayStr = dateToday();
  const createdAt = now();

  const resXj = {
    id: "res_demo_xj",
    supplierName: "克拉玛依智算运营中心",
    sourceTier: "一手直签",
    intermediaryId: "",
    ownership: "园区运营",
    serviceType: "服务器租赁",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H200 SXM 141G",
    customModel: "",
    machineBrand: "技嘉",
    machineBrandCustom: "",
    modelText: "H200 8卡整机",
    vram: "141G",
    cardsPerMachine: 8,
    rentableMachines: 4,
    rentableCards: 32,
    minRentalUnit: "1 台",
    rentTerm: "6 个月起",
    availableFrom: todayStr,
    region: { province: "新疆维吾尔自治区", city: "克拉玛依市", customTag: "云计算产业园" },
    listingStatus: "上架",
    contacts: [{ name: "陈工", title: "资源总监", phone: "13909901001", wechat: "klmy_chen", preferredChannel: "微信" }],
    contractEntity: "克拉玛依智算科技有限公司",
    invoiceType: "专票",
    taxRate: 13,
    trialSupported: true,
    siteVisitAllowed: true,
    paymentMethod: "押一付三",
    deliveryMode: "现货即时开机",
    clusterNetwork: "IB 组网（多机互联）",
    feeInclusions: { electricityIncluded: true, bandwidthIncluded: true, idleNoCharge: false, note: "含基础 100M 共享公网带宽，独立存储另计" },
    machineSpec: { cpu: "双路 Intel 8468", memory: "2TB DDR5", storage: "30.72TB NVMe", interconnect: "NVLink", bandwidth: "8×400G IB" },
    stockConfirmMethod: "书面材料",
    stock: { qty: 4, confirmedAt: todayStr, validUntil: dateOffset(30), sourceType: "书面证明", note: "园区书面排期确认", status: "" },
    quotes: [{
      id: "quote_demo_res_xj",
      amount: 138000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(20),
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resXj.stock.status = stockStatus(resXj.stock);
  resXj.stockStatus = resXj.stock.status;
  resXj.stockConfirmationStatus = stockConfirmationStatus(resXj.stock);
  resXj.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resXj.quoteStatus = resXj.quotes[0].status;
  resXj.verifiedStatus = resourceVerifyStatus(resXj);

  const resSz = {
    id: "res_demo_sz",
    supplierName: "苏州东吴算力科技",
    ownership: "自营",
    serviceType: "裸金属整机",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800T A2 训练服务器",
    customModel: "",
    machineBrand: "华为",
    machineBrandCustom: "",
    modelText: "Atlas 800T A2 910B 64G 八卡",
    vram: "64G",
    cardsPerMachine: 8,
    rentableMachines: 2,
    rentableCards: 16,
    minRentalUnit: "1 台",
    rentTerm: "3 个月起",
    availableFrom: todayStr,
    region: { province: "江苏省", city: "苏州市", customTag: "" },
    listingStatus: "上架",
    contacts: [{ name: "孙经理", title: "渠道经理", phone: "13812602002", wechat: "sz_sun", preferredChannel: "电话" }],
    contractEntity: "苏州东吴算力科技有限公司",
    invoiceType: "专票",
    taxRate: 13,
    trialSupported: true,
    siteVisitAllowed: true,
    machineSpec: { cpu: "鲲鹏 920", memory: "1.5TB", storage: "15.36TB NVMe", interconnect: "HCCS", bandwidth: "4×200G RoCE" },
    stockConfirmMethod: "口头确认",
    stock: { qty: 2, confirmedAt: todayStr, validUntil: dateOffset(14), sourceType: "人工确认", note: "电话口头确认下周腾空", status: "" },
    quotes: [{
      id: "quote_demo_res_sz",
      amount: 92000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(5),
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resSz.stock.status = stockStatus(resSz.stock);
  resSz.stockStatus = resSz.stock.status;
  resSz.stockConfirmationStatus = stockConfirmationStatus(resSz.stock);
  resSz.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resSz.quoteStatus = resSz.quotes[0].status;
  resSz.verifiedStatus = resourceVerifyStatus(resSz);

  const resNm = {
    id: "res_demo_nm",
    supplierName: "乌兰察布云谷算力",
    ownership: "代理",
    serviceType: "卡时服务",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "RTX 4090 24G",
    customModel: "",
    machineBrand: "浪潮",
    machineBrandCustom: "",
    modelText: "4090 24G 八卡卡时池",
    vram: "24G",
    cardsPerMachine: 8,
    rentableMachines: 8,
    rentableCards: 64,
    minRentalUnit: "8 卡",
    rentTerm: "1 个月起",
    availableFrom: todayStr,
    region: { province: "内蒙古自治区", city: "乌兰察布市", customTag: "察哈尔园区" },
    listingStatus: "上架",
    contacts: [{ name: "马工", title: "商务", phone: "13704743003", wechat: "wlcb_ma", preferredChannel: "微信" }],
    contractEntity: "乌兰察布云谷科技有限公司",
    invoiceType: "普票",
    taxRate: 6,
    trialSupported: false,
    siteVisitAllowed: false,
    machineSpec: {},
    stockConfirmMethod: "待确认",
    sourceTier: "同行转介",
    intermediaryId: "int_demo_person",
    stock: { qty: 64, confirmedAt: "", validUntil: "", sourceType: "", note: "群消息报盘，待书面核验", status: "" },
    quotes: [{
      id: "quote_demo_res_nm",
      amount: 2.2,
      unit: "元 / 卡 / 小时",
      priceMode: "含税",
      taxRate: 6,
      invoiceType: "普票",
      sourceType: "人工确认",
      validUntil: "",
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resNm.stock.status = stockStatus(resNm.stock);
  resNm.stockStatus = resNm.stock.status;
  resNm.stockConfirmationStatus = stockConfirmationStatus(resNm.stock);
  resNm.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resNm.quoteStatus = resNm.quotes[0].status;
  resNm.verifiedStatus = resourceVerifyStatus(resNm);

  result.resources.push(resXj, resSz, resNm);

  result.intermediaries.push(
    {
      id: "int_demo_co",
      name: "云桥算力渠道有限公司",
      type: "公司",
      channelRole: "下游带客同行",
      specialtyTags: "华南大模型客户, H200/H100 整机需求",
      reliability: "核心铁杆",
      contact: "周经理 13800138111",
      invoiceCapability: "专票",
      defaultTaxRate: result.taxConfig.defaults.companyIntermediary,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      settlementAccount: "对公账户已核备",
      notes: "华南政企及大模型客户渠道合作",
      missingFields: [],
      fieldChanges: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "int_demo_person",
      name: "赵工（独立居间人）",
      type: "个人",
      channelRole: "上游找货同行",
      specialtyTags: "内蒙古 4090 现货, 华东昇腾 910B",
      reliability: "合作良好",
      contact: "13700137222",
      invoiceCapability: "无票",
      defaultTaxRate: null,
      defaultTaxRateRange: {
        min: result.taxConfig.defaults.individualWithInvoiceMin,
        max: result.taxConfig.defaults.individualWithInvoiceMax,
        confirmationStatus: result.taxConfig.confirmationStatus
      },
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      settlementAccount: "待补个人收款资料",
      notes: "介绍算力中心资源与项目线索",
      missingFields: ["结算资料"],
      fieldChanges: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  result.demands.push(
    {
      id: "dem_demo_sz",
      customerName: "深圳智语大模型科技",
      region: { province: "广东省", city: "深圳市", customTag: "" },
      source: "转介绍",
      intermediaryId: "int_demo_co",
      owner: "王磊",
      contacts: [{ name: "刘总", title: "技术VP", phone: "13600136001", wechat: "sz_liuvp", preferredChannel: "微信" }],
      serviceType: "服务器租赁",
      purpose: "多模态预训练",
      networkNeed: "需多机高速互联（IB / RoCE）",
      paymentPreference: "接受预付 / 押金",
      category: "GPU",
      brand: "NVIDIA",
      productLine: "Hopper",
      model: "H200 SXM 141G",
      customerBrand: "NVIDIA",
      customerBrandCustom: "",
      modelText: "H200 8卡整机",
      modelSubstitutable: [],
      totalCards: 16,
      machineCount: 2,
      cardsPerMachine: 8,
      rentMonths: 12,
      startDate: dateOffset(7),
      budget: 290000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: dateOffset(5),
      invoiceRequirement: "专票",
      regionAcceptance: {
        mode: "rules",
        rules: [{ region: "新疆维吾尔自治区", attitude: "有条件", reason: "需先远程试机确认训练吞吐" }]
      },
      checklist: { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true },
      intentEvents: [
        { id: "intent_dem_1", type: "要报价", status: "已完成", proposedAt: dateOffset(-3), note: "客户确认需含税专票报价", by: "演示种子", origin: "手动" }
      ],
      status: "已转撮合单",
      invalidReason: "",
      logs: [{ id: "log_dem_1", at: createdAt, by: "王磊", origin: "手动", content: "客户已确认 2 台 H200 12个月租赁需求", isDemo: true }],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "dem_demo_hz",
      customerName: "杭州轻绘视觉工作室",
      region: { province: "浙江省", city: "杭州市", customTag: "" },
      source: "聊天文本",
      intermediaryId: "",
      owner: "王磊",
      contacts: [{ name: "林总监", title: "制作总监", phone: "13500135002", wechat: "hz_lin", preferredChannel: "微信" }],
      serviceType: "卡时服务",
      purpose: "AIGC 推理渲染",
      category: "GPU",
      brand: "NVIDIA",
      productLine: "Ada",
      model: "RTX 4090 24G",
      customerBrand: "NVIDIA",
      customerBrandCustom: "",
      modelText: "RTX 4090 八卡",
      modelSubstitutable: [],
      totalCards: 8,
      machineCount: 1,
      cardsPerMachine: 8,
      rentMonths: 2,
      startDate: "",
      budget: 45000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: "",
      invoiceRequirement: "普票",
      regionAcceptance: { mode: "接受全国", rules: [] },
      checklist: { 0: true, 1: true },
      intentEvents: [],
      status: "需求确认中",
      invalidReason: "",
      logs: [],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "dem_demo_bj",
      customerName: "北京政企智算实验室",
      region: { province: "北京市", city: "北京市", customTag: "" },
      source: "公开采购",
      intermediaryId: "",
      owner: "王磊",
      contacts: [{ name: "张老师", title: "采购负责人", phone: "13900139003", wechat: "", preferredChannel: "电话" }],
      serviceType: "裸金属整机",
      purpose: "国产化模型微调",
      category: "NPU",
      brand: "华为昇腾",
      productLine: "Atlas A2（910B）",
      model: "Atlas 800T A2 训练服务器",
      customerBrand: "华为昇腾",
      customerBrandCustom: "",
      modelText: "Atlas 800T A2 910B 八卡",
      modelSubstitutable: [],
      totalCards: 16,
      machineCount: 2,
      cardsPerMachine: 8,
      rentMonths: 6,
      startDate: "",
      budget: 200000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: dateOffset(-1),
      invoiceRequirement: "专票",
      regionAcceptance: {
        mode: "rules",
        rules: [{ region: "内蒙古自治区", attitude: "拒绝", reason: "要求华东或本地机房便于驻场验收" }]
      },
      checklist: { 0: true, 1: true },
      intentEvents: [],
      status: "待核验",
      invalidReason: "",
      logs: [],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  const dealQuotes = [
    {
      id: "quote_demo_up_1",
      side: "upstream",
      amount: 138000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      taxRateSnapshot: 13,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(20),
      version: 1,
      changeReason: "克拉玛依园区书面报价单",
      createdAt,
      isDemo: true
    },
    {
      id: "quote_demo_cu_1",
      side: "customer",
      amount: 145000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      taxRateSnapshot: 13,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(15),
      version: 1,
      changeReason: "含远程试机支持对客报价",
      createdAt,
      isDemo: true
    }
  ];
  dealQuotes.forEach((q) => {
    q.grossAmountCents = calculateQuoteGross(q);
    q.tax = calculateQuoteNetAndTax(q);
    q.status = quoteStatus(q);
  });

  const fee = {
    id: "fee_demo_1",
    amount: 10600,
    unit: "元 / 单",
    payer: "上游",
    priceMode: "含税",
    taxRate: 6,
    taxRateSnapshot: 6,
    taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
    invoiceType: "专票",
    status: "已约定·待结算",
    protectionDays: 90,
    trigger: "供需双方主合同签约且首付款到账后 5 个工作日",
    nodes: [
      { id: "node_demo_1", name: "首期居间服务费", plannedAt: dateOffset(-2), amount: 5300, status: "已收付", invoiceStatus: "已开" },
      { id: "node_demo_2", name: "验收尾款服务费", plannedAt: dateOffset(14), amount: 5300, status: "未到期", invoiceStatus: "未开" }
    ]
  };
  const intermediaryFees = [
    {
      id: "intfee_demo_1",
      intermediaryId: "int_demo_co",
      role: "渠道",
      payer: "平台",
      reportAt: dateOffset(-5),
      protectionDays: 90,
      status: "已约定·待支付",
      fee: { amount: 3180, method: "固定", priceMode: "含税", taxRate: 6, taxRateSnapshot: 6, invoiceType: "专票", taxBearer: "中介", pointRate: 0, unit: "元 / 单" },
      nodes: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "intfee_demo_2",
      intermediaryId: "int_demo_person",
      role: "介绍",
      payer: "平台",
      reportAt: dateOffset(-4),
      protectionDays: 60,
      status: "已约定·待支付",
      fee: { amount: 1000, method: "固定", priceMode: "含税", taxRate: 0, taxRateSnapshot: 0, invoiceType: "无票", taxBearer: "平台", pointRate: 3, unit: "元 / 单" },
      nodes: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  ];

  const deal = {
    id: "deal_demo_1",
    title: "深圳智语大模型科技 · H200 8卡整机",
    demandId: "dem_demo_sz",
    candidateResourceIds: ["res_demo_xj"],
    primaryResourceId: "res_demo_xj",
    owner: "王磊",
    stage: 4,
    nextStep: "跟进远程试机验收报告并确认居间协议盖章",
    nextStepDue: dateOffset(2),
    nextFollowUpAt: dateOffset(2),
    closedReason: "",
    closedAt: "",
    quotes: dealQuotes,
    intentEvents: [
      { id: "intent_demo_1", type: "要报价", status: "已完成", proposedAt: dateOffset(-3), scheduledAt: "", note: "客户确认 14.5 万/台/月含税预算内", by: "王磊", origin: "手动" },
      { id: "intent_demo_2", type: "试机", status: "预约", proposedAt: dateOffset(-1), scheduledAt: dateOffset(1), note: "开通 2 小时 SSH 压测窗口", by: "王磊", origin: "手动" }
    ],
    contract: { customerEntity: "深圳智语大模型科技有限公司", supplierEntity: "克拉玛依智算科技有限公司", unitPrice: 145000, quantity: 2, rentMonths: 12 },
    delivery: { status: "待交付", note: "等待试机验收结论" },
    poc: { status: "试机中", startAt: todayStr, endAt: dateOffset(1), opsContact: "陈工（克拉玛依运维）", accountNote: "2小时 SSH 压测窗口", resultNote: "等待 NCCL 带宽回传" },
    fee,
    intermediaryFees,
    taxConfigSnapshot: clone(result.taxConfig),
    profit: calculateProfit({ serviceFee: fee, fee, intermediaries: intermediaryFees, intermediaryFees, taxConfig: result.taxConfig }),
    logs: [{ id: "log_deal_1", at: createdAt, by: "王磊", origin: "手动", content: "已约好克拉玛依 H200 远程试机窗口", isDemo: true }],
    fieldChanges: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  result.deals.push(deal);

  result.quoteDispatchLogs.push({
    id: "qlog_demo_1",
    customerName: "深圳智语大模型科技",
    resourceName: "克拉玛依智算运营中心",
    spec: "H200 8卡整机",
    price: 145000,
    unit: "元 / 台 / 月",
    priceMode: "含税",
    invoiceType: "专票",
    channel: "微信报价图",
    sentAt: dateOffset(-2) + "T10:30:00.000Z",
    isDemo: true
  });

  result.contacts.push({
    id: "contact_demo_ops",
    name: "周敏（财务专票）",
    company: "克拉玛依智算科技有限公司",
    channelType: "财务开票",
    roleTitle: "高级财务经理",
    wechat: "klmy_finance",
    qq: "",
    phone: "13909908899",
    tags: "专票对账, 居间结算",
    notes: "负责克拉玛依智算开具 6% 居间专票与对公打款",
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  });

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

function businessFingerprint() {
  const prevStatus = state.settings?.saveStatus;
  if (state.settings) state.settings.saveStatus = "saved";
  let snap = "";
  try {
    snap = JSON.stringify(state);
  } finally {
    if (state.settings && prevStatus !== undefined) state.settings.saveStatus = prevStatus;
  }
  return snap;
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
  const fp = businessFingerprint();
  if (lastSyncedFingerprint && fp === lastSyncedFingerprint && cloudSyncStatus.value !== "error" && cloudSyncStatus.value !== "conflict") {
    cloudSyncStatus.value = "synced";
    return true;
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
      return false;
    }
    if (res.status === 409) {
      cloudSyncStatus.value = "conflict";
      return false;
    }
    if (!res.ok) throw new Error("云端同步失败");
    const data = await res.json().catch(() => null);
    if (data && data.rev != null) cloudRev = data.rev;
    lastSyncedFingerprint = fp;
    cloudSyncStatus.value = "synced";
    return true;
  } catch {
    cloudSyncStatus.value = "error";
    return false;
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
    cloudSyncStatus.value = "synced";
    return true;
  } catch {
    cloudSyncStatus.value = "error";
    return false;
  }
}

export function setCloudSyncEnabled(enabled) {
  cloudSyncEnabled = Boolean(enabled);
  if (cloudSyncEnabled) {
    skipNextCloudPush = false;
  } else {
    clearTimeout(cloudSyncTimer);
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
  writeLocalStorageNow();
  if (!cloudSyncEnabled) return false;
  clearTimeout(cloudSyncTimer);
  const fp = businessFingerprint();
  if (lastSyncedFingerprint && fp === lastSyncedFingerprint) return true;
  const payload = JSON.stringify({ state, baseRev: cloudRev });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const ok = navigator.sendBeacon("/api/state/beacon", new Blob([payload], { type: "application/json" }));
      if (ok) return true;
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
    return true;
  } catch {
    return false;
  }
}

export function clearLocalBusinessState() {
  setCloudSyncEnabled(false);
  cloudRev = null;
  skipNextCloudPush = true;
  const empty = emptyState();
  Object.keys(state).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(empty, key)) delete state[key];
  });
  Object.assign(state, empty);
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
    globalThis.localStorage?.removeItem("算力整合平台-v2.2:new-deal-draft");
  } catch {}
  skipNextCloudPush = false;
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
  writeLocalStorageNow();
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
      writeLocalStorageNow();
    }, 250);
  } else {
    writeLocalStorageNow();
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

export function formatFieldValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return "空";
    return value.map((item) => formatFieldValue(item)).join("、");
  }
  if (typeof value === "object") {
    if ("province" in value || "city" in value || "customTag" in value || "label" in value) {
      return formatRegionDisplay(value, " / ") || "未填写";
    }
    if ("mode" in value && "rules" in value) {
      const modeText = value.mode === "nationwide" || value.mode === "接受全国" ? "接受全国" : value.mode === "未询问" ? "未询问" : "按规则";
      const rulesText = (value.rules || []).map((r) => `${r.region || r.city || r.province || "地域"}(${r.attitude || ""})`).join("、");
      return rulesText ? `${modeText}：${rulesText}` : modeText;
    }
    if ("name" in value && ("phone" in value || "wechat" in value)) {
      return [value.name, value.phone, value.wechat].filter(Boolean).join(" ");
    }
    if ("qty" in value || "confirmedAt" in value) {
      return `数量 ${value.qty ?? "—"} · 确认 ${value.confirmedAt || "待确认"}`;
    }
    if ("electricityIncluded" in value || "bandwidthIncluded" in value || "idleNoCharge" in value) {
      const parts = [];
      if (value.electricityIncluded) parts.push("含电费");
      if (value.bandwidthIncluded) parts.push("含基础带宽");
      if (value.idleNoCharge) parts.push("关机不收占机费");
      if (value.note) parts.push(value.note);
      return parts.join("、") || "待确认";
    }
    try { return JSON.stringify(value); } catch { return "[对象]"; }
  }
  return String(value);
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
  if (Number(demand?.cardCount) > 0 && Number(demand?.cardsPerMachine) > 0) {
    return Math.ceil(Number(demand.cardCount) / Number(demand.cardsPerMachine));
  }
  if (Number(demand?.cardCount) > 0) return Number(demand.cardCount);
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
  if (stage === "reopen" || stage === "重新打开") {
    deal.status = "进行中";
    deal.closedReason = "";
    deal.closedAt = "";
    deal.updatedAt = now();
    log(deal, "撮合单已重新打开");
    addFollowUp("deal", id, { channel: "系统", content: "撮合单已重新打开", origin: "状态变更" });
    return deal;
  }
  if (stage === "closed" || stage === "已关闭") {
    const why = typeof reason === "string" ? reason : reason?.reason;
    if (!String(why || "").trim()) throw new Error("关闭撮合单必须填写原因。");
    deal.status = "已关闭";
    deal.closedReason = String(why).trim();
    deal.closedAt = now();
    log(deal, "撮合单已关闭：" + deal.closedReason);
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
  log(deal, "撮合阶段推进至" + STAGES[next]);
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

export function evaluateMatch(demandItem, resource, hard = { model: true, quantity: true, region: true, invoice: true }, role = "me") {
  const hardReasons = [];
  const dimensionsResult = [];
  const diffReasons = [];
  const add = (dimension, conclusion, note) => {
    dimensionsResult.push({ dimension, conclusion, note });
    if (conclusion === "部分符合" || conclusion === "待补") diffReasons.push(dimension + "：" + note);
  };
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");
  const normalizedRegion = (value) => typeof value === "string"
    ? value
    : [value?.province, value?.city, value?.county, value?.customTag, value?.label].filter(Boolean).join(" ");

  const resourceModel = resource.model === "其他" ? (resource.customModel || "") : (resource.model || "");
  const demandBrandName = demandItem.customerBrand === "其他" ? (demandItem.customerBrandCustom || "") : (demandItem.customerBrand || demandItem.brand || "");
  const brandMatches = !demandBrandName
    || demandBrandName === resource.brand
    || demandBrandName === resource.machineBrand
    || norm(resource.machineBrandCustom).includes(norm(demandBrandName))
    || norm(resource.brand).includes(norm(demandBrandName));
  const exactMatches = Boolean(demandItem.model) && (demandItem.model === resource.model || (demandItem.modelSubstitutable || []).includes(resource.model));
  const specText = demandItem.modelText || (demandItem.model === "其他" ? demandItem.customModel : "") || "";
  const resourceSpecText = [resource.modelText, resourceModel, resource.customModel, resource.machineBrand, resource.machineBrandCustom, resource.vram].filter(Boolean).join(" ");
  const tokens = norm(specText).match(/[a-z0-9]+/g) || [];
  const textMatches = Boolean(specText) && (norm(resourceSpecText).includes(norm(specText)) || (Boolean(norm(resourceModel)) && norm(specText).includes(norm(resourceModel))) || (tokens.length > 0 && tokens.every((t) => norm(resourceSpecText).includes(t))));
  const hasSpec = Boolean(demandItem.model || specText);
  const modelMatches = brandMatches && (!hasSpec || exactMatches || textMatches);
  if (!modelMatches && hard.model) hardReasons.push(!brandMatches ? "品牌不匹配" : "型号不匹配");
  const demandLabel = [demandBrandName, specText || demandItem.model].filter(Boolean).join(" ");
  const resourceLabel = [resource.modelText || resourceModel || "待补", resource.machineBrand].filter(Boolean).join(" · ");
  add("型号", !hasSpec && !demandBrandName ? "待补资料" : modelMatches ? "符合" : "不符合", !hasSpec && !demandBrandName ? "需求品牌/型号待补" : modelMatches ? resourceLabel : "需求 " + demandLabel + "，资源 " + resourceLabel);

  // 数量单位双向折算：非机柜场景优先统一折算为总卡数对比
  const isCabinet = /机柜/.test(demandItem.serviceType || "") || /机柜/.test(resource.serviceType || "");
  const resCpm = Number(resource.cardsPerMachine) || 0;
  const demCpm = Number(demandItem.cardsPerMachine) || resCpm;
  const reqCards = !isCabinet
    ? (Number(demandItem.totalCards) > 0
      ? Number(demandItem.totalCards)
      : (Number(demandItem.machineCount) > 0 && demCpm > 0 ? Number(demandItem.machineCount) * demCpm : 0))
    : 0;
  const availCards = !isCabinet
    ? (Number(resource.rentableCards) > 0
      ? Number(resource.rentableCards)
      : (Number(resource.rentableMachines) > 0 && resCpm > 0
        ? Number(resource.rentableMachines) * resCpm
        : (Number(resource.stock?.qty) > 0 && resCpm > 0 ? Number(resource.stock.qty) * resCpm : 0)))
    : 0;
  const demandCardOnly = !isCabinet && !(Number(demandItem.machineCount) > 0) && Number(demandItem.totalCards) > 0;
  const resourceMachineOnly = !isCabinet && !(Number(resource.rentableCards) > 0) && (Number(resource.rentableMachines) > 0 || Number(resource.stock?.qty) > 0) && resCpm <= 0;
  const demandMachineOnly = !isCabinet && Number(demandItem.machineCount) > 0 && !(Number(demandItem.totalCards) > 0) && demCpm <= 0;
  const resourceCardOnly = !isCabinet && Number(resource.rentableCards) > 0 && !(Number(resource.rentableMachines) > 0) && resCpm <= 0;
  const unitUnconvertible = (demandCardOnly && resourceMachineOnly) || (demandMachineOnly && resourceCardOnly);
  const useCards = reqCards > 0 && availCards > 0;
  const requiredQty = unitUnconvertible ? 0 : (useCards ? reqCards : Number(demandItem.machineCount || demandItem.totalCards || 0));
  const availableQty = unitUnconvertible ? 0 : (useCards ? availCards : Number(resource.rentableMachines || resource.rentableCards || resource.stock?.qty || 0));
  const quantityMatches = !requiredQty || !availableQty || availableQty >= requiredQty;
  if (requiredQty && availableQty && availableQty < requiredQty && hard.quantity) hardReasons.push("数量不足");
  const qtyNote = unitUnconvertible
    ? "单位无法折算，请补充资源单机卡数"
    : !requiredQty
      ? "需求数量待补"
      : !availableQty
        ? "资源数量或库存待确认"
        : useCards
          ? `需求 ${reqCards} 卡，资源可租 ${availCards} 卡${Number(resource.rentableMachines) > 0 && resCpm > 0 ? `（${resource.rentableMachines} 台×${resCpm} 卡）` : ""}`
          : `需求 ${requiredQty}，资源 ${availableQty}`;
  add("数量", unitUnconvertible || !requiredQty || !availableQty ? "待补" : quantityMatches ? "符合" : "不符合", qtyNote);

  const demCpmMissing = demandItem.cardsPerMachine === null || demandItem.cardsPerMachine === undefined || String(demandItem.cardsPerMachine).trim() === "";
  const resCpmMissing = resource.cardsPerMachine === null || resource.cardsPerMachine === undefined || String(resource.cardsPerMachine).trim() === "";
  const cardMatch = demCpmMissing || resCpmMissing || Number(demandItem.cardsPerMachine) === Number(resource.cardsPerMachine);
  add("单机卡数", demCpmMissing || resCpmMissing ? "待补" : cardMatch ? "符合" : "部分符合", demCpmMissing || resCpmMissing ? "资料待补" : cardMatch ? String(resource.cardsPerMachine) + " 卡/台" : "需求 " + demandItem.cardsPerMachine + "，资源 " + resource.cardsPerMachine);

  // 租期解析：兼容区间 "3-6个月"、"1年半"、"6 个月起" 与纯数字
  const reqMonths = Number(demandItem.rentMonths) || 0;
  const rawTerm = String(resource.rentTerm || "").trim();
  const parseTermSpec = (text) => {
    if (!text) return null;
    const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*[-~至到]\s*(\d+(?:\.\d+)?)\s*(年|个月|月)?/);
    if (rangeMatch) {
      const mul = rangeMatch[3] === "年" ? 12 : 1;
      return { type: "range", min: Number(rangeMatch[1]) * mul, max: Number(rangeMatch[2]) * mul };
    }
    const halfYear = text.match(/(\d+(?:\.\d+)?)?\s*年半/);
    if (halfYear) {
      const years = Number(halfYear[1] || 0);
      return { type: /起|最短|至少/.test(text) ? "min" : "max", months: years * 12 + 6 };
    }
    if (/半年/.test(text) && !/\d/.test(text)) {
      return { type: /起|最短|至少/.test(text) ? "min" : "max", months: 6 };
    }
    const singleMatch = text.match(/(\d+(?:\.\d+)?)/);
    if (!singleMatch) return null;
    const months = Number(singleMatch[1]) * (/年/.test(text) ? 12 : 1);
    return { type: /起|最短|至少/.test(text) ? "min" : "max", months };
  };
  const termSpec = parseTermSpec(rawTerm);
  let termConclusion = "待补";
  let termNote = "租期范围待补";
  if (reqMonths && termSpec) {
    if (termSpec.type === "range") {
      const ok = reqMonths >= termSpec.min && reqMonths <= termSpec.max;
      termConclusion = ok ? "符合" : "部分符合";
      termNote = ok
        ? `需求 ${reqMonths} 个月满足资源「${rawTerm}」`
        : `资源租期范围 ${termSpec.min}-${termSpec.max} 个月，需求 ${reqMonths} 个月`;
    } else if (termSpec.type === "min") {
      const ok = reqMonths >= termSpec.months;
      termConclusion = ok ? "符合" : "部分符合";
      termNote = ok
        ? `需求 ${reqMonths} 个月满足资源「${rawTerm}」`
        : `资源要求最短 ${termSpec.months} 个月，需求 ${reqMonths} 个月`;
    } else {
      const ok = reqMonths <= termSpec.months;
      termConclusion = ok ? "符合" : "部分符合";
      termNote = ok
        ? `需求 ${reqMonths} 个月满足资源「${rawTerm}」`
        : `租期范围需要确认（资源：${rawTerm}）`;
    }
  }
  add("租期", termConclusion, termNote);

  const resourceRegion = normalizedRegion(resource.region);
  const resourceRegionParts = (typeof resource.region === "string"
    ? [resource.region]
    : [resource.region?.province, resource.region?.city, resource.region?.county, resource.region?.customTag, resource.region?.label]
  ).map(normalizeRegionName).filter(Boolean);
  const rules = demandItem.regionAcceptance?.rules || [];
  const attitudeRank = { 拒绝: 3, 有条件: 2, 接受: 1 };
  const matchedRules = rules.map((rule) => {
    const place = normalizeRegionName(rule.region || rule.city || rule.province || "");
    if (!place || !resourceRegionParts.some((p) => p === place || p.includes(place) || place.includes(p))) return null;
    const specificity = rule.city || rule.level === "city" ? 3 : (rule.province || rule.level === "province" ? 2 : 1);
    return { rule, specificity, rank: attitudeRank[rule.attitude] || 0 };
  }).filter(Boolean);
  matchedRules.sort((a, b) => (b.specificity - a.specificity) || (b.rank - a.rank));
  const matchingRule = matchedRules[0]?.rule;
  const regionRejected = Boolean(matchingRule?.attitude === "拒绝");
  if (regionRejected && hard.region) hardReasons.push("客户拒绝该地域");
  add("地域", regionRejected ? "不符合" : matchingRule?.attitude === "有条件" ? "部分符合" : !resourceRegion ? "待补" : "符合", regionRejected ? (matchingRule.reason || matchingRule.quote || "客户规则为拒绝") : matchingRule?.attitude === "有条件" ? (matchingRule.reason || matchingRule.quote || "需满足地域条件") : resourceRegion || "地域待补");

  const delivery = resource.availableFrom || resource.stock?.confirmedAt || "";
  const wantStart = demandItem.startDate || "";
  let deliveryConclusion = "待补";
  let deliveryNote = "交付时间待确认";
  if (delivery && wantStart) {
    const ok = delivery <= wantStart;
    deliveryConclusion = ok ? "符合" : "部分符合";
    deliveryNote = ok ? `可供 ${delivery}，不晚于期望起租 ${wantStart}` : `资源可供 ${delivery} 晚于期望起租 ${wantStart}`;
  } else if (delivery) {
    deliveryConclusion = "部分符合";
    deliveryNote = `资源可供 ${delivery} · 客户期望起租待补`;
  } else if (wantStart) {
    deliveryNote = `客户期望 ${wantStart} 起租 · 资源交付时间待确认`;
  }
  add("交付", deliveryConclusion, deliveryNote);

  const activeQuotes = (resource.quotes || []).filter((item) => !item.supersededAt && item.status !== "已被新版本取代");
  const quote = activeQuotes.find((item) => ["有效", "临近到期"].includes(item.status)) || activeQuotes[activeQuotes.length - 1];
  const budget = Number(demandItem.budget) || 0;
  let priceConclusion = "待补";
  let priceNote = "报价待补";
  if (quote?.amount != null) {
    const qUnit = quote.unit || "";
    const sameMonthlyBasis = /月/.test(qUnit) && (demandItem.budgetPeriod || "月") === "月";
    if (budget && sameMonthlyBasis) {
      const within = Number(quote.amount) <= budget;
      priceConclusion = within ? "符合" : "部分符合";
      priceNote = `${quote.amount} ${qUnit} · 客户预算 ${budget} 元/月${within ? "" : "（超预算，需议价）"}`;
    } else {
      priceConclusion = "部分符合";
      priceNote = `${quote.amount} ${qUnit} · ${budget ? "客户预算 " + budget + " 元/" + (demandItem.budgetPeriod || "月") + "，计费口径需人工核对" : "客户预算待补"}`;
    }
  }
  add("价格", priceConclusion, priceNote);

  const invoiceType = resource.contractAndInvoice?.invoiceType || quote?.invoiceType || resource.invoiceType;
  const invoiceMismatch = demandItem.invoiceRequirement === "专票" && invoiceType && invoiceType !== "专票" && invoiceType !== "待补";
  if (invoiceMismatch && hard.invoice) hardReasons.push("发票能力不符");
  add("发票税率", !invoiceType || invoiceType === "待补" ? "待补" : invoiceMismatch ? "不符合" : "符合", !invoiceType || invoiceType === "待补" ? "发票能力待补" : invoiceMismatch ? "需求专票，资源为" + invoiceType : invoiceType + (role === "boss" && quote?.taxRate != null ? ` · 税率 ${quote.taxRate}%` : ""));

  const stock = resource.stockStatus || resource.stock?.status || "待确认";
  const listing = resource.listingStatus || "";
  const offShelf = ["已下架", "下架", "已租出", "已售出"].includes(listing) || ["已下架", "下架", "已租出", "已售出"].includes(stock);
  if (offShelf && hard.stock !== false) hardReasons.push(listing || stock);
  add("库存", offShelf ? "不符合" : stock === "可租" ? "符合" : "待补", (offShelf ? (listing || stock) : stock) + " · 最近确认 " + (resource.stock?.confirmedAt || "待补"));
  const proof = resource.verifiedStatus || "待核验";
  add("证据", proof === "已书面核验" ? "符合" : "待补", proof + " · 库存与报价凭据分别确认");

  if (demandItem.networkNeed === "需多机高速互联（IB / RoCE）" && (resource.clusterNetwork === "普通以太网（单机独立）" || resource.clusterNetwork === "不支持多机互联")) {
    add("组网", "不符合", `需求需多机 IB/RoCE 互联，资源为「${resource.clusterNetwork}」`);
  }

  let conclusion = hardReasons.length
    ? "不符合"
    : diffReasons.some((item) => item.includes("不符合"))
      ? "部分符合"
      : dimensionsResult.some((item) => item.conclusion === "待补" || item.conclusion === "待补资料")
        ? "待补资料"
        : dimensionsResult.some((item) => item.conclusion === "部分符合")
          ? "部分符合"
          : "符合";
  if (hardReasons.length) conclusion = "不符合";
  return { resource, hardReasons, dimensions: dimensionsResult, diffReasons, conclusion };
}

export function computeSpreadHint(demandItem, resource) {
  if (!demandItem?.budget || !resource) return "";
  const quotes = [...(resource.quotes || [])].reverse();
  const q = quotes.find((item) => !item.supersededAt && item.status !== "已被新版本取代");
  if (!q?.amount) return "";
  const unitNorm = String(q.unit || "").replace(/\s+/g, "");
  const isMachineMonth = unitNorm.includes("台/月");
  const isCardMonth = unitNorm.includes("卡/月");
  if (!isMachineMonth && !isCardMonth) return "";
  const machines = Number(demandItem.machineCount) || (Number(demandItem.totalCards) && resource.cardsPerMachine ? Math.ceil(Number(demandItem.totalCards) / Number(resource.cardsPerMachine)) : 1);
  const cards = Number(demandItem.totalCards) || (Number(demandItem.machineCount) && resource.cardsPerMachine ? Number(demandItem.machineCount) * Number(resource.cardsPerMachine) : 1);
  const scale = isMachineMonth ? Math.max(1, machines) : Math.max(1, cards);
  const period = demandItem.budgetPeriod || "月";
  if (period === "总额") {
    const months = Math.max(1, Number(demandItem.rentMonths) || 1);
    const upTotal = Number(q.amount) * scale * months;
    const diff = Number(demandItem.budget) - upTotal;
    if (diff > 0) return `参考总毛利空间约 ¥${Math.round(diff).toLocaleString("zh-CN")}（按客户总额预算粗算）`;
    if (diff < 0) return `超出客户总额预算约 ¥${Math.round(Math.abs(diff)).toLocaleString("zh-CN")}`;
    return "";
  }
  const upMonthly = period.startsWith("单") ? Number(q.amount) : Number(q.amount) * scale;
  const diff = Number(demandItem.budget) - upMonthly;
  const label = period.startsWith("单") ? "单价" : "月";
  if (diff > 0) return `参考${label}毛利空间约 ¥${Math.round(diff).toLocaleString("zh-CN")}（按客户预算粗算）`;
  if (diff < 0) return `超出客户${label}预算约 ¥${Math.round(Math.abs(diff)).toLocaleString("zh-CN")}`;
  return "";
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

export function getResourceMissingFields(resource = {}) {
  const missing = [];
  if (!resource.paymentMethod || resource.paymentMethod === "待确认") missing.push("付款方式");
  if (!resource.deliveryMode || resource.deliveryMode === "待确认") missing.push("现货/排期");
  if (!resource.clusterNetwork || resource.clusterNetwork === "待确认") missing.push("IB/RoCE组网");
  const inc = resource.feeInclusions || {};
  if (!inc.electricityIncluded && !inc.bandwidthIncluded && !inc.idleNoCharge && !String(inc.note || "").trim()) {
    missing.push("费用包含项");
  }
  if (!resource.minRentalUnit || !resource.rentTerm) missing.push("起租/租期");
  if (!resource.trialSupported && !resource.siteVisitAllowed) missing.push("试机/看机房");
  if (!resource.contractEntity || !resource.invoiceType || resource.invoiceType === "待补") missing.push("签约主体/票种");
  const latestQuote = [...(resource.quotes || [])].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
  if (!latestQuote || latestQuote.sourceType !== "书面证明" || !latestQuote.validUntil) missing.push("书面报价单");
  return missing;
}

export function getDemandMissingFields(demand = {}) {
  const missing = [];
  if (!String(demand.purpose || "").trim()) missing.push("用途");
  if (!demand.networkNeed || demand.networkNeed === "待确认") missing.push("IB/RoCE组网");
  if (!demand.totalCards && !demand.machineCount) missing.push("数量规模");
  if (!demand.rentMonths || !demand.startDate) missing.push("租期/起租日");
  if (!demand.budget) missing.push("预算");
  if (!demand.bidDeadline) missing.push("截止时间");
  if (!demand.regionAcceptance || demand.regionAcceptance.mode === "未询问") missing.push("可接受地域");
  if (!demand.paymentPreference || demand.paymentPreference === "待确认") missing.push("付款偏好");
  if (!demand.invoiceRequirement || demand.invoiceRequirement === "不限") missing.push("票种");
  return missing;
}

export function buildResourceFollowUpText(resource = {}) {
  const contactName = resource.contacts?.[0]?.name || resource.supplierName || "老板";
  const modelName = resource.modelText || (resource.model === "其他" ? resource.customModel : resource.model) || "算力资源";
  const questions = [];
  if (!resource.paymentMethod || resource.paymentMethod === "待确认") {
    questions.push("付款方式怎么走（比如押几付几、是否支持月付或年付折扣）？");
  }
  if (!resource.deliveryMode || resource.deliveryMode === "待确认") {
    questions.push("这批机器目前是现货随时可开机，还是需要排期交付？");
  }
  if (!resource.clusterNetwork || resource.clusterNetwork === "待确认") {
    questions.push("多台机器之间支不支持 IB 或 RoCE 高速互联？");
  }
  const inc = resource.feeInclusions || {};
  if (!inc.electricityIncluded && !inc.bandwidthIncluded && !inc.idleNoCharge && !String(inc.note || "").trim()) {
    questions.push("报价里是否已含电费、基础公网带宽，关机或扩容存储怎么计费？");
  }
  if (!resource.minRentalUnit || !resource.rentTerm) {
    questions.push("最小起租单位和最短租期要求是多少？");
  }
  if (!resource.trialSupported && !resource.siteVisitAllowed) {
    questions.push("是否支持客户远程试机或提前预约看机房？");
  }
  if (!resource.contractEntity || !resource.invoiceType || resource.invoiceType === "待补") {
    questions.push("直签合同主体是哪家公司，能开几点的专票？");
  }
  const latestQuote = [...(resource.quotes || [])].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
  if (!latestQuote || latestQuote.sourceType !== "书面证明" || !latestQuote.validUntil) {
    questions.push("方便发一份带有效期的书面报价单或库存排期确认吗，我们好往下游推？");
  }
  if (!questions.length) {
    return `${contactName}您好，您这边「${modelName}」的商务条件我们已登记齐全，麻烦再确认一下当前最新可租库存和书面报价有效期，有更新随时发我。`;
  }
  return `${contactName}您好，关于您这边「${modelName}」的资源，下游客户比较关心以下几个细节，麻烦帮忙确认下：\n` + questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
}

export function buildDemandFollowUpText(demand = {}) {
  const contactName = demand.contacts?.[0]?.name || demand.customerName || "老板";
  const specName = demand.modelText || (demand.model === "其他" ? demand.customModel : demand.model) || demand.customerBrand || "算力需求";
  const questions = [];
  if (!String(demand.purpose || "").trim()) {
    questions.push("这批机器主要用来跑什么业务（大模型预训练、微调还是推理/渲染）？");
  }
  if (!demand.networkNeed || demand.networkNeed === "待确认") {
    questions.push("对多机高速互联（IB/RoCE）或专线打通有没有要求？");
  }
  if (!demand.totalCards && !demand.machineCount) {
    questions.push("具体需要多少台或多少张卡？");
  }
  if (!demand.rentMonths || !demand.startDate) {
    questions.push("计划租期几个月，大概什么时间要开机进场？");
  }
  if (!demand.budget) {
    questions.push("这块月预算或总预算范围大概在多少（含税还是未税）？");
  }
  if (!demand.bidDeadline) {
    questions.push("咱们这边最晚什么时间需要定方案或截标？");
  }
  if (!demand.regionAcceptance || demand.regionAcceptance.mode === "未询问") {
    questions.push("对机房地域有没有硬限制，像新疆、内蒙等西部高性价比节点能接受吗？");
  }
  if (!demand.paymentPreference || demand.paymentPreference === "待确认") {
    questions.push("结算方式这边更倾向押金预付还是月结？");
  }
  if (!demand.invoiceRequirement || demand.invoiceRequirement === "不限") {
    questions.push("需要开专票还是普票？");
  }
  if (!questions.length) {
    return `${contactName}您好，您这边「${specName}」的需求关键信息已齐备，我们正整理匹配节点与报价方案，需要提前安排远程试机或看机房的话随时告诉我。`;
  }
  return `${contactName}您好，为了给您更快精准匹配「${specName}」的合适机房并出报价，麻烦再帮忙确认几项：\n` + questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
}

export function buildCustomerQuoteText({
  resource = {},
  deal = {},
  demand = {},
  customerPrice = null,
  customerUnit = "",
  priceMode = "含税",
  invoiceType = "专票",
  validUntil = "",
  nodeLabel = "节点 A",
  note = ""
} = {}) {
  const regionText = typeof resource.region === "string"
    ? resource.region
    : [resource.region?.province, resource.region?.city].filter(Boolean).join(" ") || "待确认";
  const brandModel = [
    resource.machineBrand === "其他" ? resource.machineBrandCustom : resource.machineBrand,
    resource.modelText || (resource.model === "其他" ? resource.customModel : resource.model)
  ].filter(Boolean).join(" · ") || demand.modelText || "算力服务器";
  const vram = resource.vram ? `（显存 ${resource.vram}）` : "";
  const scale = [
    resource.cardsPerMachine ? `单机 ${resource.cardsPerMachine} 卡` : "",
    resource.rentableMachines ? `可供 ${resource.rentableMachines} 台` : ""
  ].filter(Boolean).join(" / ") || "待确认";
  const specParts = [
    resource.machineSpec?.cpu ? `CPU：${resource.machineSpec.cpu}` : "",
    resource.machineSpec?.memory ? `内存：${resource.machineSpec.memory}` : "",
    resource.machineSpec?.storage ? `存储：${resource.machineSpec.storage}` : "",
    resource.machineSpec?.interconnect ? `节点内互联：${resource.machineSpec.interconnect}` : "",
    resource.clusterNetwork && resource.clusterNetwork !== "待确认" ? `集群组网：${resource.clusterNetwork}` : "",
    resource.machineSpec?.bandwidth ? `网络带宽：${resource.machineSpec.bandwidth}` : ""
  ].filter(Boolean);
  const inclusions = formatFieldValue(resource.feeInclusions || {});
  const priceLine = customerPrice != null && customerPrice !== ""
    ? `¥${Number(customerPrice).toLocaleString("zh-CN")} ${customerUnit || "元 / 台 / 月"}（${priceMode || "含税"} · ${invoiceType || "专票"}）`
    : "待报价确认";

  const lines = [
    `【算力方案报价单】${demand.customerName ? `致 ${demand.customerName}` : ""}`,
    `方案节点：${nodeLabel || "节点 A"}（已脱敏）`,
    `1. 核心配置：${brandModel}${vram}`,
    `2. 规模与节点：${scale} · 机房区域：${regionText}`,
    specParts.length ? `3. 硬件与网络：${specParts.join("；")}` : "",
    `4. 交付与商务：${resource.deliveryMode || "待确认"} · 付款 ${resource.paymentMethod || "待确认"} · 起租 ${resource.minRentalUnit || "1 台"} / 租期 ${resource.rentTerm || "待确认"}`,
    `5. 验证与包含：${resource.trialSupported ? "支持远程试机" : "试机待协商"} / ${resource.siteVisitAllowed ? "可预约看机房" : "看机房待协商"}${inclusions !== "待确认" && inclusions !== "—" ? ` · 费用含：${inclusions}` : ""}`,
    `6. 报价金额：${priceLine}`,
    `7. 报价有效期：${validUntil || "7 日内有效（以正式书面盖章为准）"}`,
    note ? `补充说明：${note}` : ""
  ].filter(Boolean);
  return lines.join("\n");
}

function formatRegionBrief(region) {
  return formatRegionDisplay(region, " ") || "不限区域";
}

export function buildGroupSourcingText(demand = {}, options = {}) {
  const brandPart = demand.customerBrand === "其他"
    ? (demand.customerBrandCustom || "")
    : (demand.customerBrand || demand.brand || "");
  const modelPart = demand.modelText || (demand.model === "其他" ? demand.customModel : demand.model) || "";
  const specLine = [brandPart, modelPart].filter(Boolean).join(" · ") || demand.serviceType || "算力需求";

  const scaleParts = [];
  if (demand.machineCount) scaleParts.push(`${demand.machineCount} 台`);
  if (demand.totalCards) scaleParts.push(`${demand.totalCards} 卡`);
  const scaleLine = scaleParts.join(" / ") || "数量待定";

  const regionRules = (demand.regionAcceptance?.rules || [])
    .filter((r) => r && r.region)
    .map((r) => `${r.region}（${r.attitude || "待定"}${r.reason ? "：" + r.reason : ""}）`);
  const regionBase = demand.regionAcceptance?.mode === "接受全国" ? "接受全国机房" : formatRegionBrief(demand.region);
  const regionLine = regionRules.length ? `${regionBase}；备注：${regionRules.join("；")}` : regionBase;

  const budgetLine = !options.hideBudget && demand.budget
    ? `约 ¥${Number(demand.budget).toLocaleString("zh-CN")} / ${demand.budgetPeriod || "月"}（${demand.budgetTaxIncluded === false ? "未税" : "含税"}）`
    : "预算一单一议";

  const lines = [
    `【寻卡找货·直签需求】`,
    `• 需求型号：${specLine}${demand.serviceType ? `（${demand.serviceType}）` : ""}`,
    `• 需求规模：${scaleLine}`,
    `• 期望租期：${demand.rentMonths ? `${demand.rentMonths} 个月` : "待定"}${demand.startDate ? `（预计 ${demand.startDate} 起租）` : ""}`,
    `• 机房区域：${regionLine}`,
    `• 组网与用途：${demand.networkNeed || "待确认"}${demand.purpose ? ` · 用途：${demand.purpose}` : ""}`,
    `• 发票与预算：${demand.invoiceRequirement || "不限"} · ${budgetLine}`,
    `直签居间合作，有一手现货或明确排期的伙伴欢迎私发配置单与含税底价。`
  ];
  return lines.join("\n");
}

export function buildMultiNodeCompareText(resources = [], { demand = {}, customPrices = {}, includeSpec = true } = {}) {
  const list = Array.isArray(resources) ? resources.filter(Boolean) : [];
  if (!list.length) return "";
  const demandModel = demand?.modelText || (demand?.model === "其他" ? demand?.customModel : demand?.model) || "";
  const header = `【多节点算力方案对比（已脱敏）】${demand?.customerName ? `致 ${demand.customerName}` : ""}`;
  const sub = demandModel ? `对应需求：${demandModel}${demand.rentMonths ? ` · ${demand.rentMonths}个月` : ""}` : "";

  const blocks = list.map((r, idx) => {
    const letter = String.fromCharCode(65 + idx);
    const region = formatRegionBrief(r.region);
    const model = [
      r.machineBrand === "其他" ? r.machineBrandCustom : r.machineBrand,
      r.modelText || (r.model === "其他" ? r.customModel : r.model)
    ].filter(Boolean).join(" · ") || "算力服务器";
    const scale = [
      r.cardsPerMachine ? `单机${r.cardsPerMachine}卡` : "",
      r.rentableMachines ? `可供${r.rentableMachines}台` : ""
    ].filter(Boolean).join(" / ") || "规模待确认";
    const specParts = includeSpec ? [
      r.machineSpec?.cpu ? `CPU ${r.machineSpec.cpu}` : "",
      r.machineSpec?.memory ? `内存 ${r.machineSpec.memory}` : "",
      r.machineSpec?.storage ? `存储 ${r.machineSpec.storage}` : "",
      r.clusterNetwork && r.clusterNetwork !== "待确认" ? r.clusterNetwork : ""
    ].filter(Boolean) : [];
    const customPrice = customPrices[r.id];
    const priceText = customPrice !== undefined && customPrice !== null && customPrice !== ""
      ? `¥${Number(customPrice).toLocaleString("zh-CN")} ${r.quotes?.[r.quotes.length - 1]?.unit || "元 / 台 / 月"}`
      : "一单一议";
    const invoice = r.invoiceType && r.invoiceType !== "待补" ? r.invoiceType : "专票";

    return [
      `▸ 节点 ${letter}（${region}）`,
      `  配置与规模：${model}${r.vram ? `（${r.vram}）` : ""} · ${scale}`,
      specParts.length ? `  硬件与组网：${specParts.join(" / ")}` : "",
      `  交付与商务：${r.deliveryMode || "待确认"} · ${r.paymentMethod || "待确认"} · 租期 ${r.rentTerm || "待确认"}`,
      `  对外参考报价：${priceText}（含税 · ${invoice}）`
    ].filter(Boolean).join("\n");
  });

  const footer = "注：以上节点均支持供需直签与居间服务，报价与可用性以实际签约及书面确认为准；如需远程试机请告知优先节点。";
  return [header, sub, ...blocks, footer].filter(Boolean).join("\n\n");
}

export function computeQuickFollowUpDate(preset, baseDate = new Date()) {
  const base = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  if (Number.isNaN(base.getTime())) return formatLocalDate(new Date());
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  if (preset === "tomorrow") {
    d.setDate(d.getDate() + 1);
  } else if (preset === "plus3") {
    d.setDate(d.getDate() + 3);
  } else if (preset === "nextMonday") {
    const day = d.getDay(); // 0 周日, 1 周一 ... 6 周六
    const delta = day === 0 ? 1 : (8 - day);
    d.setDate(d.getDate() + delta);
  }
  return formatLocalDate(d);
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
  resources = state.resources
} = {}) {
  const results = [];
  if (kind === "demand") {
    const name = normStr(draft.customerName);
    if (name.length < 2) return [];
    const model = normStr(draft.modelText || draft.model);
    for (const d of (demands || [])) {
      if (d.id === excludeId || (hideDemo && d.isDemo)) continue;
      const targetName = normStr(d.customerName);
      if (!targetName) continue;
      if (targetName === name || targetName.includes(name) || name.includes(targetName)) {
        const targetModel = normStr(d.modelText || d.model);
        const sameModel = model && targetModel && (targetModel.includes(model) || model.includes(targetModel));
        results.push({
          id: d.id,
          title: d.customerName,
          subtitle: d.modelText || d.model || d.serviceType || "待补型号",
          reason: sameModel ? "同客户 + 相似型号" : "客户名称相似"
        });
      }
    }
  } else if (kind === "resource") {
    const supplier = normStr(draft.supplierName);
    if (supplier.length < 2) return [];
    const model = normStr(draft.modelText || draft.model);
    for (const r of (resources || [])) {
      if (r.id === excludeId || (hideDemo && r.isDemo)) continue;
      const targetSupplier = normStr(r.supplierName);
      if (!targetSupplier) continue;
      if (targetSupplier === supplier || targetSupplier.includes(supplier) || supplier.includes(targetSupplier)) {
        const targetModel = normStr(r.modelText || r.model);
        const sameModel = model && targetModel && (targetModel.includes(model) || model.includes(targetModel));
        results.push({
          id: r.id,
          title: r.supplierName,
          subtitle: r.modelText || r.model || r.serviceType || "待补型号",
          reason: sameModel ? "同供应方 + 同型号" : "供应方名称相似",
          priority: sameModel ? 0 : 1
        });
      }
    }
    results.sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
  }
  return results.slice(0, 5);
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
    if (qCompany && (n.includes(qCompany) || qCompany.includes(n))) return true;
    if (qName && (n.includes(qName) || qName.includes(n))) return true;
    if (qKeyword && n.includes(qKeyword)) return true;
    return false;
  };
  const matchContactObj = (c) => {
    if (!c) return false;
    if (typeof c === "string") return matchText(c);
    if (qName && normStr(c.name) && (normStr(c.name).includes(qName) || qName.includes(normStr(c.name)))) return true;
    if (qPhone && c.phone && (String(c.phone).includes(qPhone) || (qPhone.length >= 4 && String(c.phone).endsWith(qPhone)))) return true;
    if (qWechat && normStr(c.wechat) && normStr(c.wechat).includes(qWechat)) return true;
    if (qKeyword && [c.name, c.phone, c.wechat, c.company].some((v) => normStr(v).includes(qKeyword))) return true;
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
  if (qIntId) {
    const partner = (dataState.intermediaries || []).find((i) => i.id === qIntId);
    if (partner) pushContact({ name: partner.contact || partner.name, company: partner.name, channelType: partner.channelRole || "同行渠道" });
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

  const title = query.company || query.name || query.keyword || query.phone || query.wechat || "关联实体全貌";
  const subtitleParts = [];
  if (demands.length) subtitleParts.push(`需求 ${demands.length}`);
  if (resources.length) subtitleParts.push(`货源 ${resources.length}`);
  if (deals.length) subtitleParts.push(`商机 ${deals.length}`);

  return {
    title,
    subtitle: subtitleParts.join(" · ") || "暂无直接业务记录",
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

export function convertComputeUnitPrices({ value, fromUnit = "machine_month", cardsPerMachine = 8, hoursPerMonth = 720 } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return { machineMonth: null, cardMonth: null, cardHour: null, machineYear: null };
  }
  const cards = Math.max(1, Number(cardsPerMachine) || 8);
  const hours = Math.max(1, Number(hoursPerMonth) || 720);
  let machineMonth = 0;
  if (fromUnit === "machine_month") {
    machineMonth = num;
  } else if (fromUnit === "card_month") {
    machineMonth = num * cards;
  } else if (fromUnit === "card_hour") {
    machineMonth = num * hours * cards;
  } else {
    return { machineMonth: null, cardMonth: null, cardHour: null, machineYear: null };
  }
  const round2 = (x) => Math.round(x * 100) / 100;
  return {
    machineMonth: round2(machineMonth),
    cardMonth: round2(machineMonth / cards),
    cardHour: round2(machineMonth / cards / hours),
    machineYear: round2(machineMonth * 12)
  };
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

export function deleteDemand(id) {
  const activeDeal = state.deals.find((d) => d.status !== "已关闭" && d.demandId === id);
  if (activeDeal) throw new Error("该需求已关联进行中商机，请先关闭或删除对应商机后再删除。");
  state.demands = state.demands.filter((d) => d.id !== id);
  state.matches = state.matches.filter((m) => m.demandId !== id);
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
  persist();
  return true;
}

export function deleteDeal(id) {
  state.deals = state.deals.filter((d) => d.id !== id);
  state.matches.forEach((m) => {
    if (m.dealId === id) m.dealId = "";
  });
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

export function renewResourceValidity(id, days = 7) {
  const resource = state.resources.find((r) => r.id === id);
  if (!resource) throw new Error("找不到该货源。");
  const todayStr = dateToday();
  const addDays = (baseStr, offset) => {
    const base = baseStr && baseStr > todayStr ? new Date(baseStr + "T00:00:00") : new Date(todayStr + "T00:00:00");
    base.setDate(base.getDate() + Math.max(1, Number(offset) || 7));
    return base.toISOString().slice(0, 10);
  };
  const latestQuote = [...(resource.quotes || [])].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代");
  if (latestQuote) {
    latestQuote.validUntil = addDays(latestQuote.validUntil, days);
    latestQuote.status = quoteStatus(latestQuote);
  }
  resource.stock = resource.stock || {};
  resource.stock.validUntil = addDays(resource.stock.validUntil, days);
  if (!resource.stock.confirmedAt) resource.stock.confirmedAt = todayStr;
  resource.stock.status = stockStatus(resource.stock);
  resource.stockStatus = resource.stock.status;
  resource.stockConfirmationStatus = stockConfirmationStatus(resource.stock);
  resource.quoteStatus = latestQuote?.status || resource.quoteStatus || "待报价";
  resource.verifiedStatus = resourceVerifyStatus(resource);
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

const BACKUP_COLLECTION_KEYS = ["demands", "resources", "deals", "intermediaries", "matches", "followups", "evidence", "attachments", "fieldHistory", "contacts", "quoteDispatchLogs"];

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

export function buildFinancialCsv({ includeDemo = false } = {}) {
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
      feeGross, feeTaxRate, feeReceivable, intermediaryNames, intGross, intPayable, net, leaseEnd, String(d.createdAt || "").slice(0, 10)
    ].map(esc).join(","));
  });
  return "\uFEFF" + rows.join("\r\n");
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
  reopenDeal,
  addFollowUp,
  saveQuote,
  saveFee,
  saveIntermediaryFee,
  saveIntermediary,
  saveMatch,
  evaluateMatch,
  computeSpreadHint,
  attachResourceToDeal,
  saveIntentEvent,
  getResourceMissingFields,
  getDemandMissingFields,
  buildResourceFollowUpText,
  buildDemandFollowUpText,
  buildGroupSourcingText,
  buildMultiNodeCompareText,
  buildCustomerQuoteText,
  computeQuickFollowUpDate,
  getDealLastActivityAt,
  isStaleDeal,
  getStaleDeals,
  isDemandUntouched,
  findDuplicateRecords,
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
  retryPersist,
  resetDemo,
  exportBackupData,
  importBackupData,
  formatFieldLabel,
  formatFieldValue,
  getDealProfit,
  getStockStatus,
  getQuoteStatus
};
