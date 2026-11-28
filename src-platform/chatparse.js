// 聊天记录导入分析：本地规则提取，生成待人工确认草稿（正式版可替换为大模型解析，接口不变）
import { REGION_CATALOG } from "./data.js";

export const DEMO = `王经理：技嘉 H200 八卡整机剩 2 台，价格还是 13.8 万/台/月，年付
我：刘总那边要 2 台，租 12 个月，预算 15 万以内，人在深圳
王经理：下午发你盖章报价单`;

const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const CHIP_BRANDS = ["NVIDIA", "AMD", "Intel", "华为昇腾", "寒武纪", "海光", "沐曦", "摩尔线程", "天数智芯", "燧原", "壁仞", "昆仑芯", "平头哥", "景嘉微", "象帝先"];
const SERVER_BRANDS = ["浪潮", "新华三", "联想", "中科曙光", "超聚变", "中兴", "华为", "宝德", "同方", "长城", "技嘉", "华硕", "微星", "戴尔", "慧与", "超微", "七彩虹", "索泰", "影驰", "映众", "耕升", "PNY", "丽台"];
const BRAND_ALIASES = { 英伟达: "NVIDIA", 昇腾: "华为昇腾", 曙光: "中科曙光", H3C: "新华三", 惠普: "慧与", HPE: "慧与", Supermicro: "超微" };
const MODEL_RE = /(H200|H100|H800|H20|A100|A800|A30|A10|B200|B100|(?:RTX\s?)?(?:5090|4090D?|3090|3080)|L40S?|L20|L4|MI3\d{2}X?|MI250|MI210|Gaudi\s?[23]|910[BC]?|310P|思元\s?\d{3}|MLU\s?\d{3}|K100(?:-AI)?|BW1000|C550|C500|S4000|S3000|S80|P800|R200|BR10[04]|天垓\s?\d{3}|智铠\s?\d{3}|云燧|含光\s?800|JM9\d{3}|JY10\d{2}|天钧[一二三]号)/gi;

const toNum = (s) => CN_NUM[s] ?? Number(s);

function findBrands(text) {
  const names = [...new Set([...CHIP_BRANDS, ...SERVER_BRANDS, ...Object.keys(BRAND_ALIASES)])].sort((a, b) => b.length - a.length);
  const found = [];
  for (const name of names) {
    if (text.includes(name)) found.push(BRAND_ALIASES[name] || name);
  }
  const unique = [...new Set(found)];
  // 「华为昇腾」命中时去掉泛化的「华为」
  return unique.includes("华为昇腾") ? unique.filter((b) => b !== "华为") : unique;
}

function findRegion(text) {
  for (const [province, cities] of Object.entries(REGION_CATALOG)) {
    for (const city of cities) {
      if (city !== "其他海外" && text.includes(city.replace(/市$/, ""))) return { province, city, customTag: "" };
    }
    if (text.includes(province.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区)$/, ""))) return { province, city: "", customTag: "" };
  }
  return "";
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function analyzeChat(text) {
  const raw = String(text || "");
  const lines = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const body = lines.filter((s) => !/^(\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s*)?([上下]午\s*)?\d{1,2}:\d{2}(:\d{2})?$/.test(s));
  const summary = body.join("；").slice(0, 300);

  let due = "";
  if (/后天/.test(raw)) due = addDays(2);
  else if (/明天/.test(raw)) due = addDays(1);
  else if (/今天|下午|今晚|马上/.test(raw)) due = addDays(0);

  const brands = findBrands(raw);
  const serverBrand = brands.find((b) => SERVER_BRANDS.includes(b)) || "";
  const models = [...new Set((raw.match(MODEL_RE) || []).map((m) => m.replace(/\s+/g, " ").toUpperCase()))];
  const cardsMatch = raw.match(/([0-9一二两三四五六七八九十]+)\s*卡/);
  const machinesMatch = raw.match(/([0-9一二两三四五六七八九十]+)\s*台/);
  const cards = cardsMatch ? toNum(cardsMatch[1]) : null;
  const machines = machinesMatch ? toNum(machinesMatch[1]) : null;
  const monthsMatch = raw.match(/(\d+)\s*个月/) || raw.match(/租\s*(\d+)\s*年/);
  const rentMonths = monthsMatch ? Number(monthsMatch[1]) * (/年/.test(monthsMatch[0]) ? 12 : 1) : null;
  const region = findRegion(raw);

  const modelText = models.length
    ? models.join(" / ") + (cards ? ` ${cards}卡` : "") + (/整机|裸金属|物理机/.test(raw) ? "整机" : "")
    : "";

  const stockMatch = raw.match(/(?:剩|余|库存)\s*([0-9一二两三四五六七八九十]+)\s*(台|卡)/);
  const stockQty = stockMatch ? toNum(stockMatch[1]) : null;
  const priceMatch = raw.match(/(?:报价|价格|单价|还是|预算)\D{0,8}(\d+(?:\.\d+)?)\s*(万|元|块)?/);
  const priceValue = priceMatch ? Number(priceMatch[1]) * (priceMatch[2] === "万" ? 10000 : 1) : null;
  const unitMatch = raw.match(/(万|元)?\s*\/\s*(台|卡|柜)\s*\/\s*(月|小时|时|年)/);
  const quoteUnit = unitMatch ? `元 / ${unitMatch[2]} / ${unitMatch[3] === "时" ? "小时" : unitMatch[3]}` : "待补单位";
  const budgetMatch = raw.match(/预算\D{0,8}(\d+(?:\.\d+)?)\s*(万|元|块)?/);
  const budget = budgetMatch ? Number(budgetMatch[1]) * (budgetMatch[2] === "万" ? 10000 : 1) : null;

  const wantsIntent = /要报价|提供报价|报价单/.test(raw) || /看机房|看机/.test(raw) || /试机|测试机器/.test(raw);
  const intentType = /看机房|看机/.test(raw) ? "看机房" : /试机|测试机器/.test(raw) ? "试机" : "要报价";
  let next = "";
  if (/报价/.test(raw) && /发|给/.test(raw)) next = "收到书面报价后转给下游";
  else if (/确认|商量|问问/.test(raw)) next = "等对方确认";

  const demandSignal = /要|需要|想买|想租|求购|采购|预算|客户/.test(raw);
  const resourceSignal = /现货|可供|出租|手里|库存|剩|可租/.test(raw);

  const demandDraft = demandSignal ? {
    customerName: "",
    customerBrand: brands[0] || "",
    customerBrandCustom: "",
    modelText,
    serviceType: /卡时/.test(raw) ? "卡时服务" : "服务器租赁",
    totalCards: cards,
    machineCount: machines,
    rentMonths,
    budget,
    budgetPeriod: "月",
    region,
    source: "聊天文本"
  } : null;

  const resourceDraft = resourceSignal ? {
    supplierName: "",
    machineBrand: serverBrand || brands[0] || "",
    machineBrandCustom: "",
    modelText,
    serviceType: /卡时/.test(raw) ? "卡时服务" : "服务器租赁",
    rentableMachines: machines,
    cardsPerMachine: cards && machines ? cards : 8,
    stockQty,
    quoteAmount: priceValue,
    quoteUnit,
    region
  } : null;

  return { summary, due, next, stockQty, quoteAmount: priceValue, quoteUnit, intent: wantsIntent, intentType, demandDraft, resourceDraft };
}