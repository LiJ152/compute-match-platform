import { formatRegionDisplay } from "../regions.js";

export function formatLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const dateToday = () => formatLocalDate();

export function formatFieldValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return "空";
    return value.map((item) => formatFieldValue(item)).join("、");
  }
  if (typeof value === "object") {
    if (!Object.keys(value).length) return "待确认";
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
    ? (resource.region.trim() || "待确认")
    : ([resource.region?.province, resource.region?.city].filter(Boolean).join(" ") || "待确认");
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

  const items = [
    `核心配置：${brandModel}${vram}`,
    `规模与节点：${scale} · 机房区域：${regionText}`,
    specParts.length ? `硬件与网络：${specParts.join("；")}` : "",
    `交付与商务：${resource.deliveryMode || "待确认"} · 付款 ${resource.paymentMethod || "待确认"} · 起租 ${resource.minRentalUnit || "1 台"} / 租期 ${resource.rentTerm || "待确认"}`,
    `验证与包含：${resource.trialSupported ? "支持远程试机" : "试机待协商"} / ${resource.siteVisitAllowed ? "可预约看机房" : "看机房待协商"}${inclusions !== "待确认" && inclusions !== "—" ? ` · 费用含：${inclusions}` : ""}`,
    `报价金额：${priceLine}`,
    `报价有效期：${validUntil || "7 日内有效（以正式书面盖章为准）"}`
  ].filter(Boolean).map((text, idx) => `${idx + 1}. ${text}`);
  const lines = [
    `【算力方案报价单】${demand.customerName ? `致 ${demand.customerName}` : ""}`,
    `方案节点：${nodeLabel || "节点 A"}（已脱敏）`,
    ...items,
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
    const day = d.getDay();
    const delta = day === 0 ? 1 : (8 - day);
    d.setDate(d.getDate() + delta);
  }
  return formatLocalDate(d);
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

function fmtCurrency(n) {
  if (n === null || n === undefined || n === "" || !Number.isFinite(Number(n))) return "待定";
  return `¥${Number(n).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildInternalSettlementText({
  deal = {},
  demand = {},
  resources = [],
  intermediaries = [],
  profit = {},
  canSeeNet = true
} = {}) {
  const fee = deal.fee || {};
  const contract = deal.contract || {};
  const delivery = deal.delivery || {};
  const supplierNames = (resources || []).map((r) => r?.supplierName).filter(Boolean).join("、") || "待补";
  const customerName = demand?.customerName || contract.customerEntity || "待补";
  const spec = demand?.modelText || demand?.model || "算力资源";
  const nodes = Array.isArray(fee.nodes) ? fee.nodes : [];
  const intFees = Array.isArray(deal.intermediaryFees) ? deal.intermediaryFees : [];
  const findIntName = (id) => (intermediaries || []).find((i) => i.id === id)?.name || "合作同行";

  const lines = [
    `【内部财务结算对账单】${deal.title || spec}`,
    `1. 项目主体：需求方「${customerName}」 ⇄ 供给方「${supplierNames}」（型号：${spec}）`,
    `2. 合同与交付：合同号 ${contract.number || "待签约"} · 租期 ${contract.leaseMonths || contract.rentMonths || "待定"} 个月（${contract.leaseStartAt || "起租待定"} ~ ${contract.leaseEndAt || "到期待定"}）· 交付状态：${delivery.status || "待补"}`,
    `3. 应收居间服务费：${fmtCurrency(fee.amount)}（付款方：${fee.payer || "客户"} · ${fee.priceMode || "含税"} · ${fee.invoiceType || "待补"} · 状态：${fee.status || "未约定"}）`
  ];
  if (nodes.length) {
    lines.push("   收款节点明细：");
    nodes.forEach((n, idx) => {
      lines.push(`   - 节点${idx + 1} ${n.name || "收付节点"}：${fmtCurrency(n.amount)} · 计划 ${n.plannedAt || "待定"} · 到账 ${n.status || "未到期"} · 开票 ${n.invoiceStatus || "未开"}`);
    });
  }
  if (intFees.length) {
    lines.push("4. 应付合作同行明细：");
    intFees.forEach((entry, idx) => {
      const f = entry.fee || {};
      lines.push(`   - ${idx + 1}. ${findIntName(entry.intermediaryId)}（${entry.role || "渠道"}）：${fmtCurrency(f.amount ?? f.value)} ${f.unit || "元"} · 付款方 ${entry.payer || "平台"} · ${f.invoiceType || "待补"} · 状态 ${f.status || entry.status || "未约定"}`);
    });
  } else {
    lines.push("4. 应付合作同行明细：无");
  }
  if (canSeeNet) {
    const margin = Number.isFinite(Number(profit.netProfitMargin)) ? `${(Number(profit.netProfitMargin) * 100).toFixed(2)}%` : "—";
    lines.push(`5. 税费与净利测算：不含税服务费 ${fmtCurrency(profit.serviceFeeNetAmount)} · 增值税 ${fmtCurrency(profit.vatPayableAmount)} · 附加税 ${fmtCurrency(profit.surchargeAmount)} · 所得税 ${fmtCurrency(profit.incomeTaxAmount)} · 预计税后净收入 ${fmtCurrency(profit.netIncome)}（净利率 ${margin}）`);
  }
  return lines.join("\n");
}

export function buildIntermediarySettlementText({
  deal = {},
  demand = {},
  entry = {},
  intermediary = {}
} = {}) {
  const f = entry?.fee || {};
  const contract = deal?.contract || {};
  const partnerName = intermediary?.name || "合作伙伴";
  const spec = demand?.modelText || demand?.model || "算力服务";
  const months = contract.leaseMonths || contract.rentMonths || demand?.rentMonths || "";
  const lines = [
    `【合作渠道结算核对单】致 ${partnerName}`,
    `1. 合作项目：${spec}${months ? ` · 租期 ${months} 个月` : ""}`,
    `2. 合作角色：${entry?.role || "渠道"} · 付款方：${entry?.payer || "平台"}`,
    `3. 结算金额：${fmtCurrency(f.amount ?? f.value)} ${f.unit || "元"}（${f.method || "固定"} · ${f.priceMode || "含税"}）`,
    `4. 票据与税点：票种 ${f.invoiceType || "待补"} · 税点承担方：${f.taxBearer || "中介"}`,
    `5. 当前结算状态：${f.status || entry?.status || "未约定"}`,
    `请核对以上金额与开票要求，确认无误后回复即可安排对账打款。`
  ];
  return lines.join("\n");
}

export function buildDealFollowUpText({
  deal = {},
  demand = {},
  resource = {},
  staleDays = 0
} = {}) {
  const customer = deal?.contract?.customerEntity || demand?.customerName || deal?.title || "老板";
  const spec = demand?.modelText || demand?.model || resource?.modelText || resource?.model || "算力集群";
  const stage = Number(deal?.stage ?? 0);
  const pocStatus = deal?.poc?.status || "";
  if (stage === 4 || pocStatus === "预约中" || pocStatus === "试机中") {
    return `${customer}您好，跟进一下咱们这边 ${spec} 的测试体验进展，目前跑下来显卡性能和网络都还顺手吗？如果测试没问题，我这边可以提前帮您把合同条款和上线排期对一下。`;
  }
  if (stage === 5 || stage === 6) {
    return `${customer}您好，之前同步的 ${spec} 签约方案和合同细节您这边审批推进得怎么样了？如有需要补充机房资质或调整结算节奏的地方，随时跟我说，我来协调上游配合。`;
  }
  if (stage >= 7) {
    return `${customer}您好，${spec} 这批机器目前交付和运行情况都顺利吗？顺便同步一下本阶段居间服务费的开票与结算节点，麻烦财务这边协助安排。`;
  }
  if (Number(staleDays) >= 3) {
    return `${customer}您好，前几天给您发的 ${spec} 报价方案不知道内部评估得怎么样了？如果预算、机房区域或者卡型配置需要微调，我手里还有几家可对比节点，随时按您最新口径再出一版。`;
  }
  return `${customer}您好，跟进一下 ${spec} 这边最新进度，机房目前还能按之前沟通的口径对接，您这边如果方便的话这两天咱们敲一下测试或下一步安排。`;
}
