import { normalizeRegionName } from "../regions.js";
import { evaluateResourceAllInMonthly, runUpstreamSpecAudit } from "./upstream-kb.js";

const MATCH_FAMILY_PATTERNS = [
  ["GB200", /(?<![A-Za-z0-9])GB200(?![A-Za-z0-9])/i],
  ["B300", /(?<![A-Za-z0-9])B300(?![A-Za-z0-9])/i],
  ["B200", /(?<![A-Za-z0-9])B200(?![A-Za-z0-9])/i],
  ["H200", /(?<![A-Za-z0-9])H200(?![A-Za-z0-9])/i],
  ["H100", /(?<![A-Za-z0-9])H100(?![A-Za-z0-9])/i],
  ["H800", /(?<![A-Za-z0-9])H800(?![A-Za-z0-9])/i],
  ["H20", /(?<![A-Za-z0-9])H20(?![A-Za-z0-9])/i],
  ["A100", /(?<![A-Za-z0-9])A100(?![A-Za-z0-9])/i],
  ["A800", /(?<![A-Za-z0-9])A800(?![A-Za-z0-9])/i],
  ["A30", /(?<![A-Za-z0-9])A30(?![A-Za-z0-9])/i],
  ["A10", /(?<![A-Za-z0-9])A10(?![A-Za-z0-9])/i],
  ["L40S", /(?<![A-Za-z0-9])L40S(?![A-Za-z0-9])/i],
  ["L40", /(?<![A-Za-z0-9])L40(?![A-Za-z0-9])/i],
  ["L20", /(?<![A-Za-z0-9])L20(?![A-Za-z0-9])/i],
  ["L4", /(?<![A-Za-z0-9])L4(?![A-Za-z0-9])/i],
  ["5090D", /(?<![A-Za-z0-9])(?:RTX\s*)?5090D(?![A-Za-z0-9])/i],
  ["5090", /(?<![A-Za-z0-9])(?:RTX\s*)?5090(?![A-Za-z0-9])/i],
  ["4090D", /(?<![A-Za-z0-9])(?:RTX\s*)?4090D(?![A-Za-z0-9])/i],
  ["4090", /(?<![A-Za-z0-9])(?:RTX\s*)?4090(?![A-Za-z0-9])/i],
  ["3090", /(?<![A-Za-z0-9])(?:RTX\s*)?3090(?![A-Za-z0-9])/i],
  ["910C", /(?<![A-Za-z0-9])910C(?![A-Za-z0-9])/i],
  ["910B", /(?<![A-Za-z0-9])910B[1-4]?(?![A-Za-z0-9])|Atlas\s*800T\s*A2/i],
  ["910A", /(?<![A-Za-z0-9])910A(?![A-Za-z0-9])/i],
  ["310P", /(?<![A-Za-z0-9])310P(?![A-Za-z0-9])|Atlas\s*800I\s*A2/i],
  ["MI325X", /(?<![A-Za-z0-9])MI325X?(?![A-Za-z0-9])/i],
  ["MI300X", /(?<![A-Za-z0-9])MI300X?(?![A-Za-z0-9])/i]
];

function extractMatchModelFamily(text = "") {
  const raw = String(text || "");
  if (!raw.trim()) return "";
  for (const [family, re] of MATCH_FAMILY_PATTERNS) {
    if (re.test(raw)) return family;
  }
  return "";
}

function extractFormFactor(text = "") {
  const s = String(text || "");
  const isSxm = /\b(?:SXM\d?|HGX|OAM)\b/i.test(s);
  const isPcie = /\b(?:PCIe|NVL)\b/i.test(s);
  if (isSxm && !isPcie) return "SXM/HGX";
  if (isPcie && !isSxm) return "PCIe/NVL";
  return "";
}

function extractVramGb(text = "") {
  const m = String(text || "").match(/(?<![A-Za-z0-9])(24|32|40|48|64|80|94|96|141|192|288)\s*G(?:B)?(?![A-Za-z0-9])/i);
  return m ? `${m[1]}G` : "";
}

function escapeRegExp(s = "") {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenWordMatches(haystack = "", token = "") {
  if (!token) return false;
  const re = new RegExp(`(?<![a-z0-9])${escapeRegExp(token)}(?![a-z0-9])`, "i");
  return re.test(haystack);
}

export function computeResourceSpreadMetric(demandItem, resource) {
  if (!resource) return { hasQuote: 0, hasSpread: 0, spread: -Infinity, allInMonthly: Infinity, baseMonthly: Infinity, unitConverted: false, hasAllInAdjustment: false, basisNote: "" };
  const quotes = [...(resource.quotes || [])].reverse();
  const q = quotes.find((item) => !item.supersededAt && item.status !== "已被新版本取代" && Number(item.amount) > 0);
  if (!q) return { hasQuote: 0, hasSpread: 0, spread: -Infinity, allInMonthly: Infinity, baseMonthly: Infinity, unitConverted: false, hasAllInAdjustment: false, basisNote: "" };
  const allInEval = evaluateResourceAllInMonthly(resource, q);
  if (!allInEval.valid) {
    return { hasQuote: 1, hasSpread: 0, spread: -Infinity, allInMonthly: Number(q.amount) || Infinity, baseMonthly: Number(q.amount) || Infinity, unitConverted: false, hasAllInAdjustment: false, basisNote: "" };
  }
  const basisNote = allInEval.hasAllInAdjustment
    ? "按含税全包同口径折算"
    : (allInEval.unitConverted ? "按跨单位折算整机月价" : "按客户预算粗算");
  if (!demandItem?.budget || !(Number(demandItem.budget) > 0)) {
    return {
      hasQuote: 1,
      hasSpread: 0,
      spread: -Infinity,
      allInMonthly: allInEval.allInMonthly,
      baseMonthly: allInEval.baseMonthly,
      unitConverted: allInEval.unitConverted,
      hasAllInAdjustment: allInEval.hasAllInAdjustment,
      basisNote
    };
  }
  const cpm = Math.max(1, Number(resource.cardsPerMachine) || 8);
  const isCardBilled = allInEval.unitKind === "card_month" || allInEval.unitKind === "card_hour";
  const scale = Number(demandItem.machineCount) > 0
    ? Number(demandItem.machineCount)
    : (Number(demandItem.totalCards) > 0
      ? (isCardBilled ? Number(demandItem.totalCards) / cpm : Math.ceil(Number(demandItem.totalCards) / cpm))
      : 1);
  const perMachineMonthly = allInEval.allInMonthly;
  const period = demandItem.budgetPeriod || "月";
  let diff = 0;
  if (period === "总额" || period === "总价") {
    const months = Math.max(1, Number(demandItem.rentMonths) || 1);
    diff = Number(demandItem.budget) - perMachineMonthly * scale * months;
  } else {
    const upMonthly = period.startsWith("单") ? perMachineMonthly : perMachineMonthly * scale;
    diff = Number(demandItem.budget) - upMonthly;
  }
  return {
    hasQuote: 1,
    hasSpread: 1,
    spread: Math.round(diff),
    allInMonthly: perMachineMonthly,
    baseMonthly: allInEval.baseMonthly,
    unitConverted: allInEval.unitConverted,
    hasAllInAdjustment: allInEval.hasAllInAdjustment,
    basisNote,
    period
  };
}

export function evaluateMatch(demandItem, resource, hard = { model: true, quantity: true, region: true, invoice: true, verifiedFirstHand: false }, role = "me") {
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
  const demandModelScope = [demandItem.model, specText, demandItem.customModel].filter(Boolean).join(" ");
  const resourceSpecText = [resource.modelText, resourceModel, resource.customModel, resource.machineBrand, resource.machineBrandCustom, resource.vram].filter(Boolean).join(" ");

  const demFamily = extractMatchModelFamily(demandModelScope);
  const resFamily = extractMatchModelFamily(resourceSpecText);
  const subFamilies = (demandItem.modelSubstitutable || []).map((m) => extractMatchModelFamily(m)).filter(Boolean);
  const hasSpec = Boolean(demandItem.model || specText);

  let modelMatches = false;
  let modelVariantWarning = "";
  if (!hasSpec) {
    modelMatches = brandMatches;
  } else if (exactMatches) {
    modelMatches = brandMatches;
  } else if (demFamily && resFamily) {
    modelMatches = brandMatches && (demFamily === resFamily || subFamilies.includes(resFamily));
    if (modelMatches) {
      const demForm = extractFormFactor(demandModelScope);
      const resForm = extractFormFactor(`${resourceSpecText} ${resource.notes || ""}`);
      if (demForm && resForm && demForm !== resForm) {
        modelVariantWarning = `形态差异：需求要求 ${demForm}，货源为 ${resForm}`;
      } else {
        const demVram = extractVramGb(demandModelScope);
        const resVram = extractVramGb(resourceSpecText);
        if (demVram && resVram && demVram !== resVram) {
          modelVariantWarning = `显存差异：需求 ${demVram}，货源 ${resVram}`;
        }
      }
    }
  } else if (demFamily && !resFamily) {
    modelMatches = false;
  } else {
    // 非主流自定义型号：改用词边界匹配，彻底杜绝子串误命中
    const tokens = String(specText || demandItem.model || "").toLowerCase().match(/[a-z0-9]+/g) || [];
    const wordHit = tokens.length > 0 && tokens.every((t) => tokenWordMatches(resourceSpecText, t));
    const exactStrHit = Boolean(norm(specText)) && (norm(resourceSpecText) === norm(specText) || (Boolean(norm(resourceModel)) && norm(resourceModel) === norm(specText)));
    modelMatches = brandMatches && (wordHit || exactStrHit);
  }

  if (!modelMatches && hard.model) hardReasons.push(!brandMatches ? "品牌不匹配" : "型号不匹配");
  const demandLabel = [demandBrandName, specText || demandItem.model].filter(Boolean).join(" ");
  const resourceLabel = [resource.modelText || resourceModel || "待补", resource.machineBrand].filter(Boolean).join(" · ");
  const modelConclusion = !hasSpec && !demandBrandName
    ? "待补资料"
    : (!modelMatches ? "不符合" : (modelVariantWarning ? "部分符合" : "符合"));
  const modelNote = !hasSpec && !demandBrandName
    ? "需求品牌/型号待补"
    : (!modelMatches
      ? "需求 " + demandLabel + "，资源 " + resourceLabel
      : (modelVariantWarning ? `${resourceLabel}（${modelVariantWarning}）` : resourceLabel));
  add("型号", modelConclusion, modelNote);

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
  const demandRegionText = normalizedRegion(demandItem.region);
  const demandRegionParts = (typeof demandItem.region === "string"
    ? [demandItem.region]
    : [demandItem.region?.province, demandItem.region?.city, demandItem.region?.county, demandItem.region?.customTag, demandItem.region?.label]
  )
    .map(normalizeRegionName)
    .filter((p) => p && !/^(?:不限|全国|待补|待确认|均可|无要求)$/.test(p));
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
  const regionOverlap = Boolean(
    demandRegionParts.length
    && resourceRegionParts.length
    && demandRegionParts.some((dp) => resourceRegionParts.some((rp) => rp === dp || rp.includes(dp) || dp.includes(rp)))
  );
  const regionCrossProvince = Boolean(
    !matchingRule
    && demandRegionParts.length
    && resourceRegionParts.length
    && !regionOverlap
  );
  if (regionRejected && hard.region) hardReasons.push("客户拒绝该地域");
  const regionConclusion = regionRejected
    ? "不符合"
    : matchingRule?.attitude === "有条件"
      ? "部分符合"
      : !resourceRegion
        ? "待补"
        : regionCrossProvince
          ? "部分符合"
          : "符合";
  const regionNote = regionRejected
    ? (matchingRule.reason || matchingRule.quote || "客户规则为拒绝")
    : matchingRule?.attitude === "有条件"
      ? (matchingRule.reason || matchingRule.quote || "需满足地域条件")
      : !resourceRegion
        ? "地域待补"
        : regionCrossProvince
          ? `跨省待确认（客户意向：${demandRegionText}，机房：${resourceRegion}）`
          : resourceRegion;
  add("地域", regionConclusion, regionNote);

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
    const qUnit = quote.unit || "元/台/月";
    const allInEval = evaluateResourceAllInMonthly(resource, quote);
    const period = demandItem.budgetPeriod || "月";
    const isMonthlyBudget = period === "月" || period.startsWith("单");
    if (budget && allInEval.valid && isMonthlyBudget) {
      const compareMonthly = allInEval.allInMonthly;
      const within = compareMonthly <= budget;
      priceConclusion = within ? "符合" : "部分符合";
      const extraTags = [];
      if (allInEval.unitConverted) extraTags.push(`折整机 ¥${allInEval.baseMonthly.toLocaleString("zh-CN")}/台/月`);
      if (allInEval.hasAllInAdjustment) {
        const addText = allInEval.additions.map((a) => a.label).join("+");
        extraTags.push(`${addText}→全包 ¥${compareMonthly.toLocaleString("zh-CN")}/台/月`);
      }
      const normDetail = extraTags.length ? `（${extraTags.join("；")}）` : "";
      priceNote = `${quote.amount} ${qUnit}${normDetail} · 客户预算 ${budget} 元/${period}${within ? "" : (allInEval.hasAllInAdjustment ? "（按全包同口径已超预算，谨防隐性加价）" : "（超预算，需议价）")}`;
    } else if (budget && /月/.test(qUnit) && period === "月") {
      const within = Number(quote.amount) <= budget;
      priceConclusion = within ? "符合" : "部分符合";
      priceNote = `${quote.amount} ${qUnit} · 客户预算 ${budget} 元/月${within ? "" : "（超预算，需议价）"}`;
    } else {
      priceConclusion = "部分符合";
      priceNote = `${quote.amount} ${qUnit} · ${budget ? "客户预算 " + budget + " 元/" + period + "，计费口径需人工核对" : "客户预算待补"}`;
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

  if (hard.verifiedFirstHand) {
    const isFirstHand = resource.sourceTier === "一手直签" || resource.ownership === "一手直签";
    if (!isFirstHand && proof !== "已书面核验") {
      hardReasons.push("非一手直签且未书面核验");
    }
  }

  if (demandItem.networkNeed === "需多机高速互联（IB / RoCE）" && (resource.clusterNetwork === "普通以太网（单机独立）" || resource.clusterNetwork === "不支持多机互联")) {
    add("组网", "不符合", `需求需多机 IB/RoCE 互联，资源为「${resource.clusterNetwork}」`);
  }

  // 复用鱼塘 16 条硬件配置自洽排雷规则，撮合大厅同步亮灯防踩假配置
  const specScope = [
    resource.modelText,
    resource.model,
    resource.customModel,
    resource.vram,
    resource.clusterNetwork,
    resource.notes,
    resource.machineSpec?.cpu,
    resource.machineSpec?.memory,
    resource.machineSpec?.network,
    resource.machineSpec?.notes
  ].filter(Boolean).join(" ");
  const liveAudit = runUpstreamSpecAudit(specScope);
  const persistedRisks = Array.isArray(resource.upstreamRiskFlags) ? resource.upstreamRiskFlags : [];
  const redFlags = [...new Set([...liveAudit.redFlags, ...(resource.upstreamRiskLevel === "red" ? persistedRisks : [])])];
  const yellowFlags = [...new Set([...liveAudit.yellowFlags, ...(resource.upstreamRiskLevel === "yellow" ? persistedRisks : [])])];
  const specAudit = { redFlags, yellowFlags, allFlags: [...new Set([...redFlags, ...yellowFlags])] };

  const spreadMetric = computeResourceSpreadMetric(demandItem, resource);
  const summaryBits = [];
  if (modelConclusion === "符合") summaryBits.push("型号齐");
  if (!regionRejected && resourceRegion) {
    if (matchingRule?.attitude === "接受" || regionOverlap) summaryBits.push("地域吻合");
    else if (regionCrossProvince) summaryBits.push("跨省·待确认");
  }
  if (spreadMetric.hasSpread && role === "boss") {
    summaryBits.push(spreadMetric.spread >= 0
      ? `${spreadMetric.hasAllInAdjustment ? "全包" : ""}差价 +¥${Math.round(spreadMetric.spread).toLocaleString("zh-CN")}`
      : `超预算 ¥${Math.round(Math.abs(spreadMetric.spread)).toLocaleString("zh-CN")}`);
  }
  if (proof === "已书面核验") summaryBits.push("已书面核验");
  else if (resource.sourceTier === "一手直签" || resource.ownership === "一手直签") summaryBits.push("一手直签");
  const matchSummary = summaryBits.join(" · ");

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
  return {
    demand: demandItem,
    resource,
    hardReasons,
    dimensions: dimensionsResult,
    diffReasons,
    conclusion,
    specAudit,
    spreadMetric,
    matchSummary
  };
}

export function computeSpreadHint(demandItem, resource) {
  const m = computeResourceSpreadMetric(demandItem, resource);
  if (!m.hasSpread) return "";
  const diff = m.spread;
  if (m.period === "总额" || m.period === "总价") {
    if (diff > 0) return `参考总毛利空间约 ¥${Math.round(diff).toLocaleString("zh-CN")}（${m.basisNote}）`;
    if (diff < 0) return `超出客户总额预算约 ¥${Math.round(Math.abs(diff)).toLocaleString("zh-CN")}（${m.basisNote}）`;
    return "";
  }
  const label = String(m.period || "月").startsWith("单") ? "单价" : "月";
  if (diff > 0) return `参考${label}毛利空间约 ¥${Math.round(diff).toLocaleString("zh-CN")}（${m.basisNote}）`;
  if (diff < 0) return `超出客户${label}预算约 ¥${Math.round(Math.abs(diff)).toLocaleString("zh-CN")}（${m.basisNote}）`;
  return "";
}
