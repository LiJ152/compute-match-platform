// 聊天记录与详细设备参数导入分析：本地规则提取，生成待人工确认草稿（正式版可替换为大模型解析，接口不变）
import { DEFAULT_MODEL_CATALOG, REGION_TREE } from "./data.js";
import { evaluateBatchResourcePriceTruth, buildPeerMatchmakingText } from "./store/growth.js";

export { evaluateBatchResourcePriceTruth };

export function decodeChatFileBuffer(input) {
  if (!input) return "";
  const bytes = input instanceof Uint8Array
    ? input
    : (input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer || input));
  if (!bytes.byteLength) return "";
  let text = "";
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      text = new TextDecoder("gb18030").decode(bytes);
    } catch {
      text = new TextDecoder("utf-8").decode(bytes);
    }
  }
  return text.replace(/^\uFEFF/, "");
}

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

export const GROUP_DEMO = `群主 09:58
欢迎新朋友进群，群内禁发无关广告

阿强 09:59
[动画表情]

李四 10:00
收到 +1

张总-西北智算(28910023) 10:03
本周期机房空出几批好货（含税专票包电，支持远程试机）：
1. 宁夏中卫 H200 8卡 × 4台，13.2w/台/月
2. 内蒙乌兰察布 A800 80G 8卡 × 8台，5.6w/台/月

张总-西北智算(28910023) 10:04
上面两批押一付一即可，需要的同行私聊 vx: zhang_idc88

陈经理-深圳AI 10:08
急寻深圳或周边 2台 H200 8卡整机，租 6 个月，预算 14.2 万/台/月以内，要专票，有的老板滴滴 13800136688

算力居间老周 10:12
大家好，我是华东老周，长期主营江浙沪与西北一手算力机房渠道对接，也帮下游大模型团队寻源，欢迎同行加微信 zhou_gpu 合作互通！

阿强 10:15
牛逼 老板大气`;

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
  const raw = String(text || "");
  const isAmbiguousPlace = (shortName) => {
    if (shortName === "合作") return !/(?:甘肃|甘南).{0,6}合作|合作市/.test(raw);
    if (shortName === "资源") return !/(?:广西|桂林).{0,6}资源|资源县/.test(raw);
    return false;
  };
  for (const [province, cityMap] of Object.entries(REGION_TREE)) {
    for (const city of Object.keys(cityMap)) {
      if (city === "市辖区" || city === "其他海外") continue;
      const shortCity = city.replace(/(特别行政区|自治州|地区|市|盟)$/, "");
      if (shortCity.length >= 2 && !isAmbiguousPlace(shortCity) && raw.includes(shortCity)) {
        return { province, city, county: "", customTag: "" };
      }
    }
  }
  for (const [province, cityMap] of Object.entries(REGION_TREE)) {
    for (const [city, counties] of Object.entries(cityMap)) {
      for (const county of counties) {
        if (county === "其他海外" || county === "市辖区") continue;
        const shortCounty = county.replace(/(自治县|自治旗|市|县|区|旗)$/, "");
        if (shortCounty.length >= 2 && !isAmbiguousPlace(shortCounty) && raw.includes(shortCounty)) {
          return { province, city: city === "市辖区" ? province : city, county, customTag: "" };
        }
      }
    }
  }
  for (const province of Object.keys(REGION_TREE)) {
    const shortProv = province.replace(/(省|市|特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区)$/, "");
    if (shortProv.length >= 2 && raw.includes(shortProv)) {
      return { province, city: "", county: "", customTag: "" };
    }
  }
  const PROVINCE_ALIASES = { 内蒙: "内蒙古自治区" };
  for (const [alias, province] of Object.entries(PROVINCE_ALIASES)) {
    if (raw.includes(alias) && REGION_TREE[province]) {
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
    taxMentioned: /含税|未税|不含税|专票|普票|增票|开票|无票|税率|税点/.test(raw),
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
  const skipSpeaker = /^(我|本人|对方|客户|需求|报价|预算|配置|单台配置|整机配置|硬件配置|服务器配置|节点配置|算力配置|机器配置|详细配置|基础配置|核心配置|参数|参数配置|配置说明|配置清单|CPU|处理器|内存|RAM|系统内存|存储|硬盘|数据盘|系统盘|网络|跨节点网络|网卡|互联|机房|机房位置|机房区域|可租|可租数量|可供数量|费用|费用包含|包含费用|GPU|GPU型号|整机|整机品牌|型号|规格|型号规格|地域|区域|地区|付款|付款方式|交付|交付状态|交期|起租|租期|有效期|报价有效至|备注|说明|补充说明|联系|联系人|微信|微信号|电话|手机|手机号|wx|vx)$/i;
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
  const wxMatch = String(raw || "").match(/(?:(?<![a-zA-Z0-9])(?:vx|wx|wechat)|微信号|微信)\s*[:：]?\s*([a-zA-Z0-9_-]{4,32})/i);
  const rawWx = wxMatch ? wxMatch[1].trim() : "";
  const wechat = /^(?:idia-smi|nvidia|smi|vram|nvlink|cuda|roce|http|https|www\.)/i.test(rawWx) ? "" : rawWx;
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
  let budgetIsPerMachine = false;
  const toMoneyMul = (u) => (/^[万wW]$/.test(String(u || "")) ? 10000 : 1);
  const quoteRe = /(?:报价|价格|单价|出价|还是|月租|租金|底价|特价)\D{0,8}(\d+(?:\.\d+)?)\s*(万|w|W|元|块)?/;
  const budgetRe = /(?:预算|心理价|目标价)\D{0,8}(\d+(?:\.\d+)?)\s*(万|w|W|元|块)?/;
  const unitRe = /(万|w|W|元|块)?\s*\/\s*(台|卡|柜)\s*\/\s*(月|小时|时|年)/i;
  const shortMonthUnitRe = /(万|w|W|元|块)?\s*\/\s*(月|小时|时|年)/i;
  const shortWanPriceRe = /(?<![a-zA-Z0-9.])(\d+(?:\.\d+)?)\s*(万|w|W)(?:\s*\/\s*(?:(台|卡|柜)\s*\/\s*)?(月|小时|时|年)|(?=\s*(?:每月|含税|未税|不含税|专票|普票|包电|押一|起租|$|[，,。；;）)\s])))/;
  const shortYuanUnitPriceRe = /(?<![a-zA-Z0-9.])(\d{2,7}(?:\.\d+)?)\s*(?:元|块)?\s*\/\s*(台|卡|柜)\s*\/\s*(月|小时|时|年)/;

  const parseLineUnit = (line) => {
    const um = line.match(unitRe);
    if (um) return `元 / ${um[2]} / ${um[3] === "时" ? "小时" : um[3]}`;
    const sm = line.match(shortMonthUnitRe);
    if (sm) {
      const period = sm[2] === "时" ? "小时" : sm[2];
      return period === "小时" ? "元 / 卡 / 小时" : `元 / 台 / ${period}`;
    }
    return "";
  };

  for (const line of lines) {
    const isDemandLine = /预算|求购|求租|急寻|急找|想租|想买|需要|客户|这边要|那边要|收\s*\d/.test(line)
      && !/(?:报价|单价|底价|机房位置|供应|现货|可供|可租|空出|剩)/.test(line);
    if (budget === null) {
      const bm = line.match(budgetRe)
        || (isDemandLine ? line.match(/(?<![a-zA-Z0-9.])(\d+(?:\.\d+)?)\s*(万|w|W)\s*(?:\/\s*台\s*\/\s*月|\/\s*月|一台\s*一?个?月|每台|以内|以下|左右)/i) : null);
      if (bm) {
        budget = Math.round(Number(bm[1]) * toMoneyMul(bm[2]));
        if (/(?:\/\s*台|单台|每台|一台\s*(?:一?个?月|每月|\/))/.test(line)) budgetIsPerMachine = true;
      }
    }
    if (priceValue === null && !isDemandLine) {
      const pm = line.match(quoteRe);
      if (pm) {
        priceValue = Math.round(Number(pm[1]) * toMoneyMul(pm[2]));
        const u = parseLineUnit(line);
        if (u) quoteUnit = u;
      } else {
        const sw = line.match(shortWanPriceRe);
        // 排除 350W / 2000W 电源功耗误判
        const isWattage = sw && Number(sw[1]) >= 120 && sw[2] === "W" && !sw[4] && /(?:电源|功耗|TDP|瓦)/i.test(line);
        if (sw && !isWattage && Number(sw[1]) > 0 && Number(sw[1]) < 500) {
          priceValue = Math.round(Number(sw[1]) * 10000);
          if (sw[3] && sw[4]) quoteUnit = `元 / ${sw[3]} / ${sw[4] === "时" ? "小时" : sw[4]}`;
          else {
            const u = parseLineUnit(line);
            quoteUnit = u || "元 / 台 / 月";
          }
        } else {
          const sy = line.match(shortYuanUnitPriceRe);
          if (sy) {
            priceValue = Math.round(Number(sy[1]));
            quoteUnit = `元 / ${sy[2]} / ${sy[3] === "时" ? "小时" : sy[3]}`;
          }
        }
      }
    }
  }

  if (quoteUnit === "待补单位") {
    const allText = lines.join("\n");
    const u = parseLineUnit(allText);
    if (u) quoteUnit = u;
  }
  return { priceValue, quoteUnit, budget, budgetIsPerMachine };
}

function parseRentMonths(text) {
  const raw = String(text || "");
  if (/(?:租\s*|租期\s*[:：]?\s*)半年/.test(raw)) return 6;
  const yearMatch = raw.match(/租(?:期\s*[:：]?\s*)?([0-9一二两三四五六七八九十]+)\s*年/);
  if (yearMatch) {
    const n = toNum(yearMatch[1]);
    return Number.isFinite(n) && n > 0 ? n * 12 : null;
  }
  const cleaned = raw.replace(/(?:一台|每台|\/)\s*一\s*个月/g, "");
  const monthMatch = cleaned.match(/([0-9一二两三四五六七八九十]+)\s*个月/);
  if (monthMatch) {
    const n = toNum(monthMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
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
  const rentMonths = parseRentMonths(raw);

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

const GROUP_SPEAKER_SKIP_RE = /^(我|本人|对方|客户|需求|报价|底价|单价|月租|租金|预算|配置|单台配置|整机配置|硬件配置|服务器配置|节点配置|算力配置|机器配置|详细配置|基础配置|核心配置|参数|参数配置|配置说明|配置清单|CPU|处理器|内存|RAM|系统内存|存储|硬盘|数据盘|系统盘|网络|跨节点网络|网卡|互联|机房|机房位置|机房区域|机房地址|所在地区|位置|地址|城市|可租|可租数量|可供数量|数量|台数|卡数|费用|费用包含|包含费用|GPU|GPU型号|整机|整机品牌|型号|规格|型号规格|地域|区域|地区|付款|付款方式|交付|交付状态|交期|起租|租期|有效期|报价有效至|备注|说明|补充说明|联系|联系人|微信|微信号|电话|手机|手机号|QQ|qq|企鹅|wx|vx|时间|日期|标题|主题|要求|含税|算力|显存|状态|货源|渠道|优势|主营|业务)$/i;

const MEDIA_PLACEHOLDER_RE = /\[(?:图片|表情|动画表情|语音|视频|文件|位置|转账|红包|微信红包|QQ红包|名片|个人名片|链接|小程序|聊天记录|合并转发的聊天记录|群公告)\]/g;

const SYSTEM_NOISE_RE = /(?:邀请.+加入了群聊|加入了群聊|通过扫描.+二维码加入群聊|撤回了一条消息|拍了拍|修改群名为|欢迎新朋友|欢迎新进群|群内禁发|禁发无关广告|请遵守群规|开启了群聊邀请确认)/;

const WATER_REPLY_RE = /^(?:[16+]+|\+1|收到|好的|好嘞|明白|谢谢|感谢|多谢|老板大气|大气|牛逼|牛+|赞+|顶+|帮顶|路过|看看|围观|蹲|同求|同问|私|已私|私你|私你了|私聊|滴滴|dd|DD|mark|Mark|早|早安|早上好|中午好|下午好|晚上好|哈哈哈+|嘿嘿|嗯+|哦+|ok|OK|👌|👍|🌹|🤝|🙏|💪|🎉|🔥|❤️|[\s，,。.！!？?~～、…👍🌹🤝🙏💪🎉🔥❤️👌])+$/u;

const COMPUTE_TOPIC_RE = /(?:算力|GPU|NPU|显卡|智算|机房|服务器|裸金属|整机|八卡|8卡|4卡|单卡|节点|集群|卡时|训推|预训练|微调|推理|大模型|IB\b|RoCE|NVLink|显存|含电|包电|试机)/i;

const PEER_CARD_SIGNAL_RE = /(?:大家好|各位老板好|新进群|报到|自我介绍|递个名片|认识一下|长期主营|主营|专注.*(?:算力|寻源|机房|调货|渠道)|欢迎同行|同行.*(?:对接|合作|交流|互通)|渠道对接|加我备用|合作共赢)/;

function cleanSpeakerName(rawName) {
  let s = String(rawName || "").trim();
  let qq = "";
  const qqMatch = s.match(/[（(](\d{5,12})[)）]\s*$/);
  if (qqMatch) {
    qq = qqMatch[1];
    s = s.slice(0, qqMatch.index).trim();
  }
  s = s
    .replace(/<[^>]+>\s*$/, "")
    .replace(/^(?:[\[【][^\]】]{1,10}[\]】]\s*)+/, "")
    .replace(/^@\s*/, "")
    .trim();
  return { speaker: s, qq };
}

function parseTimeToMinutes(timeStr) {
  const m = String(timeStr || "").match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function parseGroupHeaderLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed) return null;

  // 1) 电脑端微信 / QQ 标准头：昵称(可选QQ) [日期/昨天/上午] HH:MM(:SS)
  const stdMatch = trimmed.match(
    /^(.{1,36}?)\s+(?:(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?|\d{1,2}[-/月]\d{1,2}日?|昨天|前天|今天)\s+)?(?:(?:凌晨|早上|上午|中午|下午|晚上)\s*)?(\d{1,2}:\d{2}(?::\d{2})?)$/
  );
  if (stdMatch) {
    const { speaker, qq } = cleanSpeakerName(stdMatch[1]);
    if (speaker && speaker.length <= 24 && !GROUP_SPEAKER_SKIP_RE.test(speaker) && !/(?:报价|预算|有效|起租)/.test(speaker)) {
      return { speaker, qq, time: stdMatch[2], minutes: parseTimeToMinutes(stdMatch[2]), inlineBody: "" };
    }
  }

  // 2) 时间在前：[2026-12-01 10:21:05] 昵称(: 内容)
  const timeFirstMatch = trimmed.match(
    /^[(\[【]?(?:(?:\d{4}[-/]\d{1,2}[-/]\d{1,2})\s+)?(\d{1,2}:\d{2}(?::\d{2})?)[)\]】]?\s+([^\s:：]{1,24}?)(?:\s*[:：]\s*(.*))?$/
  );
  if (timeFirstMatch) {
    const { speaker, qq } = cleanSpeakerName(timeFirstMatch[2]);
    if (speaker && !GROUP_SPEAKER_SKIP_RE.test(speaker)) {
      return { speaker, qq, time: timeFirstMatch[1], minutes: parseTimeToMinutes(timeFirstMatch[1]), inlineBody: (timeFirstMatch[3] || "").trim() };
    }
  }

  return null;
}

function parseInlineSpeakerLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed || /^(?:\d+[.、)）]|[-•▪①②③④⑤]|[\[【])/.test(trimmed)) return null;
  const m = trimmed.match(/^([^\s:：0-9][^\s:：]{0,19}?)\s*[:：]\s*(.+)$/);
  if (!m) return null;
  const { speaker, qq } = cleanSpeakerName(m[1]);
  if (!speaker || GROUP_SPEAKER_SKIP_RE.test(speaker) || /^\d+$/.test(speaker)) return null;
  MODEL_RE.lastIndex = 0;
  if (MODEL_RE.test(speaker)) return null;
  return { speaker, qq, time: "", minutes: null, inlineBody: m[2].trim() };
}

export function detectGroupChatPaste(text) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return false;

  let timedHeaderCount = 0;
  const inlineSpeakers = new Set();
  let modelBulletLines = 0;

  for (const line of lines) {
    const h = parseGroupHeaderLine(line);
    if (h) {
      timedHeaderCount += 1;
      continue;
    }
    const inl = parseInlineSpeakerLine(line);
    if (inl && !/^(?:我|本人)$/.test(inl.speaker)) {
      inlineSpeakers.add(inl.speaker);
    }
    MODEL_RE.lastIndex = 0;
    if (/^(?:\d+[.、)）]|[-•▪①②③④⑤])/.test(line) && MODEL_RE.test(line)) {
      modelBulletLines += 1;
    }
  }

  if (timedHeaderCount >= 2) return true;
  if (modelBulletLines >= 2) return true;
  if (inlineSpeakers.size >= 3) return true;
  if (inlineSpeakers.size >= 2 && lines.length >= 5) return true;
  return false;
}

function segmentGroupMessages(rawText) {
  const lines = String(rawText || "").split(/\r?\n/);
  const hasTimedHeaders = lines.some((l) => Boolean(parseGroupHeaderLine(l)));
  const rawBlocks = [];
  let current = null;

  const flush = () => {
    if (!current) return;
    const body = current.lines.join("\n").trim();
    if (body || current.speaker) {
      rawBlocks.push({
        speaker: current.speaker || "",
        qq: current.qq || "",
        time: current.time || "",
        minutes: current.minutes,
        body
      });
    }
    current = null;
  };

  if (hasTimedHeaders) {
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      const header = parseGroupHeaderLine(trimmed);
      if (header) {
        flush();
        current = {
          speaker: header.speaker,
          qq: header.qq,
          time: header.time,
          minutes: header.minutes,
          lines: header.inlineBody ? [header.inlineBody] : []
        };
        continue;
      }
      if (!trimmed) {
        if (current && current.lines.length) current.lines.push("");
        continue;
      }
      if (!current) {
        const inl = parseInlineSpeakerLine(trimmed);
        if (inl) {
          current = { speaker: inl.speaker, qq: inl.qq, time: "", minutes: null, lines: [inl.inlineBody] };
        } else {
          current = { speaker: "", qq: "", time: "", minutes: null, lines: [trimmed] };
        }
      } else {
        current.lines.push(trimmed);
      }
    }
    flush();
    return rawBlocks.filter((b) => b.body);
  }

  // 无时间头时：优先识别行首「昵称：」分段；若无说话人则按空行切分独立广告块
  const inlineCount = lines.filter((l) => Boolean(parseInlineSpeakerLine(l))).length;
  if (inlineCount >= 2) {
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const inl = parseInlineSpeakerLine(trimmed);
      if (inl) {
        flush();
        current = { speaker: inl.speaker, qq: inl.qq, time: "", minutes: null, lines: [inl.inlineBody] };
      } else if (current) {
        current.lines.push(trimmed);
      } else {
        current = { speaker: "", qq: "", time: "", minutes: null, lines: [trimmed] };
      }
    }
    flush();
    return rawBlocks.filter((b) => b.body);
  }

  return String(rawText || "")
    .split(/\n\s*\n+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((body) => ({ speaker: "", qq: "", time: "", minutes: null, body }));
}

function classifyImmediateNoise(body) {
  const raw = String(body || "").trim();
  if (!raw) return "空消息";
  const withoutMedia = raw.replace(MEDIA_PLACEHOLDER_RE, "").trim();
  if (!withoutMedia) return "表情/图片/语音";
  if (SYSTEM_NOISE_RE.test(withoutMedia) && withoutMedia.length <= 60) return "群系统/欢迎提示";
  if (WATER_REPLY_RE.test(withoutMedia)) return "日常寒暄/水贴";
  return null;
}

function isSupplementToPrevious(currBody, prevBody) {
  const curr = String(currBody || "").trim();
  const prev = String(prevBody || "").trim();
  if (!curr || !prev) return false;
  if (/^(?:上面|以上|这批|上面两批|补充|另外补充|忘说了|更正|机房在|位置在|坐标|需要.*(?:私|加|联系)|联系|加我|微信号?|vx|wx|电话|手机)/i.test(curr)) {
    return true;
  }
  MODEL_RE.lastIndex = 0;
  const currHasModel = MODEL_RE.test(curr);
  MODEL_RE.lastIndex = 0;
  const prevHasModel = MODEL_RE.test(prev);
  if (!currHasModel && prevHasModel && curr.length <= 120) return true;
  if (!prevHasModel && currHasModel && prev.length <= 40) return true;
  return false;
}

function extractExtraContactFields(text, fallbackQq = "") {
  const raw = String(text || "");
  const phoneMatch = raw.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/);
  const phone = phoneMatch ? phoneMatch[1].replace(/[\s-]+/g, "") : "";
  const wxMatch = raw.match(/(?:(?<![a-zA-Z0-9])(?:vx|wx|wechat|v号|v信|加v)|微信号|微信)\s*[:：]?\s*([a-zA-Z][a-zA-Z0-9_-]{3,31}|[a-zA-Z0-9_-]{5,32})/i);
  let wechat = wxMatch ? wxMatch[1].trim() : "";
  if (/^(?:idia-smi|nvidia|smi|vram|nvlink|cuda|roce|http|https|www\.)/i.test(wechat)) wechat = "";
  if (/^(?:同号|手机同号|电话同号|同步)$/i.test(wechat)) wechat = phone;
  if (!wechat && /微信同号|vx同号|wx同号|微电同号/i.test(raw) && phone) wechat = phone;
  const qqMatch = raw.match(/(?:qq|QQ|企鹅)\s*[:：]?\s*(\d{5,12})/);
  const qq = qqMatch ? qqMatch[1] : fallbackQq;
  return { phone, wechat, qq };
}

function splitMultiModelBlock(bodyText) {
  const lines = String(bodyText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [bodyText];

  // 排除标准单机多行配置表（如 GPU型号：... / CPU：... / 报价：...）
  const kvSpecLineCount = lines.filter((l) => /^(?:整机品牌|GPU型号|CPU|处理器|内存|存储|硬盘|网络|机房位置|可租数量|费用包含|报价有效至)\s*[:：]/i.test(l)).length;
  if (kvSpecLineCount >= 3) return [bodyText];

  const itemIndices = [];
  lines.forEach((line, idx) => {
    MODEL_RE.lastIndex = 0;
    const hasModel = MODEL_RE.test(line);
    if (!hasModel) return;
    const isBullet = /^(?:\d+[.、)）]|[-•▪①②③④⑤⑥⑦⑧⑨⑩])/.test(line);
    const hasQtyOrPrice = /(?:\d+\s*(?:台|卡)|[0-9.]+\s*(?:万|w|W|元|块)|现货|可租|求租|急寻|预算)/.test(line);
    if (isBullet || hasQtyOrPrice) {
      itemIndices.push(idx);
    }
  });

  if (itemIndices.length < 2) return [bodyText];

  const itemSet = new Set(itemIndices);
  const sharedLines = lines.filter((_, idx) => !itemSet.has(idx));
  return itemIndices.map((idx) => {
    const itemLine = lines[idx].replace(/^(?:\d+[.、)）]|[-•▪①②③④⑤⑥⑦⑧⑨⑩])\s*/, "");
    return [itemLine, ...sharedLines].join("\n");
  });
}

const CLIENT_CARRYING_PEER_RE = /(?:带客|手里有客户|手头有客户|帮客户找|替客户找|下游客户|渠道合作|同行对缝|居间合作|有终端客户|寻源.*客户|帮下游|客户渠道|有单.*对缝|带单)/;

function isRetailSingleCardStudentNoise(text, { isResourceCue = false, machines = null, cards = null, rentMonths = null, budget = null } = {}) {
  if (isResourceCue) return false;
  const raw = String(text || "");
  // 企业整机/多卡/月租/万元预算绝不误杀
  if ((machines && machines >= 1) || (cards && cards >= 4) || (rentMonths && rentMonths >= 1) || (budget && budget >= 5000)) {
    return false;
  }
  if (/整机|裸金属|8卡|八卡|4卡|四卡|机房|专票|万|w\b/i.test(raw)) return false;
  const hasSingleCard = /(?:单卡|1\s*卡|一\s*卡|1\s*张|一\s*张|2\s*卡|两\s*张)/.test(raw);
  const hasShortTermOrStudent = /(?:小时|按时|租几小时|租一天|租两天|租一晚|包天|毕设|毕业设计|作业|学生|autodl|跑个实验|跑一下|几块钱|一块多|两块多)/i.test(raw);
  return (hasSingleCard && hasShortTermOrStudent) || (/(?:毕设|毕业设计|写作业|学生党|autodl)/i.test(raw) && !/批量|集群|机柜/.test(raw));
}

function buildPeerCardLead(block, sanitizedText, hasForbidden, options = {}) {
  const { phone, wechat, qq } = extractExtraContactFields(sanitizedText, block.qq);
  const brands = findBrands(sanitizedText);
  MODEL_RE.lastIndex = 0;
  const models = [...new Set((sanitizedText.match(MODEL_RE) || []).map((m) => m.replace(/\s+/g, " ").toUpperCase()))];
  const reg = findRegion(sanitizedText);
  const regTag = reg ? (reg.city || reg.province || "").replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "") : "";
  const macroRegions = !regTag
    ? [...new Set(sanitizedText.match(/(?:华东|华南|华北|西北|西南|东北|江浙沪|珠三角|京津冀)/g) || [])].slice(0, 2)
    : [];
  const specialtyTags = [...new Set([...brands.slice(0, 3), ...models.slice(0, 3), regTag, ...macroRegions].filter(Boolean))].join(", ");

  const hasUp = /机房|一手|上游|货源|自有|算力中心|放盘|供应/.test(sanitizedText);
  const hasDown = /下游|客户|带客|寻源|采购|终端/.test(sanitizedText);
  const channelRole = hasUp && !hasDown ? "上游找货同行" : (!hasUp && hasDown ? "下游带客同行" : "双向合作同行");
  const speakerName = block.speaker || (wechat ? `微信 ${wechat}` : phone ? `手机 ${phone.slice(-4)}` : "群内同行");
  const contactParts = [
    block.speaker || "",
    wechat ? `微信 ${wechat}` : "",
    phone || "",
    qq ? `QQ ${qq}` : ""
  ].filter(Boolean);
  const isClientCarryingPeer = channelRole === "下游带客同行" || CLIENT_CARRYING_PEER_RE.test(sanitizedText);
  const intermediary = {
    name: speakerName,
    type: /科技|智算|数据|网络|云计算|信息|有限|公司/.test(`${block.speaker} ${sanitizedText}`) ? "公司" : "个人",
    channelRole,
    contact: contactParts.join(" · "),
    contactName: block.speaker || "",
    phone,
    wechat,
    qq,
    specialtyTags,
    notes: sanitizedText.replace(/\s+/g, " ").slice(0, 160),
    sourceGroup: String(options.sourceGroup || "").trim()
  };

  return {
    kind: "intermediary",
    speaker: block.speaker || "",
    time: block.time || "",
    rawText: sanitizedText,
    hasForbiddenWords: hasForbidden,
    isClientCarryingPeer,
    peerMatchText: buildPeerMatchmakingText({ intermediary, speaker: block.speaker }),
    repeatCount: 1,
    intermediary
  };
}

export function analyzeGroupChat(text, options = {}) {
  const maxMessages = Math.max(10, Number(options.maxMessages) || 200);
  const sourceGroup = String(options.sourceGroup || "").trim();
  const rawSegments = segmentGroupMessages(text);
  const totalRawMessages = rawSegments.length;
  const truncated = totalRawMessages > maxMessages;
  const cappedSegments = truncated ? rawSegments.slice(0, maxMessages) : rawSegments;

  const noiseItems = [];
  const step1Survivors = [];

  // 第一层：先剔除明显表情包、系统提示与水贴（避免打断同人连发合并）
  for (const seg of cappedSegments) {
    const cleanBody = String(seg.body || "").replace(MEDIA_PLACEHOLDER_RE, "").trim();
    const noiseReason = classifyImmediateNoise(seg.body);
    if (noiseReason) {
      noiseItems.push({
        speaker: seg.speaker || "群成员",
        time: seg.time || "",
        text: String(seg.body || "").replace(/\s+/g, " ").slice(0, 80),
        reason: noiseReason
      });
      continue;
    }
    step1Survivors.push({ ...seg, body: cleanBody || seg.body });
  }

  // 第二层：同人短时间连发补充自动拼合
  const mergedBlocks = [];
  for (const seg of step1Survivors) {
    const prev = mergedBlocks[mergedBlocks.length - 1];
    const sameSpeaker = Boolean(seg.speaker && prev?.speaker && seg.speaker === prev.speaker);
    const timeOk = !prev || seg.minutes == null || prev.minutes == null || Math.abs(seg.minutes - prev.minutes) <= 10;
    if (sameSpeaker && timeOk && isSupplementToPrevious(seg.body, prev.body)) {
      prev.body = `${prev.body}\n${seg.body}`;
      if (!prev.qq && seg.qq) prev.qq = seg.qq;
      continue;
    }
    mergedBlocks.push({ ...seg });
  }

  // 第三层：拆分“一贴多卖”、识别找卡需求 / 机房放盘 / 同行名片，剔除无关闲聊与单卡短时散客
  const rawLeads = [];
  let retailNoiseCount = 0;
  const demandCueRe = /(?:求租|急寻|急找|急需|求购|采购|预算|要租|想租|想买|找我要|客户要|这边要|那边要|询价|哪位.*有|(?:^|[\s，,；;])(?:收|找)\s*[0-9一二两三四五六七八九十]*\s*(?:台|卡|批)?\s*(?:[A-Za-z0-9]|昇腾|寒武纪|沐曦)|有.*(?:现货|资源|机器).*(?:滴滴|私|联系))/i;
  const resourceCueRe = /(?:现货|可租|可供|出租|空出|放盘|手头有|手里有|库存|剩\s*[0-9一二两三四五六七八九十]|自有机房|一手|特价|降价|下调|(?:^|[\s，,；;])(?:出|放)\s*(?:[0-9一二两三四五六七八九十]+\s*(?:台|卡)|一批|几台|[A-Za-z]))/i;

  for (const block of mergedBlocks) {
    const { sanitized, hasForbidden } = sanitizeForbiddenPromises(block.body);
    const extraContact = extractExtraContactFields(sanitized, block.qq);
    MODEL_RE.lastIndex = 0;
    const hasAnyModel = MODEL_RE.test(sanitized);
    const hasBrands = findBrands(sanitized).length > 0;
    const hasComputeTopic = hasAnyModel || hasBrands || COMPUTE_TOPIC_RE.test(sanitized);
    const hasPeerCue = PEER_CARD_SIGNAL_RE.test(sanitized);

    if (!hasComputeTopic && !hasPeerCue) {
      noiseItems.push({
        speaker: block.speaker || "群成员",
        time: block.time || "",
        text: sanitized.replace(/\s+/g, " ").slice(0, 80),
        reason: "非算力供需闲聊"
      });
      continue;
    }

    const subTexts = splitMultiModelBlock(sanitized);
    let producedFromBlock = 0;
    let filteredAsRetail = false;

    for (const subText of subTexts) {
      const parsed = analyzeChat(subText, options);
      const subLines = subText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const { priceValue, quoteUnit, budget, budgetIsPerMachine } = extractQuoteAndBudgetByLines(subLines);
      const isDemandCue = demandCueRe.test(subText);
      const isResourceCue = resourceCueRe.test(subText);
      const subMachinesMatch = subText.match(/([0-9一二两三四五六七八九十]+)\s*台/);
      const subMachines = subMachinesMatch ? toNum(subMachinesMatch[1]) : null;
      const subCardsMatch = subText.match(/([0-9一二两三四五六七八九十]+)\s*卡/);
      const subCards = subCardsMatch ? toNum(subCardsMatch[1]) : null;
      const subMonths = parseRentMonths(subText);
      MODEL_RE.lastIndex = 0;
      const hasModel = Boolean(parsed.catalogMatch?.model || parsed.demandDraft?.modelText || parsed.resourceDraft?.modelText || MODEL_RE.test(subText));
      const hasQty = Boolean(parsed.demandDraft?.machineCount || parsed.demandDraft?.totalCards || parsed.resourceDraft?.rentableMachines || parsed.stockQty || subMachines || subCards);
      const needsRoleConfirm = !isDemandCue && !isResourceCue && !priceValue && !budget;

      // 踢除单卡小时级学生散客（归入 noiseItems 可展开防误杀）
      if (isRetailSingleCardStudentNoise(subText, { isResourceCue, machines: subMachines, cards: subCards, rentMonths: subMonths, budget })) {
        retailNoiseCount += 1;
        filteredAsRetail = true;
        noiseItems.push({
          speaker: block.speaker || "群成员",
          time: block.time || "",
          text: subText.replace(/\s+/g, " ").slice(0, 80),
          reason: "单卡短时散客（可展开防误杀）"
        });
        continue;
      }

      // 纯同行自我介绍/递名片（无具体批次台数和报价）
      if (subTexts.length === 1 && hasPeerCue && !priceValue && !budget && !hasQty) {
        rawLeads.push(buildPeerCardLead(block, sanitized, hasForbidden, { sourceGroup }));
        producedFromBlock += 1;
        continue;
      }

      const buildContactArr = (existingContacts = [], fallbackLabel = "联系人") => {
        const baseC = existingContacts[0] || {};
        const name = block.speaker || ((baseC.name && baseC.name !== "联系人") ? baseC.name : fallbackLabel);
        const phone = extraContact.phone || baseC.phone || "";
        const wechat = extraContact.wechat || baseC.wechat || "";
        const qq = extraContact.qq || baseC.qq || "";
        if (!block.speaker && !phone && !wechat && !qq && !existingContacts.length) return [];
        return [{ name, phone, wechat, qq, preferredChannel: wechat ? "微信" : (qq ? "QQ" : "微信") }];
      };

      // 优先判断买方需求 vs 卖方放盘
      const treatAsDemand = isDemandCue && (!isResourceCue || Boolean(budget));
      const treatAsResource = !treatAsDemand && (
        Boolean(parsed.resourceDraft)
        || isResourceCue
        || (hasModel && (Number(priceValue) > 0 || hasQty))
      );

      if (treatAsDemand) {
        const baseDem = parsed.demandDraft || {
          customerName: "",
          customerBrand: findBrands(subText)[0] || "",
          customerBrandCustom: "",
          modelText: parsed.catalogMatch?.model || "",
          category: parsed.catalogMatch?.category || "GPU",
          brand: parsed.catalogMatch?.brand || "",
          productLine: parsed.catalogMatch?.productLine || "",
          model: parsed.catalogMatch?.model || "",
          serviceType: /卡时/.test(subText) ? "卡时服务" : "服务器租赁",
          purpose: "",
          networkNeed: /\bIB\b|RoCE|多机互联/i.test(subText) ? "需多机高速互联（IB / RoCE）" : "待确认",
          paymentPreference: "待确认",
          invoiceRequirement: parsed.businessConditions?.invoiceType === "专票" || parsed.businessConditions?.invoiceType === "普票" ? parsed.businessConditions.invoiceType : "不限",
          totalCards: subCards,
          cardsPerMachine: null,
          machineCount: subMachines,
          rentMonths: subMonths,
          budget: null,
          budgetPeriod: "月",
          budgetTaxIncluded: parsed.businessConditions?.priceMode !== "未税",
          region: findRegion(subText),
          contacts: [],
          source: "聊天文本"
        };
        const explicitCustomer = extractLineValue(subText, /(?:客户名称|客户)\s*[:：]\s*(.+)/);
        const contacts = buildContactArr(baseDem.contacts, "客户联系人");
        const customerName = explicitCustomer || block.speaker || baseDem.customerName || (contacts[0]?.wechat ? `微信 ${contacts[0].wechat}` : "群内找卡客户");
        const resolvedMachineCount = baseDem.machineCount ?? subMachines;
        const resolvedRentMonths = baseDem.rentMonths ?? subMonths;
        let finalBudget = budget ?? baseDem.budget ?? null;
        const machines = Number(resolvedMachineCount) || 0;
        if (budgetIsPerMachine && finalBudget > 0 && machines > 1) {
          finalBudget = Math.round(finalBudget * machines);
        }
        const firstLineSummary = subLines[0]?.slice(0, 80) || "";
        const isClientCarryingPeer = CLIENT_CARRYING_PEER_RE.test(subText) || /居间|中介|渠道/.test(block.speaker || "");
        rawLeads.push({
          kind: "demand",
          speaker: block.speaker || customerName,
          time: block.time || "",
          rawText: subText,
          hasForbiddenWords: hasForbidden || parsed.hasForbiddenWords,
          needsRoleConfirm,
          isClientCarryingPeer,
          peerMatchText: isClientCarryingPeer
            ? buildPeerMatchmakingText({ name: block.speaker || customerName, channelRole: "下游带客同行", specialtyTags: baseDem.modelText || baseDem.model || "算力需求" })
            : "",
          repeatCount: 1,
          demand: {
            ...baseDem,
            customerName,
            machineCount: resolvedMachineCount,
            rentMonths: resolvedRentMonths,
            budget: finalBudget,
            unitBudgetHint: budgetIsPerMachine && budget > 0 ? budget : null,
            region: baseDem.region || findRegion(subText),
            contacts,
            source: "聊天文本",
            sourceGroup,
            purpose: baseDem.purpose || (sourceGroup ? `来自群聊「${sourceGroup}」` : firstLineSummary)
          }
        });
        producedFromBlock += 1;
      } else if (treatAsResource) {
        // 对于一贴多卖单行，按该行自身重新定位地域以免串到其他行
        const itemLineRegion = findRegion(subLines[0] || "") || parsed.resourceDraft?.region || findRegion(subText);
        const baseRes = parsed.resourceDraft || {
          supplierName: "",
          machineBrand: findBrands(subText)[0] || "",
          machineBrandCustom: "",
          modelText: parsed.demandDraft?.modelText || parsed.catalogMatch?.model || "",
          category: parsed.catalogMatch?.category || "GPU",
          brand: parsed.catalogMatch?.brand || "",
          productLine: parsed.catalogMatch?.productLine || "",
          model: parsed.catalogMatch?.model || "",
          vram: parsed.catalogMatch?.vram || "",
          serviceType: /卡时/.test(subText) ? "卡时服务" : "服务器租赁",
          rentableMachines: parsed.demandDraft?.machineCount || subMachines || parsed.stockQty || null,
          cardsPerMachine: parsed.demandDraft?.cardsPerMachine || subCards || 8,
          stockQty: parsed.stockQty ?? parsed.demandDraft?.machineCount ?? subMachines ?? null,
          quoteAmount: priceValue,
          quoteUnit: quoteUnit === "待补单位" ? "元 / 台 / 月" : quoteUnit,
          priceMode: parsed.businessConditions?.priceMode || "含税",
          taxRate: parsed.businessConditions?.taxRate ?? null,
          invoiceType: parsed.businessConditions?.invoiceType || "专票",
          validUntil: parsed.businessConditions?.validUntil || "",
          paymentMethod: parsed.businessConditions?.paymentMethod || "待确认",
          deliveryMode: parsed.businessConditions?.deliveryMode || "待确认",
          clusterNetwork: parsed.businessConditions?.clusterNetwork || "待确认",
          feeInclusions: parsed.businessConditions?.feeInclusions || { electricityIncluded: false, bandwidthIncluded: false },
          minRentalUnit: parsed.businessConditions?.minRentalUnit || "",
          rentTerm: parsed.businessConditions?.rentTerm || "",
          trialSupported: Boolean(parsed.businessConditions?.trialSupported),
          siteVisitAllowed: Boolean(parsed.businessConditions?.siteVisitAllowed),
          machineSpec: parsed.machineSpec || { cpu: "", memory: "", storage: "", bandwidth: "" },
          contacts: [],
          region: itemLineRegion
        };
        const explicitSupplier = extractLineValue(subText, /(?:机房名称|供应商|供应方)\s*[:：]\s*(.+)/);
        const contacts = buildContactArr(baseRes.contacts, "供应方联系人");
        const supplierName = explicitSupplier || block.speaker || baseRes.supplierName || (contacts[0]?.wechat ? `微信 ${contacts[0].wechat}` : "群内机房货源");
        const resolvedMachines = baseRes.rentableMachines ?? subMachines ?? parsed.stockQty ?? null;
        const resolvedStockQty = baseRes.stockQty ?? subMachines ?? parsed.stockQty ?? null;
        const resourceObj = {
          ...baseRes,
          supplierName,
          rentableMachines: resolvedMachines,
          stockQty: resolvedStockQty,
          quoteAmount: priceValue ?? baseRes.quoteAmount ?? null,
          quoteUnit: (!baseRes.quoteUnit || baseRes.quoteUnit === "待补单位")
            ? (quoteUnit === "待补单位" ? "元 / 台 / 月" : quoteUnit)
            : baseRes.quoteUnit,
          taxMentioned: Boolean(parsed.businessConditions?.taxMentioned),
          region: itemLineRegion,
          contacts,
          sourceTier: /自有机房|一手直签/.test(subText) ? "一手直签" : "同行转介",
          sourceGroup
        };
        rawLeads.push({
          kind: "resource",
          speaker: block.speaker || supplierName,
          time: block.time || "",
          rawText: subText,
          hasForbiddenWords: hasForbidden || parsed.hasForbiddenWords,
          needsRoleConfirm,
          priceTruth: evaluateBatchResourcePriceTruth(resourceObj),
          repeatCount: 1,
          resource: resourceObj
        });
        producedFromBlock += 1;
      } else if (hasPeerCue || ((extraContact.wechat || extraContact.phone || extraContact.qq) && hasComputeTopic)) {
        rawLeads.push(buildPeerCardLead(block, sanitized, hasForbidden, { sourceGroup }));
        producedFromBlock += 1;
      }
    }

    if (!producedFromBlock && !filteredAsRetail) {
      noiseItems.push({
        speaker: block.speaker || "群成员",
        time: block.time || "",
        text: sanitized.replace(/\s+/g, " ").slice(0, 80),
        reason: "未含明确机型或供需条件"
      });
    }
  }

  // 第四层：本次粘贴内重复刷屏合并去重
  const items = [];
  const sigMap = new Map();
  let inBatchDupCount = 0;

  const normKey = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, "");
  for (const lead of rawLeads) {
    let sig = "";
    if (lead.kind === "demand") {
      const d = lead.demand;
      sig = `dem|${normKey(d.customerName)}|${normKey(d.model || d.modelText)}|${d.machineCount || d.totalCards || ""}|${d.budget || ""}`;
    } else if (lead.kind === "resource") {
      const r = lead.resource;
      const regStr = typeof r.region === "string" ? r.region : (r.region?.city || r.region?.province || "");
      sig = `res|${normKey(r.supplierName)}|${normKey(r.model || r.modelText)}|${normKey(regStr)}|${r.rentableMachines || ""}|${r.quoteAmount || ""}`;
    } else {
      const p = lead.intermediary;
      sig = `int|${normKey(p.name)}|${normKey(p.wechat || p.phone || p.qq)}`;
    }

    if (sigMap.has(sig)) {
      const existing = sigMap.get(sig);
      existing.repeatCount = (existing.repeatCount || 1) + 1;
      inBatchDupCount += 1;
    } else {
      const withId = { ...lead, id: `lead_${items.length + 1}` };
      sigMap.set(sig, withId);
      items.push(withId);
    }
  }

  const demandCount = items.filter((i) => i.kind === "demand").length;
  const resourceCount = items.filter((i) => i.kind === "resource").length;
  const intermediaryCount = items.filter((i) => i.kind === "intermediary").length;
  const clientPeerCount = items.filter((i) => i.isClientCarryingPeer).length;
  const untaxedTrapCount = items.filter((i) => i.kind === "resource" && i.priceTruth?.isUntaxed).length;

  return {
    items,
    noiseItems,
    truncated,
    maxMessages,
    stats: {
      totalRawMessages,
      processedMessages: cappedSegments.length,
      noiseCount: noiseItems.length,
      retailNoiseCount,
      inBatchDupCount,
      leadCount: items.length,
      demandCount,
      resourceCount,
      intermediaryCount,
      clientPeerCount,
      untaxedTrapCount
    }
  };
}
