// 核心台账统一 CSV 导出工具（UTF-8 BOM 防 Excel 乱码、防公式注入、严格遵守隐私演示模式脱敏）

export function escapeCsvCell(raw) {
  let s = raw == null ? "" : String(raw);
  s = s.replace(/\r?\n/g, " ").trim();
  // 防 Excel / WPS 公式注入
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsvDocument(headers = [], rows = []) {
  const headLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return `\uFEFF${[headLine, ...bodyLines].join("\r\n")}`;
}

export function triggerCsvDownload(csvText, filename) {
  if (typeof document === "undefined" || typeof Blob === "undefined") return;
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatRegionBrief(region) {
  if (!region) return "";
  if (typeof region === "string") return region;
  return [region.province, region.city, region.area, region.note].filter(Boolean).join(" ");
}

function getLatestValidQuote(resource = {}) {
  const quotes = [...(resource.quotes || [])].reverse();
  return quotes.find((q) => q && !q.supersededAt && q.status !== "已被新版本取代") || quotes[0] || null;
}

export function buildDemandsCsv(demands = [], { role = "boss" } = {}) {
  const isBoss = role === "boss";
  const headers = [
    "需求编号",
    "客户名称",
    "来源",
    "显卡型号/规格",
    "需求规模",
    "租期(月)",
    "心理预算",
    "要求地域",
    "组网要求",
    "发票要求",
    "响应截止",
    "状态",
    "备注"
  ];
  const rows = (Array.isArray(demands) ? demands : []).map((d) => {
    const scale = d.machineCount
      ? `${d.machineCount}台`
      : d.totalCards
        ? `${d.totalCards}卡`
        : "待补";
    const budgetText = !isBoss
      ? "演示模式已隐藏"
      : Number(d.budget) > 0
        ? `${d.budget}元/${d.budgetPeriod || "月"}`
        : "待补";
    return [
      d.id || "",
      d.customerName || "",
      d.source || "",
      d.modelText || d.model || "",
      scale,
      d.rentMonths || "",
      budgetText,
      formatRegionBrief(d.region),
      d.networkNeed || "",
      d.invoiceRequirement || "",
      d.bidDeadline || "",
      d.status || "",
      d.purpose || ""
    ];
  });
  return buildCsvDocument(headers, rows);
}

export function buildResourcesCsv(resources = [], { role = "boss" } = {}) {
  const isBoss = role === "boss";
  const headers = [
    "货源编号",
    "供应方/机房",
    "货源层级",
    "显卡型号",
    "单机卡数",
    "可租台数",
    "所在地域",
    "跨节点组网",
    "交付状态",
    "上游底价",
    "报价单位",
    "发票类型",
    "报价有效期",
    "库存状态",
    "核验状态"
  ];
  const rows = (Array.isArray(resources) ? resources : []).map((r) => {
    const q = getLatestValidQuote(r);
    return [
      r.id || "",
      isBoss ? (r.supplierName || "") : "演示模式已隐藏",
      r.sourceTier || "一手直签",
      r.modelText || r.model || "",
      r.cardsPerMachine || 8,
      r.rentableMachines ?? 0,
      formatRegionBrief(r.region),
      r.clusterNetwork || "",
      r.deliveryMode || "",
      isBoss ? (q?.amount || "") : "演示模式已隐藏",
      q?.unit || "",
      q?.invoiceType || r.invoiceType || "",
      q?.validUntil || "",
      r.stockStatus || "",
      r.verifiedStatus || ""
    ];
  });
  return buildCsvDocument(headers, rows);
}

export function buildDealsCsv(deals = [], state = {}, { role = "boss" } = {}) {
  const isBoss = role === "boss";
  const demandMap = new Map((state.demands || []).map((d) => [d.id, d]));
  const resourceMap = new Map((state.resources || []).map((r) => [r.id, r]));
  const headers = [
    "商机编号",
    "客户名称",
    "需求型号",
    "匹配供应方",
    "当前阶段",
    "合同台数",
    "租期(月)",
    "客户签约总额(元)",
    "预计居间服务费(元)",
    "预计税后净赚(元)",
    "下次跟进日",
    "最近更新"
  ];
  const rows = (Array.isArray(deals) ? deals : []).map((deal) => {
    const demand = demandMap.get(deal.demandId) || {};
    const resource = resourceMap.get(deal.resourceId) || {};
    const contractTotal = Number(deal.contract?.customerTotalAmount ?? deal.contractAmount ?? 0) || "";
    const feeTotal = Number(deal.fee?.amount ?? deal.serviceFee ?? 0) || "";
    const netProfit = Number(deal.profit?.netProfit ?? deal.netProfit ?? 0) || "";
    return [
      deal.id || "",
      deal.customerName || demand.customerName || "",
      deal.modelText || demand.modelText || demand.model || "",
      isBoss ? (resource.supplierName || deal.supplierName || "") : "演示模式已隐藏",
      deal.stage || "",
      deal.contract?.quantity || demand.machineCount || "",
      deal.contract?.rentMonths || demand.rentMonths || "",
      isBoss ? contractTotal : "演示模式已隐藏",
      isBoss ? feeTotal : "演示模式已隐藏",
      isBoss ? netProfit : "演示模式已隐藏",
      deal.nextFollowUpDate || "",
      String(deal.updatedAt || "").slice(0, 10)
    ];
  });
  return buildCsvDocument(headers, rows);
}

export function buildLeasesCsv(leases = [], state = {}, { role = "boss" } = {}) {
  const isBoss = role === "boss";
  const demandMap = new Map((state.demands || []).map((d) => [d.id, d]));
  const headers = [
    "在租单号",
    "客户名称",
    "显卡型号",
    "在租台数",
    "租期(月)",
    "起租日期",
    "到期日期",
    "合同总额(元)",
    "居间服务费(元)",
    "预计税后净赚(元)",
    "履约状态"
  ];
  const rows = (Array.isArray(leases) ? leases : []).map((deal) => {
    const demand = demandMap.get(deal.demandId) || {};
    const startDate = deal.lease?.startDate || deal.delivery?.acceptedAt || deal.contract?.startDate || "";
    const endDate = deal.lease?.endDate || deal.contract?.endDate || "";
    const contractTotal = Number(deal.contract?.customerTotalAmount ?? 0) || "";
    const feeTotal = Number(deal.fee?.amount ?? 0) || "";
    const netProfit = Number(deal.profit?.netProfit ?? 0) || "";
    return [
      deal.id || "",
      deal.customerName || demand.customerName || "",
      deal.modelText || demand.modelText || demand.model || "",
      deal.contract?.quantity || demand.machineCount || "",
      deal.contract?.rentMonths || demand.rentMonths || "",
      startDate,
      endDate,
      isBoss ? contractTotal : "演示模式已隐藏",
      isBoss ? feeTotal : "演示模式已隐藏",
      isBoss ? netProfit : "演示模式已隐藏",
      deal.stage || "履约中"
    ];
  });
  return buildCsvDocument(headers, rows);
}
