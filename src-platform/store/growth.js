import { reverseCalculateDeal, DEFAULT_TAX_CONFIG } from "../calculations.js";
import { formatLocalDate, dateToday } from "./templates.js";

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
    label: "高校 / 政企招采询价",
    badge: "直连官招",
    desc: "直抓全国高校实验室、医院与政企刚挂网的算力服务器采购及租赁公告，提取预算与采购电话"
  },
  {
    id: "bid_winner",
    label: "刚中标缺卡的集成商",
    badge: "转包大单",
    desc: "筛出近期中标智算中心或大模型项目的总包集成商，主动对接整机外采与补卡交付"
  },
  {
    id: "web_buyer",
    label: "全网企业求租与选型",
    badge: "实名买方",
    desc: "全网检索正在发询价函、比选公告或公开寻找裸金属算力集群的企业与科研团队，自动剔除卖卡广告"
  },
  {
    id: "ai_company",
    label: "新备案与融资AI团队",
    badge: "预算充足",
    desc: "追踪刚完成生成式大模型备案或新一轮融资的 AI 团队名单，抢先递上算力方案"
  }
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

export function buildFishpondLeadIdentity(item = {}, fallbackPostId = "") {
  const url = normIdentityUrl(item.sourceUrl);
  if (url) return `url:${url}`;
  const phone = normIdentityPhone(item.phone);
  if (phone) return `phone:${phone}`;
  const wx = String(item.wechat || "").trim().toLowerCase();
  if (wx.length >= 3) return `wx:${wx}`;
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

export function isSameFishpondBuyer(existing = {}, incoming = {}, fallbackPostId = "") {
  if (!existing || !incoming) return false;
  const urlA = normIdentityUrl(existing.sourceUrl);
  const urlB = normIdentityUrl(incoming.sourceUrl);
  if (urlA && urlB && urlA === urlB) return true;

  const phoneA = normIdentityPhone(existing.phone);
  const phoneB = normIdentityPhone(incoming.phone);
  if (phoneA && phoneB && phoneA === phoneB) return true;

  const wxA = String(existing.wechat || "").trim().toLowerCase();
  const wxB = String(incoming.wechat || "").trim().toLowerCase();
  if (wxA.length >= 3 && wxB.length >= 3 && wxA === wxB) return true;

  const mailA = String(existing.email || "").trim().toLowerCase();
  const mailB = String(incoming.email || "").trim().toLowerCase();
  if (mailA.includes("@") && mailB.includes("@") && mailA === mailB) return true;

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

  const lead = {
    sourceKind: "tender",
    postId: post?.id || "",
    postTitle: post?.title || projectName,
    platform: post?.platform || "招采公示",
    nickname: orgName || projectName,
    contactName: contactNameMatch ? contactNameMatch[1].trim() : "",
    phone: phoneMatch ? phoneMatch[1].replace(/\s+/g, "") : "",
    email: emailMatch ? emailMatch[0] : "",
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

    leads.push({
      sourceKind: "comment",
      postId: post?.id || "",
      postTitle: post?.title || "手动粘贴评论区",
      platform: post?.platform || "小红书",
      nickname: blk.nickname || "评论区访客",
      contactName: blk.nickname || "",
      phone: phoneMatch ? phoneMatch[1].replace(/[\s-]+/g, "") : "",
      email: "",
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
  const lowVal = Math.ceil(lowRaw);
  const highVal = Math.ceil(highRaw);
  return `¥${lowVal.toLocaleString("zh-CN")} ~ ¥${highVal.toLocaleString("zh-CN")} ${unit}`;
}

export const OUTREACH_ANGLES = [
  { id: "interconnect", label: "显存互联切入" },
  { id: "tax_power", label: "含税包电切入" },
  { id: "remote_test", label: "远程实测切入" }
];

export function buildFishpondOutreachTexts({
  lead = {},
  resource = null,
  role = "boss",
  variantIndex = 0,
  marginRate = 0.08
} = {}) {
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

  const idx = ((Number(variantIndex) || 0) % commentVariants.length + commentVariants.length) % commentVariants.length;
  const chosenComment = commentVariants[idx];

  // 严格清洗评论话术确保不含数字与敏感词
  const sanitizedComment = sanitizePublicCopy(chosenComment.text, { includePublic: true }).text.replace(/\d+/g, "");

  // 主页/私聊活口报价（可含区间活口价、含税专票、试机支持；绝不泄露供应商名和底价）
  const leadName = lead?.contactName || lead?.nickname || "老板";
  const isTender = lead?.sourceKind === "tender";
  const dmLines = isTender
    ? [
        `${leadName}您好，看到贵单位近期有 ${model} 算力租赁询价需求，我们专业做高校与政企一线机房直签对接（单列正规服务费、供需直签）。`,
        `目前${regionNode}有同规格整机资源可实时核实排期：${netFeature}，${inclPower}${canTrial ? "，支持先开远程测试窗口跑通模型" : ""}。`,
        `市场参考活口价在 ${liveRange}（视租期与台数可再谈），如需详细配置单与资质材料我随时发您。`
      ]
    : [
        `哈喽${leadName}，刚看到您在了解 ${model} 算力，手头刚好有${regionNode}一手合规机房资源，供需直签可开专票。`,
        `这套配置主打 ${netFeature}、${inclPower}${canTrial ? "，而且支持先远程实测跑脚本再确认排期" : ""}。`,
        `近期市场区间大概在 ${liveRange}（按台数和租期还有谈的空间），您这边大概需要几台、租几个月？我帮您按实际场景核个精准方案。`
      ];

  const dmQuote = sanitizePublicCopy(dmLines.join("\n"), { includePublic: false }).text;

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
    angle: chosenComment.angle,
    variantIndex: idx,
    commentText: sanitizedComment,
    dmQuote,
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

  const titles = template === "saving"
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

  const coverTitle = template === "saving"
    ? `${model}\n算力省钱算账表`
    : template === "compare"
      ? `${model}\n租机报价对比清单`
      : template === "poster"
        ? `${model}\n${freeHint}`
        : `${model} 租机备忘录`;
  const coverSubtitle = `${regionNode} · ${freeHint} · ${invoice}`;

  const coverBullets = template === "saving"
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

  const bodyLines = template === "saving"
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
