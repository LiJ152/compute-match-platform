// 聊天记录与详细设备参数导入分析：本地规则提取，生成待人工确认草稿（正式版可替换为大模型解析，接口不变）
import { DEFAULT_MODEL_CATALOG, REGION_TREE } from "./data.js";

export const DEMO = `王经理：技嘉 H200 八卡整机剩 2 台，价格还是 13.8 万/台/月，年付
我：刘总那边要 2 台，租 12 个月，预算 15 万以内，人在深圳
王经理：下午发你盖章报价单`;

export const SPEC_DEMO = `【超聚变 H200 8卡算力服务器现货资源】
整机品牌：超聚变 8688H V7
GPU型号：NVIDIA H200 SXM 141G × 8卡（NVLink全互联）
CPU：双路 Intel Xeon 8468
内存：2TB DDR5
存储：8×3.84TB NVMe SSD
网络：8×400G IB 组网（支持多机集群）
机房位置：宁夏中卫算力园区
可租数量：4台现货即时开机，1台起租，6个月起租
报价：13.5 万/台/月（含税13%专票），押一付三
费用包含：含电费、含基础100M公网带宽，支持远程试机与看机房
报价有效至：2026-12-31`;

const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const CHIP_BRANDS = ["NVIDIA", "AMD", "Intel", "华为昇腾", "寒武纪", "海光", "沐曦", "摩尔线程", "天数智芯", "燧原", "壁仞", "昆仑芯", "平头哥", "景嘉微", "象帝先"];
const SERVER_BRANDS = ["浪潮", "新华三", "联想", "中科曙光", "超聚变", "中兴", "华为", "宝德", "同方", "长城", "技嘉", "华硕", "微星", "戴尔", "慧与", "超微", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台"];
const BRAND_ALIASES = { 英伟达: "NVIDIA", 昇腾: "华为昇腾", 曙光: "中科曙光", H3C: "新华三", 惠普: "慧与", HPE: "慧与", Supermicro: "超微" };
const MODEL_RE = /(H200|H100|H800|H20|A100|A800|A30|A10|B200|B100|(?:RTX\s?)?(?:5090|4090D?|3090|3080)|L40S?|L20|L4|MI3\d{2}X?|MI250|MI210|Gaudi\s?[23]|910[BC]?|310P|思元\s?\d{3}|MLU\s?\d{3}|K100(?:-AI)?|BW1000|C550|C500|S4000|S3000|S80|P800|R200|BR10[04]|天垓\s?\d{3}|智铠\s?\d{3}|云燧|含光\s?800|JM9\d{3}|JY10\d{2}|天钧[一二三]号)/gi;

const toNum = (s) => CN_NUM[s] ?? Number(s);

function findBrands(text) {
  const lower = String(text || "").toLowerCase();
  const names = [...new Set([...CHIP_BRANDS, ...SERVER_BRANDS, ...Object.keys(BRAND_ALIASES)])].sort((a, b) => b.length - a.length);
  const found = [];
  for (const name of names) {
    if (lower.includes(name.toLowerCase())) found.push(BRAND_ALIASES[name] || name);
  }
  const unique = [...new Set(found)];
  // 「华为昇腾」命中时去掉泛化的「华为」
  return unique.includes("华为昇腾") ? unique.filter((b) => b !== "华为") : unique;
}

function findRegion(text) {
  for (const [province, cityMap] of Object.entries(REGION_TREE)) {
    for (const city of Object.keys(cityMap)) {
      if (city === "市辖区" || city === "其他海外") continue;
      const shortCity = city.replace(/(特别行政区|自治州|地区|市|盟)$/, "");
      if (shortCity.length >= 2 && text.includes(shortCity)) {
        return { province, city, county: "", customTag: "" };
      }
    }
  }
  for (const [province, cityMap] of Object.entries(REGION_TREE)) {
    for (const [city, counties] of Object.entries(cityMap)) {
      for (const county of counties) {
        if (county === "其他海外" || county === "市辖区") continue;
        const shortCounty = county.replace(/(自治县|自治旗|市|县|区|旗)$/, "");
        if (shortCounty.length >= 2 && text.includes(shortCounty)) {
          return { province, city: city === "市辖区" ? province : city, county, customTag: "" };
        }
      }
    }
  }
  for (const province of Object.keys(REGION_TREE)) {
    const shortProv = province.replace(/(省|市|特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区)$/, "");
    if (shortProv.length >= 2 && text.includes(shortProv)) {
      return { province, city: "", county: "", customTag: "" };
    }
  }
  return "";
}

function addDays(n, baseDate = new Date()) {
  const d = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function matchCatalogModel(raw, models) {
  if (!models.length) return { category: "", brand: "", productLine: "", model: "", vram: "" };
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");
  const tokenize = (s) => String(s || "").toLowerCase().split(/[^a-z0-9\u4e00-\u9fa5]+/).filter(Boolean);
  const rawNorm = norm(raw);
  const normModels = models.map((m) => norm(m)).filter(Boolean);

  let bestExact = null;
  let bestWordMatch = null;

  for (const [category, brands] of Object.entries(DEFAULT_MODEL_CATALOG)) {
    for (const [brand, lines] of Object.entries(brands)) {
      if (brand === "其他") continue;
      for (const [productLine, items] of Object.entries(lines)) {
        for (const item of items) {
          const itemNorm = norm(item);
          const vramMatch = item.match(/(\d+(?:\.\d+)?)\s*G\b/i);
          const payload = { category, brand, productLine, model: item, vram: vramMatch ? `${vramMatch[1]}G` : "" };

          if (rawNorm.includes(itemNorm)) {
            if (!bestExact || itemNorm.length > bestExact.len) {
              bestExact = { len: itemNorm.length, payload };
            }
            continue;
          }

          const itemTokens = tokenize(item);
          const matchedModel = normModels.find((m) => itemTokens.includes(m) || itemTokens[0] === m);
          if (matchedModel) {
            if (!bestWordMatch || matchedModel.length > bestWordMatch.len) {
              bestWordMatch = { len: matchedModel.length, payload };
            }
          }
        }
      }
    }
  }
  return bestExact?.payload || bestWordMatch?.payload || { category: "", brand: "", productLine: "", model: "", vram: "" };
}

function extractLineValue(raw, keyRe) {
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(keyRe);
    if (m && m[1]) return m[1].trim().replace(/[；;，,]+$/, "");
  }
  return "";
}

function parseHardwareSpec(raw) {
  const cpu = extractLineValue(raw, /(?:CPU|处理器)\s*[:：]\s*(.+)/i)
    || (raw.match(/((?:双路|单路|2\*|2×)?\s*(?:Intel\s*Xeon|AMD\s*EPYC|鲲鹏|海光)[^\n，,;；]*)/i)?.[1]?.trim() || "");
  const memory = extractLineValue(raw, /(?:内存|RAM|系统内存)\s*[:：]\s*(.+)/i)
    || (raw.match(/(\d+(?:\.\d+)?\s*(?:TB|GB|G)\s*(?:DDR[45]|ECC)?(?:\s*内存)?)/i)?.[1]?.trim() || "");
  const storage = extractLineValue(raw, /(?:存储|硬盘|数据盘|系统盘)\s*[:：]\s*(.+)/i)
    || (raw.match(/((?:\d+\s*[×*xX]\s*)?\d+(?:\.\d+)?\s*(?:TB|GB)\s*(?:NVMe|SSD|U\.2|SAS)[^\n，,;；]*)/i)?.[1]?.trim() || "");
  let interconnect = "";
  if (/NVLink|NVSwitch/i.test(raw)) interconnect = "NVLink";
  else if (/HCCS/i.test(raw)) interconnect = "HCCS";
  else if (/PCIe/i.test(raw)) interconnect = "PCIe";
  const netLine = extractLineValue(raw, /(?:网络|跨节点网络|网卡|互联)\s*[:：]\s*(.+)/i);
  const bandwidth = netLine
    || (raw.match(/((?:\d+\s*[×*xX]\s*)?\d+\s*G\s*(?:IB|InfiniBand|RoCE|以太网)[^\n，,;；]*)/i)?.[1]?.trim() || "");
  return { cpu, memory, storage, interconnect, bandwidth };
}

function parseBusinessConditions(raw) {
  let paymentMethod = "";
  if (/押一付一/.test(raw)) paymentMethod = "押一付一";
  else if (/押一付三/.test(raw)) paymentMethod = "押一付三";
  else if (/半年付/.test(raw)) paymentMethod = "半年付";
  else if (/季付/.test(raw)) paymentMethod = "季付";
  else if (/年付/.test(raw)) paymentMethod = "年付";
  else if (/月结/.test(raw)) paymentMethod = "月结后付";

  let deliveryMode = "";
  if (/现货|即时开机|立即可用/.test(raw)) deliveryMode = "现货即时开机";
  else if (/3\s*天内/.test(raw)) deliveryMode = "3天内交付";
  else if (/1\s*周|7\s*天/.test(raw)) deliveryMode = "1周内交付";
  else if (/期货|排期|排产/.test(raw)) deliveryMode = "期货排期";

  let clusterNetwork = "";
  if (/不支持多机/.test(raw)) clusterNetwork = "不支持多机互联";
  else if (/\bIB\b|InfiniBand/i.test(raw)) clusterNetwork = "IB 组网（多机互联）";
  else if (/RoCE/i.test(raw)) clusterNetwork = "RoCE 组网（多机互联）";
  else if (/普通以太网|单机独立|万兆网/.test(raw)) clusterNetwork = "普通以太网（单机独立）";

  const feeInclusions = {
    electricityIncluded: /(?:含电费|包电费|包电)/.test(raw) && !/(?:不含|不包|未含|另计|自理).{0,4}(?:电费|电)/.test(raw),
    bandwidthIncluded: /(?:含|包)[^。\n，,;；]{0,10}带宽/.test(raw) && !/(?:不含|不包|未含|无)[^。\n，,;；]{0,6}带宽/.test(raw),
    idleNoCharge: /关机不收|关机免费/.test(raw),
    note: extractLineValue(raw, /(?:费用包含|包含费用)\s*[:：]\s*(.+)/i)
  };

  const minRentalUnit = raw.match(/(\d+\s*(?:台|卡)\s*起租)/)?.[1] || "";
  const rentTerm = raw.match(/(\d+\s*个月起)/)?.[1] || "";
  const trialSupported = /(?:支持|可|提供)(?:远程)?试机/.test(raw) && !/(?:不支持|不可|不能|不提供|无|拒绝)(?:远程)?试机/.test(raw);
  const siteVisitAllowed = /(?:看机房|参观机房|接待现场)/.test(raw) && !/(?:不支持|不可|不能|不让|不接待|禁止|拒绝)(?:客户)?(?:看机房|参观机房|现场)/.test(raw);
  const invoiceType = /专票/.test(raw) ? "专票" : /普票/.test(raw) ? "普票" : /无票/.test(raw) ? "无票" : "待补";
  const priceMode = /未税|不含税/.test(raw) ? "未税" : "含税";
  const taxMatch = raw.match(/(?:含税|未税|不含税|税率|专票|普票|增票|开票|税点|增值税)\D{0,6}(\d+(?:\.\d+)?)\s*(?:%|个点|点)/)
    || raw.match(/(\d+(?:\.\d+)?)\s*(?:%|个点|点)\D{0,6}(?:专票|普票|增票|含税|未税|税|开票)/);
  const taxRate = taxMatch ? Number(taxMatch[1]) : null;
  const validMatch = raw.match(/有效(?:期|至)\s*[:：]?\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const validUntil = validMatch
    ? `${validMatch[1]}-${validMatch[2].padStart(2, "0")}-${validMatch[3].padStart(2, "0")}`
    : "";

  return {
    paymentMethod: paymentMethod || "待确认",
    deliveryMode: deliveryMode || "待确认",
    clusterNetwork: clusterNetwork || "待确认",
    feeInclusions,
    minRentalUnit,
    rentTerm,
    trialSupported,
    siteVisitAllowed,
    invoiceType,
    priceMode,
    taxRate,
    validUntil
  };
}

const DEMAND_LINE_RE = /(?:找我要|要租|想租|想买|求购|采购|预算|客户|这边要|那边要|急找|需求)/;
const RESOURCE_LINE_RE = /(?:机房|现货|报价|底价|可租|可供|手里|库存|剩\s*[0-9一二两三四五六七八九十]|整机品牌|可租数量|可供数量|机房位置|机房区域|报价单)/;

function classifyLines(lines) {
  const demandLines = [];
  const resourceLines = [];
  for (const line of lines) {
    const hasDemand = DEMAND_LINE_RE.test(line);
    const hasResource = RESOURCE_LINE_RE.test(line);
    if (hasDemand && !hasResource) {
      demandLines.push(line);
    } else if (hasResource && !hasDemand) {
      resourceLines.push(line);
    } else if (hasDemand && hasResource) {
      // 同一行同时出现时，先看是否明确以供应方或客户方为主语
      if (/^(?:我|本人|客户)\s*[:：]/.test(line) || /预算|找我要|要租|那边要/.test(line)) {
        demandLines.push(line);
      } else {
        resourceLines.push(line);
      }
    }
  }
  return { demandLines, resourceLines };
}

function extractContacts(raw, options = {}) {
  const { isDemandSide = false } = options;
  const skipSpeaker = /^(我|本人|对方|客户|需求|报价|预算|配置|CPU|处理器|内存|RAM|系统内存|存储|硬盘|数据盘|系统盘|网络|跨节点网络|网卡|互联|机房|机房位置|机房区域|可租|可租数量|可供数量|费用|费用包含|包含费用|GPU|GPU型号|整机|整机品牌|型号|规格|型号规格|地域|区域|地区|付款|付款方式|交付|交付状态|交期|起租|租期|有效期|报价有效至|备注|说明|补充说明|联系|联系人|微信|微信号|电话|手机|手机号|wx|vx)$/i;
  let speaker = "";
  for (const line of String(raw || "").split(/\r?\n/)) {
    const m = line.trim().match(/^([^\s:：]{1,12})\s*[:：]\s*(.+)$/);
    if (m && !skipSpeaker.test(m[1]) && !/^\d+$/.test(m[1])) {
      speaker = m[1].trim();
      break;
    }
  }
  if (!speaker && isDemandSide) {
    const inlineCustomer = String(raw || "").match(/(?:^|[\s:：，,；;])([A-Za-z\u4e00-\u9fa5]{1,3}(?:总|先生|女士|老板))(?=(?:那边|这边|要|想|找|需要|问|预算|要求|在|人))/)
      || String(raw || "").match(/(?:客户(?:名称)?)\s*[:：]\s*([^\s，,；;]{2,16})/);
    if (inlineCustomer && inlineCustomer[1] && !skipSpeaker.test(inlineCustomer[1])) {
      speaker = inlineCustomer[1].trim();
    }
  }
  const phoneMatch = String(raw || "").match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/);
  const phone = phoneMatch ? phoneMatch[1].replace(/[\s-]+/g, "") : "";
  const wxMatch = String(raw || "").match(/(?:vx|wx|wechat|微信号|微信)\s*[:：]?\s*([a-zA-Z0-9_-]{4,32})/i);
  const wechat = wxMatch ? wxMatch[1].trim() : "";
  const contacts = (speaker || phone || wechat)
    ? [{ name: speaker || "联系人", phone, wechat, preferredChannel: "微信" }]
    : [];
  return { speaker, contacts };
}

const FORBIDDEN_PROMISE_RE = /锁货|锁库存|锁量|锁定|保证现货/g;

function sanitizeForbiddenPromises(text) {
  const raw = String(text || "");
  const matched = raw.match(FORBIDDEN_PROMISE_RE) || [];
  const sanitized = raw.replace(FORBIDDEN_PROMISE_RE, "排期确认");
  return {
    sanitized,
    hasForbidden: matched.length > 0
  };
}

function extractQuoteAndBudgetByLines(lines) {
  let priceValue = null;
  let quoteUnit = "待补单位";
  let budget = null;
  const quoteRe = /(?:报价|价格|单价|出价|还是|月租|租金)\D{0,8}(\d+(?:\.\d+)?)\s*(万|元|块)?/;
  const budgetRe = /预算\D{0,8}(\d+(?:\.\d+)?)\s*(万|元|块)?/;
  const unitRe = /(万|元)?\s*\/\s*(台|卡|柜)\s*\/\s*(月|小时|时|年)/;

  for (const line of lines) {
    const isDemandLine = /预算|求购|想租|想买|需要|客户|这边要/.test(line) && !/(?:报价|单价|出价|机房|供应|现货|可供|剩)/.test(line);
    if (budget === null) {
      const bm = line.match(budgetRe);
      if (bm) budget = Number(bm[1]) * (bm[2] === "万" ? 10000 : 1);
    }
    if (priceValue === null && !isDemandLine) {
      const pm = line.match(quoteRe);
      if (pm) {
        priceValue = Number(pm[1]) * (pm[2] === "万" ? 10000 : 1);
        const um = line.match(unitRe);
        if (um) quoteUnit = `元 / ${um[2]} / ${um[3] === "时" ? "小时" : um[3]}`;
      }
    }
  }

  if (quoteUnit === "待补单位") {
    const allText = lines.join("\n");
    const um = allText.match(unitRe);
    if (um) quoteUnit = `元 / ${um[2]} / ${um[3] === "时" ? "小时" : um[3]}`;
  }
  return { priceValue, quoteUnit, budget };
}

export function analyzeChat(text, options = {}) {
  const { sanitized: raw, hasForbidden } = sanitizeForbiddenPromises(text);
  const baseDate = options.now || new Date();
  const lines = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const body = lines.filter((s) => !/^(\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s*)?([上下]午\s*)?\d{1,2}:\d{2}(:\d{2})?$/.test(s));
  const summaryPrefix = hasForbidden ? "【已过滤承诺词，按排期确认】" : "";
  const summary = (summaryPrefix + body.join("；")).slice(0, 300);

  let due = "";
  if (/后天/.test(raw)) due = addDays(2, baseDate);
  else if (/明天/.test(raw)) due = addDays(1, baseDate);
  else if (/今天|下午|今晚|马上/.test(raw)) due = addDays(0, baseDate);

  const brands = findBrands(raw);
  const serverBrand = brands.find((b) => SERVER_BRANDS.includes(b)) || "";
  const models = [...new Set((raw.match(MODEL_RE) || []).map((m) => m.replace(/\s+/g, " ").toUpperCase()))];
  const catalogMatch = matchCatalogModel(raw, models);
  const cardsMatch = raw.match(/([0-9一二两三四五六七八九十]+)\s*卡/);
  const machinesMatch = raw.match(/([0-9一二两三四五六七八九十]+)\s*台/);
  const cards = cardsMatch ? toNum(cardsMatch[1]) : null;
  const machines = machinesMatch ? toNum(machinesMatch[1]) : null;
  // 「八卡整机 / 8卡机 / 单机8卡」表示单台卡数，需求总卡数 = 台数 × 单台卡数
  const perMachineCards = Boolean(cards) && (
    /[0-9一二两三四五六七八九十]+\s*卡\s*(?:整机|机器|机|服务器|裸金属|节点)/.test(raw)
    || /(?:单机|每台|单台|一台)\s*[0-9一二两三四五六七八九十]+\s*卡/.test(raw)
  );
  const demandTotalCards = cards && machines && perMachineCards ? cards * machines : cards;
  const monthsMatch = raw.match(/(\d+)\s*个月/) || raw.match(/租\s*(\d+)\s*年/);
  const rentMonths = monthsMatch ? Number(monthsMatch[1]) * (/年/.test(monthsMatch[0]) ? 12 : 1) : null;

  const modelText = models.length
    ? models.join(" / ") + (cards ? ` ${cards}卡` : "") + (/整机|裸金属|物理机/.test(raw) ? "整机" : "")
    : "";

  const stockMatch = raw.match(/(?:剩|余|库存)\s*([0-9一二两三四五六七八九十]+)\s*(台|卡)/);
  const stockQty = stockMatch ? toNum(stockMatch[1]) : null;
  const { priceValue, quoteUnit, budget } = extractQuoteAndBudgetByLines(lines);

  const machineSpec = parseHardwareSpec(raw);
  const biz = parseBusinessConditions(raw);
  const hasHardwareSpec = Boolean(machineSpec.cpu || machineSpec.memory || machineSpec.storage || machineSpec.bandwidth || machineSpec.interconnect);

  const wantsIntent = /要报价|提供报价|报价单/.test(raw) || /看机房|看机/.test(raw) || /试机|测试机器/.test(raw);
  const intentType = /看机房|看机/.test(raw) ? "看机房" : /试机|测试机器/.test(raw) ? "试机" : "要报价";
  let next = "";
  if (/报价/.test(raw) && /发|给/.test(raw)) next = "收到书面报价后转给下游";
  else if (/确认|商量|问问/.test(raw)) next = "等对方确认";

  const demandSignal = /要|需要|想买|想租|求购|采购|预算|客户/.test(raw);
  const resourceSignal = /现货|可供|出租|手里|库存|剩|可租/.test(raw) || hasHardwareSpec;

  const { demandLines, resourceLines } = classifyLines(lines);
  const demandText = demandLines.join("\n");
  const resourceText = resourceLines.join("\n");

  const demandRegion = (demandText ? findRegion(demandText) : "")
    || (!resourceSignal ? findRegion(raw) : "");
  const explicitResRegionLine = extractLineValue(raw, /(?:机房位置|机房区域|机房地址|所在地区)\s*[:：]\s*(.+)/);
  const resourceRegion = (explicitResRegionLine ? findRegion(explicitResRegionLine) : "")
    || (resourceText ? findRegion(resourceText) : "")
    || (!demandSignal ? findRegion(raw) : "");

  const purpose = /预训练/.test(raw) ? "大模型预训练" : /微调/.test(raw) ? "模型微调" : /推理/.test(raw) ? "推理部署" : /渲染/.test(raw) ? "渲染" : "";
  const networkNeed = /\bIB\b|RoCE|多机互联/i.test(raw) ? "需多机高速互联（IB / RoCE）" : "待确认";
  const paymentPreference = biz.paymentMethod === "月结后付" ? "月结" : /预付|押/.test(biz.paymentMethod) ? "接受预付 / 押金" : "待确认";

  const demandScopeText = demandText || (!resourceSignal ? raw : "");
  const resourceScopeText = resourceText || (!demandSignal ? raw : "");
  const demandContactInfo = extractContacts(demandScopeText, { isDemandSide: true });
  const resourceContactInfo = extractContacts(resourceScopeText, { isDemandSide: false });
  const explicitSupplierName = extractLineValue(raw, /(?:机房名称|供应商|供应方)\s*[:：]\s*(.+)/);
  const supplierName = explicitSupplierName || resourceContactInfo.speaker || "";

  const demandDraft = demandSignal ? {
    customerName: demandContactInfo.speaker || "",
    customerBrand: brands[0] || "",
    customerBrandCustom: "",
    modelText,
    category: catalogMatch.category || "GPU",
    brand: catalogMatch.brand || "",
    productLine: catalogMatch.productLine || "",
    model: catalogMatch.model || "",
    serviceType: /卡时/.test(raw) ? "卡时服务" : "服务器租赁",
    purpose,
    networkNeed,
    paymentPreference,
    invoiceRequirement: biz.invoiceType === "专票" || biz.invoiceType === "普票" ? biz.invoiceType : "不限",
    totalCards: demandTotalCards,
    cardsPerMachine: perMachineCards ? cards : null,
    machineCount: machines,
    rentMonths,
    budget,
    budgetPeriod: "月",
    budgetTaxIncluded: biz.priceMode !== "未税",
    region: demandRegion,
    contacts: demandContactInfo.contacts,
    source: "聊天文本"
  } : null;

  const resourceDraft = resourceSignal ? {
    supplierName,
    machineBrand: serverBrand || brands[0] || "",
    machineBrandCustom: "",
    modelText,
    category: catalogMatch.category || "GPU",
    brand: catalogMatch.brand || "",
    productLine: catalogMatch.productLine || "",
    model: catalogMatch.model || "",
    vram: catalogMatch.vram || "",
    serviceType: /卡时/.test(raw) ? "卡时服务" : "服务器租赁",
    rentableMachines: machines || stockQty,
    cardsPerMachine: cards && (machines || stockQty) ? cards : 8,
    stockQty: stockQty ?? machines,
    quoteAmount: priceValue,
    quoteUnit,
    priceMode: biz.priceMode,
    taxRate: biz.taxRate,
    invoiceType: biz.invoiceType,
    validUntil: biz.validUntil,
    paymentMethod: biz.paymentMethod,
    deliveryMode: biz.deliveryMode,
    clusterNetwork: biz.clusterNetwork,
    feeInclusions: biz.feeInclusions,
    minRentalUnit: biz.minRentalUnit,
    rentTerm: biz.rentTerm,
    trialSupported: biz.trialSupported,
    siteVisitAllowed: biz.siteVisitAllowed,
    machineSpec,
    contacts: resourceContactInfo.contacts,
    region: resourceRegion
  } : null;

  return {
    summary,
    due,
    next,
    stockQty: stockQty ?? (hasHardwareSpec ? machines : null),
    quoteAmount: priceValue,
    quoteUnit,
    intent: wantsIntent,
    intentType,
    machineSpec,
    businessConditions: biz,
    catalogMatch,
    hasForbiddenWords: hasForbidden,
    complianceWarning: hasForbidden ? "原文包含高风险承诺词，已自动脱敏为「排期确认」" : "",
    demandDraft,
    resourceDraft
  };
}
