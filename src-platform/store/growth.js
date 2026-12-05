import { reverseCalculateDeal, DEFAULT_TAX_CONFIG } from "../calculations.js";
import { formatLocalDate, dateToday } from "./templates.js";
import {
  UPSTREAM_KB_META,
  UPSTREAM_SPEC_RULES,
  runUpstreamSpecAudit,
  checkCorpScaleMismatch,
  UPSTREAM_ALLIN_BENCHMARKS,
  normalizeQuoteToMonthlyMachine,
  calculateUpstreamAllInMonthly,
  evaluateResourceAllInMonthly,
  UPSTREAM_HUB_DIRECTORY_LINKS,
  BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  UPSTREAM_VERIFY_TRIO
} from "./upstream-kb.js";

export {
  UPSTREAM_KB_META,
  UPSTREAM_SPEC_RULES,
  runUpstreamSpecAudit,
  checkCorpScaleMismatch,
  UPSTREAM_ALLIN_BENCHMARKS,
  normalizeQuoteToMonthlyMachine,
  calculateUpstreamAllInMonthly,
  evaluateResourceAllInMonthly,
  UPSTREAM_HUB_DIRECTORY_LINKS,
  BROKERAGE_ANTI_PITFALL_PLAYBOOK,
  UPSTREAM_VERIFY_TRIO
};

// ==================== 1. 双层违禁词与公域限流词合规引擎 ====================
// 业务红线词典集中在纯 JS 模块，避免 .vue 源码中出现违禁词字面量
export const BUSINESS_FORBIDDEN_RULES = [
  { pattern: /锁库存/g, word: "锁库存", replacement: "排期确认" },
  { pattern: /锁货/g, word: "锁货", replacement: "排期确认" },
  { pattern: /锁量/g, word: "锁量", replacement: "按排期预留" },
  { pattern: /锁定/g, word: "锁定", replacement: "排期确认" },
  { pattern: /保证现货/g, word: "保证现货", replacement: "实时核实可排期机器" }
];

export const PUBLIC_LIMIT_RULES = [
  { pattern: /加微信|加微|加[vV](?:[xX])?|微信号|微信同号|微信/g, word: "微信导流词", replacement: "主页交流" },
  { pattern: /\b(?:vx|wx|wechat)\b/gi, word: "vx/wx导流词", replacement: "主页交流" },
  { pattern: /私信我|私聊我|私我|滴滴我/g, word: "私信导流词", replacement: "评论区交流" },
  { pattern: /全网最低|全网最便宜|最便宜|最低价|底价甩卖/g, word: "极限低价词", replacement: "性价比在线" },
  { pattern: /绝对稳定|绝对|100%|百分百/g, word: "绝对化用语", replacement: "实测稳定" },
  { pattern: /第一名|行业第一|全网第一/g, word: "极限词", replacement: "一线梯队" },
  { pattern: /免费送|白嫖|二维码|手机号|联系电话/g, word: "营销导流词", replacement: "实测体验" }
];

export function scanCopyCompliance(text) {
  const raw = String(text || "");
  const businessHits = [];
  const publicHits = [];

  for (const rule of BUSINESS_FORBIDDEN_RULES) {
    rule.pattern.lastIndex = 0;
    const matches = raw.match(rule.pattern);
    if (matches && matches.length) {
      businessHits.push({
        layer: "business",
        label: "业务红线词",
        word: rule.word,
        matched: [...new Set(matches)],
        count: matches.length,
        replacement: rule.replacement
      });
    }
  }
  for (const rule of PUBLIC_LIMIT_RULES) {
    rule.pattern.lastIndex = 0;
    const matches = raw.match(rule.pattern);
    if (matches && matches.length) {
      publicHits.push({
        layer: "public",
        label: "公域限流词",
        word: rule.word,
        matched: [...new Set(matches)],
        count: matches.length,
        replacement: rule.replacement
      });
    }
  }
  const allHits = [...businessHits, ...publicHits];
  return {
    isClean: allHits.length === 0,
    hasBusinessRisk: businessHits.length > 0,
    hasPublicRisk: publicHits.length > 0,
    businessHits,
    publicHits,
    allHits
  };
}

export function sanitizePublicCopy(text, { includePublic = true } = {}) {
  let out = String(text || "");
  let businessFixed = 0;
  let publicFixed = 0;

  for (const rule of BUSINESS_FORBIDDEN_RULES) {
    rule.pattern.lastIndex = 0;
    const m = out.match(rule.pattern);
    if (m?.length) {
      businessFixed += m.length;
      out = out.replace(rule.pattern, rule.replacement);
    }
  }
  if (includePublic) {
    for (const rule of PUBLIC_LIMIT_RULES) {
      rule.pattern.lastIndex = 0;
      const m = out.match(rule.pattern);
      if (m?.length) {
        publicFixed += m.length;
        out = out.replace(rule.pattern, rule.replacement);
      }
    }
  }
  return {
    text: out,
    businessFixed,
    publicFixed,
    replacedCount: businessFixed + publicFixed
  };
}

export function splitCopyHighlightSegments(text) {
  const raw = String(text || "");
  if (!raw) return [];
  const hits = [];
  const collect = (rules, layer) => {
    for (const rule of rules) {
      const re = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : rule.pattern.flags + "g");
      let m;
      while ((m = re.exec(raw)) !== null) {
        if (!m[0]) break;
        hits.push({ start: m.index, end: m.index + m[0].length, text: m[0], layer, replacement: rule.replacement });
      }
    }
  };
  collect(BUSINESS_FORBIDDEN_RULES, "business");
  collect(PUBLIC_LIMIT_RULES, "public");
  if (!hits.length) return [{ text: raw, layer: "normal" }];

  hits.sort((a, b) => a.start - b.start || (a.layer === "business" ? -1 : 1) || b.end - a.end);
  const merged = [];
  let cursor = 0;
  for (const h of hits) {
    if (h.start < cursor) continue;
    if (h.start > cursor) {
      merged.push({ text: raw.slice(cursor, h.start), layer: "normal" });
    }
    merged.push({ text: h.text, layer: h.layer, replacement: h.replacement });
    cursor = h.end;
  }
  if (cursor < raw.length) {
    merged.push({ text: raw.slice(cursor), layer: "normal" });
  }
  return merged;
}

// ==================== 2. 通搜雷达（必应免翻默认 / 百度 / Google + 时间筛选） ====================
export const RADAR_ENGINES = [
  { id: "bing", label: "必应直搜（免翻推荐）" },
  { id: "baidu", label: "百度搜索" },
  { id: "google", label: "Google" }
];

export const RADAR_TIME_RANGES = [
  { id: "all", label: "不限时间" },
  { id: "week", label: "近一周" },
  { id: "month", label: "近一月" }
];

function buildRadarTimeSuffix(engine, timeRange, nowDate = new Date()) {
  if (timeRange !== "week" && timeRange !== "month") return "";
  if (engine === "google") return timeRange === "week" ? "&tbs=qdr:w" : "&tbs=qdr:m";
  if (engine === "baidu") {
    const end = Math.floor(nowDate.getTime() / 1000);
    const start = end - (timeRange === "week" ? 7 : 30) * 86_400;
    return `&gpc=${encodeURIComponent(`stf=${start},${end}|stftype=1`)}`;
  }
  return timeRange === "week" ? `&filters=${encodeURIComponent('ex1:"ez2"')}` : `&filters=${encodeURIComponent('ex1:"ez3"')}`;
}

export function buildFishpondRadarLinks(engine = "bing", extraKeyword = "", { timeRange = "month", now: nowDate = new Date() } = {}) {
  const cleanKw = String(extraKeyword || "").trim();
  const suffix = cleanKw ? ` ${cleanKw}` : "";
  const timeSuffix = buildRadarTimeSuffix(engine, timeRange, nowDate);
  const makeUrl = (q) => {
    if (engine === "baidu") return `https://www.baidu.com/s?wd=${encodeURIComponent(q)}${timeSuffix}`;
    if (engine === "google") return `https://www.google.com/search?q=${encodeURIComponent(q)}${timeSuffix}`;
    return `https://cn.bing.com/search?q=${encodeURIComponent(q)}${timeSuffix}`;
  };

  // 百度对复杂 OR 括号支持差，自动切简明关键词
  const isBaidu = engine === "baidu";
  const presets = [
    {
      id: "tender",
      title: "高校 / 政企招采询价",
      tag: "高预算刚需",
      desc: "直搜高校实验室与政企智算租赁询价公示",
      query: isBaidu
        ? `算力租赁 GPU服务器 询价公告 预算 大学${suffix}`
        : `(site:edu.cn OR site:gov.cn OR site:ccgp.gov.cn) ("算力租赁" OR "GPU服务器租赁" OR "算力服务") ("询价" OR "采购" OR "预算")${suffix}`
    },
    {
      id: "xhs_seek",
      title: "小红书找卡热帖",
      tag: "精准蹲评",
      desc: "找正在问 H200 / H100 / 4090 / 910B 哪家靠谱的买方",
      query: isBaidu
        ? `site:xiaohongshu.com 算力 租 GPU 服务器 推荐${suffix}`
        : `site:xiaohongshu.com ("租算力" OR "GPU租赁" OR "算力服务器" OR "H200" OR "4090" OR "910B") ("求推荐" OR "报价" OR "怎么租" OR "预算")${suffix}`
    },
    {
      id: "zhihu_v2ex",
      title: "知乎 / 社区算力吐槽帖",
      tag: "高意向技术客",
      desc: "截流吐槽云平台太贵、缺卡、微调爆显存的团队",
      query: isBaidu
        ? `site:zhihu.com GPU算力租赁 整机 八卡 推荐${suffix}`
        : `(site:zhihu.com OR site:v2ex.com OR site:juejin.cn) ("GPU租赁" OR "算力租赁" OR "八卡" OR "裸金属") ("太贵" OR "推荐" OR "微调" OR "租")${suffix}`
    },
    {
      id: "domestic_npu",
      title: "国产昇腾 / 信创算力需求",
      tag: "差异化蓝海",
      desc: "专门扫昇腾 910B / 国产化推理微调招标与求租帖",
      query: isBaidu
        ? `昇腾 910B 算力租赁 采购 询价${suffix}`
        : `("昇腾" OR "910B" OR "Atlas 800T") ("算力租赁" OR "租用" OR "采购公告" OR "询价")${suffix}`
    },
    {
      id: "bid_winner",
      title: "刚中标缺卡的集成商",
      tag: "转包大单",
      desc: "智算项目中标方常需外采整机补齐交付",
      query: isBaidu
        ? `智算中心 算力服务 中标公告 GPU服务器${suffix}`
        : `("中标公告" OR "成交公告" OR "中标结果") ("智算" OR "算力服务" OR "GPU服务器")${suffix}`
    },
    {
      id: "hiring",
      title: "正在招大模型工程师的团队",
      tag: "用卡信号",
      desc: "在招训练/推理工程师说明马上要用卡",
      query: isBaidu
        ? `招聘 大模型训练工程师 GPU 集群${suffix}`
        : `(site:zhipin.com OR site:lagou.com OR site:liepin.com) ("大模型训练" OR "预训练" OR "推理加速") ("GPU" OR "集群")${suffix}`
    },
    {
      id: "video_comment",
      title: "B站 / 抖音找卡评论",
      tag: "个人团队",
      desc: "教程视频底下问去哪租卡的小团队与工作室",
      query: isBaidu
        ? `bilibili 租GPU 服务器 哪里租 评论${suffix}`
        : `(site:bilibili.com OR site:douyin.com) ("租GPU" OR "租算力" OR "租显卡" OR "云服务器太贵")${suffix}`
    },
    {
      id: "funding",
      title: "刚融到钱的大模型公司",
      tag: "预算充足",
      desc: "近期完成融资的 AI 创业团队采购意愿最强",
      query: isBaidu
        ? `大模型 创业公司 完成 融资 天使轮 A轮${suffix}`
        : `("大模型" OR "AIGC" OR "具身智能") ("完成" OR "宣布") ("天使轮" OR "Pre-A" OR "A轮" OR "数千万") 融资${suffix}`
    }
  ];

  return presets.map((p) => ({
    ...p,
    engine,
    url: makeUrl(p.query)
  }));
}

export const LIVE_DISCOVERY_SCENES = [
  {
    id: "gov_tender",
    label: "高校 / 科研算力租赁询价",
    badge: "直连询价",
    desc: "直抓全国高校实验室与科研院所刚挂网的算力租赁及比选询价公告，自动踢掉医院与机关硬件买断死标"
  },
  {
    id: "bid_winner",
    label: "刚中标缺卡的民营乙方",
    badge: "转包大单",
    desc: "筛出近期中标智算或大模型服务的民营软件与集成商（踢掉三大运营商），对接整机外采交付"
  },
  {
    id: "web_buyer",
    label: "企业公开求租与选型询价",
    badge: "实名买方",
    desc: "扫描企业市场化算力租赁比选与公开求租需求，自动拦截卖卡广告、技术博客水文与门户融资旧闻"
  },
  {
    id: "policy_company",
    label: "算力券拟申领民营企业",
    badge: "待花钱名单",
    desc: "只抓刚获批待使用的算力券民营企业与采购意向，自动踢掉供给方服务商目录与事后报销兑现公示"
  }
];

export const LIVE_DISCOVERY_SCENES_V2 = [
  {
    id: "voucher_table",
    label: "算力券拟申领民营企业",
    badge: "表格裂变",
    desc: "自动拆解政府算力券拟申领公示表格里的民营企业（1 篇裂变 10~30 家），自动踢掉服务商目录与事后报销兑现"
  },
  {
    id: "github_ai",
    label: "GitHub / 魔搭开源 AI 团队",
    badge: "零中介竞争",
    desc: "挖掘近期持续更新中文大模型、多模态与推理项目的国内自研团队，三阶瀑布深挖技术负责人联系邮箱"
  },
  {
    id: "ai_funding_hiring",
    label: "AI 融资与扩招用卡信号",
    badge: "扩张窗口期",
    desc: "捕捉近 60 天急招大模型/集群运维工程师或吐槽公有云排队太贵的民营 AI 团队，提前一步切入"
  },
  {
    id: "bid_winner",
    label: "刚中标缺卡民营乙方",
    badge: "转包大单",
    desc: "筛出近期中标智算/大模型项目的民营系统集成商（踢掉三大运营商，严格隔离甲方座机），对接整机外采"
  },
  {
    id: "gov_tender",
    label: "高校 / 科研算力租赁询价",
    badge: "按需精搜",
    desc: "按需手动查高校实验室与科研院所算力租赁询价公告（已移出默认自动巡客，避免重型买断标打扰）"
  }
];

export const FISHPOND_FEEDBACK_REASONS = [
  { id: "seller_peer", code: "seller_peer", label: "卖卡同行 / 运营商 / 云大厂", hint: "对方本身在卖算力或属三大运营商/云厂商，永久拉黑主体" },
  { id: "gov_heavy_bid", code: "gov_heavy_bid", label: "政府/医院死标或维保，居间做不了", hint: "政府发券机关、公立医院硬件买断或空调维保标，永久拉黑" },
  { id: "single_card_diy", code: "single_card_diy", label: "个人单卡 DIY / 玩游戏", hint: "非 B 端整机包月需求，永久拉黑并提醒 AI 同类剔除" },
  { id: "wrong_phone", code: "wrong_phone", label: "电话抓错（把甲方/代理座机当成了乙方）", hint: "保留企业主体仅清空错号，方便你改查该公司真实官网电话" }
];

export function buildCommunityDirectLinks(extraKeyword = "") {
  const kw = String(extraKeyword || "").trim();
  const xhsKw = kw ? `${kw} 算力租赁 求推荐` : "GPU算力租赁 整机 求推荐";
  const zhihuKw = kw ? `${kw} 算力租赁 哪家靠谱` : "GPU 算力租赁 裸金属 推荐";
  const biliKw = kw ? `${kw} 租GPU 算力` : "租GPU服务器 算力租赁";
  const ccgpKw = kw || "算力服务器";
  return [
    {
      id: "xiaohongshu",
      platform: "小红书",
      label: "小红书站内搜",
      hint: "直达小红书最新找卡帖，复制评论区回来一键筛人",
      url: `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(xhsKw)}&source=web_search_result_notes`
    },
    {
      id: "zhihu",
      platform: "知乎",
      label: "知乎站内搜",
      hint: "直达知乎算力选型与云平台吐槽问答",
      url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(zhihuKw)}`
    },
    {
      id: "tieba",
      platform: "百度贴吧",
      label: "贴吧站内搜",
      hint: "直达百度贴吧算力/GPU求租讨论帖，用浏览器插件一键抓取",
      url: `https://tieba.baidu.com/f/search/res?ie=utf-8&qw=${encodeURIComponent(kw ? `${kw} 算力 租` : "算力 租 GPU 4090")}`
    },
    {
      id: "bilibili",
      platform: "B站",
      label: "B站最新搜",
      hint: "按最新发布看大模型微调/部署视频下的问卡评论",
      url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(biliKw)}&order=pubdate`
    },
    {
      id: "ccgp",
      platform: "中国政府采购网",
      label: "官招网原站",
      hint: "打开中国政府采购网官方检索页核对原始标书附件",
      url: `http://search.ccgp.gov.cn/bxsearch?searchtype=1&page_index=1&bidSort=0&timeType=2&kw=${encodeURIComponent(ccgpKw)}`
    }
  ];
}

export function extractCanonicalModelFamily(text = "") {
  const s = String(text || "").toUpperCase();
  if (!s) return "";
  if (s.includes("B200")) return "B200";
  if (s.includes("H200")) return "H200";
  if (s.includes("H100")) return "H100";
  if (s.includes("H800")) return "H800";
  if (/(?<![0-9A-Z])H20(?![0-9])/.test(s)) return "H20";
  if (s.includes("A800")) return "A800";
  if (s.includes("A100")) return "A100";
  if (s.includes("L40")) return "L40S";
  if (/(?<![0-9A-Z])L20(?![0-9])/.test(s)) return "L20";
  if (s.includes("5090")) return "5090";
  if (s.includes("4090")) return "4090";
  if (s.includes("3090")) return "3090";
  if (s.includes("910") || s.includes("昇腾") || s.includes("ATLAS")) return "910B";
  if (s.includes("A30")) return "A30";
  if (s.includes("MI3")) return "MI300X";
  return "";
}

function normIdentityToken(v = "") {
  return String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[\s·•\-_—()（）【】[\]:：,，.。!！?？"'“”‘’]/g, "");
}

function normIdentityPhone(v = "") {
  const digits = String(v || "").replace(/[^\d]/g, "");
  return digits.length >= 7 ? digits : "";
}

function normIdentityUrl(v = "") {
  const raw = String(v || "").trim();
  if (!raw) return "";
  return raw.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

const GENERIC_NICK_SET = new Set(["", "潜客", "匿名", "匿名买方", "买方", "待确认", "未知", "客户", "采购单位"]);

export function hasAnyContact(lead = {}) {
  if (!lead || typeof lead !== "object") return false;
  return Boolean(
    String(lead.phone || "").trim()
    || String(lead.email || "").trim()
    || String(lead.wechat || "").trim()
    || String(lead.qq || "").trim()
  );
}

export function contactTier(lead = {}) {
  if (!lead || typeof lead !== "object") return 0;
  if (String(lead.phone || "").trim() || String(lead.email || "").trim()) return 2;
  if (String(lead.wechat || "").trim() || String(lead.qq || "").trim()) return 1;
  return 0;
}

const QQ_GROUP_CONTEXT_RE = /(?:QQ\s*群|企鹅群|交流群|算力群|群号)\s*[:：]?\s*[1-9]\d{4,11}/gi;
const SAFE_QQ_RE = /(?:(?<![A-Za-z0-9])(?:QQ|企鹅))(?!\s*群)(?:号|联系|联系号|：|:|\s){1,4}([1-9]\d{4,9})(?![\d万亿元台卡kKwW])/i;

export function extractSafeQq(text = "") {
  const raw = String(text || "");
  if (!raw) return "";
  const scrubbed = raw.replace(QQ_GROUP_CONTEXT_RE, " ");
  const m = scrubbed.match(SAFE_QQ_RE);
  if (!m || !m[1]) return "";
  const digits = m[1].trim();
  if (digits.length < 5 || digits.length > 10) return "";
  return digits;
}

function normIdentityQq(v = "") {
  const digits = String(v || "").replace(/[^\d]/g, "");
  return digits.length >= 5 && digits.length <= 10 ? digits : "";
}

export function buildFishpondLeadIdentity(item = {}, fallbackPostId = "") {
  const url = normIdentityUrl(item.sourceUrl);
  if (url) return `url:${url}`;
  const phone = normIdentityPhone(item.phone);
  if (phone) return `phone:${phone}`;
  const wx = String(item.wechat || "").trim().toLowerCase();
  if (wx.length >= 3) return `wx:${wx}`;
  const qq = normIdentityQq(item.qq);
  if (qq) return `qq:${qq}`;
  const email = String(item.email || "").trim().toLowerCase();
  if (email.includes("@")) return `mail:${email}`;

  const nick = normIdentityToken(item.nickname || item.contactName);
  const platform = normIdentityToken(item.platform || item.sourceKind || "comment");
  const postId = String(item.postId || fallbackPostId || "").trim();
  const family = extractCanonicalModelFamily(
    `${item.modelText || ""} ${item.summary || ""} ${item.rawText || ""}`
  );
  if (nick && !GENERIC_NICK_SET.has(nick)) {
    return `buyer:${platform}|${nick}|${postId || family || "any"}`;
  }
  const raw48 = normIdentityToken(item.rawText || item.summary).slice(0, 48);
  return `raw:${platform}|${postId}|${raw48}`;
}

export function normalizeUpstreamEntityKey(name = "") {
  let s = String(name || "")
    .replace(/^【演示样例】/, "")
    .trim();
  const dashIdx = s.search(/[-—·|｜]/);
  if (dashIdx >= 4) {
    s = s.slice(0, dashIdx).trim();
  }
  return s
    .toLowerCase()
    .replace(/[（()）\s·\-_—]/g, "")
    .replace(/(?:有限责任公司|股份有限公司|有限公司)$/i, "");
}

export function isSameFishpondBuyer(existing = {}, incoming = {}, fallbackPostId = "") {
  if (!existing || !incoming) return false;
  const roleA = existing.leadRole === "upstream" ? "upstream" : "downstream";
  const roleB = incoming.leadRole === "upstream" ? "upstream" : "downstream";
  if (roleA !== roleB) return false;

  const urlA = normIdentityUrl(existing.sourceUrl);
  const urlB = normIdentityUrl(incoming.sourceUrl);
  const isCommentA = existing.sourceKind === "comment";
  const isCommentB = incoming.sourceKind === "comment";
  if (urlA && urlB && urlA === urlB && !isCommentA && !isCommentB) {
    // 同一公告拆分出的多家不同公司（例如算力券供给方白名单表格）按公司名区分，绝不误合并
    const nickA0 = normIdentityToken(existing.nickname || existing.contactName);
    const nickB0 = normIdentityToken(incoming.nickname || incoming.contactName);
    if (!nickA0 || !nickB0 || nickA0 === nickB0) return true;
  }

  const phoneA = normIdentityPhone(existing.phone);
  const phoneB = normIdentityPhone(incoming.phone);
  if (phoneA && phoneB && phoneA === phoneB) return true;

  const wxA = String(existing.wechat || "").trim().toLowerCase();
  const wxB = String(incoming.wechat || "").trim().toLowerCase();
  if (wxA.length >= 3 && wxB.length >= 3 && wxA === wxB) return true;

  const qqA = normIdentityQq(existing.qq);
  const qqB = normIdentityQq(incoming.qq);
  if (qqA && qqB && qqA === qqB) return true;

  const mailA = String(existing.email || "").trim().toLowerCase();
  const mailB = String(incoming.email || "").trim().toLowerCase();
  if (mailA.includes("@") && mailB.includes("@") && mailA === mailB) return true;

  // 上游跨平台主体归并（如小红书/微信群/白名单中出现的同一家机房主体）
  if (roleA === "upstream") {
    const entA = normalizeUpstreamEntityKey(existing.winnerCompany || existing.nickname || existing.contactName);
    const entB = normalizeUpstreamEntityKey(incoming.winnerCompany || incoming.nickname || incoming.contactName);
    if (entA && entB && entA.length >= 4 && !GENERIC_NICK_SET.has(entA) && entA === entB) {
      return true;
    }
  }

  const nickA = normIdentityToken(existing.nickname || existing.contactName);
  const nickB = normIdentityToken(incoming.nickname || incoming.contactName);
  if (nickA && nickB && !GENERIC_NICK_SET.has(nickA) && nickA === nickB) {
    const platA = normIdentityToken(existing.platform);
    const platB = normIdentityToken(incoming.platform);
    if (!platA || !platB || platA === platB) {
      const postA = String(existing.postId || "").trim();
      const postB = String(incoming.postId || fallbackPostId || "").trim();
      if (postA && postB && postA === postB) return true;
      const famA = extractCanonicalModelFamily(`${existing.modelText || ""} ${existing.summary || ""} ${existing.rawText || ""}`);
      const famB = extractCanonicalModelFamily(`${incoming.modelText || ""} ${incoming.summary || ""} ${incoming.rawText || ""}`);
      if (!famA || !famB || famA === famB) return true;
    } else if (roleA === "upstream" && nickA.length >= 3) {
      const regA = normIdentityToken(existing.regionHint);
      const regB = normIdentityToken(incoming.regionHint);
      if (regA && regB && (regA === regB || regA.includes(regB) || regB.includes(regA))) return true;
    }
  }

  return buildFishpondLeadIdentity(existing, existing.postId) === buildFishpondLeadIdentity(incoming, fallbackPostId);
}

// ==================== 3. 鱼塘评论区 & 招采询价公告清洗 ====================
const MODEL_EXTRACT_RE = /(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|(?:RTX\s?)?(?:5090|4090D?|3090)|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?|MI3\d{2}X?)/gi;

const TENDER_SIGNAL_RE = /(?:招标公告|询价公告|比选公告|竞争性磋商|采购公告|采购需求|政府采购|预算金额|最高限价|报价截止|响应文件截止|开标时间|采购人|项目编号|供应商资格|中国政府采购网)/;

const COMMENT_NOISE_RE = /^(?:蹲|同蹲|蹲一个|蹲一下|插眼|马住|mark|Mark|收藏|已藏|赞|好厉害|学习了|受教了|感谢分享|谢谢分享|收藏了|厉害|牛+|666+|哈哈哈+|确实|有道理|支持|顶|帮顶|求资料|求教程|求源码|已私|私你了|私信你了|滴滴|dd|DD|\+1|[\s，,。.！!？?~～…👍🙏🔥❤️💪])+$/u;

const COMMENT_INTENT_RE = /(?:租|算力|机房|整机|八卡|8卡|4卡|单卡|多卡|几台|台|卡|报价|多少钱|价格|预算|试机|测试|微调|训练|推理|显存|专票|含税|包电|怎么联系|有货|能接|求推|推荐|太贵|缺卡|找|问下|咨询|H200|H100|H800|H20|A100|A800|4090|5090|910B|昇腾|L40)/i;

const UI_LINE_SKIP_RE = /^(?:共\s*\d+\s*条评论|评论|全部评论|按热度|按时间|展开\s*\d*\s*条回复|展开更多回复|收起回复|回复|赞|点赞|\d+|刚刚|编辑于.+|作者赞过|IP属地.*)$/;

const META_TIME_LINE_RE = /^(?:(\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?|\d{1,2}[-/月]\d{1,2}日?|今天|昨天|前天|(\d+)\s*天前|(\d+)\s*小时前|(\d+)\s*分钟前|刚刚))(?:\s+\d{1,2}:\d{2})?(?:\s+[\u4e00-\u9fa5]{2,6})?(?:\s*回复)?$/;

function parseDaysAgoFromMeta(metaText, todayStr = dateToday()) {
  const raw = String(metaText || "").trim();
  if (!raw) return 0;
  if (/刚刚|分钟前|小时前|今天/.test(raw)) return 0;
  if (/昨天/.test(raw)) return 1;
  if (/前天/.test(raw)) return 2;
  const daysM = raw.match(/(\d+)\s*天前/);
  if (daysM) return Number(daysM[1]);
  const fullDateM = raw.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (fullDateM) {
    const dt = new Date(Number(fullDateM[1]), Number(fullDateM[2]) - 1, Number(fullDateM[3]));
    const today = new Date(todayStr + "T00:00:00");
    return Math.max(0, Math.floor((today.getTime() - dt.getTime()) / 86_400_000));
  }
  const mdM = raw.match(/^(\d{1,2})[-/月](\d{1,2})/);
  if (mdM) {
    const today = new Date(todayStr + "T00:00:00");
    const dt = new Date(today.getFullYear(), Number(mdM[1]) - 1, Number(mdM[2]));
    if (dt.getTime() > today.getTime() + 86_400_000) dt.setFullYear(today.getFullYear() - 1);
    return Math.max(0, Math.floor((today.getTime() - dt.getTime()) / 86_400_000));
  }
  return 0;
}

function extractModelsFromText(text) {
  MODEL_EXTRACT_RE.lastIndex = 0;
  const raw = String(text || "").match(MODEL_EXTRACT_RE) || [];
  return [...new Set(raw.map((m) => m.replace(/\s+/g, " ").trim()))];
}

function parseMoneyToYuan(raw) {
  const text = String(raw || "");
  const m = text.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*(万元|万|w|W|元)/);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(val) || val <= 0) return null;
  return /万|w|W/.test(m[2]) ? Math.round(val * 10000) : Math.round(val);
}

function parseTenderAnnouncement(rawText, { post = null, today = dateToday() } = {}) {
  const clean = sanitizePublicCopy(rawText, { includePublic: false }).text.trim();
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const titleLine = lines.find((l) => /(?:项目名称|采购项目|标题)\s*[:：]/.test(l))
    || lines.find((l) => l.length >= 6 && l.length <= 60 && /(?:算力|GPU|服务器|智算|租赁|采购|询价|大学|学院|实验室|中心)/.test(l))
    || lines[0]
    || "高校/政企算力询价";
  const orgLine = lines.find((l) => /(?:采购人|采购单位|招标人|建设单位|业主单位)\s*[:：]/.test(l));
  const orgName = orgLine
    ? orgLine.replace(/^.*?(?:采购人|采购单位|招标人|建设单位|业主单位)\s*[:：]\s*/, "").trim()
    : (clean.match(/([\u4e00-\u9fa5]{2,18}(?:大学|学院|研究院|研究所|实验室|中心|医院|管理局|有限公司))/)?.[1] || "");

  const projectName = titleLine.replace(/^.*?(?:项目名称|采购项目|标题)\s*[:：]\s*/, "").trim().slice(0, 60);
  const models = extractModelsFromText(clean);
  const modelText = models.length ? models.join(" / ") : (post?.model || "GPU 算力服务器");

  const machinesMatch = clean.match(/(\d+)\s*台/);
  const cardsMatch = clean.match(/(\d+)\s*卡/);
  const monthsMatch = clean.match(/(?:租期|服务期|周期|租赁期)\D{0,6}(\d+)\s*(?:个月|月)/) || clean.match(/(\d+)\s*个月/);

  const budgetLine = lines.find((l) => /(?:预算|限价|金额|控制价)/.test(l)) || clean;
  const budget = parseMoneyToYuan(budgetLine);

  const deadlineLine = lines.find((l) => /(?:截止|开标|响应|递交|报价时间)/.test(l)) || clean;
  const dlMatch = deadlineLine.match(/(20\d{2})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
  const deadline = dlMatch
    ? `${dlMatch[1]}-${String(dlMatch[2]).padStart(2, "0")}-${String(dlMatch[3]).padStart(2, "0")}`
    : "";

  let daysLeft = null;
  let isExpired = false;
  if (deadline) {
    const todayMs = new Date(today + "T00:00:00").getTime();
    const dlMs = new Date(deadline + "T00:00:00").getTime();
    daysLeft = Math.floor((dlMs - todayMs) / 86_400_000);
    isExpired = daysLeft < 0;
  }

  const contactNameMatch = clean.match(/(?:联系人|项目联系人|经办人|老师)\s*[:：]?\s*([\u4e00-\u9fa5]{1,4}(?:老师|经理|工|先生|女士)?)/);
  const phoneMatch = clean.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|0\d{2,3}[-\s]?\d{7,8})(?!\d)/);
  const emailMatch = clean.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const qqId = extractSafeQq(clean);

  const lead = {
    sourceKind: "tender",
    postId: post?.id || "",
    postTitle: post?.title || projectName,
    platform: post?.platform || "招采公示",
    nickname: orgName || projectName,
    contactName: contactNameMatch ? contactNameMatch[1].trim() : "",
    phone: phoneMatch ? phoneMatch[1].replace(/\s+/g, "") : "",
    email: emailMatch ? emailMatch[0] : "",
    qq: qqId,
    modelText,
    machineCount: machinesMatch ? Number(machinesMatch[1]) : null,
    totalCards: cardsMatch ? Number(cardsMatch[1]) : null,
    rentMonths: monthsMatch ? Number(monthsMatch[1]) : null,
    budget,
    deadline,
    daysLeft,
    isExpired,
    hostReplied: false,
    daysAgo: 0,
    status: isExpired ? "archived" : "fresh",
    needLevel: isExpired ? "low" : "high",
    rawText: clean.slice(0, 600),
    summary: [
      orgName || projectName,
      modelText,
      machinesMatch ? `${machinesMatch[1]}台` : (cardsMatch ? `${cardsMatch[1]}卡` : ""),
      monthsMatch ? `${monthsMatch[1]}个月` : "",
      budget ? `预算 ¥${budget.toLocaleString("zh-CN")}` : "",
      deadline ? (isExpired ? `已截止(${deadline})` : `截止 ${deadline}（剩 ${daysLeft} 天）`) : ""
    ].filter(Boolean).join(" · ")
  };

  return {
    mode: "tender",
    leads: [lead],
    filteredNoise: [],
    stats: {
      totalBlocks: 1,
      keptCount: 1,
      noiseCount: 0,
      unrepliedCount: isExpired ? 0 : 1,
      expiredCount: isExpired ? 1 : 0
    }
  };
}

function segmentCommentBlocks(rawText) {
  const lines = String(rawText || "").split(/\r?\n/).map((l) => l.trim());
  const blocks = [];

  // 优先支持「昵称：评论内容」单行或多行格式，以及小红书/知乎「昵称行 + 评论行 + 时间地点行」多行块
  const nonEmpty = lines.filter((l) => l && !UI_LINE_SKIP_RE.test(l));
  if (!nonEmpty.length) return [];

  const inlineStyleCount = nonEmpty.filter((l) => /^[^\s:：]{1,20}\s*[:：]\s*.{2,}/.test(l) && !/^(?:时间|预算|配置|型号|地点|联系)\s*[:：]/.test(l)).length;
  if (inlineStyleCount >= Math.max(1, Math.floor(nonEmpty.length * 0.5))) {
    for (const line of nonEmpty) {
      const m = line.match(/^([^\s:：]{1,24})\s*[:：]\s*(.+)$/);
      if (m) {
        let nick = m[1].trim();
        const isAuthor = /^(?:作者|帖主|楼主|博主)/.test(nick) || /\(作者\)|（作者）|\[作者\]/.test(nick);
        nick = nick.replace(/\(作者\)|（作者）|\[作者\]/g, "").trim();
        blocks.push({ nickname: nick, body: m[2].trim(), meta: "", isAuthor });
      } else if (blocks.length) {
        if (META_TIME_LINE_RE.test(line)) {
          blocks[blocks.length - 1].meta = line;
        } else {
          blocks[blocks.length - 1].body += " " + line;
        }
      }
    }
    return blocks;
  }

  // 空行分块或按时间地点行收束分块
  let curr = [];
  const flushCurr = () => {
    const cleaned = curr.filter((l) => l && !UI_LINE_SKIP_RE.test(l));
    curr = [];
    if (!cleaned.length) return;
    let meta = "";
    if (cleaned.length >= 2 && META_TIME_LINE_RE.test(cleaned[cleaned.length - 1])) {
      meta = cleaned.pop();
    }
    if (cleaned.length === 1) {
      const m = cleaned[0].match(/^([^\s:：]{1,20})\s+(.{3,})$/);
      if (m) {
        const isAuthor = /^(?:作者|帖主|楼主|博主)/.test(m[1]) || /作者/.test(m[1]);
        blocks.push({ nickname: m[1].replace(/\(作者\)|（作者）|\[作者\]/g, "").trim(), body: m[2].trim(), meta, isAuthor });
      } else {
        blocks.push({ nickname: "评论区访客", body: cleaned[0], meta, isAuthor: false });
      }
      return;
    }
    const first = cleaned[0];
    const isAuthor = /^(?:作者|帖主|楼主|博主)/.test(first) || /\(作者\)|（作者）|\[作者\]|作者$/.test(first);
    const nickname = first.replace(/\(作者\)|（作者）|\[作者\]|\s*作者$/g, "").trim() || "评论区访客";
    const body = cleaned.slice(1).join(" ").trim();
    blocks.push({ nickname, body, meta, isAuthor });
  };

  for (const line of lines) {
    if (!line) {
      flushCurr();
      continue;
    }
    if (UI_LINE_SKIP_RE.test(line)) continue;
    curr.push(line);
    if (META_TIME_LINE_RE.test(line) && curr.length >= 2) {
      flushCurr();
    }
  }
  flushCurr();
  return blocks;
}

export function parseFishpondInput(rawText, { post = null, today = dateToday() } = {}) {
  const raw = String(rawText || "").trim();
  if (!raw) {
    return {
      mode: "comments",
      leads: [],
      filteredNoise: [],
      stats: { totalBlocks: 0, keptCount: 0, noiseCount: 0, unrepliedCount: 0, expiredCount: 0 }
    };
  }

  if (TENDER_SIGNAL_RE.test(raw)) {
    return parseTenderAnnouncement(raw, { post, today });
  }

  const blocks = segmentCommentBlocks(raw);
  const leads = [];
  const filteredNoise = [];

  for (const blk of blocks) {
    const cleanBody = sanitizePublicCopy(blk.body, { includePublic: false }).text.trim();
    if (!cleanBody) continue;

    // 帖主/作者自回：标记上一条或被 @ 的潜客为 hostReplied = true，本身不入潜客池
    if (blk.isAuthor || /^(?:回复\s*@?[^\s:：]+[:：]?\s*)?(?:已私|私你了|看私信|发你了)/.test(cleanBody)) {
      if (blk.isAuthor) {
        const mention = cleanBody.match(/回复\s*@?([^\s:：]+)/);
        if (mention) {
          const hit = [...leads].reverse().find((l) => l.nickname && (l.nickname.includes(mention[1]) || mention[1].includes(l.nickname)));
          if (hit) hit.hostReplied = true;
        } else if (leads.length) {
          leads[leads.length - 1].hostReplied = true;
        }
        filteredNoise.push({ nickname: blk.nickname || "帖主", text: cleanBody.slice(0, 60), reason: "帖主自回（已标为已回复）" });
        continue;
      }
    }

    if (COMMENT_NOISE_RE.test(cleanBody) || (cleanBody.length <= 4 && !COMMENT_INTENT_RE.test(cleanBody))) {
      filteredNoise.push({ nickname: blk.nickname || "访客", text: cleanBody.slice(0, 60), reason: "纯蹲/水贴" });
      continue;
    }

    const models = extractModelsFromText(cleanBody);
    const hasIntent = COMMENT_INTENT_RE.test(cleanBody) || models.length > 0;
    if (!hasIntent) {
      filteredNoise.push({ nickname: blk.nickname || "访客", text: cleanBody.slice(0, 60), reason: "无明显租卡意向" });
      continue;
    }

    const daysAgo = parseDaysAgoFromMeta(blk.meta, today);
    const isStale = daysAgo > 5;
    const inheritedModel = models.length ? models.join(" / ") : (post?.model || "");
    const machinesMatch = cleanBody.match(/(\d+)\s*台/);
    const cardsMatch = cleanBody.match(/(\d+)\s*卡/);
    const monthsMatch = cleanBody.match(/(\d+)\s*个月/);
    const budget = parseMoneyToYuan(cleanBody);
    const phoneMatch = cleanBody.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/);
    const emailMatch = cleanBody.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const wxId = extractSafeUpstreamWechat(cleanBody);
    const qqId = extractSafeQq(cleanBody);

    leads.push({
      sourceKind: "comment",
      postId: post?.id || "",
      postTitle: post?.title || "手动粘贴评论区",
      platform: post?.platform || "小红书",
      nickname: blk.nickname || "评论区访客",
      contactName: blk.nickname || "",
      phone: phoneMatch ? phoneMatch[1].replace(/[\s-]+/g, "") : "",
      wechat: wxId,
      email: emailMatch ? emailMatch[0] : "",
      qq: qqId,
      modelText: inheritedModel || "待沟通卡型",
      inheritedFromPost: !models.length && Boolean(post?.model),
      machineCount: machinesMatch ? Number(machinesMatch[1]) : null,
      totalCards: cardsMatch ? Number(cardsMatch[1]) : null,
      rentMonths: monthsMatch ? Number(monthsMatch[1]) : null,
      budget,
      deadline: "",
      daysLeft: null,
      isExpired: false,
      hostReplied: false,
      daysAgo,
      metaTime: blk.meta || "刚刚",
      status: isStale ? "archived" : "fresh",
      needLevel: (machinesMatch || cardsMatch || budget || /急|报价|专票|试机|预算/.test(cleanBody)) ? "high" : "normal",
      rawText: cleanBody.slice(0, 300),
      summary: cleanBody.slice(0, 90)
    });
  }

  // 帖主未回优先置顶，其次按意向强弱、最新时间排序
  leads.sort((a, b) => {
    if (a.status !== b.status) return a.status === "fresh" ? -1 : 1;
    if (a.hostReplied !== b.hostReplied) return a.hostReplied ? 1 : -1;
    if (a.needLevel !== b.needLevel) return a.needLevel === "high" ? -1 : 1;
    return (a.daysAgo || 0) - (b.daysAgo || 0);
  });

  return {
    mode: "comments",
    leads,
    filteredNoise,
    stats: {
      totalBlocks: blocks.length,
      keptCount: leads.length,
      noiseCount: filteredNoise.length,
      unrepliedCount: leads.filter((l) => l.status === "fresh" && !l.hostReplied).length,
      expiredCount: leads.filter((l) => l.status === "archived").length
    }
  };
}

// ==================== 4. 区间活口价 & 防吞评三口吻话术 ====================
function maskRegionLabel(region) {
  if (!region) return "一线算力节点";
  const text = typeof region === "string"
    ? region
    : [region.province, region.city].filter(Boolean).join("");
  if (/新疆|宁夏|甘肃|青海|陕西/.test(text)) return "西北一线智算节点";
  if (/内蒙|河北|北京|天津|山西/.test(text)) return "华北直连算力节点";
  if (/江苏|浙江|上海|安徽|苏州|杭州/.test(text)) return "华东低延迟算力节点";
  if (/广东|深圳|广州|福建|海南/.test(text)) return "华南算力节点";
  if (/四川|重庆|贵州|云南/.test(text)) return "西南智算节点";
  return "一线机房节点";
}

export function getActiveResourceQuote(resource) {
  if (!resource || !Array.isArray(resource.quotes)) return null;
  return [...resource.quotes].reverse().find((q) => !q.supersededAt && q.status !== "已被新版本取代" && Number(q.amount) > 0) || null;
}

export function formatRangeLivePrice(baseAmount, { marginRate = 0.08, unit = "元 / 台 / 月" } = {}) {
  const num = Number(baseAmount);
  if (!Number.isFinite(num) || num <= 0) return "一单一议（按租期配置核价）";
  const rate = Math.max(0.03, Math.min(0.25, Number(marginRate) || 0.08));
  const lowRaw = num * (1 + rate);
  const highRaw = num * (1 + rate + 0.05);

  if (num >= 10000) {
    // 按 0.1 万（1000 元）向上取整，读起来自然且不露底价
    const lowWan = (Math.ceil(lowRaw / 1000) / 10).toFixed(1).replace(/\.0$/, "");
    const highWan = (Math.ceil(highRaw / 1000) / 10).toFixed(1).replace(/\.0$/, "");
    const shortUnit = unit.includes("卡 / 月") ? "/卡/月" : unit.includes("年") ? "/台/年" : "/台/月";
    return `${lowWan}万 ~ ${highWan}万${shortUnit}`;
  }
  if (num < 100) {
    const lowDec = (Math.ceil(lowRaw * 10) / 10).toFixed(1);
    const highDec = (Math.max(Math.ceil(highRaw * 10), Math.ceil(lowRaw * 10) + 1) / 10).toFixed(1);
    return `¥${lowDec} ~ ¥${highDec} ${unit}`;
  }
  const lowVal = Math.ceil(lowRaw);
  const highVal = Math.max(lowVal + 1, Math.ceil(highRaw));
  return `¥${lowVal.toLocaleString("zh-CN")} ~ ¥${highVal.toLocaleString("zh-CN")} ${unit}`;
}

export const OUTREACH_ANGLES = [
  { id: "interconnect", label: "显存互联切入" },
  { id: "tax_power", label: "含税包电切入" },
  { id: "remote_test", label: "远程实测切入" }
];

export const TENDER_CALL_ANGLES = [
  { id: "lease_scope", label: "核实租赁与卡型" },
  { id: "poc_delivery", label: "远程测试与交付期" }
];

export const B2B_CALL_ANGLES = [
  { id: "subcontract", label: "中标外采补货切入" },
  { id: "voucher", label: "算力券机房核销切入" }
];

export function resolveLeadPlaybookMode(lead = {}) {
  const sk = String(lead.sourceKind || "").trim();
  const sub = String(lead.leadSubKind || "").trim();
  const plat = String(lead.platform || "").trim();
  const title = String(lead.postTitle || lead.title || "").trim();

  if (sk === "group_warm" || /微信群|群聊/.test(plat)) {
    return "wechat_group";
  }
  if (sub === "bid_winner" || sub === "policy_subsidy" || sub === "enterprise_inquiry") {
    return "enterprise_b2b";
  }
  if (sub === "gov_tender") {
    return "tender_bid";
  }
  if (sub === "social_post") {
    return "social_comment";
  }
  if (/中标|成交|集成商|算力券|补贴|融资|备案|全网求租/.test(`${plat} ${title}`) && sk !== "comment") {
    return "enterprise_b2b";
  }
  if (sk === "tender") {
    return "tender_bid";
  }
  if (sk === "web_lead") {
    return /(?:小红书|知乎|贴吧|B站|抖音|CSDN)/i.test(plat) ? "social_comment" : "enterprise_b2b";
  }
  return "social_comment";
}

export function buildEnterpriseLookupLinks(companyName = "") {
  const clean = String(companyName || "")
    .replace(/[【】\[\]《》()（）]/g, " ")
    .replace(/^(?:潜在算力采购方|采购需求单位|中标集成商|算力券公示单位|获补企业|社媒买家|评论区访客)$/, "")
    .trim();
  if (!clean || clean.length < 2) return [];
  return [
    {
      id: "aiqicha",
      label: "去爱企查搜电话",
      url: `https://aiqicha.baidu.com/s?q=${encodeURIComponent(clean)}`
    },
    {
      id: "qcc",
      label: "去企查查搜电话",
      url: `https://www.qcc.com/web/search?key=${encodeURIComponent(clean)}`
    },
    {
      id: "bid_phone",
      label: "搜该公司招采电话",
      url: `https://www.so.com/s?q=${encodeURIComponent(`"${clean}" 联系电话 OR 采购 OR 招标`)}`
    }
  ];
}

export function describeLeadIdentityBadge(lead = {}) {
  const mode = resolveLeadPlaybookMode(lead);
  const combined = `${lead.leadSubKind || ""} ${lead.platform || ""} ${lead.postTitle || ""}`;

  let categoryLabel = "社媒评论";
  let categoryColor = "gray";
  if (lead.leadSubKind === "channel_peer") {
    categoryLabel = "带客同行";
    categoryColor = "amber";
  } else if (lead.leadSubKind === "github_ai") {
    categoryLabel = "开源 AI 团队";
    categoryColor = "blue";
  } else if (lead.leadSubKind === "ai_growth") {
    categoryLabel = "融资/扩招";
    categoryColor = "teal";
  } else if (mode === "wechat_group") {
    categoryLabel = "微信群客";
    categoryColor = "teal";
  } else if (mode === "tender_bid") {
    categoryLabel = "官招询价";
    categoryColor = "blue";
  } else if (mode === "enterprise_b2b") {
    if (lead.leadSubKind === "bid_winner" || /中标|成交|集成商/.test(combined)) {
      categoryLabel = "中标总包";
      categoryColor = "teal";
    } else if (lead.leadSubKind === "policy_subsidy" || /算力券|补贴|采购意向/.test(combined)) {
      categoryLabel = "算力券企业";
      categoryColor = "amber";
    } else {
      categoryLabel = "企业寻源";
      categoryColor = "teal";
    }
  } else {
    categoryLabel = lead.platform || "社媒评论";
    categoryColor = "gray";
  }

  let reachLabel = "原帖可互动";
  let reachColor = "gray";
  if (lead.phone) {
    reachLabel = "有直拨电话";
    reachColor = "teal";
  } else if (lead.wechat) {
    reachLabel = "有微信号";
    reachColor = "teal";
  } else if (lead.email) {
    reachLabel = lead.contactRole && lead.contactRole.includes("CTO") ? "CTO/技术邮箱" : "有联系邮箱";
    reachColor = "blue";
  } else if (mode === "social_comment") {
    if (!lead.hostReplied && lead.status === "fresh") {
      reachLabel = "还没人回他";
      reachColor = "red";
    } else {
      reachLabel = "原帖可互动";
      reachColor = "gray";
    }
  } else if (mode === "wechat_group") {
    reachLabel = "群内可加微";
    reachColor = "teal";
  } else {
    reachLabel = "实名单位·可查号";
    reachColor = "amber";
  }

  return {
    mode,
    categoryLabel,
    categoryColor,
    reachLabel,
    reachColor
  };
}

const TELECOM_OR_CLOUD_GIANT_RE = /(?:中国移动|中国联通|中国联合网络通信|中国电信|中国铁塔|中国广电|联通(?:（[^）]{1,12}）|\([^)]{1,12}\))?产业互联网|中移(?:系统集成|互联网|信息|在线|设计院|物联网|软件)|中电(?:信|鸿信|万维|福富)|天翼云|移动云|联通云|华为云|阿里云|腾讯云|百度智能云|火山引擎|电信股份|移动通信集团|联合网络通信)/i;
const GOV_OR_HEAVY_PUBLIC_BUYER_RE = /(?:大数据应用发展管理局|大数据管理局|大数据发展局|数据局|发展和改革委员会|发改委|经济和信息化(?:局|委|厅)|工业和信息化(?:局|厅)|科学技术(?:局|厅)|科技局|财政局|政务服务和数字化|公安局|检察院|人民法院|海关|疾病预防控制中心|疾控中心|气候中心|气象局|气象台|特种设备检测研究院|城乡规划设计研究院|人民医院|盛京医院|医科大学附属|中心医院|中医院|妇幼保健院|肿瘤医院|儿童医院|口腔医院|胸科医院|肺科医院|脑科医院|第一医院|第二医院|第三医院|第四医院|第五医院|第六医院|总医院)/i;
const INVALID_VOUCHER_OR_MAINT_RE = /(?:(?:算力券|智算券|模型券|训练券|算力补贴)[^。；\n]{0,28}(?:供给方|服务商|资源池|运营机构|供应方|拟兑现|兑现名单|兑现公示|资金拨付|事后补助|结算公示|报销公示)|(?:供给方|服务商|拟兑现|兑现)(?:名单|目录|企业名单|公示)[^。；\n]{0,20}(?:算力券|智算券)|精密空调|机房空调|UPS电源|消防改造|配电柜|电梯维保|医疗器械采购|试剂耗材|办公电脑采购|台式机采购)/i;

export function isInvalidBrokerageTarget(lead = {}, { blockedNames = null } = {}) {
  if (!lead || typeof lead !== "object" || lead.isDemo) return false;
  // 上游机房池有独立的严进分级门禁（且算力券供给方/运营商归入上游分级），绝不用下游买家门禁误杀
  if (lead.leadRole === "upstream") {
    if (blockedNames && blockedNames.size > 0) {
      const norm = (s) => String(s || "").trim().toLowerCase();
      const nick = String(lead.nickname || "").trim();
      const winner = String(lead.winnerCompany || "").trim();
      if ((nick && blockedNames.has(norm(nick))) || (winner && blockedNames.has(norm(winner)))) return true;
    }
    return false;
  }
  const nick = String(lead.nickname || "").trim();
  const winner = String(lead.winnerCompany || "").trim();
  const buyer = String(lead.buyerUnit || "").trim();
  const title = String(lead.postTitle || lead.title || "").trim();
  const body = `${title} ${lead.rawText || ""} ${lead.summary || ""}`;
  const url = String(lead.sourceUrl || "").trim();
  const platform = String(lead.platform || "").trim();

  if (blockedNames && blockedNames.size > 0) {
    const norm = (s) => String(s || "").trim().toLowerCase();
    if ((nick && blockedNames.has(norm(nick))) || (winner && blockedNames.has(norm(winner)))) return true;
  }

  // 1) CSDN 博客噪音源（非浏览器插件主动点抓的自动巡客线索一律淘汰）
  if (lead.origin !== "extension" && (/(?:^|\.|\/)csdn\.net(?:\/|$)/i.test(url) || platform === "CSDN 技术社区")) {
    return true;
  }

  // 2) 三大运营商及云大厂（供给方/国资总包巨无霸，0 纯居间成交可能）
  if (TELECOM_OR_CLOUD_GIANT_RE.test(nick) || TELECOM_OR_CLOUD_GIANT_RE.test(winner)) {
    return true;
  }
  if (lead.leadSubKind !== "bid_winner" && TELECOM_OR_CLOUD_GIANT_RE.test(buyer)) {
    return true;
  }

  // 3) 算力券供给方目录 / 拟兑现结算报销名单 / 空调基建维保
  if (INVALID_VOUCHER_OR_MAINT_RE.test(body)) {
    return true;
  }

  // 4) 政府发券委办局、海关、疾控、气象气候、特检院、公立医院硬件大标（非民营中标乙方场景）
  if (lead.leadSubKind !== "bid_winner") {
    if (GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(nick) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(buyer) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(title)) {
      return true;
    }
  } else {
    // 即使是中标场景，若中标人自身是机关/事业单位/医院，同样无外采居间空间
    if (GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(nick) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(winner)) {
      return true;
    }
  }

  return false;
}

export function isStaleOrMediaDirtyLead(lead = {}, { today = dateToday(), blockedNames = null } = {}) {
  if (!lead || lead.isDemo) return false;
  if (isInvalidBrokerageTarget(lead, { blockedNames })) return true;
  if (lead.manualImported) return false;
  if (lead.sourceKind === "comment" || lead.sourceKind === "group_warm") return false;
  const text = `${lead.postTitle || ""} ${lead.rawText || ""} ${lead.summary || ""}`;
  const url = String(lead.sourceUrl || "");
  if (/(?:new\.qq\.com|news\.qq\.com|view\.inews\.qq\.com|qq\.com\/rain|163\.com|sohu\.com|sina\.com\.cn|36kr\.com|toutiao\.com|baijiahao\.baidu\.com|thepaper\.cn|huxiu\.com|tmtpost\.com)/i.test(url)) {
    return true;
  }
  // 上游机房（含政采成交中标商/算力券白名单机房）属长期可合作供应方，绝不因公告含历史年份或融资词被静默清理
  if (lead.leadRole === "upstream") return false;
  if (/(?:腾讯新闻|腾讯网|网易新闻|网易订阅|网易号|搜狐科技|搜狐网|新浪财经|新浪科技|36氪|百家号|澎湃新闻|独家首发|宣布[\s\S]{0,20}融资|完成[\s\S]{0,20}(?:天使轮|种子轮|Pre-?\s*A|A\+?轮|B\+?轮)[\s\S]{0,12}融资)/i.test(text)) {
    return true;
  }
  const curYear = Number(String(today).slice(0, 4)) || 2026;
  const dateM = `${lead.metaTime || ""} ${lead.publishedAt || ""} ${text}`.match(/(20[12]\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  if (dateM) {
    const yr = Number(dateM[1]);
    if (yr <= curYear - 2) return true;
  }
  return false;
}

export function scoreFishpondLeadPriority(lead = {}, { today = dateToday(), inventoryMatched = false } = {}) {
  let score = 0;
  const mode = resolveLeadPlaybookMode(lead);
  if (lead.nextFollowAt && lead.nextFollowAt <= today && lead.status !== "converted" && lead.status !== "archived") {
    score += 500;
  }
  if (inventoryMatched) {
    score += 260;
  }
  if (lead.daysLeft != null && Number(lead.daysLeft) >= 0 && Number(lead.daysLeft) <= 3) {
    score += 350;
  }
  const cTier = contactTier(lead);
  if (cTier === 2) score += 220;
  else if (cTier === 1) score += 140;
  if (mode === "social_comment" && !lead.hostReplied) score += 180;
  if (Array.isArray(lead.signalChannels) && lead.signalChannels.length >= 2) score += 110;
  if (lead.isNewArrival && lead.capturedDate === today) score += 80;
  if (lead.needLevel === "high") score += 90;
  if (Number(lead.budget) >= 100000) score += 70;
  score -= Math.min(80, (Number(lead.daysAgo) || 0) * 10);
  return score;
}

/**
 * 货源 ↔ 鱼塘双向自动比对：检测自家在架机器与 15 天内临期空机是否能直接配给该买家
 */
export function matchFishpondLeadToInventory(lead = {}, resources = [], deals = [], { today = dateToday(), hideDemo = false } = {}) {
  if (!lead || typeof lead !== "object") return { matched: false, badge: "", bestResource: null, expiringSoon: false, availableMachines: 0 };
  // 一次性硬件设备采购标（如高校买断联想/浪潮服务器、未提按月算力租用）绝不强行硬配高价月租机房，避免报价口径错配
  const leadHay = `${lead.postTitle || ""} ${lead.summary || ""} ${lead.rawText || ""}`;
  const isOneOffHardwareBuy = lead.leadSubKind === "bid_winner"
    && /(?:服务器采购|设备采购|硬件采购|整机采购|联想|浪潮|超微)/.test(leadHay)
    && !/(?:算力租赁|算力服务(?!器)|租用|包月|月租|卡时)/.test(leadHay);
  if (isOneOffHardwareBuy) return { matched: false, badge: "", bestResource: null, expiringSoon: false, availableMachines: 0 };
  const leadFam = extractCanonicalModelFamily(lead.modelText || lead.rawText || "");
  if (!leadFam) return { matched: false, badge: "", bestResource: null, expiringSoon: false, availableMachines: 0 };

  const activeRes = (Array.isArray(resources) ? resources : []).filter((r) => {
    if (!r || (hideDemo && r.isDemo)) return false;
    if (["下架", "已下架", "已租出", "已售出", "暂不可用"].includes(r.listingStatus || "")) return false;
    return Number(r.rentableMachines ?? r.stock?.qty ?? 0) > 0;
  });

  const isMonthlyRes = (r) => {
    const q = getActiveResourceQuote(r);
    return !q || !String(q.unit || "").includes("小时");
  };
  const matchedSpot = activeRes
    .filter((r) => extractCanonicalModelFamily(r.modelText || r.model || r.customModel || "") === leadFam)
    .sort((a, b) => {
      if (isMonthlyRes(a) !== isMonthlyRes(b)) return isMonthlyRes(a) ? -1 : 1;
      return (Number(b.rentableMachines) || 0) - (Number(a.rentableMachines) || 0);
    });

  if (matchedSpot.length > 0) {
    const best = matchedSpot[0];
    const totalMachines = matchedSpot.reduce((sum, r) => sum + (Number(r.rentableMachines ?? r.stock?.qty ?? 0) || 0), 0);
    return {
      matched: true,
      badge: `库里有可配 · ${totalMachines}台`,
      bestResource: best,
      expiringSoon: false,
      availableMachines: totalMachines
    };
  }

  // 检查 15 天内即将到期未退租的在租机
  const todayMs = new Date(`${String(today).slice(0, 10)}T00:00:00`).getTime();
  const resById = new Map((Array.isArray(resources) ? resources : []).map((r) => [r.id, r]));
  for (const deal of (Array.isArray(deals) ? deals : [])) {
    if (!deal || (hideDemo && deal.isDemo)) continue;
    if (deal.stage !== "已签约/成交" || deal.contract?.leaseStatus === "已退租") continue;
    const endDate = String(deal.contract?.leaseEndDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) continue;
    const diffDays = Math.floor((new Date(`${endDate}T00:00:00`).getTime() - todayMs) / 86_400_000);
    if (diffDays < 0 || diffDays > 15) continue;
    const linked = resById.get(deal.primaryResourceId);
    const dealFam = extractCanonicalModelFamily(linked?.modelText || linked?.model || deal.title || "");
    if (dealFam === leadFam) {
      const qty = Number(deal.contract?.quantity) || 1;
      return {
        matched: true,
        badge: `库里有可配 · ${diffDays === 0 ? "近期" : `${diffDays}天后`}空出`,
        bestResource: linked || null,
        expiringSoon: true,
        availableMachines: qty
      };
    }
  }
  return { matched: false, badge: "", bestResource: null, expiringSoon: false, availableMachines: 0 };
}

/**
 * 防跳单上游调货单：库里没现货的大买家，1 键抹掉客户公司名、联系人及一切联系方式，直接发上游机房群找货
 */
export function buildAntiBypassSourcingText(lead = {}) {
  const model = String(lead?.modelText || "GPU 八卡整机").trim();
  const qty = Number(lead?.machineCount) > 0
    ? `${lead.machineCount} 台整机`
    : (Number(lead?.totalCards) > 0 ? `${lead.totalCards} 卡` : "整机排期（台数待二次确认）");
  const term = Number(lead?.rentMonths) > 0 ? `${lead.rentMonths} 个月` : "按月/长租可谈";
  const budgetNote = Number(lead?.budget) >= 10000
    ? `参考预算约 ${(Number(lead.budget) / 10000).toFixed(1).replace(/\.0$/, "")} 万元档位（具体按含税含电口径核定）`
    : "按实际节点含税含电价一单一议";
  const invoiceNote = lead?.sourceKind === "tender" || lead?.leadSubKind === "policy_subsidy" || lead?.leadSubKind === "bid_winner"
    ? "需合规专票（支持配合验机/核销材料）"
    : "优先含税专票、支持远程实测吞吐";
  const customerType = lead?.leadSubKind === "bid_winner"
    ? "实名民营集成商交付需求"
    : lead?.leadSubKind === "policy_subsidy"
      ? "获批算力券企业真需求"
      : lead?.leadSubKind === "github_ai" || lead?.leadSubKind === "ai_growth"
        ? "一线自研大模型民营团队"
        : "已核实真实终端客户需求";

  const lines = [
    `【诚心调货 · ${customerType}】`,
    `• 需求机型：${model}`,
    `• 规模租期：${qty} ｜ 租期 ${term}`,
    `• 预算口径：${budgetNote}`,
    `• 开票验机：${invoiceNote}`,
    `• 合作方式：供需直签、单列居间服务费，有可排期机器的机房/一手渠道请私发含税含电报价与节点参数，谢谢！`
  ];
  return sanitizePublicCopy(lines.join("\n"), { includePublic: false }).text;
}

/**
 * 微信群聊直通鱼塘踢贩子洗客（基于 analyzeGroupChat 产物叠加 4 重踢贩子 + 带客同行独立分流）
 */
export function analyzeWechatGroupForFishpond(batchResult = {}, {
  state = {},
  blockedNames = null,
  today = dateToday(),
  groupName = "微信算力群"
} = {}) {
  const items = Array.isArray(batchResult?.items) ? batchResult.items : [];
  const norm = (s) => String(s || "").trim().toLowerCase();
  const digits = (s) => String(s || "").replace(/\D/g, "");

  // 1) 构建自家上游供应商与联系人黑名单（避免把自家合作机房/上游销售收进买家库）
  const ownSupplierNames = new Set();
  const ownSupplierContacts = new Set();
  for (const r of (state?.resources || [])) {
    if (!r || r.isDemo) continue;
    if (r.supplierName) ownSupplierNames.add(norm(r.supplierName));
    for (const c of (r.contacts || [])) {
      if (c?.name) ownSupplierNames.add(norm(c.name));
      if (c?.phone) ownSupplierContacts.add(digits(c.phone));
      if (c?.wechat) ownSupplierContacts.add(norm(c.wechat));
    }
  }
  for (const c of (state?.contacts || [])) {
    if (!c || c.isDemo) continue;
    if (/机房|上游|供应/.test(c.channelType || "")) {
      if (c.name) ownSupplierNames.add(norm(c.name));
      if (c.phone) ownSupplierContacts.add(digits(c.phone));
      if (c.wechat) ownSupplierContacts.add(norm(c.wechat));
    }
  }

  // 2) 人脉同行库：上游找货同行踢掉；下游带客/双向同行打标分流
  const upstreamPeerKeys = new Set();
  const channelPeerKeys = new Set();
  for (const peer of (state?.intermediaries || [])) {
    if (!peer || peer.isDemo) continue;
    const keys = [norm(peer.name), norm(peer.contact), norm(peer.wechat), digits(peer.phone)].filter(Boolean);
    const isDownstream = /带客|双向/.test(peer.channelRole || "");
    keys.forEach((k) => (isDownstream ? channelPeerKeys.add(k) : upstreamPeerKeys.add(k)));
  }

  // 3) 识别「同群既发卖卡广告又发求租问价」双面广告党（排除“帮客户找/同行有货私聊合作对缝”这类带客同行误判）
  const CHANNEL_PEER_SEEK_RE = /(?:帮客户找|手里有客|带客|下游客户|渠道合作|合作对缝|同行有货私|有货私聊|有货的私)/;
  const OWN_SELLER_AD_RE = /(?:自家机房|一手资源|一手现货|机房直出|我们有.{0,10}(?:现货|整机|卡池)可租|可租.{0,8}台.*直出)/;
  const isRescuedChannelPeer = (it) => {
    if (it.kind !== "resource") return false;
    const raw = String(it.rawText || it.resource?.notes || "").trim();
    return CHANNEL_PEER_SEEK_RE.test(raw) && !OWN_SELLER_AD_RE.test(raw);
  };

  const sellerSpeakers = new Set();
  for (const it of items) {
    if (it.kind === "resource" && it.speaker && !isRescuedChannelPeer(it)) {
      sellerSpeakers.add(norm(it.speaker));
    }
  }

  const buyerLeads = [];
  const channelPeerLeads = [];
  let kickedPeerCount = 0;
  let kickedSellerAdCount = 0;

  const isHitSet = (set, ...vals) => vals.some((v) => {
    const clean = norm(v);
    const dig = digits(v);
    return (clean && set.has(clean)) || (dig && dig.length >= 7 && set.has(dig));
  });

  for (const it of items) {
    const rescuedPeer = isRescuedChannelPeer(it);
    if (it.kind !== "demand" && it.kind !== "intermediary" && !rescuedPeer) {
      if (it.kind === "resource") kickedSellerAdCount += 1;
      continue;
    }
    const d = it.demand || it.intermediary || it.resource || {};
    const speaker = String(it.speaker || d.contactName || d.customerName || d.name || "").trim();
    const phone = String(d.contactPhone || "").trim();
    const wechat = String(d.contactWechat || "").trim();
    const rawText = String(it.rawText || d.purpose || d.notes || "").trim();

    if (blockedNames && blockedNames.size > 0 && isHitSet(blockedNames, speaker, d.customerName)) {
      kickedPeerCount += 1;
      continue;
    }
    // 命中自家上游机房/上游同行 -> 踢
    if (isHitSet(ownSupplierNames, speaker, d.customerName) || isHitSet(ownSupplierContacts, phone, wechat) || isHitSet(upstreamPeerKeys, speaker, phone, wechat)) {
      kickedPeerCount += 1;
      continue;
    }
    // 同群既发卖卡资源又问价 -> 典型同行探价/广告党 -> 踢
    if (speaker && sellerSpeakers.has(norm(speaker))) {
      kickedSellerAdCount += 1;
      continue;
    }
    if (OWN_SELLER_AD_RE.test(rawText) && !CHANNEL_PEER_SEEK_RE.test(rawText)) {
      kickedSellerAdCount += 1;
      continue;
    }

    const isChannelPeer = rescuedPeer
      || it.kind === "intermediary"
      || isHitSet(channelPeerKeys, speaker, phone, wechat)
      || CHANNEL_PEER_SEEK_RE.test(rawText);

    const baseLead = {
      sourceKind: "group_warm",
      leadSubKind: isChannelPeer ? "channel_peer" : "group_buyer",
      platform: groupName || "微信算力群",
      sourceGroup: groupName || "微信算力群",
      nickname: speaker || d.customerName || "微信群买方",
      contactName: d.contactName || speaker,
      phone,
      wechat,
      modelText: d.modelText || d.model || "待沟通卡型",
      machineCount: Number(d.machineCount) || null,
      totalCards: Number(d.totalCards) || null,
      rentMonths: Number(d.rentMonths) || null,
      budget: Number(d.budget) || null,
      needLevel: (Number(d.machineCount) >= 2 || Number(d.budget) >= 100000 || phone || wechat) ? "high" : "normal",
      isNewArrival: true,
      capturedDate: today,
      whyNowHook: isChannelPeer
        ? `在「${groupName}」主动带客寻源，可走渠道对缝合作（已单独分流不混终端客户）`
        : `刚刚在「${groupName}」主动发真实求租需求，已踢除卖卡贩子与同行马甲`,
      reasonWhyReal: isChannelPeer
        ? "带客同行寻源，适合发脱敏配置与阶梯返佣方案对缝"
        : "微信群内真实求租买方，已排除自家上游与同群卖卡广告党",
      signalChannels: [groupName || "微信算力群"],
      summary: rawText.slice(0, 140),
      rawText: rawText.slice(0, 260)
    };

    if (isChannelPeer) channelPeerLeads.push(baseLead);
    else buyerLeads.push(baseLead);
  }

  return {
    buyerLeads,
    channelPeerLeads,
    kickedPeerCount,
    kickedSellerAdCount,
    totalScanned: items.length
  };
}

function compactCjkSpaces(str = "") {
  return String(str || "")
    .replace(/&#x[0-9a-f]+;|&#\d+;|&nbsp;|&emsp;|&ensp;|&raquo;|&laquo;/gi, " ")
    .replace(/\?{2,}/g, " ")
    .replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, "$1$2")
    .replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanLeadDisplayExcerpt(raw = "") {
  return compactCjkSpaces(
    String(raw || "")
      .replace(/中国政府网\s*\|\s*[\u4e00-\u9fa5]{2,14}人民政府网[\s\S]{0,140}?(?:您当前的位置|当前位置)[:：]\s*首页(?:\s*>\s*[\u4e00-\u9fa5]{2,10}){0,4}/g, " ")
      .replace(/网站无障碍[\s\S]{0,120}?(?:通知公告|政务公开|正文)/g, " ")
      .replace(/\[索引号\][^。；\n]{0,120}?(?:发布|其他\s*\[)/g, " ")
      .replace(/^\s*-\d{1,2}-\d{1,2}\s*/g, "")
  );
}

export function healFishpondLeadRecord(lead = {}, { today = dateToday() } = {}) {
  if (!lead || typeof lead !== "object") return lead;
  const cleanedRaw = cleanLeadDisplayExcerpt(lead.rawText || "");
  const cleanedSummary = cleanLeadDisplayExcerpt(lead.summary || "");
  const cleanedTitle = compactCjkSpaces(lead.postTitle || "");
  let deadline = String(lead.deadline || "").trim();
  let daysLeft = lead.daysLeft ?? null;
  let isExpired = Boolean(lead.isExpired);

  if (lead.sourceKind === "tender" || lead.sourceKind === "web_lead") {
    const scope = `${cleanedRaw} ${cleanedSummary}`;
    const m = scope.match(/(?:提交(?:响应|投标)文件截止时间|投标截止时间|响应文件截止时间|报价截止时间|开标时间|截止时间)[^2]{0,28}(202\d)\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/)
      || scope.match(/并于[^2]{0,18}(202\d)\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?[^。；]{0,30}(?:前提交|前递交|前送达|截止|开标)/)
      || scope.match(/于[^2]{0,14}(202\d)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日[^。；]{0,28}(?:前提交|前递交|截止|开标)/);
    if (m) {
      const fixedDl = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
      if (!deadline || fixedDl > deadline) {
        deadline = fixedDl;
        const tMs = new Date(`${String(today).slice(0, 10)}T00:00:00`).getTime();
        const dMs = new Date(`${fixedDl}T00:00:00`).getTime();
        if (Number.isFinite(tMs) && Number.isFinite(dMs)) {
          daysLeft = Math.floor((dMs - tMs) / 86_400_000);
          isExpired = daysLeft < 0;
        }
      }
    }
  }

  // 修复历史中标乙方卡片误带甲方机关/招标代理座机的脏数据
  let nextPhone = String(lead.phone || "").trim();
  let nextContactPhone = String(lead.contactPhone || "").trim();
  if (lead.leadSubKind === "bid_winner" && (nextPhone || nextContactPhone) && !lead.phoneVerifiedForWinner) {
    const checkScope = `${cleanedTitle} ${cleanedRaw} ${cleanedSummary} ${lead.buyerUnit || ""} ${lead.agentName || ""}`;
    if (/^0\d{2,3}-\d{7,8}$/.test(nextPhone || nextContactPhone) && /(?:采购人信息|采购代理机构|对本次招标提出询问|凡对本次采购提出询问|海关|管理局|委员会|医院|中心|学院|大学)/.test(checkScope)) {
      nextPhone = "";
      nextContactPhone = "";
    }
  }

  return {
    ...lead,
    phone: nextPhone,
    contactPhone: nextContactPhone,
    postTitle: cleanedTitle || lead.postTitle || "",
    rawText: cleanedRaw || lead.rawText || "",
    summary: cleanedSummary || lead.summary || "",
    deadline,
    daysLeft,
    isExpired
  };
}

function extractNaturalProjectLabel(lead = {}, model = "GPU算力") {
  const nick = compactCjkSpaces(lead?.nickname || "");
  let rawTitle = compactCjkSpaces(lead?.postTitle || lead?.title || "");

  // 去掉招标代理前缀（如「浙江省国际技术设备招标有限公司关于...」）和结尾公告/公示尾巴
  rawTitle = rawTitle
    .replace(/^[\u4e00-\u9fa5]{4,24}(?:招标|代理|咨询|采购)[^\s]{0,8}关于\s*/, "")
    .replace(/(?:竞争性谈判|竞争性磋商|公开招标|询价|采购|中标(?:（成交）|\(成交\))?(?:结果)?|成交)?(?:公告|公示)$/, "")
    .replace(/[_｜|]\s*[\u4e00-\u9fa5A-Za-z0-9]{2,14}$/, "")
    .trim();

  // 如果标题为空、纯泛词，或者和采购单位名字一模一样，尝试从正文里抠真实项目名
  const isSameAsNick = !rawTitle || rawTitle === nick || /^(?:招采公示|中国政府采购网|手动粘贴评论区|公开采购)$/.test(rawTitle);
  if (isSameAsNick) {
    const body = cleanLeadDisplayExcerpt(`${lead?.rawText || ""} ${lead?.summary || ""}`);
    const projM = body.match(/(?:项目名称|采购项目名称)[:：]\s*([^。；\n]{4,30})/)
      || (nick && body.includes(nick)
        ? body.slice(body.indexOf(nick) + nick.length).match(/^\s*([^。；\n]{4,32}?)(?:采购项目|招标项目|租赁项目|项目)/)
        : null);
    if (projM && projM[1]) {
      const candidate = compactCjkSpaces(projM[1])
        .replace(/^(?:的|关于)/, "")
        .replace(/(?:的潜在供应商.*|采购项目的潜在供应商.*)$/, "")
        .trim();
      if (candidate && !/^潜在供应商/.test(candidate)) {
        rawTitle = candidate;
      }
    }
  }

  if (!rawTitle || rawTitle === nick) {
    return `本次 ${model} 算力采购项目`;
  }
  if (rawTitle.length <= 26) return rawTitle;
  // 长标题优雅收束，不硬切在半个词（如「结果公」）上
  const trimmed = rawTitle.slice(0, 24).replace(/(?:的|及|与|和|关于|竞争性|结果|中标|采购|公)$/, "");
  return `${trimmed}…`;
}

export function buildFishpondOutreachTexts({
  lead = {},
  resource = null,
  role = "boss",
  variantIndex = 0,
  marginRate = 0.08
} = {}) {
  const playbookMode = resolveLeadPlaybookMode(lead);
  const model = resource?.modelText || resource?.model || lead?.modelText || "八卡整机";
  const regionNode = maskRegionLabel(resource?.region);
  const quote = getActiveResourceQuote(resource);
  const liveRange = quote ? formatRangeLivePrice(quote.amount, { marginRate, unit: quote.unit }) : "按租期一单一议";
  const netFeature = resource?.clusterNetwork && resource.clusterNetwork !== "待确认"
    ? resource.clusterNetwork.replace(/（.*?）/g, "")
    : "高速多卡互联";
  const inclPower = resource?.feeInclusions?.electricityIncluded ? "含税专票包电" : "支持开具正规专票";
  const canTrial = resource?.trialSupported !== false;

  // 3 套评论区防吞评话术：严格 0 数字、0 联系方式、0 违禁词、0 公域导流词
  const safeModelNoDigits = /昇腾|华为/.test(model)
    ? "国产训练整机"
    : /4090|5090|3090/.test(model)
      ? "消费级多卡整机"
      : "高端八卡训练整机";

  const commentVariants = [
    {
      angle: "显存互联",
      text: `跑大模型微调主要看多卡互联带宽和满载显存稳定性，很多公有云虚拟化损耗不小。我们最近在${regionNode}刚调通一批${safeModelNoDigits}，裸金属直通跑实测吞吐挺稳，方便交流下具体场景。`
    },
    {
      angle: "含税包电",
      text: `找整机一定要问清楚是不是含税包电和基础带宽，不然月底杂费比租金还吓人。手头刚好有${regionNode}的合规机房资源在排期，账期和票据都清晰，需要参考行情可以聊。`
    },
    {
      angle: "远程实测",
      text: `这类配置别光看纸面参数，最好先开个短窗口把自己的脚本跑一遍看实际吞吐。我们对接的${regionNode}机房都支持先远程验机再走正式排期，避免踩坑。`
    }
  ];

  const commentIdx = ((Number(variantIndex) || 0) % commentVariants.length + commentVariants.length) % commentVariants.length;
  const chosenComment = commentVariants[commentIdx];

  // 严格清洗评论话术确保不含数字与敏感词
  const sanitizedComment = sanitizePublicCopy(chosenComment.text, { includePublic: true }).text.replace(/\d+/g, "");

  const leadName = lead?.contactName || lead?.nickname || "老师";
  const tenderSalutation = (lead?.contactName && lead.contactName !== lead?.nickname)
    ? `${lead.contactName}您好`
    : `${lead?.nickname || "贵单位"}采购负责老师您好`;
  const shortProject = extractNaturalProjectLabel(lead, model);
  const lookupTarget = lead?.winnerCompany || lead?.buyerUnit || lead?.nickname || "";
  const lookupLinks = (playbookMode === "enterprise_b2b" || playbookMode === "tender_bid")
    ? buildEnterpriseLookupLinks(lookupTarget)
    : [];

  let step1 = null;
  let step2 = null;
  let checklist = [];

  if (playbookMode === "tender_bid") {
    checklist = [
      lead?.phone ? "直接拨打上方采购/代理电话，核实接受整机租赁还是必须买断供货" : "先点上方查号按钮找采购办/代理电话并回填保存，再电联核实租赁口径",
      "核实同档次合规卡型（如 H20 / 昇腾 910B）能否参与响应",
      "确认标书获取截止时间、远程压测要求与结算账期"
    ];
    const tenderCalls = [
      {
        angle: "核实租赁与卡型",
        text: `${tenderSalutation}，我们在公开招采平台看到贵单位发布的「${shortProject}」。我们专注高校与政企一线合规机房直签对接，目前${regionNode}有 ${model} 整机排期（${netFeature}，${inclPower}）。冒昧跟您核实两点：一是本项目接受裸金属整机租赁响应还是要求硬件买断？二是方不方便先发一份详细节点参数单供技术老师评估？`
      },
      {
        angle: "远程测试与交付期",
        text: `${tenderSalutation}，看到贵单位正在推进「${shortProject}」，我们对接的${regionNode}合规机房近期正好有 ${model} 整机可排期，可开正规专票${canTrial ? "并支持签约前远程实测模型吞吐" : ""}。想向您请教下响应文件获取方式及期望交付上线节点，我们好按要求准备商务与配置材料。`
      }
    ];
    const tIdx = ((Number(variantIndex) || 0) % tenderCalls.length + tenderCalls.length) % tenderCalls.length;
    const chosenCall = tenderCalls[tIdx];
    const formalQuoteLines = [
      `【商务配置与参考报价函】`,
      `致：${lead?.nickname || leadName}`,
      `针对贵单位「${shortProject}」算力需求，现提供合规机房直签方案参考：`,
      `1. 推荐配置：${regionNode} · ${model}（${netFeature}）`,
      `2. 商务口径：供需直签、${inclPower}${canTrial ? "，支持正式签约前开远程测试窗口核验吞吐" : ""}`,
      `3. 参考报价：${liveRange}（可按实际台数与租期专项核定优惠方案）`,
      `如需完整硬件参数清单、机房等级资质或参与正式比选报价，请随时告知。`
    ];
    step1 = {
      title: "① 打给采购老师 / 代理的核标电话开场白",
      badge: chosenCall.angle,
      angles: TENDER_CALL_ANGLES,
      activeIdx: tIdx,
      text: sanitizePublicCopy(chosenCall.text, { includePublic: false }).text,
      hint: "通话控制在 60 秒内，重点确认租赁口径并要到标书或接收配置单的邮箱/微信"
    };
    step2 = {
      title: "② 公对公正式商务配置与参考报价函",
      badge: liveRange,
      text: sanitizePublicCopy(formalQuoteLines.join("\n"), { includePublic: false }).text
    };
  } else if (playbookMode === "enterprise_b2b") {
    const isPolicy = lead.leadSubKind === "policy_subsidy" || /算力券|补贴|采购意向/.test(`${lead.leadSubKind || ""} ${lead.platform || ""} ${lead.postTitle || ""}`);
    const hasDirectPhone = Boolean(String(lead?.phone || "").trim());
    checklist = isPolicy
      ? [
          hasDirectPhone ? "直接拨打上方联系电话，确认该单位算力券负责人或技术对接人" : "先点上方按钮查出该公司官网或招采联系电话并回填保存",
          "确认对方算力券核销要求（是否限定本地节点或指定专票科目）",
          "主动提供短时远程实测窗口，降低算法团队迁移顾虑"
        ]
      : [
          hasDirectPhone ? "直接拨打上方已提取电话，确认该项目总包算力交付对接人" : "先点上方按钮查出该公司采购部/招采电话（或打原公告代理电话问总包对接人）",
          "问清项目中标算力部分是否需要外部合规整机补齐交付",
          "强调供需直签或总包分包均可配合，保护集成商合理利润空间"
        ];
    const defaultB2bIdx = variantIndex === 0 && isPolicy ? 1 : variantIndex;
    const b2bCalls = [
      {
        angle: "中标外采补货",
        text: `${lead?.nickname || "贵司"}采购负责人您好，祝贺贵司近期中标「${shortProject}」！我们长期深耕一线合规智算机房资源直连，目前${regionNode}有 ${model} 整机可协调排期（${netFeature}，${inclPower}）。如果贵司在项目交付中需要外部现成整机补齐算力或配合压测验收，我们可提供渠道合作底价并全力配合交付节点。`
      },
      {
        angle: "算力券机房核销",
        text: `${lead?.nickname || "贵司"}负责老师您好，看到贵单位近期公示的「${shortProject}」。我们对接的${regionNode}合规智算机房资质齐全、${inclPower}，满足各地算力补贴合同与发票核销要求，目前有 ${model} 裸金属整机可排期${canTrial ? "（支持先远程跑通脚本再签约）" : ""}，看是否方便发份配置单供贵司备选对比？`
      }
    ];
    const bIdx = ((Number(defaultB2bIdx) || 0) % b2bCalls.length + b2bCalls.length) % b2bCalls.length;
    const chosenB2b = b2bCalls[bIdx];
    const b2bQuoteLines = [
      `${lead?.nickname || leadName}您好，附上咱们刚沟通的 ${regionNode} ${model} 渠道对接参考方案：`,
      `• 节点与网络：${regionNode}合规机房，${netFeature}`,
      `• 票据与电费：${inclPower}，供需直签或配合总包交付验收均可`,
      `• 验机保障：${canTrial ? "支持先开远程测试窗口跑通实测吞吐，验收达标再起算租期" : "硬件参数透明可核验"}`,
      `• 渠道参考区间：${liveRange}（按实际台数与周期可申请专项合作价）`,
      `您这边确定具体卡数和交付时间后随时发我，我帮贵司核定精准排期。`
    ];
    step1 = {
      title: "① 供应链补货 / 算力券对接电话开场白",
      badge: chosenB2b.angle,
      angles: B2B_CALL_ANGLES,
      activeIdx: bIdx,
      text: sanitizePublicCopy(chosenB2b.text, { includePublic: false }).text,
      hint: "找到总包采购部或技术负责人后直奔主题：有合规现成机房可配合验收与开票"
    };
    step2 = {
      title: "② 渠道合作 / 企业对接方案与区间参考价",
      badge: liveRange,
      text: sanitizePublicCopy(b2bQuoteLines.join("\n"), { includePublic: false }).text
    };
  } else if (playbookMode === "wechat_group") {
    const shortCall = String(lead?.contactName || lead?.nickname || "老板").slice(0, 6);
    const shortModel = String(model).replace(/\s*八卡整机|\s*整机/g, "").slice(0, 8);
    const rawVerify = sanitizePublicCopy(
      `${shortCall}您好，同在算力群，有${shortModel}含税机房排期，加您备个份`,
      { includePublic: false }
    ).text.slice(0, 28);
    const groupDmLines = [
      `${shortCall}您好！刚在群里看到您在问 ${model}，手头正好有${regionNode}一手合规机房排期（供需直签、${inclPower}）。`,
      `这套机器主打 ${netFeature}${canTrial ? "，支持先远程跑测试脚本验吞吐" : ""}。`,
      `目前市场含税区间大概在 ${liveRange}（按台数和租期还能谈），您大概计划什么时候上机、用几台？我给您拉个实在配置单。`
    ];
    step1 = {
      title: "① 微信群内加好友验证申请语",
      badge: `${rawVerify.length}字 · 防超限`,
      angles: [],
      activeIdx: 0,
      text: rawVerify,
      hint: "已严控在微信好友验证框 28 字上限内，复制后直接在群里点头像添加"
    };
    step2 = {
      title: "② 通过好友后首条配置与含税区间报价",
      badge: liveRange,
      text: sanitizePublicCopy(groupDmLines.join("\n"), { includePublic: false }).text
    };
  } else {
    const socialDmLines = [
      `哈喽${leadName}，刚看到您在了解 ${model} 算力，手头刚好有${regionNode}一手合规机房资源，供需直签可开专票。`,
      `这套配置主打 ${netFeature}、${inclPower}${canTrial ? "，而且支持先远程实测跑脚本再确认排期" : ""}。`,
      `近期市场区间大概在 ${liveRange}（按台数和租期还有谈的空间），您这边大概需要几台、租几个月？我帮您按实际场景核个精准方案。`
    ];
    step1 = {
      title: "① 评论区防屏蔽回复",
      badge: chosenComment.angle,
      angles: OUTREACH_ANGLES,
      activeIdx: commentIdx,
      text: sanitizedComment,
      hint: "严格不含数字与微信号，直接回复原帖不被平台折叠吞评"
    };
    step2 = {
      title: "② 私信 / 加微后发脱敏活口价",
      badge: liveRange,
      text: sanitizePublicCopy(socialDmLines.join("\n"), { includePublic: false }).text
    };
  }

  // 兼容旧字段：dmQuote 始终返回当前模式的正式/私聊报价文本；commentText 保持纯洁 0 数字公域防吞评文本
  const dmQuote = step2.text;

  // 仅 boss 视角展示内部底价毛利参考（绝不混入可复制话术）
  let internalHint = null;
  if (role === "boss" && quote && Number(quote.amount) > 0) {
    const base = Number(quote.amount);
    const estLowSpread = Math.round(base * Math.max(0.03, Number(marginRate) || 0.08));
    internalHint = {
      supplierName: resource?.supplierName || "已选货源",
      basePrice: base,
      unit: quote.unit || "元 / 台 / 月",
      estMonthlySpread: estLowSpread
    };
  }

  return {
    playbookMode,
    angle: step1.badge,
    variantIndex: step1.activeIdx,
    commentText: sanitizedComment,
    dmQuote,
    step1,
    step2,
    checklist,
    lookupLinks,
    regionNode,
    liveRange,
    internalHint
  };
}

// ==================== 5. 小红书 3 分钟出图（纠偏 #1：扫描 state.deals 在租单） ====================
export function getXhsRecommendedSources(dataState, { today = dateToday(), hideDemo = false } = {}) {
  const deals = Array.isArray(dataState?.deals) ? dataState.deals : [];
  const resources = Array.isArray(dataState?.resources) ? dataState.resources : [];
  const todayMs = new Date(today + "T00:00:00").getTime();
  const recommendations = [];

  // 1) 与「在租台账」同一口径：扫描 state.deals 中 15 天内到期、未关闭/未退租/未续签的在租机器
  for (const deal of deals) {
    if (hideDemo && deal.isDemo) continue;
    if (deal.status === "已关闭" || deal.leaseState === "retired" || deal.leaseState === "renewed") continue;
    const isActiveLease = deal.delivery?.status === "已验收" || Number(deal.stage) >= 7 || Boolean(deal.leaseState);
    if (!isActiveLease) continue;

    const endStr = deal.contract?.leaseEndAt;
    if (!endStr) continue;
    const diffDays = Math.floor((new Date(endStr + "T00:00:00").getTime() - todayMs) / 86_400_000);
    if (diffDays < 0 || diffDays > 15) continue;

    const res = resources.find((r) => r.id === (deal.primaryResourceId || deal.candidateResourceIds?.[0]));
    const quote = getActiveResourceQuote(res);
    const basePrice = quote?.amount || Number(deal.contract?.unitPrice) || 0;
    const modelText = res?.modelText || res?.model || deal.title?.split("·")[1]?.trim() || "GPU 八卡整机";
    const machines = Number(deal.contract?.quantity) || Number(res?.rentableMachines) || 1;
    recommendations.push({
      id: `lease_${deal.id}`,
      sourceType: "expiring_lease",
      badge: diffDays === 0 ? "今日到期腾空" : `${diffDays}天后到期腾空`,
      priority: 0,
      daysUntilFree: diffDays,
      dealId: deal.id,
      resourceId: res?.id || "",
      modelText,
      machines,
      regionNode: maskRegionLabel(res?.region),
      basePrice,
      unit: quote?.unit || "元 / 台 / 月",
      network: res?.clusterNetwork && res.clusterNetwork !== "待确认" ? res.clusterNetwork : "高速多机互联",
      electricityIncluded: Boolean(res?.feeInclusions?.electricityIncluded ?? true),
      trialSupported: Boolean(res?.trialSupported ?? true),
      invoiceType: res?.invoiceType || "专票"
    });
  }

  // 2) 扫描 state.resources 中已上架、有可租台数的好货
  for (const res of resources) {
    if (hideDemo && res.isDemo) continue;
    if (["已下架", "下架", "已租出", "已售出"].includes(res.listingStatus || "")) continue;
    const qty = Number(res.rentableMachines ?? res.stock?.qty ?? 0);
    if (qty <= 0) continue;
    const quote = getActiveResourceQuote(res);
    recommendations.push({
      id: `res_${res.id}`,
      sourceType: "inventory",
      badge: res.verifiedStatus === "已书面核验" ? "已核验好货" : "新上架货源",
      priority: res.verifiedStatus === "已书面核验" ? 1 : 2,
      daysUntilFree: null,
      dealId: "",
      resourceId: res.id,
      modelText: res.modelText || res.model || "GPU 八卡整机",
      machines: qty,
      regionNode: maskRegionLabel(res.region),
      basePrice: Number(quote?.amount) || 0,
      unit: quote?.unit || "元 / 台 / 月",
      network: res.clusterNetwork && res.clusterNetwork !== "待确认" ? res.clusterNetwork : "裸金属高速互联",
      electricityIncluded: Boolean(res.feeInclusions?.electricityIncluded),
      trialSupported: Boolean(res.trialSupported),
      invoiceType: res.invoiceType || "专票"
    });
  }

  recommendations.sort((a, b) => a.priority - b.priority || (a.daysUntilFree ?? 999) - (b.daysUntilFree ?? 999));
  return recommendations;
}

export function buildXhsCopyPack({
  source = {},
  template = "memo",
  marginRate = 0.08
} = {}) {
  const model = source.modelText || "H200 八卡整机";
  const regionNode = source.regionNode || "西北一线智算节点";
  const machines = Number(source.machines) || 2;
  const liveRange = source.basePrice > 0
    ? formatRangeLivePrice(source.basePrice, { marginRate, unit: source.unit })
    : "按租期一单一议";
  const inclPower = source.electricityIncluded ? "含电费+基础带宽" : "电费与带宽透明列明";
  const invoice = source.invoiceType && source.invoiceType !== "待补" ? `可开正规${source.invoiceType}` : "正规开票";
  const trialText = source.trialSupported ? "支持先远程实测吞吐再走排期" : "参数实测可验";
  const freeHint = source.sourceType === "expiring_lease"
    ? (source.daysUntilFree === 0 ? "近期刚腾空可排期" : `预计 ${source.daysUntilFree} 天后腾空可排期`)
    : "当前可核实排期";

  const titles = template === "weekly_quote"
    ? [
        `本周 GPU 算力整机真实行情参考表｜${model} 含税包电拆解`,
        `2026 算力租机不踩坑：本周主流 8 卡整机真实区间整理`,
        `刚核对完一线机房排期：本周 ${model} 等主流机型行情参考`
      ]
    : template === "cloud_vs_monthly"
      ? [
          `算完这笔账惊了：公有云按量 vs ${model} 整机包月能省多少`,
          `大模型连续训练超过两周，千万别傻傻按小时开公有云`,
          `团队租卡避坑算账表：按量计费和整机包月差距有多大`
        ]
      : template === "voucher_pitfall"
        ? [
            `刚拿到政府算力券的团队必看：核销落地的 5 个避坑要点`,
            `算力券额度别浪费！合规专票机房对接与核销流程清单`,
            `算力券怎么花最省心？资质、发票、实测验收一次讲清`
          ]
        : template === "saving"
          ? [
              `算了一笔账：团队租 ${model} 裸金属比按小时开卡省太多`,
              `${model} 真实行情拆解｜含税包电怎么算才不踩坑`,
              `大模型微调别乱交智商税！${model} 整机月租成本实测`
            ]
          : template === "compare"
            ? [
                `${model} 租机报价对比清单｜整机包月 vs 按小时开卡`,
                `找 ${model} 前先看这张表：报价口径一次对清楚`,
                `${model} 怎么选不吃亏？租期、发票、电费逐项对比`
              ]
            : template === "poster"
              ? [
                  `${freeHint}｜${model} 整机可排期`,
                  `${regionNode} ${model} 本周可核实排期`,
                  `做训练推理的团队看过来：${model} 整机排期更新`
                ]
              : [
                  `备忘录整理｜${regionNode} ${model} 近期实测与排期记录`,
                  `给正在找 ${model} 的团队留个底：含税包电行情参考`,
                  `${freeHint}｜${model} 整机参数与实测注意点备忘`
                ];

  const coverTitle = template === "weekly_quote"
    ? `本周主流算力\n真实行情参考表`
    : template === "cloud_vs_monthly"
      ? `公有云按量 vs 包月\n真实省钱算账表`
      : template === "voucher_pitfall"
        ? `政府算力券核销\n5 大避坑清单`
        : template === "saving"
          ? `${model}\n算力省钱算账表`
          : template === "compare"
            ? `${model}\n租机报价对比清单`
            : template === "poster"
              ? `${model}\n${freeHint}`
              : `${model} 租机备忘录`;
  const coverSubtitle = template === "weekly_quote"
    ? `一线合规节点实时整理 · 含税包电口径 · 拒绝虚标引流`
    : template === "cloud_vs_monthly"
      ? `实测 ${model} 长跑训练账本 · 连续用卡越久省得越多`
      : template === "voucher_pitfall"
        ? `给刚获批算力券企业的落地指南 · 专票与验收一次过关`
        : `${regionNode} · ${freeHint} · ${invoice}`;

  const coverBullets = template === "weekly_quote"
    ? [
        `主打 ${model}：${liveRange} · ${inclPower}`,
        `高端训练档：H200 / H100 八卡整机 · 重点核对 IB 互联`,
        `性价比推理档：4090 / H20 八卡整机 · 适合多模态与微调`,
        `国产信创档：昇腾 910B 整机 · 适配政企与算力券核销`,
        `避坑底线：问价先核实是否含税专票、包电与支持实测`
      ]
    : template === "cloud_vs_monthly"
      ? [
          `按量公有云：单卡按小时计费 · 满载跑满一月费用翻倍`,
          `裸金属包月：${liveRange} · 独享整机环境免迁移`,
          `算力损耗：公有云虚拟化有折损 · 裸金属直通吞吐更稳`,
          `账单透明：${inclPower} · ${invoice}`,
          `决策口诀：短测几天用按量，连续跑两周以上果断包月`
        ]
      : template === "voucher_pitfall"
        ? [
            `看清窗口期：获批额度有核销期限，临期前尽早签好排期`,
            `核对机房资质：确认签约主体是否符合当地算力券备案要求`,
            `对齐发票科目：提前确认信息服务/算力租赁专票开票明细`,
            `留存验收记录：保留上机日志、合同与结算单便于顺利兑现`,
            `先试机后签约：${trialText}，避免花完额度却跑不动业务`
          ]
        : template === "saving"
          ? [
              `参考行情区间：${liveRange}`,
              `配置口径：${machines} 台级别可排 · ${source.network || "高速互联"}`,
              `费用透明：${inclPower}，无隐形加价`,
              `交付方式：供需直签 · ${trialText}`,
              `避坑提示：报价先核对含税口径与电费归属`
            ]
          : template === "compare"
            ? [
                `整机包月：${liveRange} · 环境独享不迁移`,
                `按小时开卡：随用随停 · 长跑训练成本偏高`,
                `发票口径：${invoice} · 先问清是否含税`,
                `电费带宽：${inclPower}`,
                `验机方式：${trialText}`
              ]
            : template === "poster"
              ? [
                  `${machines} 台级别可协调`,
                  `${source.network || "高速多机互联"}`,
                  `${invoice} · ${inclPower}`,
                  `${trialText}`
                ]
              : [
                  `节点区域：${regionNode}（${freeHint}）`,
                  `机型规格：${model}（${source.network || "裸金属高速互联"}）`,
                  `行情参考：${liveRange}`,
                  `财务票据：${invoice} · ${inclPower}`,
                  `验机原则：${trialText}`
                ];

  const bodyLines = template === "weekly_quote"
    ? [
        `整理了一份本周国内一线合规机房的真实算力整机行情参考，给正在做预算对比的研发团队留个底：`,
        ``,
        `• 本周主推 ${model}（${regionNode}）：参考区间 ${liveRange}，${inclPower}，${invoice}`,
        `• 选型建议：做大规模预训练优先盯 IB 高速互联；做推理与多模态微调盯高性价比 8 卡整机`,
        `• 避坑提醒：网上很多极低报价其实是未税裸价且不含电费，签单前务必按含税含电总价拉齐对比`,
        ``,
        `需要核对某款具体卡型本周实时排期与参数单的团队，评论区留型号和租期即可交流。`,
        `#算力租赁 #GPU行情 #大模型训练 #智算中心 #AI基础设施`
      ]
    : template === "cloud_vs_monthly"
      ? [
          `好多 AI 创业团队前期习惯在公有云按小时开卡，跑完一个月看账单才发现超支一大截，直接把账摊开算：`,
          ``,
          `1. 只要团队连续训练或稳定跑推理超过 15 天，整机包月单价明显更划算，而且不用天天重装环境；`,
          `2. 目前 ${regionNode} 的 ${model} 整机参考区间在 ${liveRange}（${inclPower}，${invoice}），裸金属直通不抢资源；`,
          `3. ${trialText}，跑通自己业务脚本后再签正式排期最稳妥。`,
          ``,
          `正在帮团队算年度算力预算的朋友，欢迎在评论区发卡型和台数一起核算。`,
          `#大模型算力 #GPU服务器 #算力省钱 #AI创业 #裸金属服务器`
        ]
      : template === "voucher_pitfall"
        ? [
            `最近不少拿到地方政府算力券的企业来问怎么核销不踩坑，把一线实战总结的 5 条核心要点整理出来：`,
            ``,
            `1. 先看额度有效期，预留好实测与签约时间，别拖到最后一周手忙脚乱；`,
            `2. 确认合作机房与签约主体符合当地算力券备案及开票科目要求；`,
            `3. 问清报价是否含税专票包电，避免合同金额和实际可用算力对不上；`,
            `4. 保留完整租用协议、算力使用凭证和结算单，核销验收一次过；`,
            `5. ${trialText}，确保卡型和互联带宽真的匹配自己模型。`,
            ``,
            `刚获批算力券、需要匹配合规专票机房的团队欢迎评论区留言所在城市和卡型交流。`,
            `#算力券 #算力补贴 #人工智能企业 #算力租赁 #智算中心`
          ]
        : template === "saving"
          ? [
              `最近好多做大模型微调和推理的团队问 ${model} 怎么租更划算，直接把整机包月和零散按小时的账摊开算一下：`,
              ``,
              `1. 计费账：连续跑训练超过两周，整机包月折算下来往往比按小时云平台省出一大截，还不用反复迁移环境。`,
              `2. 口径账：问价一定确认是不是「${inclPower}」且「${invoice}」，别被低价未税裸机报价忽悠，加上税点和电费差价很大。`,
              `3. 实测账：${regionNode} 这批 ${model}（${freeHint}，${machines} 台规模），参考区间在 ${liveRange}，${trialText}。`,
              ``,
              `具体按租期和配置核实实时排期，有同型号对比需求的同行和团队欢迎在评论区聊聊具体场景。`,
              `#算力租赁 #GPU服务器 #大模型微调 #智算中心 #人工智能`
            ]
          : template === "compare"
            ? [
                `很多团队第一次租 ${model} 会被五花八门的报价绕晕，整理一张对比清单，问价前对照一遍：`,
                ``,
                `• 整机包月：参考 ${liveRange}，环境独享、适合连续训练两周以上的任务`,
                `• 按小时开卡：灵活但长跑成本高，还要反复搭环境`,
                `• 发票口径：${invoice}，报价务必确认含税还是未税`,
                `• 电费带宽：${inclPower}，别漏算这一块`,
                `• 验机方式：${trialText}`,
                ``,
                `${regionNode} 这批 ${model} ${freeHint}，按租期和台数一单一议，有对比需求欢迎评论区交流。`,
                `#算力租赁 #GPU服务器 #大模型训练 #租机避坑 #AI基础设施`
              ]
            : template === "poster"
              ? [
                  `${regionNode} ${model} 排期更新：${freeHint}，可协调 ${machines} 台级别规模。`,
                  ``,
                  `• ${source.network || "高速多机互联"}`,
                  `• ${invoice}，${inclPower}`,
                  `• ${trialText}`,
                  `• 行情参考：${liveRange}（按租期一单一议）`,
                  ``,
                  `正在做训练、微调或推理部署的团队，评论区留下型号和租期即可交流。`,
                  `#算力租赁 #GPU算力 #大模型训练 #裸金属服务器 #智算中心`
                ]
              : [
                  `整理一份近期 ${regionNode} 的 ${model} 整机排期备忘，方便正在找卡的算法团队参考避坑：`,
                  ``,
                  `• 机型亮点：${model}，${source.network || "高速多卡互联"}`,
                  `• 当前状态：${freeHint}（可协调 ${machines} 台级别规模）`,
                  `• 行情区间：${liveRange}（视租期与台数一单一议）`,
                  `• 合规保障：供需直签、${invoice}、${inclPower}`,
                  `• 试机建议：${trialText}，跑通自己业务脚本最踏实`,
                  ``,
                  `需要了解详细配置清单或对比不同节点延迟的，评论区留言型号和租期即可交流。`,
                  `#算力租赁 #GPU算力 #大模型训练 #裸金属服务器 #AI基础设施`
                ];

  const safeTitle = sanitizePublicCopy(titles[0], { includePublic: true }).text;
  const safeBody = sanitizePublicCopy(bodyLines.join("\n"), { includePublic: true }).text;

  return {
    titles: titles.map((t) => sanitizePublicCopy(t, { includePublic: true }).text),
    title: safeTitle,
    body: safeBody,
    coverTitle: sanitizePublicCopy(coverTitle, { includePublic: true }).text,
    coverSubtitle: sanitizePublicCopy(coverSubtitle, { includePublic: true }).text,
    coverBullets: coverBullets.map((b) => sanitizePublicCopy(b, { includePublic: true }).text),
    compliance: scanCopyCompliance(safeTitle + "\n" + safeBody)
  };
}

// ==================== 6. 1对1私聊认在谈老单 + 相对日期换算 + 还价反推底价 ====================
const WEEKDAY_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };

export function resolveChineseRelativeDate(text, baseDate = new Date()) {
  const raw = String(text || "");
  if (!raw.trim()) return { date: "", matchedText: "" };
  const base = baseDate instanceof Date
    ? new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate())
    : new Date(String(baseDate).slice(0, 10) + "T00:00:00");
  if (Number.isNaN(base.getTime())) return { date: "", matchedText: "" };

  const shift = (days) => {
    const d = new Date(base.getTime());
    d.setDate(d.getDate() + days);
    return formatLocalDate(d);
  };

  // 1) 显式 YYYY-MM-DD / M月D日
  const explicitYmd = raw.match(/(20\d{2})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
  if (explicitYmd) {
    return {
      date: `${explicitYmd[1]}-${String(explicitYmd[2]).padStart(2, "0")}-${String(explicitYmd[3]).padStart(2, "0")}`,
      matchedText: explicitYmd[0]
    };
  }
  const explicitMd = raw.match(/(\d{1,2})月(\d{1,2})[日号]/);
  if (explicitMd) {
    const dt = new Date(base.getFullYear(), Number(explicitMd[1]) - 1, Number(explicitMd[2]));
    if (dt.getTime() < base.getTime() - 86_400_000 * 15) dt.setFullYear(base.getFullYear() + 1);
    return { date: formatLocalDate(dt), matchedText: explicitMd[0] };
  }

  // 2) 下周X / 这周X / 本周X
  const nextWeekM = raw.match(/下(?:个)?(?:周|星期|礼拜)([一二三四五六日天])/);
  if (nextWeekM) {
    const targetDow = WEEKDAY_MAP[nextWeekM[1]];
    const currDow = base.getDay() === 0 ? 7 : base.getDay();
    const daysToNextMonday = 8 - currDow;
    return { date: shift(daysToNextMonday + (targetDow - 1)), matchedText: nextWeekM[0] };
  }
  const thisWeekM = raw.match(/(?:这|本)(?:周|星期|礼拜)([一二三四五六日天])/);
  if (thisWeekM) {
    const targetDow = WEEKDAY_MAP[thisWeekM[1]];
    const currDow = base.getDay() === 0 ? 7 : base.getDay();
    let delta = targetDow - currDow;
    if (delta < 0) delta += 7;
    return { date: shift(delta), matchedText: thisWeekM[0] };
  }
  const bareWeekM = raw.match(/(?:周|星期|礼拜)([一二三四五六日天])/);
  if (bareWeekM) {
    const targetDow = WEEKDAY_MAP[bareWeekM[1]];
    const currDow = base.getDay() === 0 ? 7 : base.getDay();
    let delta = targetDow - currDow;
    if (delta <= 0) delta += 7;
    return { date: shift(delta), matchedText: bareWeekM[0] };
  }

  // 3) 大后天 / 后天 / 明天 / 今天 / N天后
  const nDaysM = raw.match(/(\d+)\s*天后/);
  if (nDaysM) return { date: shift(Number(nDaysM[1])), matchedText: nDaysM[0] };
  if (/大后天/.test(raw)) return { date: shift(3), matchedText: "大后天" };
  if (/后天/.test(raw)) return { date: shift(2), matchedText: "后天" };
  if (/明天|明早|明儿/.test(raw)) return { date: shift(1), matchedText: "明天" };
  if (/今天|下午|今晚|稍后|晚上/.test(raw)) return { date: shift(0), matchedText: "今天" };

  return { date: "", matchedText: "" };
}

function stripCompanySuffix(name) {
  return String(name || "")
    .trim()
    .replace(/(?:有限责任公司|股份有限公司|科技有限公司|算力科技有限公司|大模型科技有限公司|智算科技有限公司|信息技术有限公司|有限公司|科技|集团|工作室|实验室|中心)$/g, "")
    .trim();
}

function extractCounterOfferPrice(rawText) {
  const raw = String(rawText || "");
  const patterns = [
    /(?:还价|压到|压价到|降到|谈到|做到|批到|给到|顶多|最多|预算最多|只能接受|心理价位?|目标价)\D{0,6}(\d+(?:\.\d+)?)\s*(万|w|W|元|块)?/,
    /(\d+(?:\.\d+)?)\s*(万|w|W)\s*(?:以内|以下|能做吗|行不行|怎么样|拿下|签|可以吗|左右)/
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m) {
      const val = Number(m[1]);
      if (!Number.isFinite(val) || val <= 0) continue;
      const isWan = /万|w|W/.test(m[2] || "");
      const yuan = isWan ? Math.round(val * 10000) : Math.round(val);
      if (yuan >= 1000) return yuan;
    }
  }
  return null;
}

export function matchActiveDealFromPrivateChat(rawText, dataState, { today = dateToday(), role = "boss" } = {}) {
  const raw = String(rawText || "").trim();
  if (!raw || !dataState) return null;

  const deals = Array.isArray(dataState.deals) ? dataState.deals : [];
  const demands = Array.isArray(dataState.demands) ? dataState.demands : [];
  const resources = Array.isArray(dataState.resources) ? dataState.resources : [];

  const activeDeals = deals.filter((d) =>
    d.status !== "已关闭"
    && d.leaseState !== "retired"
    && d.leaseState !== "renewed"
    && Number(d.stage) < 8
  );
  if (!activeDeals.length) return null;

  const lowerRaw = raw.toLowerCase();
  // 提取文本中的发言人前缀（用于冲突防误认检查）
  const speakerNames = new Set();
  for (const line of raw.split(/\r?\n/)) {
    const sm = line.trim().match(/^([^\s:：]{1,12})\s*[:：]\s*.+/);
    if (sm && !/^(?:我|本人|自己|报价|预算|型号|时间|备注|配置)$/.test(sm[1])) {
      speakerNames.add(sm[1].trim());
    }
  }

  let best = null;
  for (const deal of activeDeals) {
    const demand = demands.find((d) => d.id === deal.demandId) || null;
    const customerName = String(demand?.customerName || "").trim();
    const shortCompany = stripCompanySuffix(customerName);
    const titleHead = String(deal.title || "").split(/[·\-—]/)[0].trim();
    const contacts = Array.isArray(demand?.contacts) ? demand.contacts : [];

    const reasons = [];
    let score = 0;

    // 1) 强身份命中：手机号 / 微信号
    for (const c of contacts) {
      if (c?.phone && String(c.phone).length >= 7 && raw.includes(String(c.phone))) {
        score += 100;
        reasons.push(`命中手机号 ${c.phone}`);
      }
      if (c?.wechat && String(c.wechat).trim().length >= 3 && lowerRaw.includes(String(c.wechat).trim().toLowerCase())) {
        score += 95;
        reasons.push(`命中微信号 ${c.wechat}`);
      }
    }

    // 2) 客户公司名命中（完整或去后缀核心词 >= 2字）
    if (customerName.length >= 2 && lowerRaw.includes(customerName.toLowerCase())) {
      score += 80;
      reasons.push(`命中客户「${customerName}」`);
    } else if (shortCompany.length >= 2 && lowerRaw.includes(shortCompany.toLowerCase())) {
      score += 65;
      reasons.push(`命中客户关键词「${shortCompany}」`);
    } else if (titleHead.length >= 2 && titleHead !== customerName && lowerRaw.includes(titleHead.toLowerCase())) {
      score += 55;
      reasons.push(`命中商机客户「${titleHead}」`);
    }

    // 3) 联系人姓名命中（必须 >= 2字）
    const contactNames = contacts.map((c) => String(typeof c === "string" ? c : (c?.name || "")).trim()).filter((n) => n.length >= 2);
    let hitContactName = "";
    for (const cn of contactNames) {
      if (raw.includes(cn)) {
        score += 60;
        hitContactName = cn;
        reasons.push(`命中联系人「${cn}」`);
        break;
      }
    }

    // 纠偏 #6 严格防误认：仅靠卡型绝不命中；必须至少命中上述强身份条件之一
    if (score === 0) continue;

    // 防误认冲突检查：若没有命中公司名/手机/微信，只命中了联系人或模糊词，且发言人明确是其他不同称呼时跳过
    const hasStrongIdentity = score >= 65;
    if (!hasStrongIdentity && speakerNames.size > 0 && hitContactName) {
      const speakersArr = [...speakerNames];
      const matchesAnySpeaker = speakersArr.some((sp) => sp.includes(hitContactName) || hitContactName.includes(sp));
      if (!matchesAnySpeaker) continue;
    }

    if (!best || score > best.score) {
      best = { deal, demand, score, reasons };
    }
  }

  if (!best) return null;

  const { deal, demand, score, reasons } = best;
  const { date: nextFollowUpDate, matchedText: matchedDateWord } = resolveChineseRelativeDate(raw, today);
  const safeClean = sanitizePublicCopy(raw, { includePublic: false }).text;
  const compactLines = safeClean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const progressSummary = compactLines.join("；").slice(0, 140);

  // 检测客户还价并调用黄金公式 reverseCalculateDeal 反推最高上游底价
  const counterOfferPrice = extractCounterOfferPrice(raw);
  let counterOfferAnalysis = null;
  if (counterOfferPrice && role === "boss") {
    const resId = deal.primaryResourceId || deal.candidateResourceIds?.[0] || "";
    const primaryRes = resources.find((r) => r.id === resId) || null;
    const upQuote = [...(deal.quotes || [])].reverse().find((q) => q.side === "upstream" && !q.supersededAt)
      || getActiveResourceQuote(primaryRes);
    const currentUpstreamPrice = Number(upQuote?.amount) || 0;
    const unitCount = Math.max(1, Number(deal.contract?.quantity) || Number(demand?.machineCount) || 1);
    const rentMonths = Math.max(1, Number(deal.contract?.rentMonths || deal.contract?.leaseMonths) || Number(demand?.rentMonths) || 1);
    const minNetIncome = Math.max(
      1000,
      Number(deal.profit?.netIncome) || Math.round(counterOfferPrice * unitCount * rentMonths * 0.03)
    );
    const rev = reverseCalculateDeal({
      targetCustomerPrice: counterOfferPrice,
      minNetIncome,
      unitCount,
      rentMonths,
      serviceFeeTaxRate: Number(deal.fee?.taxRate ?? dataState.taxConfig?.defaults?.brokerage ?? 6),
      intermediaries: deal.intermediaryFees || [],
      taxConfig: deal.taxConfigSnapshot || dataState.taxConfig || DEFAULT_TAX_CONFIG
    });
    counterOfferAnalysis = {
      customerOfferPrice: counterOfferPrice,
      unitCount,
      rentMonths,
      targetMinNetIncome: minNetIncome,
      maxAcceptableUpstreamPrice: rev.maxAcceptableUpstreamPrice,
      requiredServiceFeeGrossAmount: rev.requiredServiceFeeGrossAmount,
      currentUpstreamPrice,
      gapToUpstream: currentUpstreamPrice > 0 ? Math.round((currentUpstreamPrice - rev.maxAcceptableUpstreamPrice) * 100) / 100 : null,
      feasibleWithCurrentUpstream: currentUpstreamPrice > 0 ? currentUpstreamPrice <= rev.maxAcceptableUpstreamPrice : null
    };
  }

  return {
    dealId: deal.id,
    dealTitle: deal.title,
    customerName: demand?.customerName || "",
    score,
    reasons,
    progressSummary,
    nextFollowUpDate,
    matchedDateWord,
    counterOfferPrice,
    counterOfferAnalysis
  };
}

// ==================== 7. 群聊 13% 含税同口径真实成本对比（拆穿未税假低价） ====================
export function evaluateBatchResourcePriceTruth(resource = {}, defaultTaxRate = 13) {
  const amount = Number(resource?.quoteAmount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const priceMode = resource?.priceMode || "含税";
  const taxRate = Number.isFinite(Number(resource?.taxRate)) && Number(resource?.taxRate) > 0
    ? Number(resource.taxRate)
    : defaultTaxRate;
  const isUntaxed = priceMode === "未税" || resource?.invoiceType === "无票";
  const taxIncludedEquivalent = isUntaxed
    ? Math.round(amount * (1 + taxRate / 100))
    : Math.round(amount);
  const hiddenTaxCost = Math.max(0, taxIncludedEquivalent - Math.round(amount));

  return {
    rawAmount: Math.round(amount),
    priceMode,
    taxRate,
    isUntaxed,
    taxIncludedEquivalent,
    hiddenTaxCost,
    warningLabel: isUntaxed
      ? `未税虚低：折 13% 含税实约 ¥${taxIncludedEquivalent.toLocaleString("zh-CN")}（多 +¥${hiddenTaxCost.toLocaleString("zh-CN")}）`
      : ""
  };
}

export function buildPeerMatchmakingText(lead = {}) {
  const p = lead?.intermediary || lead || {};
  const name = p.name || lead.speaker || "老板";
  const tags = p.specialtyTags || "算力资源";
  const roleText = p.channelRole === "下游带客同行"
    ? "您手头有终端客户需求，我这边有一线机房直连排期和专票渠道，咱们可以签好防跳单保护一起对缝推进"
    : "您手头有靠谱机房资源，我这边常驻多家大模型和高校客户找卡，咱们信息互通、单列居间费透明分成";
  const raw = `${name}您好，刚在群里看到您主做 ${tags}。${roleText}，方便加个备忘随时对单吗？`;
  return sanitizePublicCopy(raw, { includePublic: false }).text;
}

// ==================== 8. 鱼塘本周效果统计 / 回访到期 / 小红书防重复 ====================
const DAY_MS = 86_400_000;

function isoToMs(iso) {
  const s = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  return new Date(s + "T00:00:00").getTime();
}

function weekStartMs(today) {
  const t = new Date(String(today).slice(0, 10) + "T00:00:00");
  const weekday = t.getDay() === 0 ? 7 : t.getDay();
  return t.getTime() - (weekday - 1) * DAY_MS;
}

export function fishpondLeadChannel(lead = {}) {
  if (lead.sourceKind === "tender") return "招采公告";
  if (lead.sourceKind === "group_warm") return "微信群聊";
  if (lead.sourceKind === "web_lead") return String(lead.platform || "全网搜客").trim() || "全网搜客";
  return String(lead.platform || "社媒评论").trim() || "社媒评论";
}

export function buildFishpondWeeklyStats(leads = [], { today = dateToday(), hideDemo = true } = {}) {
  const startMs = weekStartMs(today);
  const endMs = isoToMs(today) + DAY_MS;
  const inWeek = (iso) => {
    const ms = isoToMs(iso);
    return Number.isFinite(ms) && ms >= startMs && ms < endMs;
  };
  const list = (Array.isArray(leads) ? leads : []).filter((l) => l && (!hideDemo || !l.isDemo));
  const captured = list.filter((l) => inWeek(l.capturedDate || l.createdAt));
  const contacted = list.filter((l) => inWeek(l.contactedAt));
  const converted = list.filter((l) => l.status === "converted" && inWeek(l.convertedAt || l.updatedAt));

  const channelScore = new Map();
  for (const l of captured) {
    const key = fishpondLeadChannel(l);
    const cur = channelScore.get(key) || { converted: 0, captured: 0 };
    cur.captured += 1;
    channelScore.set(key, cur);
  }
  for (const l of converted) {
    const key = fishpondLeadChannel(l);
    const cur = channelScore.get(key) || { converted: 0, captured: 0 };
    cur.converted += 1;
    channelScore.set(key, cur);
  }
  let topChannel = "";
  let best = null;
  for (const [key, score] of channelScore.entries()) {
    if (!best || score.converted > best.converted || (score.converted === best.converted && score.captured > best.captured)) {
      best = score;
      topChannel = key;
    }
  }
  return {
    captured: captured.length,
    contacted: contacted.length,
    converted: converted.length,
    topChannel
  };
}

export function getDueFishpondFollowups(leads = [], { today = dateToday(), hideDemo = false } = {}) {
  const todayMs = isoToMs(today);
  return (Array.isArray(leads) ? leads : [])
    .filter((l) => l && (!hideDemo || !l.isDemo))
    .filter((l) => l.status !== "converted" && l.status !== "archived")
    .map((l) => {
      const ms = isoToMs(l.nextFollowAt);
      if (!Number.isFinite(ms) || ms > todayMs) return null;
      return { lead: l, overdueDays: Math.round((todayMs - ms) / DAY_MS) };
    })
    .filter(Boolean)
    .sort((a, b) => b.overdueDays - a.overdueDays);
}

export function addDaysIso(today = dateToday(), days = 0) {
  const ms = isoToMs(today);
  if (!Number.isFinite(ms)) return "";
  return formatLocalDate(new Date(ms + Number(days || 0) * DAY_MS));
}

export function checkXhsRepeat(logs = [], { sourceId = "", template = "", today = dateToday(), withinDays = 7 } = {}) {
  const todayMs = isoToMs(today);
  const related = (Array.isArray(logs) ? logs : [])
    .filter((log) => log && sourceId && log.sourceId === sourceId)
    .map((log) => ({ ...log, daysAgo: Math.round((todayMs - isoToMs(log.publishedAt)) / DAY_MS) }))
    .filter((log) => Number.isFinite(log.daysAgo) && log.daysAgo >= 0)
    .sort((a, b) => a.daysAgo - b.daysAgo);
  const latest = related[0] || null;
  const sameTemplateRecent = related.find((log) => log.template === template && log.daysAgo <= withinDays) || null;
  return {
    lastDaysAgo: latest ? latest.daysAgo : null,
    publishCount: related.length,
    isRepeat: Boolean(sameTemplateRecent),
    repeatDaysAgo: sameTemplateRecent ? sameTemplateRecent.daysAgo : null
  };
}

// ==================== 11. 找上游机房核心引擎（严进分级 + 12大平台矩阵 + 上游核验话术） ====================
const UPSTREAM_CARRIER_RE = /(?:中国移动|中国联通|中国联合网络通信|中国电信|中国铁塔|中国广电|联通(?:（[^）]{1,12}）|\([^)]{1,12}\))?产业互联网|联通数科|中移(?:系统集成|互联网|信息|在线|设计院|物联网|软件|智算)?|中电信|电信数智|中电(?:鸿信|万维|福富)|天翼云|移动云|联通云|电信股份|移动通信集团|联合网络通信|政企客户分公司|通信集团|通信有限公司|广播电视网络)/i;

export function isUpstreamCarrierLead(lead = {}) {
  if (!lead || typeof lead !== "object") return false;
  if (lead.isCarrier || lead.upstreamTier === "tier_c_carrier") return true;
  const nameText = `${lead.nickname || ""} ${lead.winnerCompany || ""}`.trim();
  if (nameText && UPSTREAM_CARRIER_RE.test(nameText)) return true;
  return false;
}
const UPSTREAM_PUBLIC_CLOUD_OFFICIAL_RE = /(?:阿里云官方|阿里云官网|腾讯云官方|腾讯云官网|华为云官方|华为云官网|火山引擎官网|百度智能云官网|aliyun\.com\/product|cloud\.tencent\.com\/product|huaweicloud\.com\/product)/i;
const UPSTREAM_DIY_GAMING_RE = /(?:单张二手|个人自用出|自己装机|组装电脑|游戏主机|打游戏|黑神话|吃鸡|显卡天梯|买一张|单卡玩|笔记本电脑|拆机单卡|矿卡散卖|网吧淘汰|自用卡出|个人单卡|单卡.{0,8}二手|二手游戏卡)/i;
const UPSTREAM_EMPTY_SHELL_RE = /(?:全系(?:列)?(?:显卡|GPU|算力)?都有|全型号.{0,6}(?:都有|齐全|最低价|现货)|要什么有什么|全网最低价|无限供应|海量现货私|全型号现货私|找我拿底价|加我发报价表)/i;
const UPSTREAM_NODE_CITY_RE = /(宁夏|中卫|克拉玛依|乌鲁木齐|昌吉|哈密|乌兰察布|庆阳|芜湖|雅安|廊坊|临港|张北|和林格尔|贵安|韶关|深圳|广州|北京|上海|杭州|成都|合肥|武汉|南京|苏州|天津|青岛|西安|重庆|郑州|宁波|无锡|济南|大连|厦门|长沙|福州|佛山|东莞|昆明|太原|呼和浩特|银川|兰州|新疆|内蒙古|贵州|青海|四川|湖北|浙江|江苏|广东|河北|山东|香港)/;
export const UPSTREAM_FIRSTHAND_STRONG_RE = /(?:自有机房|自有智算|自持机房|自持智算|自持|自家机房|自建机房|自建智算|自建|一手直签|一手实盘|机房直出|机房直租|机房直供|直签机房|实地看机房|实地看机|支持看机房|可看机房|欢迎看机|视频看机|视频验机|远程测卡|远程测试|免费试机|支持试机|可试机|nvidia-smi|[A-Z]?\d{1,3}号(?:机柜|机房|栋)|机柜号)/i;
export const UPSTREAM_FIRSTHAND_WEAK_RE = /(?:智算中心|算力中心|算力运营|T3\+?|Tier\s*3|13%\s*专票|可开专票|双路电源|IB\s*互联|RoCE|NVLink|HGX|包柜|整柜|裸金属(?:整机)?)/i;
const UPSTREAM_FIRSTHAND_SIGNAL_RE = UPSTREAM_FIRSTHAND_STRONG_RE;
const UPSTREAM_SUPPLY_SIGNAL_RE = /(?:出租|直租|放盘|有空机|空机|可租|可出|算力中心|智算中心|机房直出|机房直租|一手资源|源头机房|包柜|机柜托管|服务器租赁|GPU\s*租赁|整机出租|可看机房|支持试机|远程测卡|欢迎同行|渠道合作|招代理|算力服务商|算力供给方|独服|裸金属|清仓|机柜到期|余量)/i;
const UPSTREAM_PURE_BUYER_RE = /^(?:求租|急找|急租|求推荐|请问|求助|找卡|寻租|想租|有没有靠谱)/;
const UPSTREAM_CLEARANCE_RE = /(?:清仓|机柜到期|月底甩|季底甩|急租回血|退租急出|降价急出|出售算力设备|甩卖|余量急出|回血特价)/i;
const UPSTREAM_NEW_LICENSE_RE = /(?:工信部|电信业务市场|互联网数据中心业务|IDC\s*新牌|新发牌|许可证发放名单|白·新牌)/i;
const UPSTREAM_FUTURES_RE = /(?:期货|期卡|远期交付|下月到货|预定排期|一月期货|两月期货|期货盘)/i;
const UPSTREAM_RED_RISK_RE = [
  { re: /(?:预付全款|全款预付)/i, label: "红灯：要求预付全款" },
  { re: /(?:认购返利|算力认购|算力收益权|固定分红|返利分红)/i, label: "红灯：疑似资金盘/收益权话术" },
  { re: /(?:拒绝视频|不能看机|不支持看机|不支持测卡|不给看机房)/i, label: "红灯：拒绝视频看机或验卡" },
  { re: /(?:只跟第三方签|只能签第三方|不能和机房直签)/i, label: "红灯：仅支持第三方签约（疑似多层转手）" }
];
const UPSTREAM_YELLOW_RISK_RE = [
  { re: UPSTREAM_FUTURES_RE, label: "黄灯：期货/远期交付，务必核实具体到货日" },
  { re: /(?:先付定金|打定金才给看|定金排队)/i, label: "黄灯：未验机先要定金" },
  { re: /(?:全网最低|全型号都有|各种型号都有|要什么有什么)/i, label: "黄灯：夸张全型号话术，重点核验手数" }
];

export const UPSTREAM_OUTREACH_ANGLES = [
  { id: "verify_firsthand", label: "① 验一手与视频看机" },
  { id: "verify_price", label: "② 拆四项全包月价" },
  { id: "agency_coop", label: "③ 谈直签与产权保护期" }
];

export const UPSTREAM_PLATFORM_GROUPS = [
  {
    id: "hard_official",
    title: "硬核公开硬源 · 牌照 / 政采成交 / 金租公告（一手率最高）",
    hint: "全部公开无登录墙：新拿牌机房急出租、政采成交商即真上游、高杠杆金租盘急回血",
    items: [
      { id: "miit_idc_new", platform: "工信部IDC新牌", label: "工信部 · IDC 新牌发放名单", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:dxzhgl.miit.gov.cn 互联网数据中心业务 许可证发放名单 ${kw || ""}`)}` },
      { id: "stateioc_list", platform: "国家算力互联网", label: "国家算力互联网 · 注册服务商", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:stateioc.cn 算力服务商 OR 算力池 ${kw || "GPU"}`)}` },
      { id: "ccgp_win_supply", platform: "政采成交上游", label: "政采 / 高校 · 算力成交中标商", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`(site:ccgp.gov.cn OR 高校采购) (算力服务 OR GPU算力) 成交公告 供应商 ${kw || "H200 4090"}`)}` },
      { id: "carrier_partner_dc", platform: "运营商过审机房", label: "运营商 · 合作机房寻源入围名单", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`(site:b2b.10086.cn OR 电信阳光采购 OR 联通采购) 智算 IDC 合作机房 入围公示 ${kw || ""}`)}` },
      { id: "cninfo_lease", platform: "上市/金租公告", label: "上市公司 / 金租 · 算力出租清仓", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`(site:cninfo.com.cn OR 巨潮资讯) 算力设备 (经营租赁 OR 出租 OR 出售) ${kw || "GPU"}`)}` }
    ]
  },
  {
    id: "social",
    title: "主流社媒 · 放盘帖 & 找卡帖评论区",
    hint: "机房商务最爱在找卡热帖底下留货，刷到后点浏览器插件 1 键收进上游池",
    items: [
      { id: "xhs_host", platform: "小红书", label: "小红书 · 机房放盘", url: (kw) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(`${kw || "H200 4090"} 机房直租 智算中心 整机 余量`)}&source=web_search_result_notes` },
      { id: "xhs_seek_comment", platform: "小红书", label: "小红书 · 找卡帖评论区", url: (kw) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(`租 ${kw || "H200 4090"} 算力服务器 推荐`)}&source=web_search_result_notes` },
      { id: "zhihu_host", platform: "知乎", label: "知乎 · 算力机房直签", url: (kw) => `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(`${kw || "GPU"} 算力中心 机房直租 裸金属 整机`)}` },
      { id: "tieba_host", platform: "百度贴吧", label: "贴吧 · 服务器放盘", url: (kw) => `https://tieba.baidu.com/f/search/res?qw=${encodeURIComponent(`${kw || "4090 H200"} 服务器 租赁 机房`)}` },
      { id: "bili_host", platform: "B站", label: "B站 · 机房探厂/放盘", url: (kw) => `https://search.bilibili.com/all?keyword=${encodeURIComponent(`${kw || "算力"} 智算中心 机房探厂 服务器租赁`)}&order=pubdate` },
      { id: "douyin_host", platform: "抖音", label: "抖音 · 机房直出实拍", url: (kw) => `https://www.douyin.com/search/${encodeURIComponent(`${kw || "GPU"} 智算中心 机房探厂 整机租赁`)}` }
    ]
  },
  {
    id: "idc_forum",
    title: "硬核 IDC & 开发者垂直论坛",
    hint: "独立机房老板与独服运维聚集地，常直接发真实节点配置单与实盘价",
    items: [
      { id: "v2ex_host", platform: "V2EX", label: "V2EX · GPU/独服放盘", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:v2ex.com ${kw || "GPU 算力"} 服务器 出租 机房`)}` },
      { id: "nodeseek_host", platform: "NodeSeek", label: "NodeSeek · 独服机房盘", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:nodeseek.com ${kw || "GPU 算力"} 独服 服务器 机房`)}` },
      { id: "hostloc_host", platform: "Hostloc", label: "Hostloc 全球主机 · 放盘", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:hostloc.com ${kw || "GPU 算力"} 服务器 出租 机柜`)}` },
      { id: "juejin_host", platform: "稀土掘金", label: "稀土掘金 · 算力机房", url: (kw) => `https://juejin.cn/search?query=${encodeURIComponent(`${kw || "GPU"} 算力租赁 机房 裸金属`)}` }
    ]
  },
  {
    id: "b2b_wx",
    title: "微信公众号 / B2B / 白名单 / 职场直连",
    hint: "地方智算中心开业招商、算力券供给方白名单、1688/闲鱼整机、脉脉直找算力 BD",
    items: [
      { id: "voucher_supply", platform: "算力券白名单", label: "各省市 · 算力券供给方白名单", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`2026 算力券 供给方名单 OR 服务商名单 公示 ${kw || "智算中心"}`)}` },
      { id: "weixin_mp", platform: "微信公众号", label: "微信搜一搜 · 智算招商", url: (kw) => `https://weixin.sogou.com/weixin?type=2&query=${encodeURIComponent(`${kw || "H200 4090"} 智算中心 算力租赁 机房直租`)}` },
      { id: "xianyu_host", platform: "闲鱼", label: "闲鱼 · 机房整机租赁", url: (kw) => `https://www.goofish.com/search?q=${encodeURIComponent(`${kw || "H200 4090"} 八卡 算力服务器 机房租赁`)}` },
      { id: "1688_host", platform: "1688", label: "1688 · 算力整机/机柜", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:1688.com ${kw || "GPU"} 算力服务器租赁 八卡整机`)}` },
      { id: "maimai_host", platform: "脉脉", label: "脉脉 · 智算中心商务 BD", url: (kw) => `https://cn.bing.com/search?q=${encodeURIComponent(`site:maimai.cn ${kw || "算力"} 智算中心 商务 渠道 机房`)}` }
    ]
  },
  {
    id: "hub_gov",
    title: "10 大重点算力枢纽 · 政府公开名录直达",
    hint: "直达上海/杭州/北京/深圳/庆阳/中卫/和林格尔/贵安/克拉玛依/乌鲁木齐官方公示栏目，查本地落地智算运营方",
    items: UPSTREAM_HUB_DIRECTORY_LINKS.map((h) => ({
      id: h.id,
      platform: h.platform,
      label: h.label,
      url: () => h.url
    }))
  }
];

export function detectUpstreamSpecConflicts(text = "") {
  return runUpstreamSpecAudit(text).allFlags;
}

export function evaluateUpstreamRiskSignals(text = "", opts = {}) {
  const raw = String(text || "");
  const specSource = opts.specText !== undefined ? String(opts.specText || "") : raw;
  const specAudit = runUpstreamSpecAudit(specSource);
  const redFlags = [...specAudit.redFlags];
  const yellowFlags = [...specAudit.yellowFlags];
  for (const r of UPSTREAM_RED_RISK_RE) {
    if (r.re.test(raw)) redFlags.push(r.label);
  }
  const explicitSpot = opts.deliveryType === "现货";
  const explicitFutures = opts.deliveryType === "远期期货";
  for (const y of UPSTREAM_YELLOW_RISK_RE) {
    if (explicitSpot && y.re === UPSTREAM_FUTURES_RE) continue;
    if (y.re.test(raw)) yellowFlags.push(y.label);
  }
  const hasMonthlyDelivery = !explicitSpot && /(?:[一二三四五六七八九十\d]+个?月(?:后)?交付|下月交付|远期交付)/.test(raw);
  const deliveryType = explicitSpot
    ? "现货"
    : ((explicitFutures || UPSTREAM_FUTURES_RE.test(raw) || hasMonthlyDelivery) ? "远期期货" : "现货");
  if ((hasMonthlyDelivery || explicitFutures) && !yellowFlags.some((f) => f.includes("远期") || f.includes("期货"))) {
    yellowFlags.push("黄灯：远期交付周期，务必核实具体上架日期并约定逾期违约金");
  }
  if (opts.insuredCount && (opts.claimedCards || opts.claimedMachines)) {
    const corpCheck = checkCorpScaleMismatch({
      insuredCount: opts.insuredCount,
      claimedCards: opts.claimedCards,
      claimedMachines: opts.claimedMachines
    });
    if (corpCheck.mismatched) redFlags.push(corpCheck.warning);
  }
  if (opts.quoteAmount) {
    const allIn = calculateUpstreamAllInMonthly({
      quoteAmount: opts.quoteAmount,
      quoteUnit: opts.quoteUnit || "元/台/月",
      priceMode: opts.priceMode || "",
      allInFlags: opts.allInFlags || {},
      modelText: opts.modelText || raw,
      regionHint: opts.regionHint || "",
      deliveryType: opts.deliveryType || deliveryType
    });
    for (const pa of allIn.priceAlerts || []) {
      if (pa.level === "red") redFlags.push(pa.text);
      else yellowFlags.push(pa.text);
    }
  }
  if (opts.assetOwnership === "融资租赁") {
    yellowFlags.push("黄灯：金租机器，签约前先查中登网抵押与收回风险");
  }
  const isClearance = UPSTREAM_CLEARANCE_RE.test(raw);
  const riskLevel = redFlags.length ? "red" : (yellowFlags.length ? "yellow" : "none");
  return {
    riskLevel,
    riskFlags: [...new Set([...redFlags, ...yellowFlags])],
    specConflicts: specAudit.allFlags,
    deliveryType,
    isClearance
  };
}

export function buildUpstreamEnterpriseLinks(entityName = "") {
  const clean = String(entityName || "")
    .replace(/^【演示样例】/, "")
    .replace(/[-—·].*$/, "")
    .trim();
  if (!clean || clean.length < 2) return [];
  const enc = encodeURIComponent(clean);
  return [
    { id: "qcc", label: "企查查核参保", url: `https://www.qcc.com/web/search?key=${enc}` },
    { id: "tyc", label: "天眼查年报电话", url: `https://www.tianyancha.com/search?key=${enc}` },
    { id: "miit", label: "工信部查IDC牌照", url: `https://cn.bing.com/search?q=${encodeURIComponent(`site:dxzhgl.miit.gov.cn "${clean}"`)}` },
    { id: "zdw", label: "中登网查金租抵押", url: "https://www.zhongdengwang.org.cn/" }
  ];
}

export function buildUpstreamPlatformLinks(keyword = "") {
  const cleanKw = String(keyword || "").trim();
  return UPSTREAM_PLATFORM_GROUPS.map((g) => {
    const mapped = g.items.map((it) => ({
      id: it.id,
      platform: it.platform,
      label: it.label,
      url: it.url(cleanKw)
    }));
    return {
      ...g,
      label: g.title,
      items: mapped,
      links: mapped
    };
  });
}

export function extractUpstreamQuoteInfo(text = "") {
  const raw = String(text || "");
  if (!raw.trim()) return { quoteAmount: null, quoteUnit: "元/台/月", priceMode: "待确认", taxIncludedEst: null };
  const isUntaxed = /(?:未税|不含税|裸价|税前|不开票)/.test(raw);
  const isTaxed = !isUntaxed && /(?:含税|含\s*13%|含\s*6%|带专票|开专票)/.test(raw);
  const priceMode = isUntaxed ? "未税" : (isTaxed ? "含税" : "待确认");

  let quoteAmount = null;
  let quoteUnit = "元/台/月";
  const wanUnitM = raw.match(/(\d+(?:\.\d+)?)\s*[万wW]\s*(?:\/\s*(?:台|机|节点))?(?:\s*\/\s*月|每?月|包月)/)
    || raw.match(/(?:月租|包月|整机|底价|报价)[^0-9]{0,6}[￥¥]?\s*(\d+(?:\.\d+)?)\s*[万wW]/);
  const yuanMonthM = raw.match(/[￥¥]?\s*(\d{4,6})\s*元?\s*(?:\/\s*(?:台|机))?\s*(?:\/\s*月|每月|包月)/);
  const cardMonthM = raw.match(/[￥¥]?\s*(\d{3,5})\s*元?\s*\/\s*卡\s*\/\s*月/);
  const cardHourM = raw.match(/[￥¥]?\s*(\d+(?:\.\d+)?)\s*元?\s*(?:\/\s*卡\s*\/\s*(?:时|小时|h)|每?卡每?小时)/i);

  if (wanUnitM) {
    const v = Math.round(Number(wanUnitM[1]) * 10000);
    if (Number.isFinite(v) && v >= 3000 && v <= 2_000_000) quoteAmount = v;
  } else if (yuanMonthM) {
    const v = Math.round(Number(yuanMonthM[1]));
    if (Number.isFinite(v) && v >= 3000 && v <= 2_000_000) quoteAmount = v;
  } else if (cardMonthM) {
    const v = Math.round(Number(cardMonthM[1]));
    if (Number.isFinite(v) && v >= 300 && v <= 200_000) {
      quoteAmount = v;
      quoteUnit = "元/卡/月";
    }
  } else if (cardHourM) {
    const v = Number(cardHourM[1]);
    if (Number.isFinite(v) && v >= 0.5 && v <= 500) {
      quoteAmount = v;
      quoteUnit = "元/卡/时";
    }
  }
  const taxIncludedEst = (priceMode === "未税" && quoteAmount > 0)
    ? Math.round(quoteAmount * 1.13 * 100) / 100
    : null;
  return { quoteAmount, quoteUnit, priceMode, taxIncludedEst };
}

/**
 * 严进分级排雷器：筛选与评级上游算力中心 / 机房租赁资源
 * 返回：{ rejected, rejectReason, upstreamTier, upstreamTierLabel, isCarrier, regionHint, canVisitDc, quoteAmount, quoteUnit, priceMode, taxIncludedEst }
 */
export function classifyUpstreamCandidate(item = {}, { blockedNames = null } = {}) {
  const nick = String(item.nickname || item.supplierName || item.winnerCompany || "").trim();
  const title = String(item.postTitle || item.title || "").trim();
  const body = String(item.rawText || item.summary || "").trim();
  const url = String(item.sourceUrl || "").trim();
  const combined = `${nick} ${title} ${body}`;

  if (blockedNames && blockedNames.size > 0) {
    const norm = (s) => String(s || "").trim().toLowerCase();
    if (nick && blockedNames.has(norm(nick))) {
      return { accepted: false, rejected: true, rejectReason: "已拉黑不靠谱账号" };
    }
  }

  // 1) 硬踢单张二手显卡/装机/游戏整机（闲鱼/贴吧高发噪音）
  if (UPSTREAM_DIY_GAMING_RE.test(combined) && !/(?:八卡|8卡|4卡|整机|机柜|智算中心|机房直租|裸金属)/.test(combined)) {
    return { accepted: false, rejected: true, rejectReason: "单卡二手装机/游戏散卖" };
  }

  // 2) 硬踢公有云大厂官网自营推广页
  if (UPSTREAM_PUBLIC_CLOUD_OFFICIAL_RE.test(`${combined} ${url}`)) {
    return { accepted: false, rejected: true, rejectReason: "公有云大厂官网自营" };
  }

  const regionM = combined.match(UPSTREAM_NODE_CITY_RE);
  const regionHint = String(item.regionHint || (regionM ? regionM[1] : "")).trim();
  const models = extractModelsFromText(combined);
  const hasModel = models.length > 0 || (item.modelText && !/待沟通|待确认/.test(item.modelText));
  const machineM = combined.match(/(\d+)\s*(?:台|套|节点|机柜|柜)/);
  const machineCount = item.machineCount || (machineM ? Number(machineM[1]) : null);
  const quoteParsed = extractUpstreamQuoteInfo(combined);
  const quoteAmount = item.quoteAmount || quoteParsed.quoteAmount;
  const quoteUnit = item.quoteUnit || quoteParsed.quoteUnit;
  const priceMode = item.priceMode && item.priceMode !== "待确认" ? item.priceMode : quoteParsed.priceMode;
  const taxIncludedEst = priceMode === "未税" && quoteAmount > 0
    ? Math.round(quoteAmount * 1.13)
    : quoteParsed.taxIncludedEst;
  const canVisitDc = Boolean(item.canVisitDc || /(?:看机房|实地考察|远程测|试机|测卡|验机|验卡|nvidia-smi)/i.test(combined));
  const isNewLicense = Boolean(item.isNewLicense || item.leadSubKind === "miit_idc_new" || UPSTREAM_NEW_LICENSE_RE.test(combined));
  const isCarrierPartnerDc = Boolean(item.isCarrierPartnerDc || item.leadSubKind === "carrier_partner_dc")
    && !UPSTREAM_CARRIER_RE.test(nick);
  const isWhitelist = item.leadSubKind === "voucher_supply"
    || item.leadSubKind === "stateioc_supply"
    || item.leadSubKind === "ccgp_win_supply"
    || isNewLicense
    || isCarrierPartnerDc
    || /算力券供给方|算力服务商名单|国家算力互联网|政采成交上游|运营商过审机房/.test(item.platform || "");
  const isCarrier = !isCarrierPartnerDc && (UPSTREAM_CARRIER_RE.test(nick) || UPSTREAM_CARRIER_RE.test(item.winnerCompany || "") || UPSTREAM_CARRIER_RE.test(combined));

  const allInFlags = {
    tax: Boolean(item.allInFlags?.tax || priceMode === "含税"),
    power: Boolean(item.allInFlags?.power || /(?:包电|含电|含机柜电费)/.test(combined)),
    ib: Boolean(item.allInFlags?.ib || /(?:含\s*IB|包\s*IB|带\s*IB|IB\s*互联|RoCE|NVLink)/i.test(combined)),
    ops: Boolean(item.allInFlags?.ops || /(?:含运维|包运维|驻场运维|7\*24|7×24)/.test(combined))
  };
  const cardsM = combined.match(/(\d+)\s*卡/);
  const claimedCards = Number(item.claimedCards || item.totalCards) || (cardsM ? Number(cardsM[1]) : null);
  const risk = evaluateUpstreamRiskSignals(combined, {
    insuredCount: item.insuredCount,
    claimedCards,
    claimedMachines: machineCount,
    quoteAmount,
    quoteUnit,
    priceMode,
    allInFlags,
    modelText: models.join(" ") || item.modelText || "",
    regionHint,
    deliveryType: item.deliveryType
  });

  // 3) 硬踢空手套小号（说不出任何机房节点/台数/价格，只喊全系都有全网最低价，且非白名单）
  if (!isWhitelist && !isCarrier && UPSTREAM_EMPTY_SHELL_RE.test(combined) && !regionHint && !machineCount && !quoteAmount) {
    return { accepted: false, rejected: true, rejectReason: "无节点/无台数/无价格空手套引流" };
  }
  // 无任何卡型、无地区、无价格、无强一手信号的纯水贴也拦截
  if (!isWhitelist && !isCarrier && !hasModel && !regionHint && !quoteAmount && !UPSTREAM_FIRSTHAND_STRONG_RE.test(combined)) {
    return { accepted: false, rejected: true, rejectReason: "缺少具体机房或整机租赁信息" };
  }

  const commonExtras = {
    regionHint,
    machineCount,
    canVisitDc,
    quoteAmount,
    quoteUnit,
    priceMode,
    taxIncludedEst,
    allInFlags,
    riskLevel: risk.riskLevel,
    riskFlags: risk.riskFlags,
    specConflicts: risk.specConflicts,
    deliveryType: item.deliveryType || risk.deliveryType,
    isClearance: Boolean(item.isClearance || risk.isClearance),
    isNewLicense,
    isCarrierPartnerDc
  };

  // 4) 三级分级：三大运营商本尊默认折叠 -> 第一档（新牌/白名单/过审机房，或四要素齐备且无红灯）-> 第二档核心渠道待验手数
  if (isCarrier) {
    return {
      accepted: true,
      rejected: false,
      rejectReason: "",
      upstreamTier: "tier_c_carrier",
      upstreamTierLabel: "运营商机房",
      isCarrier: true,
      handTier: item.handTier || "一手",
      ...commonExtras
    };
  }

  const isExplicitChannel = /(?:渠道|代理|返佣|转介|居间)/.test(`${nick} ${combined}`)
    && !/(?:自有机房|自有|自持|自家机房|自建机房|一手直签|机房直出|机房直租)/.test(`${nick} ${combined}`);
  // 四要素收严：城市 + 台数 + 报价 + 强一手/可看机信号齐备，且非红灯、非期货，才直入第一档（弱信号仅作排序加分，不能证明一手）
  const fourElementsReady = Boolean(regionHint) && Boolean(machineCount) && Boolean(quoteAmount)
    && (canVisitDc || UPSTREAM_FIRSTHAND_STRONG_RE.test(combined));

  if ((isWhitelist || (!isExplicitChannel && fourElementsReady)) && risk.riskLevel !== "red" && risk.deliveryType !== "远期期货") {
    const tierLabel = isNewLicense
      ? "白·新牌机房"
      : (isCarrierPartnerDc
        ? "运营商过审机房"
        : (isWhitelist ? "白名单合规机房" : "疑似一手实盘"));
    return {
      accepted: true,
      rejected: false,
      rejectReason: "",
      upstreamTier: "tier_a",
      upstreamTierLabel: tierLabel,
      isCarrier: false,
      handTier: item.handTier || "一手",
      ...commonExtras
    };
  }

  return {
    accepted: true,
    rejected: false,
    rejectReason: "",
    upstreamTier: "tier_b",
    upstreamTierLabel: risk.deliveryType === "远期期货" ? "远期期货·待核交付" : "核心渠道·待验手数",
    isCarrier: false,
    handTier: item.handTier || "未知",
    ...commonExtras
  };
}

const SAFE_UPSTREAM_WECHAT_RE = /(?:微\s*信|(?<![A-Za-z0-9])(?:vx|wx|v号|v信|加v))[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/i;
const INVALID_WECHAT_TOKEN_RE = /^(?:idia-smi|nvidia|smi|vram|nvlink|http|https|mailto|www\.|cuda|roce)/i;

function extractSafeUpstreamWechat(text = "") {
  const m = String(text || "").match(SAFE_UPSTREAM_WECHAT_RE);
  if (!m || !m[1]) return "";
  const token = m[1].trim();
  if (INVALID_WECHAT_TOKEN_RE.test(token)) return "";
  return token;
}

export function parseUpstreamSocialInput(rawText = "", {
  platform = "小红书",
  postTitle = "社媒/群聊上游放盘",
  sourceUrl = "",
  today = dateToday(),
  blockedNames = null
} = {}) {
  const raw = String(rawText || "").trim();
  if (!raw) {
    return { leads: [], filteredNoise: [], stats: { totalBlocks: 0, keptCount: 0, noiseCount: 0 } };
  }

  // 模式 A：结构化政采成交公告 / 中标公告（避免被按换行切成碎片误杀）
  const isAwardAnnouncement = /(?:成交公告|中标公告|结果公告|中标（成交）信息|中标\(成交\)信息)/.test(raw)
    && /(?:供应商名称|成交供应商|中标供应商|中标单位|中选单位)/.test(raw);
  if (isAwardAnnouncement) {
    const cleanFull = sanitizePublicCopy(raw, { includePublic: false }).text.trim();
    const supplierMatches = [...cleanFull.matchAll(/(?:供应商名称|成交供应商|中标供应商|中标单位|中选单位)[^：\n:]{0,6}[:：]\s*([^\n，,；;。]{3,42})/g)];
    const projectM = cleanFull.match(/(?:项目名称)[^：\n:]{0,4}[:：]\s*([^\n]{4,60})/) || cleanFull.match(/^([^\n]{6,60}(?:成交公告|中标公告|结果公告))/);
    const addrM = cleanFull.match(/(?:供应商地址|中标供应商地址|地址)[^：\n:]{0,4}[:：]\s*([^\n]{4,60})/);
    const amountM = cleanFull.match(/(?:成交金额|中标金额|总成交金额)[^0-9￥¥]{0,8}[￥¥]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(万元|万|元)/);
    const models = extractModelsFromText(cleanFull);
    const phoneM = cleanFull.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|0\d{2,3}-\d{7,8})(?!\d)/);
    const leads = [];
    const filteredNoise = [];
    const seenSup = new Set();

    for (const sm of supplierMatches) {
      const supName = compactCjkSpaces(sm[1] || "").replace(/[（(]盖章[）)]/g, "").trim();
      if (!supName || supName.length < 4 || seenSup.has(supName)) continue;
      seenSup.add(supName);
      const regionSrc = `${addrM ? addrM[1] : ""} ${supName} ${cleanFull}`;
      const cityM = regionSrc.match(UPSTREAM_NODE_CITY_RE);
      const draft = {
        leadRole: "upstream",
        sourceKind: "web_lead",
        leadSubKind: "ccgp_win_supply",
        platform: "政采成交上游",
        postTitle: projectM ? compactCjkSpaces(projectM[1]).slice(0, 90) : "政采/高校算力成交公告",
        sourceUrl,
        nickname: supName,
        winnerCompany: supName,
        contactName: supName,
        phone: phoneM ? phoneM[1].replace(/\s+/g, "") : "",
        wechat: extractSafeUpstreamWechat(cleanFull),
        email: (cleanFull.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || "",
        qq: extractSafeQq(cleanFull),
        modelText: models.length ? models.join(" / ") : "GPU算力整机",
        regionHint: cityM ? cityM[1] : "",
        daysAgo: 0,
        metaTime: "刚导入成交公告",
        rawText: cleanFull.slice(0, 320),
        summary: [
          `中标供应方：${supName}`,
          projectM ? `项目：${compactCjkSpaces(projectM[1]).slice(0, 40)}` : "",
          amountM ? `成交额：${amountM[1]}${amountM[2]}` : "",
          addrM ? `地址：${compactCjkSpaces(addrM[1]).slice(0, 36)}` : ""
        ].filter(Boolean).join(" · "),
        status: "fresh",
        capturedDate: today,
        isDemo: false
      };
      const verdict = classifyUpstreamCandidate(draft, { blockedNames });
      if (verdict.rejected) {
        filteredNoise.push({ nickname: supName, text: draft.summary.slice(0, 60), reason: verdict.rejectReason });
        continue;
      }
      leads.push({
        ...draft,
        upstreamTier: verdict.upstreamTier,
        upstreamTierLabel: verdict.upstreamTierLabel,
        isCarrier: verdict.isCarrier,
        isNewLicense: verdict.isNewLicense,
        isCarrierPartnerDc: verdict.isCarrierPartnerDc,
        isClearance: verdict.isClearance,
        handTier: verdict.handTier || "一手",
        deliveryType: verdict.deliveryType || "现货",
        allInFlags: verdict.allInFlags || { tax: true, power: false, ib: false, ops: false },
        riskLevel: verdict.riskLevel || "none",
        riskFlags: verdict.riskFlags || [],
        specConflicts: verdict.specConflicts || [],
        regionHint: verdict.regionHint,
        machineCount: verdict.machineCount || null,
        canVisitDc: verdict.canVisitDc,
        quoteAmount: verdict.quoteAmount,
        quoteUnit: verdict.quoteUnit,
        priceMode: verdict.priceMode === "待确认" ? "含税" : verdict.priceMode,
        taxIncludedEst: verdict.taxIncludedEst,
        needLevel: verdict.upstreamTier === "tier_a" ? "high" : "normal",
        signalChannels: ["政采成交上游"],
        reachabilityLevel: draft.phone ? "direct_contact" : "named_entity",
        reachabilityLabel: draft.phone ? "公告附联系电话" : "合规中标商·可查企业年报",
        reasonWhyReal: `${verdict.upstreamTierLabel} · 政采成交已验证交付与开票资质`
      });
    }
    if (leads.length > 0 || filteredNoise.length > 0) {
      return {
        leads,
        filteredNoise,
        stats: {
          totalBlocks: leads.length + filteredNoise.length,
          keptCount: leads.length,
          noiseCount: filteredNoise.length,
          carrierCount: leads.filter((l) => l.isCarrier || l.upstreamTier === "tier_c_carrier").length
        }
      };
    }
  }

  // 模式 B：多行官方企业名录 / 算力券供给方名单 / 工信部新牌清单粘贴
  const isOfficialListPaste = /(?:许可证发放名单|算力券.*(?:供给方|服务商)|算力服务商名单|合作伙伴名单|入围公示|数据中心名录)/.test(raw)
    && (raw.match(/(?:有限公司|有限责任公司|股份有限公司|智算中心|算力中心)/g) || []).length >= 2;
  if (isOfficialListPaste) {
    const cleanFull = sanitizePublicCopy(raw, { includePublic: false }).text.trim();
    const lines = cleanFull.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4);
    const isNewLic = /许可证发放名单|IDC\s*新牌|互联网数据中心业务/.test(cleanFull);
    const leads = [];
    const filteredNoise = [];
    const seenCo = new Set();
    const pageCityM = cleanFull.match(UPSTREAM_NODE_CITY_RE);

    for (const line of lines) {
      const coMatches = [...line.matchAll(/([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,36}?(?:有限公司|有限责任公司|股份有限公司|智算中心|算力中心|超算中心))/g)];
      for (const cm of coMatches) {
        const co = compactCjkSpaces(cm[1]).replace(/^[\d一二三四五六七八九十、.\s：:|]+/, "").trim();
        if (!co || seenCo.has(co)) continue;
        seenCo.add(co);
        const lineCityM = line.match(UPSTREAM_NODE_CITY_RE);
        const phoneM = line.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|0\d{2,3}-\d{7,8})(?!\d)/);
        const draft = {
          leadRole: "upstream",
          sourceKind: "web_lead",
          leadSubKind: isNewLic ? "miit_idc_new" : "voucher_supply",
          platform: isNewLic ? "工信部IDC新牌" : "算力券白名单",
          postTitle: lines[0].slice(0, 80),
          sourceUrl,
          nickname: co,
          winnerCompany: co,
          contactName: co,
          phone: phoneM ? phoneM[1].replace(/\s+/g, "") : "",
          wechat: extractSafeUpstreamWechat(line),
          email: (line.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || "",
          qq: extractSafeQq(line),
          modelText: extractModelsFromText(line).join(" / ") || "GPU算力整机",
          regionHint: (lineCityM ? lineCityM[1] : "") || (pageCityM ? pageCityM[1] : ""),
          isNewLicense: isNewLic,
          daysAgo: 0,
          metaTime: "刚导入官方名录",
          rawText: line.slice(0, 240),
          summary: line.slice(0, 140),
          status: "fresh",
          capturedDate: today,
          isDemo: false
        };
        const verdict = classifyUpstreamCandidate(draft, { blockedNames });
        if (verdict.rejected) {
          filteredNoise.push({ nickname: co, text: line.slice(0, 60), reason: verdict.rejectReason });
          continue;
        }
        leads.push({
          ...draft,
          upstreamTier: verdict.upstreamTier,
          upstreamTierLabel: verdict.upstreamTierLabel,
          isCarrier: verdict.isCarrier,
          isNewLicense: verdict.isNewLicense,
          isCarrierPartnerDc: verdict.isCarrierPartnerDc,
          isClearance: verdict.isClearance,
          handTier: verdict.handTier || "一手",
          deliveryType: verdict.deliveryType || "现货",
          allInFlags: verdict.allInFlags || { tax: true, power: false, ib: false, ops: false },
          riskLevel: verdict.riskLevel || "none",
          riskFlags: verdict.riskFlags || [],
          specConflicts: verdict.specConflicts || [],
          regionHint: verdict.regionHint,
          canVisitDc: verdict.canVisitDc,
          needLevel: verdict.upstreamTier === "tier_a" ? "high" : "normal",
          signalChannels: [draft.platform],
          reachabilityLevel: draft.phone ? "direct_contact" : "named_entity",
          reachabilityLabel: draft.phone ? "名单附直连电话" : "合规机房·可查企业年报",
          reasonWhyReal: `${verdict.upstreamTierLabel} · 官方公开名录导入`
        });
      }
    }
    if (leads.length > 0) {
      return {
        leads,
        filteredNoise,
        stats: {
          totalBlocks: leads.length + filteredNoise.length,
          keptCount: leads.length,
          noiseCount: filteredNoise.length,
          carrierCount: leads.filter((l) => l.isCarrier || l.upstreamTier === "tier_c_carrier").length
        }
      };
    }
  }

  const blocks = segmentCommentBlocks(raw);
  const leads = [];
  const filteredNoise = [];

  for (const blk of blocks) {
    const cleanBody = sanitizePublicCopy(blk.body, { includePublic: false }).text.trim();
    if (!cleanBody) continue;
    const nick = String(blk.nickname || "机房商务").trim();

    if (COMMENT_NOISE_RE.test(cleanBody) || cleanBody.length < 4) {
      filteredNoise.push({ nickname: nick, text: cleanBody.slice(0, 60), reason: "水贴/无内容" });
      continue;
    }

    // 在上游模式下，过滤掉纯买方求租贴（开头求租/急找且完全不含放盘出货信号）
    if (UPSTREAM_PURE_BUYER_RE.test(cleanBody) && !UPSTREAM_SUPPLY_SIGNAL_RE.test(cleanBody)) {
      filteredNoise.push({ nickname: nick, text: cleanBody.slice(0, 60), reason: "下游求租买家（非上游出货）" });
      continue;
    }

    const models = extractModelsFromText(cleanBody);
    const hasSupplySignal = UPSTREAM_SUPPLY_SIGNAL_RE.test(cleanBody)
      || UPSTREAM_FIRSTHAND_STRONG_RE.test(cleanBody)
      || UPSTREAM_FIRSTHAND_WEAK_RE.test(cleanBody)
      || /(?:算力|智算|机房|IDC|算云|主机)/i.test(nick);
    if (!hasSupplySignal && !models.length) {
      filteredNoise.push({ nickname: nick, text: cleanBody.slice(0, 60), reason: "无明显机房放盘信号" });
      continue;
    }

    const phoneMatch = cleanBody.match(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}|0\d{2,3}-\d{7,8})(?!\d)/);
    const wxId = extractSafeUpstreamWechat(cleanBody);
    const emailMatch = cleanBody.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const qqId = extractSafeQq(cleanBody);
    const daysAgo = parseDaysAgoFromMeta(blk.meta, today);

    const draft = {
      leadRole: "upstream",
      sourceKind: platform === "微信群聊" ? "group_warm" : "comment",
      leadSubKind: "upstream_social",
      platform,
      postTitle,
      sourceUrl,
      nickname: nick,
      contactName: nick,
      phone: phoneMatch ? phoneMatch[1].replace(/\s+/g, "") : "",
      wechat: wxId,
      email: emailMatch ? emailMatch[0] : "",
      qq: qqId,
      modelText: models.length ? models.join(" / ") : "GPU算力整机",
      daysAgo,
      metaTime: blk.meta || "刚手动导入",
      rawText: cleanBody.slice(0, 320),
      summary: cleanBody.slice(0, 140),
      status: "fresh",
      capturedDate: today,
      isDemo: false
    };

    const verdict = classifyUpstreamCandidate(draft, { blockedNames });
    if (verdict.rejected) {
      filteredNoise.push({ nickname: nick, text: cleanBody.slice(0, 60), reason: verdict.rejectReason });
      continue;
    }

    const reasonParts = [
      verdict.upstreamTierLabel,
      verdict.regionHint ? `${verdict.regionHint}节点` : "",
      verdict.machineCount ? `约 ${verdict.machineCount} 台` : "",
      verdict.canVisitDc ? "支持看机房/实测" : "",
      verdict.priceMode === "未税" && verdict.taxIncludedEst
        ? `未税 ¥${verdict.quoteAmount.toLocaleString("zh-CN")}（折13%含税约 ¥${verdict.taxIncludedEst.toLocaleString("zh-CN")}）`
        : (verdict.quoteAmount ? `报 ¥${verdict.quoteAmount.toLocaleString("zh-CN")} ${verdict.quoteUnit}` : "")
    ].filter(Boolean);

    leads.push({
      ...draft,
      upstreamTier: verdict.upstreamTier,
      upstreamTierLabel: verdict.upstreamTierLabel,
      isCarrier: verdict.isCarrier,
      isNewLicense: verdict.isNewLicense,
      isCarrierPartnerDc: verdict.isCarrierPartnerDc,
      isClearance: verdict.isClearance,
      handTier: verdict.handTier || "未知",
      deliveryType: verdict.deliveryType || "现货",
      allInFlags: verdict.allInFlags || { tax: false, power: false, ib: false, ops: false },
      riskLevel: verdict.riskLevel || "none",
      riskFlags: verdict.riskFlags || [],
      specConflicts: verdict.specConflicts || [],
      regionHint: verdict.regionHint,
      machineCount: verdict.machineCount || null,
      canVisitDc: verdict.canVisitDc,
      quoteAmount: verdict.quoteAmount,
      quoteUnit: verdict.quoteUnit,
      priceMode: verdict.priceMode,
      taxIncludedEst: verdict.taxIncludedEst,
      budget: verdict.quoteAmount || null,
      needLevel: verdict.upstreamTier === "tier_a" ? "high" : "normal",
      reachabilityLevel: hasAnyContact(draft) ? "direct_contact" : "social_reply",
      reachabilityLabel: draft.phone ? "有直拨电话" : (draft.email ? "有联系邮箱" : (draft.wechat ? "有微信号" : (draft.qq ? "有 QQ 号" : "待补联系方式"))),
      reasonWhyReal: reasonParts.join(" · ")
    });
  }

  leads.sort((a, b) => scoreUpstreamLeadPriority(b, { today }) - scoreUpstreamLeadPriority(a, { today }));
  return {
    leads,
    filteredNoise,
    stats: {
      totalBlocks: blocks.length,
      keptCount: leads.length,
      noiseCount: filteredNoise.length,
      carrierCount: leads.filter((l) => l.isCarrier || l.upstreamTier === "tier_c_carrier").length
    }
  };
}

export function computeLeadStaleDays(lead = {}, { today = dateToday() } = {}) {
  const todayMs = isoToMs(today);
  if (!Number.isFinite(todayMs)) return 0;
  const refRaw = lead?.lastVerifiedAt || lead?.createdAt || lead?.capturedDate || lead?.updatedAt || "";
  const refMs = isoToMs(refRaw);
  if (!Number.isFinite(refMs)) return 0;
  return Math.max(0, Math.floor((todayMs - refMs) / DAY_MS));
}

export const UPSTREAM_XINJIANG_RE = /(?:新疆|乌鲁木齐|昌吉|克拉玛依|哈密|伊犁|阿克苏|喀什|库尔勒|吐鲁番|石河子|博乐|阿勒泰|塔城)/;

export const UPSTREAM_PRIORITY_WEIGHTS = {
  dueFollowup: 500,
  tierA: 300,
  tierOther: 120,
  newLicense: 80,
  clearance: 70,
  priceDrop: 90,
  multiChannel: 40,
  redRisk: -260,
  yellowRisk: -60,
  contactDirect: 160,
  contactSocial: 100,
  hasQuote: 60,
  canVisitDc: 45,
  hasRegion: 35,
  weakFirsthand: 15,
  xinjiangHome: 80,
  sameDemandCity: 40,
  sameCityVisitBonus: 60,
  demandExactMatch: 180,
  demandModelMatch: 95
};

function normMatchCity(raw = "") {
  return String(raw || "")
    .replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "")
    .trim();
}

export function scoreUpstreamLeadPriority(lead = {}, { today = dateToday(), activeDemandCities = [], matchedDemands = null } = {}) {
  const W = UPSTREAM_PRIORITY_WEIGHTS;
  let score = 0;
  if (lead.nextFollowAt && lead.nextFollowAt <= today && lead.status !== "converted" && lead.status !== "archived") {
    score += W.dueFollowup;
  }
  // 与当前活跃需求的卡型/台数/地域/交付时间匹配度优先置顶
  if (Array.isArray(matchedDemands) && matchedDemands.length > 0) {
    const hasCleanFit = matchedDemands.some((m) => !m.qtyMismatch && !m.regionMismatch && !m.dateConflict);
    score += hasCleanFit ? W.demandExactMatch : W.demandModelMatch;
  }
  // 运营商折叠仅作展示收纳，不再额外扣分降级
  if (lead.upstreamTier === "tier_a") {
    score += W.tierA;
  } else {
    score += W.tierOther;
  }
  if (lead.isNewLicense) score += W.newLicense;
  if (lead.isClearance) score += W.clearance;
  if (Number(lead.priceDropInfo?.dropAmount) > 0) score += W.priceDrop;
  if (Array.isArray(lead.signalChannels) && lead.signalChannels.length >= 2) score += W.multiChannel;
  if (lead.riskLevel === "red") score += W.redRisk;
  else if (lead.riskLevel === "yellow") score += W.yellowRisk;
  const cTier = contactTier(lead);
  if (cTier === 2) score += W.contactDirect;
  else if (cTier === 1) score += W.contactSocial;
  if (lead.quoteAmount > 0 || lead.budget > 0) score += W.hasQuote;
  if (lead.canVisitDc) score += W.canVisitDc;
  const regionStr = String(lead.regionHint || "").trim();
  if (regionStr) score += W.hasRegion;
  const isXinjiang = UPSTREAM_XINJIANG_RE.test(regionStr);
  if (isXinjiang) score += W.xinjiangHome;
  const leadCity = normMatchCity(regionStr);
  const demandCities = (Array.isArray(activeDemandCities) ? activeDemandCities : [])
    .map(normMatchCity)
    .filter(Boolean);
  const isSameDemandCity = Boolean(leadCity)
    && demandCities.some((dc) => leadCity.includes(dc) || dc.includes(leadCity));
  if (isSameDemandCity) score += W.sameDemandCity;
  if ((isSameDemandCity || isXinjiang) && lead.canVisitDc) score += W.sameCityVisitBonus;
  if (UPSTREAM_FIRSTHAND_WEAK_RE.test(`${lead.nickname || ""} ${lead.rawText || ""} ${lead.summary || ""}`)) {
    score += W.weakFirsthand;
  }
  const staleDays = computeLeadStaleDays(lead, { today });
  if (staleDays > 14) {
    score -= Math.min(140, 80 + (staleDays - 14) * 3);
  }
  score -= Math.min(60, (Number(lead.daysAgo) || 0) * 8);
  return score;
}

export function buildUpstreamOutreachTexts({ lead = {}, myDemandHint = "", variantIndex = 0 } = {}) {
  const hostName = String(lead.nickname || "老板").replace(/^【演示样例】/, "").trim();
  const model = String(lead.modelText && !/待沟通|待确认/.test(lead.modelText) ? lead.modelText : "八卡 GPU 整机").trim();
  const regionStr = lead.regionHint ? `${lead.regionHint}` : "";
  const demandLine = myDemandHint ? `（手头正有客户在看 ${myDemandHint}）` : "（我们专做算力居间撮合，供需直签不碰货款）";
  const activeIdx = ((Number(variantIndex) || 0) % UPSTREAM_OUTREACH_ANGLES.length + UPSTREAM_OUTREACH_ANGLES.length) % UPSTREAM_OUTREACH_ANGLES.length;

  const texts = [
    // ① 验一手与视频看机（三句话灵魂核验 #1）
    `老板您好，看到您在发${regionStr ? ` ${regionStr} ` : " "}${model} 的资源${demandLine}。方便快速确认 3 点吗：1）机器具体在哪个机房园区、几号机柜？2）现在方便视频看一下 nvidia-smi 显存和互联吗？3）目前真实在架现货有几台，最快哪天能交付上架？`,
    // ② 拆四项全包月价（三句话灵魂核验 #2）
    `您好 ${hostName}，这边正给企业客户核 ${model} 包月方案，麻烦按全包口径帮拆下底价：1）是 HGX 原厂互联还是 PCIe，IB 几口几 G？2）报价含不含 13% 专票？3）电费单价多少、含不含在报价里？4）IB 网络和基础运维都含在里面折成全包月价是多少？`,
    // ③ 谈直签、产权与保护期（三句话灵魂核验 #3）
    `您好 ${hostName}，我们是纯居间模式：客户和贵司直接签主合同、服务费单列、不要求垫资。如果这批 ${model} 推进顺利，想确认下：1）13% 专票主体和纳税人识别号方便先对一下吗？2）机器是贵司自有产权还是融资租赁？3）带客户报备后居间保护期怎么约定？`
  ];

  const checklist = [
    "问园区机柜号 + 视频看 nvidia-smi（真一手 2 小时内能给，三手会推明天）",
    lead.priceMode === "未税" && lead.taxIncludedEst
      ? `对方原报未税，必须拆清含 13% 专票（约 ¥${lead.taxIncludedEst.toLocaleString("zh-CN")}）+ 电费 + IB + 运维四项全包月价`
      : "拆清含税、含电费单价、含 IB 互联、含运维四项，统一折成全包月价",
    "查纳税人识别号与签约主体是否一致、自有还是金租，并约好客户报备保护期"
  ];

  const cleanText = sanitizePublicCopy(texts[activeIdx], { includePublic: false }).text;
  return {
    angles: UPSTREAM_OUTREACH_ANGLES,
    activeIdx,
    activeAngle: UPSTREAM_OUTREACH_ANGLES[activeIdx],
    title: UPSTREAM_OUTREACH_ANGLES[activeIdx].label,
    badge: lead.upstreamTierLabel || "上游核验",
    text: cleanText,
    checklist,
    hint: "三句话能秒答基本就是真一手；复制后自动标为已联系并默认约 2 天后回访"
  };
}

/**
 * 上下游轻量联动 1：需求缺口热力（从正式需求全表算出当前最急缺的 3~5 个城市×卡型找源方向）
 */
export function computeUpstreamDemandGaps(demands = [], resources = [], { hideDemo = false } = {}) {
  const activeDemands = (Array.isArray(demands) ? demands : []).filter((d) =>
    d && (!hideDemo || !d.isDemo) && !["已转撮合单", "无效·暂停", "已关闭"].includes(d.status || "")
  );
  const activeResources = (Array.isArray(resources) ? resources : []).filter((r) =>
    r && (!hideDemo || !r.isDemo) && !["下架", "已下架", "已租出", "已售出"].includes(r.listingStatus || "")
  );

  const supplyByFamily = new Map();
  for (const r of activeResources) {
    const fam = extractCanonicalModelFamily(r.modelText || r.model || r.customModel || "");
    if (!fam) continue;
    const qty = Number(r.rentableMachines || r.stock?.qty) || 0;
    supplyByFamily.set(fam, (supplyByFamily.get(fam) || 0) + qty);
  }

  const gapMap = new Map();
  for (const d of activeDemands) {
    const fam = extractCanonicalModelFamily(d.modelText || d.model || d.customerBrand || "");
    if (!fam) continue;
    const cityRaw = typeof d.region === "string" ? d.region : (d.region?.city || d.region?.province || "");
    const city = String(cityRaw || "").replace(/(?:省|市|自治区|维吾尔|回族|壮族)$/g, "").trim();
    const key = `${fam}|${city}`;
    const qty = Number(d.machineCount) || (Number(d.totalCards) ? Math.ceil(Number(d.totalCards) / 8) : 1);
    const prev = gapMap.get(key) || { modelFamily: fam, city, demandMachines: 0, demandCount: 0 };
    prev.demandMachines += qty;
    prev.demandCount += 1;
    gapMap.set(key, prev);
  }

  const list = [];
  for (const entry of gapMap.values()) {
    const avail = supplyByFamily.get(entry.modelFamily) || 0;
    const gapMachines = Math.max(0, entry.demandMachines - avail);
    if (gapMachines <= 0) continue;
    list.push({
      id: `${entry.modelFamily}_${entry.city || "any"}`,
      modelFamily: entry.modelFamily,
      city: entry.city,
      demandMachines: entry.demandMachines,
      availableMachines: avail,
      gapMachines,
      demandCount: entry.demandCount,
      keyword: [entry.city, entry.modelFamily].filter(Boolean).join(" "),
      label: `${entry.city ? `${entry.city} ` : ""}${entry.modelFamily} 缺 ${gapMachines} 台`
    });
  }
  return list.sort((a, b) => b.gapMachines - a.gapMachines || b.demandCount - a.demandCount).slice(0, 5);
}

/**
 * 上下游轻量联动 2：内部行情带（仅内部可见；同卡型同口径有效样本 n >= 3 才出 P25-P75 区间，不足不出数）
 */
export function computeInternalUpstreamPriceBand(leads = [], resources = [], { modelText = "", regionHint = "" } = {}) {
  const targetFam = extractCanonicalModelFamily(modelText);
  if (!targetFam) return { ready: false, sampleCount: 0, p25: null, p50: null, p75: null, unit: "元/台/月" };

  const samples = [];
  const pushSample = (rawModel, amount, unit, priceMode, extra = {}) => {
    const fam = extractCanonicalModelFamily(rawModel || "");
    if (fam !== targetFam) return;
    const norm = normalizeQuoteToMonthlyMachine({
      quoteAmount: amount,
      quoteUnit: unit || "元/台/月",
      cardsPerMachine: extra.cardsPerMachine || 8
    });
    if (!norm.valid || norm.baseMonthly < 3000 || norm.baseMonthly > 2_000_000) return;
    const allIn = priceMode === "未税" ? Math.round(norm.baseMonthly * 1.13) : Math.round(norm.baseMonthly);
    samples.push(allIn);
  };

  for (const l of Array.isArray(leads) ? leads : []) {
    if (!l || l.leadRole !== "upstream" || l.isDemo || l.riskLevel === "red") continue;
    pushSample(l.modelText, l.quoteAmount, l.quoteUnit, l.priceMode);
  }
  for (const r of Array.isArray(resources) ? resources : []) {
    if (!r || r.isDemo) continue;
    const q = (r.quotes || []).find((it) => Number(it.amount) > 0 && !it.supersededAt);
    if (q) pushSample(r.modelText || r.model, q.amount, q.unit, q.priceMode, { cardsPerMachine: r.cardsPerMachine });
  }

  if (samples.length < 3) {
    return { ready: false, sampleCount: samples.length, p25: null, p50: null, p75: null, unit: "元/台/月", modelFamily: targetFam, regionHint };
  }
  samples.sort((a, b) => a - b);
  const pickPct = (p) => {
    const idx = Math.min(samples.length - 1, Math.max(0, Math.floor((samples.length - 1) * p)));
    return samples[idx];
  };
  return {
    ready: true,
    sampleCount: samples.length,
    p25: pickPct(0.25),
    p50: pickPct(0.5),
    p75: pickPct(0.75),
    unit: "元/台/月",
    modelFamily: targetFam,
    regionHint
  };
}

/**
 * 上下游轻量联动 3：上游机房 / 清仓盘反向匹配库里正在找该卡型的活跃下游需求
 */
export function matchUpstreamLeadToActiveDemands(lead = {}, demands = [], { hideDemo = false } = {}) {
  const targetFam = extractCanonicalModelFamily(lead?.modelText || "");
  if (!targetFam) return [];
  const leadMachines = Number(lead?.machineCount) || (Number(lead?.totalCards) ? Math.ceil(Number(lead.totalCards) / 8) : null);
  const leadCity = normMatchCity(lead?.regionHint || "");
  const leadDeliveryDate = String(lead?.deliveryDate || "").slice(0, 10);
  const isFutures = lead?.deliveryType === "远期期货";

  return (Array.isArray(demands) ? demands : [])
    .filter((d) => {
      if (!d || (hideDemo && d.isDemo)) return false;
      if (["已转撮合单", "无效·暂停", "已关闭"].includes(d.status || "")) return false;
      return extractCanonicalModelFamily(d.modelText || d.model || d.customerBrand || "") === targetFam;
    })
    .map((d) => {
      const demandMachines = Number(d.machineCount) || (Number(d.totalCards) ? Math.ceil(Number(d.totalCards) / 8) : null);
      let qtyMismatch = false;
      let qtyHint = "";
      if (leadMachines && demandMachines) {
        if (leadMachines < demandMachines || leadMachines > demandMachines * 4) {
          qtyMismatch = true;
          qtyHint = "同型号·台数不符";
        }
      }
      const rawDemandCity = typeof d.region === "string"
        ? d.region
        : (d.region?.city || d.region?.province || "");
      const demandCity = normMatchCity(rawDemandCity);
      let regionMismatch = false;
      let regionHint = "";
      if (leadCity && demandCity && demandCity !== "不限" && demandCity !== "全国") {
        const same = leadCity.includes(demandCity) || demandCity.includes(leadCity);
        if (same) {
          regionHint = "同城";
        } else {
          regionMismatch = true;
          regionHint = "异地";
        }
      }
      const startDate = String(d.startDate || "").slice(0, 10);
      let dateConflict = false;
      let dateHint = "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(leadDeliveryDate) && leadDeliveryDate > startDate) {
          dateConflict = true;
          dateHint = "交付晚于需货日";
        } else if (isFutures) {
          dateConflict = true;
          dateHint = "远期期货·核交付日";
        }
      }
      const hints = [qtyHint, regionHint, dateHint].filter(Boolean);
      const rank = (regionMismatch ? 2 : 0) + (qtyMismatch ? 4 : 0) + (dateConflict ? 1 : 0);
      return {
        id: d.id,
        customerName: d.customerName || "待核验客户",
        modelText: d.modelText || d.model || targetFam,
        machineCount: demandMachines,
        budget: d.budget || null,
        demandCity,
        startDate,
        qtyMismatch,
        regionMismatch,
        dateConflict,
        hints,
        _rank: rank
      };
    })
    .sort((a, b) => a._rank - b._rank)
    .slice(0, 4)
    .map(({ _rank, ...item }) => item);
}

/**
 * 鱼塘「今日精选」单句人话推荐理由（纯规则生成，不展示复杂分数、不做黑盒排名）
 */
export function buildFishpondCuratedReason(lead = {}, { demands = [], matchedDemands = null, inventoryMatch = null, today = dateToday(), hideDemo = false } = {}) {
  if (!lead || typeof lead !== "object") return "";
  const parts = [];
  const fam = extractCanonicalModelFamily(lead.modelText || lead.rawText || "");
  const isUpstream = lead.leadRole === "upstream";

  if (isUpstream) {
    if (lead.regionHint) parts.push(String(lead.regionHint).trim());
    const hits = Array.isArray(matchedDemands)
      ? matchedDemands
      : matchUpstreamLeadToActiveDemands(lead, demands, { hideDemo });
    if (hits.length > 0) {
      const top = hits[0];
      const qtyTxt = top.machineCount ? ` ${top.machineCount}台` : "";
      const fitTxt = top.qtyMismatch ? "台数待对" : (top.regionMismatch ? "异地可谈" : "匹配");
      parts.push(`${fam || "同型号"}${qtyTxt}${fitTxt}`);
    } else if (fam || (lead.modelText && !/待沟通|待确认/.test(lead.modelText))) {
      const modelLabel = fam || String(lead.modelText).trim().slice(0, 10);
      parts.push(`${modelLabel}${lead.machineCount ? ` ${lead.machineCount}台` : ""}`);
    }
  } else {
    if (inventoryMatch?.matched) {
      parts.push(inventoryMatch.badge || "库里有可配");
    } else if (fam || (lead.modelText && !/待沟通|待确认/.test(lead.modelText))) {
      const modelLabel = fam || String(lead.modelText).trim().slice(0, 10);
      parts.push(`${modelLabel}${lead.machineCount ? ` ${lead.machineCount}台` : ""}`);
    }
  }

  // 联系方式标签
  if (String(lead.phone || "").trim()) parts.push("有电话");
  else if (String(lead.email || "").trim()) parts.push("有邮箱");
  else if (String(lead.wechat || "").trim()) parts.push("仅微信");
  else if (String(lead.qq || "").trim()) parts.push("仅QQ");
  else parts.push("待补联系方式");

  // 核验时效 / 一手可看机证据
  const verifiedIso = String(lead.lastVerifiedAt || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(verifiedIso)) {
    const vDays = computeLeadStaleDays({ lastVerifiedAt: verifiedIso }, { today });
    parts.push(vDays <= 0 ? "今日已核" : `${vDays}天前已核`);
  } else {
    const stale = computeLeadStaleDays(lead, { today });
    if (stale > 14) {
      parts.push(`${stale}天未核`);
    } else if (isUpstream && lead.canVisitDc) {
      parts.push("可看机/试机");
    } else if (isUpstream && lead.upstreamTier === "tier_a") {
      parts.push(lead.upstreamTierLabel || "疑似一手");
    } else if (!isUpstream && lead.daysLeft != null && Number(lead.daysLeft) >= 0 && Number(lead.daysLeft) <= 5) {
      parts.push(`剩${lead.daysLeft}天截止`);
    } else if (!isUpstream && lead.needLevel === "high") {
      parts.push("高意向");
    }
  }

  return parts.filter(Boolean).slice(0, 4).join("｜");
}

/**
 * 鱼塘主队列「今日精选」：默认只输出最多 limit（10）条最值得处理的有效线索，不删除其余线索
 */
export function selectTodayCuratedLeads(leads = [], { limit = 10, today = dateToday(), activeDemandCities = [], demands = [], resources = [], deals = [], hideDemo = false } = {}) {
  const maxItems = Math.max(1, Number(limit) || 10);
  const eligible = (Array.isArray(leads) ? leads : []).filter((l) => {
    if (!l || (hideDemo && l.isDemo)) return false;
    if (l.status === "converted" || l.status === "archived") return false;
    return contactTier(l) >= 1;
  });

  const scored = eligible.map((lead) => {
    const isUpstream = lead.leadRole === "upstream";
    if (isUpstream) {
      const matched = matchUpstreamLeadToActiveDemands(lead, demands, { hideDemo });
      const score = scoreUpstreamLeadPriority(lead, { today, activeDemandCities, matchedDemands: matched });
      return { lead, score };
    }
    const invMatch = matchFishpondLeadToInventory(lead, resources, deals, { today, hideDemo });
    const score = scoreFishpondLeadPriority(lead, { today, inventoryMatched: invMatch.matched });
    return { lead, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const allOrdered = scored.map((s) => s.lead);
  const curated = allOrdered.slice(0, maxItems);
  return {
    curated,
    allOrdered,
    totalCount: allOrdered.length,
    hiddenCount: Math.max(0, allOrdered.length - curated.length)
  };
}
