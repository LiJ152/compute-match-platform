import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import dns from "node:dns";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_AUTOPATROL_SCENES,
  buildOutboundDiscoveryQueries,
  splitVoucherTableCompanies,
  extractGithubOrgCandidates,
  validateBusinessEmail,
  buildCargoToBuyerStrategy,
  waterfallEnrichCompanyContact,
  mergeCrossChannelLeads,
  classifyServerUpstreamCandidate,
  splitVoucherSupplyTableCompanies,
  isUpstreamPatrolItemStale,
  buildExistingLibraryKeySet,
  isLeadInExistingLibrary,
  runUpstreamDiscoverySweep
} from "./outbound-research.mjs";
import {
  MAILBOX_PROVIDER_PRESETS,
  sanitizeEmailText,
  isWithinWorkdayWindow,
  buildMimePlainMessage,
  sendSmtpEmail,
  fetchImapRecentReplies,
  testMailboxConnection,
  classifyReplyLocally,
  buildBossToneOutreachEmail,
  decodeMimeHeader,
  decodeEmailBody
} from "./mail-engine.mjs";
import {
  UNIFIED_OUTREACH_SCRIPTS,
  createEmptyPublicProjectsStore,
  normalizePublicProjectsStore,
  buildPublicProjectIndexes,
  hydrateProjectView,
  queryPublicProjects,
  upsertPublicProject,
  appendVerificationLog,
  adjustProjectQueueManually,
  confirmProjectMerge,
  undoProjectMerge,
  validateConvertToFormal,
  importSeedProjects
} from "./public-projects.mjs";
import {
  NATIONAL_PATROL_REGIONS,
  runNationalPublicProjectsPatrol,
  linkSocialLeadToPublicProject
} from "./public-projects-patrol.mjs";

export {
  DEFAULT_AUTOPATROL_SCENES,
  buildOutboundDiscoveryQueries,
  splitVoucherTableCompanies,
  extractGithubOrgCandidates,
  validateBusinessEmail,
  buildCargoToBuyerStrategy,
  waterfallEnrichCompanyContact,
  mergeCrossChannelLeads,
  classifyServerUpstreamCandidate,
  splitVoucherSupplyTableCompanies,
  isUpstreamPatrolItemStale,
  buildExistingLibraryKeySet,
  isLeadInExistingLibrary,
  runUpstreamDiscoverySweep,
  MAILBOX_PROVIDER_PRESETS,
  isWithinWorkdayWindow,
  buildMimePlainMessage,
  sendSmtpEmail,
  fetchImapRecentReplies,
  testMailboxConnection,
  classifyReplyLocally,
  buildBossToneOutreachEmail,
  decodeMimeHeader,
  decodeEmailBody
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const UPLOAD_MIME_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf"
};
const UPLOAD_EXT_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf"
};
const COMPRESSIBLE_EXTS = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg"]);
const SECURITY_BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};

function verifyUploadMagicBytes(buf, mimeType) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return false;
  if (mimeType === "image/png") {
    return buf.length >= 8
      && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
      && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  }
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    return buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  }
  if (mimeType === "image/webp") {
    return buf.length >= 12
      && buf.subarray(0, 4).toString("ascii") === "RIFF"
      && buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mimeType === "application/pdf") {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

function normalizeAiAmount(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val !== "string") return null;
  const s = val.trim().replace(/,/g, "");
  if (!s) return null;
  const wanMatch = s.match(/^(\d+(?:\.\d+)?)\s*[万wW]$/);
  if (wanMatch) return Math.round(Number(wanMatch[1]) * 10000);
  const numMatch = s.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  const n = Number(numMatch[1]);
  return Number.isFinite(n) ? (/万/.test(s) ? Math.round(n * 10000) : n) : null;
}

function normalizeAiQuoteUnit(unit) {
  const raw = String(unit || "").replace(/\s+/g, "");
  if (!raw) return "元 / 台 / 月";
  if (/卡/.test(raw) && /(时|小时|h|H)/.test(raw)) return "元 / 卡 / 小时";
  if (/卡/.test(raw) && /月/.test(raw)) return "元 / 卡 / 月";
  if (/柜/.test(raw)) return "元 / 柜 / 月";
  return "元 / 台 / 月";
}

function normalizeAiPriceMode(mode) {
  const s = String(mode || "").trim();
  if (!s) return "";
  if (/(未税|不含税|裸价|净价|税前)/.test(s)) return "未税";
  if (/含税/.test(s)) return "含税";
  return s;
}

function normalizeAiInvoice(inv) {
  const s = String(inv || "").trim();
  if (!s) return "";
  if (/(专票|增值税专用)/.test(s)) return "专票";
  if (/(普票|普通发票)/.test(s)) return "普票";
  if (/(无票|不开票)/.test(s)) return "无票";
  return s;
}

function normalizeAiWechat(wx) {
  return String(wx || "").trim().replace(/^(?:vx|wx|wechat|微信号|微信)\s*[:：]?\s*/i, "").trim();
}

function normalizeAiPhone(phone) {
  return String(phone || "").trim().replace(/[\s-]+/g, "");
}

const VALID_DELIVERY_MODES = new Set(["待确认", "现货即时开机", "3天内交付", "1周内交付", "期货排期"]);
function normalizeAiDeliveryMode(mode) {
  const s = String(mode || "").trim();
  if (!s) return "";
  if (VALID_DELIVERY_MODES.has(s)) return s;
  if (/(现货|即时开机|立即可用)/.test(s)) return "现货即时开机";
  if (/3\s*天内/.test(s)) return "3天内交付";
  if (/(1\s*周|7\s*天)/.test(s)) return "1周内交付";
  if (/(期货|排期|排产)/.test(s)) return "期货排期";
  return "待确认";
}

const FORBIDDEN_AI_TERMS_RE = /(锁货|锁库存|锁量|锁定|保证现货|100%现货|保底现货)/g;
function sanitizeForbiddenText(text) {
  return String(text || "").replace(FORBIDDEN_AI_TERMS_RE, "").replace(/\s{2,}/g, " ").trim();
}

// 今日策略作战卡：只保留候选清单里真实存在的编号，去重、截断、清洗违禁词
export function normalizeAiBriefCards(data, allowedRefs = []) {
  const allowed = new Set((Array.isArray(allowedRefs) ? allowedRefs : []).map((r) => String(r)));
  const seen = new Set();
  const cards = [];
  const list = Array.isArray(data?.cards) ? data.cards : [];
  for (const c of list) {
    if (!c || typeof c !== "object") continue;
    const ref = String(c.ref || "").trim();
    if (!ref || !allowed.has(ref) || seen.has(ref)) continue;
    seen.add(ref);
    cards.push({
      ref,
      tag: sanitizeForbiddenText(c.tag).slice(0, 12),
      reason: sanitizeForbiddenText(c.reason).slice(0, 80),
      wechat: sanitizeForbiddenText(c.wechat).slice(0, 200)
    });
    if (cards.length >= 3) break;
  }
  return cards;
}

export function normalizeAiParseResult(data) {
  if (!data || typeof data !== "object") return { demand: null, resource: null };
  const out = { demand: null, resource: null };
  if (data.demand && typeof data.demand === "object") {
    const d = { ...data.demand };
    if (d.budget !== undefined && d.budget !== null) d.budget = normalizeAiAmount(d.budget);
    if (typeof d.budgetTaxIncluded === "string") {
      if (/(未税|不含税|裸价|税前)/.test(d.budgetTaxIncluded)) d.budgetTaxIncluded = false;
      else if (/含税/.test(d.budgetTaxIncluded)) d.budgetTaxIncluded = true;
    }
    if (d.invoiceRequirement) d.invoiceRequirement = normalizeAiInvoice(d.invoiceRequirement) || "不限";
    if (d.contactPhone) d.contactPhone = normalizeAiPhone(d.contactPhone);
    if (d.contactWechat) d.contactWechat = normalizeAiWechat(d.contactWechat);
    out.demand = d;
  }
  if (data.resource && typeof data.resource === "object") {
    const r = { ...data.resource };
    if (r.quoteAmount !== undefined && r.quoteAmount !== null) r.quoteAmount = normalizeAiAmount(r.quoteAmount);
    if (r.quoteUnit) r.quoteUnit = normalizeAiQuoteUnit(r.quoteUnit);
    if (r.priceMode) r.priceMode = normalizeAiPriceMode(r.priceMode);
    if (r.invoiceType) r.invoiceType = normalizeAiInvoice(r.invoiceType) || "待补";
    if (r.taxRate !== undefined && r.taxRate !== null && r.taxRate !== "") {
      const rate = Number(String(r.taxRate).replace(/%/g, "").trim());
      r.taxRate = Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
    }
    if (r.contactPhone) r.contactPhone = normalizeAiPhone(r.contactPhone);
    if (r.contactWechat) r.contactWechat = normalizeAiWechat(r.contactWechat);
    if (r.deliveryMode) r.deliveryMode = normalizeAiDeliveryMode(r.deliveryMode);
    out.resource = r;
  }
  return out;
}

const VALID_CHANNEL_ROLES = new Set(["上游找货同行", "下游带客同行", "双向合作同行"]);

export function normalizeAiBatchParseResult(data) {
  const rawList = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
  const items = [];
  for (const entry of rawList.slice(0, 60)) {
    if (!entry || typeof entry !== "object") continue;
    const speaker = sanitizeForbiddenText(entry.speaker || "");
    const rawKind = String(entry.kind || "").trim().toLowerCase();

    if ((rawKind === "demand" || (!rawKind && entry.demand)) && entry.demand && typeof entry.demand === "object") {
      const norm = normalizeAiParseResult({ demand: entry.demand }).demand;
      if (!norm) continue;
      norm.customerName = sanitizeForbiddenText(norm.customerName || speaker || "群内找卡客户");
      norm.modelText = sanitizeForbiddenText(norm.modelText || norm.model || "");
      norm.purpose = sanitizeForbiddenText(norm.purpose || "");
      if (norm.contactQq) norm.contactQq = String(norm.contactQq).replace(/\D+/g, "");
      items.push({ kind: "demand", speaker: speaker || norm.customerName, demand: norm });
      continue;
    }

    if ((rawKind === "resource" || (!rawKind && entry.resource)) && entry.resource && typeof entry.resource === "object") {
      const norm = normalizeAiParseResult({ resource: entry.resource }).resource;
      if (!norm) continue;
      norm.supplierName = sanitizeForbiddenText(norm.supplierName || speaker || "群内机房货源");
      norm.modelText = sanitizeForbiddenText(norm.modelText || norm.model || "");
      if (norm.rentTerm) norm.rentTerm = sanitizeForbiddenText(norm.rentTerm);
      if (norm.contactQq) norm.contactQq = String(norm.contactQq).replace(/\D+/g, "");
      items.push({ kind: "resource", speaker: speaker || norm.supplierName, resource: norm });
      continue;
    }

    if ((rawKind === "intermediary" || rawKind === "card" || (!rawKind && entry.intermediary)) && entry.intermediary && typeof entry.intermediary === "object") {
      const p = { ...entry.intermediary };
      const name = sanitizeForbiddenText(p.name || p.contactName || speaker || "群内同行");
      const rawRole = String(p.channelRole || "").trim();
      const channelRole = VALID_CHANNEL_ROLES.has(rawRole)
        ? rawRole
        : (/机房|上游|一手/.test(rawRole) && !/下游|客户/.test(rawRole)
          ? "上游找货同行"
          : (/下游|客户|带客/.test(rawRole) && !/机房|上游/.test(rawRole) ? "下游带客同行" : "双向合作同行"));
      const phone = p.contactPhone ? normalizeAiPhone(p.contactPhone) : (p.phone ? normalizeAiPhone(p.phone) : "");
      const wechat = p.contactWechat ? normalizeAiWechat(p.contactWechat) : (p.wechat ? normalizeAiWechat(p.wechat) : "");
      const qq = String(p.contactQq || p.qq || "").replace(/\D+/g, "");
      const contactParts = [
        sanitizeForbiddenText(p.contactName || speaker || ""),
        wechat ? `微信 ${wechat}` : "",
        phone || "",
        qq ? `QQ ${qq}` : ""
      ].filter(Boolean);
      items.push({
        kind: "intermediary",
        speaker: speaker || name,
        intermediary: {
          name,
          type: ["公司", "个体工商户", "个人"].includes(p.type) ? p.type : "个人",
          channelRole,
          contact: contactParts.join(" · "),
          contactName: sanitizeForbiddenText(p.contactName || speaker || ""),
          phone,
          wechat,
          qq,
          specialtyTags: sanitizeForbiddenText(p.specialtyTags || ""),
          notes: sanitizeForbiddenText(p.notes || "").slice(0, 160)
        }
      });
    }
  }
  return { items };
}
const MARKET_MODEL_CATALOG = [
  { key: "h200_sxm_141g", model: "H200 SXM 141G" },
  { key: "b200_180g", model: "B200 180G" },
  { key: "h800_sxm_80g", model: "H800 SXM 80G" },
  { key: "h100_sxm_80g", model: "H100 SXM 80G" },
  { key: "h100_pcie_80g", model: "H100 PCIe 80G" },
  { key: "a800_80g", model: "A800 80G" },
  { key: "a100_80g_sxm", model: "A100 80G SXM" },
  { key: "h20_141g", model: "H20 141G" },
  { key: "h20_96g", model: "H20 96G" },
  { key: "rtx_5090", model: "RTX 5090" },
  { key: "l40s", model: "L40S" },
  { key: "l20_48g", model: "L20 48G" },
  { key: "rtx_4090_24g", model: "RTX 4090 24G" },
  { key: "atlas_800t_a2", model: "Atlas 800T A2 / 910B 64G" },
  { key: "cambricon_mlu590", model: "寒武纪思元 590" },
  { key: "metax_c500", model: "沐曦 C500" },
  { key: "kunlunxin_p800_96g", model: "昆仑芯 P800 96G" }
];
const MARKET_MODEL_KEY_SET = new Set(MARKET_MODEL_CATALOG.map((m) => m.key));
const MARKET_QUERIES = [
  "H200 H800 H100 A800 8卡 算力租赁 月租 价格",
  "4090 5090 H20 算力租赁 月租 元/月 报价",
  "华为 昇腾 Atlas 800T A2 910B 算力租赁 月租 价格"
];

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return code === 0xa0 ? " " : (Number.isFinite(code) ? String.fromCodePoint(code) : "");
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return code === 160 ? " " : (Number.isFinite(code) ? String.fromCodePoint(code) : "");
    })
    .replace(/&raquo;|&laquo;/g, " ")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&mdash;|&ndash;/g, "-")
    .replace(/&hellip;/g, "…")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;|&emsp;|&ensp;|&thinsp;/g, " ")
    .replace(/&[a-z#0-9]{1,8}$/i, "");
}

export function extractLikelyDateFromItem({ publishedAt = "", url = "", title = "", snippet = "" } = {}) {
  const tryIso = (y, m, d) => {
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (!Number.isFinite(yr) || yr < 2018 || yr > 2035) return "";
    if (!Number.isFinite(mo) || mo < 1 || mo > 12) return "";
    if (!Number.isFinite(dy) || dy < 1 || dy > 31) return "";
    return `${yr}-${String(mo).padStart(2, "0")}-${String(dy).padStart(2, "0")}`;
  };

  const pub = String(publishedAt || "").trim();
  const pubM = pub.match(/(20[12]\d)[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (pubM) {
    const iso = tryIso(pubM[1], pubM[2], pubM[3]);
    if (iso) return iso;
  }

  const u = String(url || "");
  const urlFullM = u.match(/(?:\/|[_-])(20[12]\d)\/(\d{2})(\d{2})\//)
    || u.match(/(?:\/|[_-])(20[12]\d)[-/](\d{1,2})[-/](\d{1,2})(?:\/|\.|_|-|$)/)
    || u.match(/t(20[12]\d)(\d{2})(\d{2})_/);
  if (urlFullM) {
    const iso = tryIso(urlFullM[1], urlFullM[2], urlFullM[3]);
    if (iso) return iso;
  }
  const urlYmM = u.match(/\/(20[12]\d)(\d{2})\//);
  if (urlYmM) {
    const iso = tryIso(urlYmM[1], urlYmM[2], 15);
    if (iso) return iso;
  }

  const text = `${title || ""} ${snippet || ""}`;
  const textM = text.match(/(20[12]\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  if (textM) {
    const iso = tryIso(textM[1], textM[2], textM[3]);
    if (iso) return iso;
  }
  return "";
}

export function isStaleDiscoveryItem(item = {}, { maxDays = 30, today = new Date().toISOString().slice(0, 10) } = {}) {
  const iso = extractLikelyDateFromItem(item);
  const curYear = Number(String(today).slice(0, 4)) || 2026;
  const curMonth = Number(String(today).slice(5, 7)) || 12;
  if (!iso) {
    // 标题、摘要或 URL 中带有历史旧年份（例如当前已是下半年或最大窗口 <=90 天，往年文章一律视为陈旧）
    const yrMatches = [...`${item.url || ""} ${item.title || ""} ${item.snippet || ""}`.matchAll(/(?:\/|[^0-9])(20[12]\d)(?:\/|年|-|\.)/g)];
    for (const m of yrMatches) {
      const y = Number(m[1]);
      if (y <= curYear - 2) return true;
      if (y === curYear - 1 && (curMonth >= 4 || maxDays <= 60)) return true;
    }
    return false;
  }
  const itemMs = new Date(`${iso}T00:00:00Z`).getTime();
  const todayMs = new Date(`${String(today).slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(itemMs) || !Number.isFinite(todayMs)) return false;
  const ageDays = Math.round((todayMs - itemMs) / 86_400_000);
  // 允许未来日期（例如正文里写的是未来截止日），但拒绝早于时间窗口的历史旧帖
  return ageDays > maxDays;
}

function stripHtmlAndCompact(str, maxLen = 220) {
  const clean = decodeHtmlEntities(str).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function parseBingRssItems(xml) {
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRe.exec(String(xml || ""))) !== null && items.length < 8) {
    const block = match[1];
    const title = stripHtmlAndCompact((block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1], 100);
    const desc = stripHtmlAndCompact((block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i) || [])[1], 220);
    const link = decodeHtmlEntities((block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || "").trim();
    const pubDate = stripHtmlAndCompact((block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1], 40);
    if (title || desc) {
      if (/baike\.baidu\.com|zdic\.net|汉语文字/.test(`${title} ${link}`)) continue;
      items.push({
        title,
        snippet: desc,
        pubDate,
        text: [title, desc, pubDate ? `(${pubDate})` : ""].filter(Boolean).join(" | "),
        link
      });
    }
  }
  return items;
}

const JUNK_OR_SELLER_AD_RE = /(?:百度百科|汉典|维基百科|汉语文字|到底是什么|架构及运行机制|入门教程|算力租赁公司推荐|算力租赁厂家|联系方式推荐|公司电话\||哪家好|哪家便宜|出租平台排行|服务器直销|现货出售|二手显卡批发)/i;
const JUNK_URL_HOST_RE = /(?:baike\.baidu\.com|zdic\.net|wikipedia\.org|qcc\.com|aiqicha\.baidu\.com|tianyancha\.com\/company|(?:^|\.|\/)csdn\.net(?:\/|$))/i;
// 泛科技媒体与门户新闻黑名单：杜绝把无联系方式的融资公关通稿、门户旧闻当成销售线索
const MEDIA_PORTAL_HOST_RE = /(?:^|\.|\/)(?:new\.qq\.com|news\.qq\.com|view\.inews\.qq\.com|qq\.com\/rain|163\.com|sohu\.com|sina\.com\.cn|36kr\.com|toutiao\.com|baijiahao\.baidu\.com|thepaper\.cn|huxiu\.com|tmtpost\.com|jiemian\.com|cls\.cn|eastmoney\.com|xueqiu\.com|ifeng\.com|hexun\.com|leiphone\.com|qbitai\.com|jiqizhixin\.com|chinaz\.com|zol\.com\.cn|pconline\.com\.cn|ithome\.com|mydrivers\.com|pedaily\.cn|cyzone\.cn|iyiou\.com)(?:\/|$)/i;
const PR_NEWS_TITLE_RE = /(?:独家首发|首发[|丨：:]|宣布完成.{0,20}融资|完成(?:数?[千亿百]万|天使轮|种子轮|Pre-?A\+?|A\+?轮|B\+?轮|C轮|战略)[^，。]{0,12}融资|获(?:数?[千亿百]万|天使轮|Pre-?A|A轮)[^，。]{0,10}(?:融资|投资)|_腾讯新闻|-腾讯网|_网易(?:新闻|订阅|号|科技)?|_搜狐(?:网|科技)?|_新浪(?:财经|科技|新闻)?|-36氪|_百家号|_澎湃新闻|创始人专访|对话创始人|深度研报|行业研究报告|盘点\s*\d+\s*家)/i;
// 纯算力居间业务黑名单：三大运营商/云大厂、政府发券机关/海关/疾控/气候/特检院/公立医院硬件死标、算力券供给方或拟兑现结算名单、空调机房维保
const TELECOM_OR_CLOUD_GIANT_RE = /(?:中国移动|中国联通|中国联合网络通信|中国电信|中国铁塔|中国广电|联通(?:（[^）]{1,12}）|\([^)]{1,12}\))?产业互联网|中移(?:系统集成|互联网|信息|在线|设计院|物联网|软件)|中电(?:信|鸿信|万维|福富)|天翼云|移动云|联通云|华为云|阿里云|腾讯云|百度智能云|火山引擎|电信股份|移动通信集团|联合网络通信)/i;
const GOV_OR_HEAVY_PUBLIC_BUYER_RE = /(?:大数据应用发展管理局|大数据管理局|大数据发展局|数据局|发展和改革委员会|发改委|经济和信息化(?:局|委|厅)|工业和信息化(?:局|厅)|科学技术(?:局|厅)|科技局|财政局|政务服务和数字化|公安局|检察院|人民法院|海关|疾病预防控制中心|疾控中心|气候中心|气象局|气象台|特种设备检测研究院|城乡规划设计研究院|人民医院|盛京医院|医科大学附属|中心医院|中医院|妇幼保健院|肿瘤医院|儿童医院|口腔医院|胸科医院|肺科医院|脑科医院|第一医院|第二医院|第三医院|第四医院|第五医院|第六医院|总医院)/i;
const INVALID_VOUCHER_OR_MAINT_RE = /(?:(?:算力券|智算券|模型券|训练券|算力补贴)[^。；\n]{0,28}(?:供给方|服务商|资源池|运营机构|供应方|拟兑现|兑现名单|兑现公示|资金拨付|事后补助|结算公示|报销公示)|(?:供给方|服务商|拟兑现|兑现)(?:名单|目录|企业名单|公示)[^。；\n]{0,20}(?:算力券|智算券)|精密空调|机房空调|UPS电源|消防改造|配电柜|电梯维保|医疗器械采购|试剂耗材|办公电脑采购|台式机采购)/i;

export function isInvalidBrokerageEntity(item = {}, { blockedNames = null, blockedUrls = null } = {}) {
  if (!item || typeof item !== "object") return true;
  const nick = String(item.nickname || "").trim();
  const winner = String(item.winnerCompany || "").trim();
  const buyer = String(item.buyerUnit || "").trim();
  const title = String(item.postTitle || item.title || "").trim();
  const body = `${title} ${item.rawText || ""} ${item.summary || ""}`;
  const url = String(item.sourceUrl || item.url || "").trim();
  const platform = String(item.platform || "").trim();
  const norm = (s) => String(s || "").trim().toLowerCase();

  if (blockedUrls && blockedUrls.size > 0 && url && blockedUrls.has(norm(url))) return true;
  if (blockedNames && blockedNames.size > 0) {
    if ((nick && blockedNames.has(norm(nick))) || (winner && blockedNames.has(norm(winner)))) return true;
  }

  // 非浏览器插件主动抓回的 CSDN 博客源一律踢除
  if (item.origin !== "extension" && (/(?:^|\.|\/)csdn\.net(?:\/|$)/i.test(url) || platform === "CSDN 技术社区")) {
    return true;
  }

  // 三大运营商及大型云厂商（供给方/国资巨无霸）一律踢除
  if (TELECOM_OR_CLOUD_GIANT_RE.test(nick) || TELECOM_OR_CLOUD_GIANT_RE.test(winner)) {
    return true;
  }
  if (item.leadSubKind !== "bid_winner" && TELECOM_OR_CLOUD_GIANT_RE.test(buyer)) {
    return true;
  }

  // 算力券供给方名单 / 拟兑现报销名单 / 机房空调维保死标
  if (INVALID_VOUCHER_OR_MAINT_RE.test(body)) {
    return true;
  }

  // 政府委办局、海关、疾控、气象气候、特检院、公立医院硬件大标
  if (item.leadSubKind !== "bid_winner") {
    if (GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(nick) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(buyer) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(title)) {
      return true;
    }
  } else {
    // 即使在中标场景，若中标人自身也是机关/事业单位/医院同样无外采居间价值
    if (GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(nick) || GOV_OR_HEAVY_PUBLIC_BUYER_RE.test(winner)) {
      return true;
    }
  }

  return false;
}

export function isJunkOrSellerAd({ title = "", snippet = "", url = "" } = {}) {
  const t = String(title || "").trim();
  const s = String(snippet || "").trim();
  const u = String(url || "").trim();
  if (!t && !s) return true;
  if (JUNK_URL_HOST_RE.test(u) || MEDIA_PORTAL_HOST_RE.test(u)) return true;
  if (JUNK_OR_SELLER_AD_RE.test(t) || PR_NEWS_TITLE_RE.test(t) || PR_NEWS_TITLE_RE.test(s)) return true;
  if (INVALID_VOUCHER_OR_MAINT_RE.test(`${t} ${s}`)) return true;
  // 标题里连发 3 个以上竖线堆积关键词的典型黑帽 SEO 卖卡垃圾页
  if ((t.match(/\|/g) || []).length >= 3) return true;
  return false;
}

export function parseSoSearchHtml(html = "") {
  const out = [];
  const liRe = /<li\b[^>]*class="[^"]*\bres-list\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(String(html || ""))) !== null && out.length < 14) {
    const block = m[1];
    const h3 = (block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i) || [])[1] || "";
    const aTag = (h3.match(/<a\b[^>]*>/i) || [])[0] || "";
    const mdUrl = decodeHtmlEntities((aTag.match(/\bdata-mdurl="([^"]+)"/i) || [])[1] || "").trim();
    const href = decodeHtmlEntities((aTag.match(/\bhref="([^"]+)"/i) || [])[1] || "").trim();
    const url = /^https?:\/\//i.test(mdUrl) ? mdUrl : (/^https?:\/\//i.test(href) ? href : "");
    const title = stripHtmlAndCompact(h3, 120);
    const descHtml = (block.match(/<p\b[^>]*class="[^"]*\bres-desc\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i) || [])[1]
      || (block.match(/<div\b[^>]*class="[^"]*\bres-rich\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1]
      || "";
    const snippet = stripHtmlAndCompact(descHtml, 240);
    const dateMatch = `${title} ${snippet}`.match(/(20[12]\d[-/年.]\d{1,2}[-/月.]\d{1,2}|\d+\s*(?:分钟|小时|天)前)/);
    const pubDate = dateMatch ? dateMatch[1].replace(/[年.]/g, "-").replace(/月/g, "-").replace(/日/g, "") : "";
    if (!title || !url) continue;
    if (isJunkOrSellerAd({ title, snippet, url })) continue;
    out.push({
      title,
      snippet,
      url,
      pubDate,
      text: [title, snippet, pubDate ? `(${pubDate})` : ""].filter(Boolean).join(" | ")
    });
  }
  return out;
}

export function parseSogouSearchHtml(html = "") {
  const out = [];
  const chunks = String(html || "").split(/<div\b[^>]*class="[^"]*\b(?:vrwrap|rb)\b[^"]*"[^>]*>/i).slice(1);
  for (const rawBlock of chunks) {
    if (out.length >= 12) break;
    const block = rawBlock.slice(0, 4800);
    const h3 = (block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i) || [])[1] || "";
    if (!h3) continue;
    const aTag = (h3.match(/<a\b[^>]*>/i) || [])[0] || "";
    const dataUrl = decodeHtmlEntities((aTag.match(/\bdata-url="([^"]+)"/i) || [])[1] || "").trim();
    const href = decodeHtmlEntities((aTag.match(/\bhref="([^"]+)"/i) || [])[1] || "").trim();
    const url = /^https?:\/\//i.test(dataUrl)
      ? dataUrl
      : (/^https?:\/\//i.test(href) ? href : (href.startsWith("/link?") ? `https://www.sogou.com${href}` : ""));
    const title = stripHtmlAndCompact(h3, 120);
    const snippet = stripHtmlAndCompact(
      block
        .replace(/<h3\b[^>]*>[\s\S]*?<\/h3>/i, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/推荐您搜索[\s\S]*$/g, " "),
      240
    ).replace(/推荐您搜索.*$/g, "").trim();
    const dateMatch = `${title} ${snippet}`.match(/(20[12]\d[-/年.]\d{1,2}[-/月.]\d{1,2}|\d+\s*(?:分钟|小时|天)前)/);
    const pubDate = dateMatch ? dateMatch[1].replace(/[年.]/g, "-").replace(/月/g, "-").replace(/日/g, "") : "";
    if (!title || !url) continue;
    if (isJunkOrSellerAd({ title, snippet, url })) continue;
    out.push({
      title,
      snippet,
      url,
      pubDate,
      text: [title, snippet, pubDate ? `(${pubDate})` : ""].filter(Boolean).join(" | ")
    });
  }
  return out;
}

export function parseCcgpSearchHtml(html = "") {
  const raw = String(html || "");
  if (/频繁访问!?\s*中国政府采购网/.test(raw)) {
    return { rateLimited: true, items: [] };
  }
  const items = [];
  const seen = new Set();
  const liRe = /<li>([\s\S]*?<a\b[^>]+href="(https?:\/\/www\.ccgp\.gov\.cn\/cggg\/[^"]+)"[^>]*>[\s\S]*?<\/a>[\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(raw)) !== null && items.length < 15) {
    const block = m[1];
    const url = m[2].trim();
    if (seen.has(url)) continue;
    seen.add(url);
    const aMatch = block.match(/<a\b[^>]+href="https?:\/\/www\.ccgp\.gov\.cn\/cggg\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
    const title = stripHtmlAndCompact(aMatch ? aMatch[1] : "", 140);
    if (!title) continue;
    const plain = stripHtmlAndCompact(block.replace(aMatch ? aMatch[0] : "", " "), 260);
    const dateMatch = plain.match(/(202\d\.\d{2}\.\d{2})/);
    const publishedAt = dateMatch ? dateMatch[1].replace(/\./g, "-") : "";
    const buyerMatch = plain.match(/采购人[:：]\s*([^\s|｜]+)/);
    const agentMatch = plain.match(/代理机构[:：]\s*([^\s|｜]+)/);
    items.push({
      title,
      url,
      publishedAt,
      buyerHint: buyerMatch ? buyerMatch[1].trim() : "",
      agentHint: agentMatch ? agentMatch[1].trim() : "",
      snippet: plain
    });
  }
  return { rateLimited: false, items };
}

function cleanNoticeBodyText(raw = "") {
  return decodeHtmlEntities(String(raw || ""))
    .replace(/&#x[0-9a-f]+;|&#\d+;|&nbsp;|&emsp;|&ensp;|&raquo;|&laquo;/gi, " ")
    .replace(/\?{2,}/g, " ")
    .replace(/中国政府网\s*\|\s*[\u4e00-\u9fa5]{2,14}人民政府网[\s\S]{0,140}?(?:您当前的位置|当前位置)[:：]\s*首页(?:\s*>\s*[\u4e00-\u9fa5]{2,10}){0,4}/g, " ")
    .replace(/网站无障碍[\s\S]{0,120}?(?:通知公告|政务公开|正文)/g, " ")
    .replace(/\[索引号\][^。；\n]{0,120}?(?:发布|其他\s*\[)/g, " ")
    .replace(/^\s*-\d{1,2}-\d{1,2}\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractTenderDeadlineFromText(text = "") {
  const clean = cleanNoticeBodyText(text);
  if (!clean) return "";
  const fmt = (m) => `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
  // 优先匹配真正的投标/响应/报价/开标截止日期，绝不把「获取采购文件开始时间」误当截止日
  const m = clean.match(/(?:提交(?:响应|投标)文件截止时间|投标截止时间|响应文件截止时间|报价截止时间|开标时间|递交截止时间|截止时间)[^2]{0,28}(202\d)\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/)
    || clean.match(/并于[^2]{0,18}(202\d)\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?[^。；]{0,30}(?:前提交|前递交|前送达|截止|开标)/)
    || clean.match(/于[^2]{0,14}(202\d)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日[^。；]{0,28}(?:前提交|前递交|截止|开标)/)
    || clean.match(/(?:提交响应文件|投标截止|响应文件截止|报价截止|公示期至)[^2]{0,28}(202\d)\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/);
  return m ? fmt(m) : "";
}
export function extractHtmlTablePreservingText(rawHtml = "", maxLen = 2500) {
  const stripped = String(rawHtml || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(?:td|th)\s*>/gi, " | ")
    .replace(/<\/(?:tr|p|div|li|h[1-6]|section|article|blockquote)\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(stripped)
    .replace(/&#x[0-9a-f]+;|&#\d+;|&nbsp;|&emsp;|&ensp;|&raquo;|&laquo;/gi, " ")
    .replace(/\?{2,}/g, " ");
  const lines = decoded
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").replace(/(\s*\|\s*){2,}/g, " | ").replace(/^\|\s*|\s*\|$/g, "").trim())
    .filter((line) => line && !/^(?:首页|政务公开|网站无障碍|适老版|注册|注销|登录|返回顶部|分享到|打印本页|关闭窗口)$/.test(line));
  const joined = lines.join("\n")
    .replace(/^[\s\S]{0,420}?(?:您当前的位置|当前位置)[:：]\s*首页[^\n]{0,80}\n?/m, "")
    .replace(/财政部唯一指定政府采购信息网络发布媒体[\s\S]{0,200}?(?:当前位置[:：][^\n]{0,80}|公告)\n?/g, "")
    .trim();
  const anchors = ["中标（成交）信息", "中标(成交)信息", "成交信息", "主要标的信息", "拟发放", "拟支持", "采购意向公开", "项目概况", "一、项目基本情况", "一、项目编号"];
  let start = 0;
  for (const a of anchors) {
    const pos = joined.indexOf(a);
    if (pos >= 0) {
      start = Math.max(0, pos - 80);
      break;
    }
  }
  return joined.slice(start, start + maxLen).trim();
}

export function parseTenderDetailHtml(html = "", fallbackTitle = "") {
  const rawHtml = String(html || "");
  const clean = cleanNoticeBodyText(
    rawHtml
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  );
  if (!clean) return null;
  const tableExcerpt = extractHtmlTablePreservingText(rawHtml, 2500);

  // 从网页 meta 标签、JSON-LD 或正文发布栏二次提取真实发布日期（拦截标题未标年份的 2024 等陈年旧稿）
  let publishedAt = "";
  const normYmd = (y, m, d) => {
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (yr < 2018 || yr > 2035 || mo < 1 || mo > 12 || dy < 1 || dy > 31) return "";
    return `${yr}-${String(mo).padStart(2, "0")}-${String(dy).padStart(2, "0")}`;
  };
  const metaPubM = rawHtml.match(/(?:article:published_time|publishdate|pubdate|og:release_date|datePublished|publishTime|pub_time)["'\s:=]+(20[12]\d)[-/年.](\d{1,2})[-/月.](\d{1,2})/i);
  if (metaPubM) {
    publishedAt = normYmd(metaPubM[1], metaPubM[2], metaPubM[3]);
  }
  if (!publishedAt) {
    const bodyPubM = clean.match(/(?:发布时间|发布日期|发稿时间|成文日期|公示日期|公示时间|公告日期|发文日期|挂网时间)[:：\s]*(20[12]\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/)
      || clean.match(/(20[12]\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:发布|来源)?/);
    if (bodyPubM) {
      publishedAt = normYmd(bodyPubM[1], bodyPubM[2], bodyPubM[3]);
    }
  }

  const modelHit = (`${fallbackTitle} ${clean}`).match(/(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|RTX\s*5090|RTX\s*4090D?|4090|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?)/i);
  const modelText = modelHit ? modelHit[1].replace(/\s+/g, " ").trim() : (/昇腾|国产算力/.test(fallbackTitle + clean) ? "昇腾 910B" : "GPU算力服务器");

  // 提取预算金额（支持 98.50万元 / ￥120万元 / 预算金额：850,000元）
  let budget = null;
  const wanMatch = clean.match(/(?:预算金额|最高限价|采购预算|中标金额|成交金额|预计采购金额|补贴金额)[^0-9￥¥]{0,18}[￥¥]?\s*(\d+(?:\.\d+)?)\s*万元/)
    || clean.match(/预算金额\(万元\)[^0-9]{0,24}(\d+(?:\.\d+)?)/)
    || clean.match(/[￥¥]\s*(\d+(?:\.\d+)?)\s*万元/);
  if (wanMatch) {
    const v = Math.round(Number(wanMatch[1]) * 10000);
    if (Number.isFinite(v) && v >= 5000 && v <= 500_000_000) budget = v;
  } else {
    const yuanMatch = clean.match(/(?:预算金额|最高限价|中标金额|成交金额|预计采购金额)[^0-9￥¥]{0,16}[￥¥]?\s*([0-9]{2,3}(?:,[0-9]{3})+|[0-9]{5,9})(?:\.\d+)?\s*元/);
    if (yuanMatch) {
      const v = Math.round(Number(yuanMatch[1].replace(/,/g, "")));
      if (Number.isFinite(v) && v >= 5000 && v <= 500_000_000) budget = v;
    }
  }

  // 提取真正的投标/报价截止日期（绝不把「获取采购文件」起止开始日当截止日）
  const deadline = extractTenderDeadlineFromText(clean);

  // 提取采购人 / 中标供应商 / 代理机构 / 算力券获补企业 / 联系电话（严格隔离甲方代理电话与乙方电话）
  const buyerMatch = clean.match(/(?:采购人信息\s*名\s*称|采购单位|采购人名称|采购人|预算单位)[:：\s]\s*([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,36}?(?:大学|学院|医院|研究所|研究院|实验室|中心|局|委|厅|院|公司|集团))/);
  const winnerMatch = clean.match(/(?:中标（成交）信息[\s\S]{0,40}?供应商名称|供应商名称|中标人名称|成交供应商|中标供应商)[:：\s]\s*([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,38}?(?:公司|集团|院|中心))/);
  // 兜底适配 HTML 横向表格（表头「供应商名称 | 中标金额」后紧跟单元格公司名）
  let winnerCompanyExtracted = winnerMatch ? winnerMatch[1].trim() : "";
  if (!winnerCompanyExtracted && tableExcerpt) {
    const winnerSec = (tableExcerpt.match(/(?:中标（成交）信息|中标\(成交\)信息|成交信息)[\s\S]{0,360}/) || [""])[0]
      .split(/采购人信息|采购代理机构信息|凡对本次|对本次招标提出询问/)[0] || "";
    const tblCoM = winnerSec.match(/([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,38}?(?:科技有限公司|智能科技有限公司|信息技术有限公司|人工智能有限公司|数据科技有限公司|网络科技有限公司|软件有限公司|股份有限公司|有限责任公司|有限公司|集团))/);
    if (tblCoM && !/代理有限公司|招标代理/.test(tblCoM[1])) {
      winnerCompanyExtracted = tblCoM[1].trim();
    }
  }
  const agentMatch = clean.match(/(?:采购代理机构信息\s*名\s*称|采购代理机构|招标代理机构|代理机构名称)[:：\s]\s*([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,36}?(?:公司|中心|事务所|集团))/);
  const subsidyMatch = clean.match(/(?:拟支持|拟发放|拟申领|算力券|补贴名单)[\s\S]{0,140}?([\u4e00-\u9fa5A-Za-z0-9（）()·\-]{4,32}?(?:科技有限公司|智能科技有限公司|人工智能有限公司|信息技术有限公司|数据科技有限公司|股份有限公司|有限责任公司|有限公司))/);
  const contactBlockIdx = clean.search(/对本次招标提出询问|凡对本次采购提出询问|采购人信息|采购代理机构信息|联系人及联系方式|项目联系人|联系方式/);
  const contactScope = contactBlockIdx >= 0 ? clean.slice(contactBlockIdx, contactBlockIdx + 620) : clean.slice(-760);
  const buyerOrAgentPhones = new Set(
    [...contactScope.matchAll(/(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/g)].map((m) => m[1].trim())
  );
  const phoneMatch = contactScope.match(/(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/);
  const personMatch = contactScope.match(/(?:项目联系人|联\s*系\s*人)[:：\s]\s*([\u4e00-\u9fa5]{2,5})/);
  const emailMatch = clean.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/);

  // 仅允许从明确属于「中标/成交供应商」自身栏位提取乙方电话，且绝不可与公告末尾甲方/代理座机重合
  let winnerPhone = "";
  const winnerBlockM = clean.match(/(?:中标（成交）信息|中标\(成交\)信息|中标供应商|成交供应商|中标人名称)[\s\S]{0,280}/);
  if (winnerBlockM) {
    const winnerBlock = winnerBlockM[0].split(/采购人信息|采购代理机构信息|对本次招标提出询问|凡对本次采购提出询问|主要标的信息/)[0] || "";
    const explicitWinnerPhoneM = winnerBlock.match(/(?:供应商联系电话|中标人联系电话|成交供应商电话|乙方电话|供应商电话|联系人电话|联系电话)[:：\s]*(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/);
    if (explicitWinnerPhoneM && !buyerOrAgentPhones.has(explicitWinnerPhoneM[1].trim())) {
      winnerPhone = explicitWinnerPhoneM[1].trim();
    }
  }

  // 跳过官招网及地方政务网顶部导航栏与面包屑，优先从“中标（成交）信息 / 项目概况 / 一、项目编号”起截取正文摘要
  const bodyCleaned = clean
    .replace(/^[\s\S]{0,480}?(?:您当前的位置|当前位置)[:：]\s*首页[^一项目关于公示]{0,90}/, "")
    .replace(/财政部唯一指定政府采购信息网络发布媒体[\s\S]{0,220}?(?:当前位置[:：][^一项目]{0,80}|公告)/g, "")
    .replace(/网站无障碍[\s\S]{0,120}?(?:政务公开|通知公告)/g, "")
    .trim();
  const anchorOrder = ["中标（成交）信息", "中标(成交)信息", "成交信息", "采购意向公开", "项目概况", "一、项目基本情况", "一、项目编号", "一、采购项目"];
  let startIdx = -1;
  for (const anchor of anchorOrder) {
    const pos = bodyCleaned.indexOf(anchor);
    if (pos >= 0) {
      startIdx = pos;
      break;
    }
  }
  const excerptRaw = (startIdx >= 0 ? bodyCleaned.slice(startIdx, startIdx + 360) : bodyCleaned.slice(0, 360)).trim();
  const excerpt = cleanNoticeBodyText(excerptRaw).replace(/&[a-z#0-9]{1,8}$/i, "").trim();

  return {
    publishedAt,
    buyerUnit: buyerMatch ? buyerMatch[1].trim() : "",
    winnerCompany: winnerCompanyExtracted,
    agentName: agentMatch ? agentMatch[1].trim() : "",
    subsidyCompany: subsidyMatch ? subsidyMatch[1].trim() : "",
    modelText,
    budget,
    deadline,
    contactName: personMatch && personMatch[1] !== "空" ? personMatch[1].trim() : "",
    contactPhone: phoneMatch ? phoneMatch[1].trim() : "",
    winnerPhone,
    contactEmail: emailMatch ? emailMatch[1].trim() : "",
    excerpt,
    tableExcerpt
  };
}

const GENERIC_PLACEHOLDER_NAME_RE = /^(?:潜在算力采购方|采购需求单位|中标集成商|获补企业|企业|公司|未知单位|待确认|社媒买家|评论区访客)$/;
const CONCRETE_ORG_SUFFIX_RE = /(?:大学|学院|医院|研究所|研究院|实验室|中心|局|委|厅|办|院|公司|集团|事务所|银行|电信|移动|联通)$/;

export function evaluateLeadReachability(lead = {}) {
  const phone = String(lead.phone || lead.contactPhone || "").trim();
  const wechat = String(lead.wechat || "").trim();
  const email = String(lead.email || lead.contactEmail || "").trim();
  const url = String(lead.sourceUrl || "").trim();
  const name = String(lead.nickname || "").trim();
  const platform = String(lead.platform || "").trim();
  const isOfficialUrl = /ccgp\.gov\.cn|\.gov\.cn|\.edu\.cn/i.test(url);
  const isSocial = lead.sourceKind === "comment" || /(?:小红书|知乎|贴吧|B站|抖音|CSDN)/i.test(platform);

  if (phone || wechat || email) {
    return {
      reachabilityLevel: "direct_contact",
      reachabilityLabel: phone ? "有直拨电话" : (wechat ? "有微信号" : "有联系邮箱")
    };
  }
  if (isSocial && (url || lead.sourceKind === "comment")) {
    return {
      reachabilityLevel: "social_reply",
      reachabilityLabel: "原帖可互动"
    };
  }
  const hasConcreteEntity = name.length >= 4 && !GENERIC_PLACEHOLDER_NAME_RE.test(name) && CONCRETE_ORG_SUFFIX_RE.test(name);
  if (hasConcreteEntity || isOfficialUrl) {
    return {
      reachabilityLevel: "named_entity",
      reachabilityLabel: "实名单位·可查号"
    };
  }
  return {
    reachabilityLevel: "unreachable",
    reachabilityLabel: "缺少触达入口"
  };
}

export function shouldPurgeInvalidLead(item = {}, { today = new Date().toISOString().slice(0, 10), maxDays = 60, blockedNames = null, blockedUrls = null } = {}) {
  if (!item || typeof item !== "object") return true;
  const norm = (s) => String(s || "").trim().toLowerCase();
  if (blockedNames && blockedNames.size > 0) {
    const nick = norm(item.nickname);
    const winner = norm(item.winnerCompany);
    if ((nick && blockedNames.has(nick)) || (winner && blockedNames.has(winner))) return true;
  }
  if (blockedUrls && blockedUrls.size > 0 && item.sourceUrl && blockedUrls.has(norm(item.sourceUrl))) {
    return true;
  }
  if (item.leadRole === "upstream") {
    return false;
  }
  if (item.origin === "extension" || item.sourceKind === "comment" || item.sourceKind === "group_warm") {
    return false;
  }
  if (isInvalidBrokerageEntity(item, { blockedNames, blockedUrls })) return true;
  const title = String(item.postTitle || item.title || "").trim();
  const snippet = String(item.rawText || item.summary || "").trim();
  const url = String(item.sourceUrl || "").trim();
  if (isJunkOrSellerAd({ title, snippet, url })) return true;
  if (isStaleDiscoveryItem({
    publishedAt: item.publishedAt || item.metaTime || "",
    url,
    title,
    snippet
  }, { maxDays, today })) {
    return true;
  }
  const reach = evaluateLeadReachability(item);
  return reach.reachabilityLevel === "unreachable";
}

const CLIP_NOISE_RE = /^(?:蹲|同蹲|蹲一个|蹲一下|插眼|马住|mark|收藏|已藏|赞|好厉害|学习了|感谢分享|谢谢分享|厉害|牛+|666+|哈哈哈+|确实|有道理|支持|顶|帮顶|已私|私你了|私信你了|滴滴|dd|\+1|[\s，,。.！!？?~～…👍🙏🔥❤️💪])+$/iu;
const CLIP_INTENT_RE = /(?:租|算力|机房|整机|八卡|8卡|4卡|多卡|几台|报价|多少钱|价格|预算|试机|测试|微调|训练|推理|显存|专票|含税|包电|怎么联系|有货|能接|求推|推荐|太贵|缺卡|找|问下|咨询|H200|H100|H800|H20|B200|A100|A800|4090|5090|910B|昇腾|L40)/i;
const CLIP_MODEL_RE = /(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|(?:RTX\s*)?(?:5090|4090D?|3090)|910[BC]?|Atlas\s*800[TI]?\s*A2|昇腾\s*910[BC]?)/i;
const CLIP_SELLER_PEER_NICK_RE = /(?:算力租赁|智算中心|机房直供|IDC机房|GPU出租|显卡出租|服务器租售|算力云|算力渠道|一手资源|算力销售|算力顾问|机柜托管)/i;
const CLIP_SELLER_PEER_TEXT_RE = /(?:自家机房|一手资源|机房直出|欢迎同行|同业合作|返佣|找我租|私我报价|有现货可出|现货直发|全网最低价|需要联系我|随时可看机|我们有.{0,10}(?:现货|整机|卡池)可租)/i;
const CLIP_DIY_GAMER_RE = /(?:自己装机|组装电脑|打游戏|黑神话|吃鸡|显卡天梯|买一张|单卡玩|笔记本电脑|二手显卡卖|装机配置单|学生党.*按小时|毕设.*按小时|一块多一小时|两块多一小时)/i;

function isClipCommentTooOld(timeText = "", today = new Date().toISOString().slice(0, 10)) {
  const s = String(timeText || "").trim();
  if (!s) return false;
  const daysM = s.match(/(\d+)\s*天前/);
  if (daysM && Number(daysM[1]) > 7) return true;
  if (/(?:周前|个月前|月前|年前)/.test(s)) return true;
  const ymdM = s.match(/(20[12]\d)[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (ymdM) {
    const iso = `${ymdM[1]}-${String(ymdM[2]).padStart(2, "0")}-${String(ymdM[3]).padStart(2, "0")}`;
    const diff = Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${iso}T00:00:00Z`).getTime()) / 86_400_000);
    if (Number.isFinite(diff) && diff > 7) return true;
  }
  const mdM = s.match(/^(\d{1,2})-(\d{1,2})(?:\s|$)/);
  if (mdM) {
    const curYear = Number(today.slice(0, 4)) || 2026;
    const iso = `${curYear}-${String(mdM[1]).padStart(2, "0")}-${String(mdM[2]).padStart(2, "0")}`;
    const diff = Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${iso}T00:00:00Z`).getTime()) / 86_400_000);
    if (Number.isFinite(diff) && diff > 7) return true;
  }
  return false;
}

export function parseClippedSocialPayload({ platform = "", title = "", url = "", comments = [], rawText = "", blockedNames = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const cleanUrl = String(url || "").trim();
  const cleanPlatform = String(platform || "").trim()
    || (/xiaohongshu\.com|xhslink\.com/i.test(cleanUrl) ? "小红书"
      : /zhihu\.com/i.test(cleanUrl) ? "知乎"
        : /tieba\.baidu\.com/i.test(cleanUrl) ? "贴吧"
          : /bilibili\.com/i.test(cleanUrl) ? "B站"
            : /csdn\.net/i.test(cleanUrl) ? "CSDN"
              : /douyin\.com/i.test(cleanUrl) ? "抖音" : "社媒插件");
  const cleanTitle = sanitizeForbiddenText(String(title || "").trim()).slice(0, 110);
  const titleModel = (cleanTitle.match(CLIP_MODEL_RE) || [])[1] || "";

  const normalizedComments = [];
  if (Array.isArray(comments) && comments.length > 0) {
    for (const c of comments) {
      if (!c || typeof c !== "object") continue;
      const text = sanitizeForbiddenText(String(c.text || c.content || "").trim());
      if (!text || text.length < 3) continue;
      normalizedComments.push({
        nickname: sanitizeForbiddenText(String(c.nickname || c.author || "社媒买家").trim()).slice(0, 40) || "社媒买家",
        text,
        time: String(c.time || "").trim().slice(0, 32),
        isAuthor: Boolean(c.isAuthor),
        hostReplied: Boolean(c.hostReplied),
        bio: sanitizeForbiddenText(String(c.bio || "").trim()).slice(0, 80),
        replyTo: sanitizeForbiddenText(String(c.replyTo || "").trim()).slice(0, 40)
      });
    }
  } else if (typeof rawText === "string" && rawText.trim()) {
    const blocks = rawText.trim().split(/\r?\n\s*\r?\n/);
    for (const blk of blocks) {
      const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      if (lines.length === 1) {
        normalizedComments.push({ nickname: "社媒买家", text: sanitizeForbiddenText(lines[0]), time: "", isAuthor: false, hostReplied: false, bio: "", replyTo: "" });
      } else {
        const nick = lines[0].replace(/[:：]$/, "").trim();
        const body = sanitizeForbiddenText(lines.slice(1).join(" "));
        normalizedComments.push({
          nickname: nick.slice(0, 40) || "社媒买家",
          text: body,
          time: "",
          isAuthor: /作者|博主|楼主/.test(nick),
          hostReplied: false,
          bio: "",
          replyTo: ""
        });
      }
    }
  }

  let filteredNoiseCount = 0;
  const leads = [];
  const seen = new Set();

  const buildLeadFromText = ({ nickname, text, time, hostReplied = false, bio = "", replyTo = "", isPostLevel = false }) => {
    const modelM = text.match(CLIP_MODEL_RE);
    const modelText = (modelM ? modelM[1] : titleModel || "待沟通卡型").replace(/\s+/g, " ").trim();
    const machineM = text.match(/(\d+)\s*台/);
    const cardsM = text.match(/(\d+)\s*卡/);
    const monthsM = text.match(/(?:租|包)?\s*(\d+)\s*个?月|半年/);
    const rentMonths = monthsM ? (monthsM[0] === "半年" ? 6 : Number(monthsM[1])) : null;
    const budgetM = text.match(/(?:预算|大概|左右|以内|不超过)[^0-9]{0,6}(\d+(?:\.\d+)?)\s*(万|w|W|元)/i)
      || text.match(/(\d+(?:\.\d+)?)\s*(万|w|W)\s*(?:左右|以内|预算)/i);
    let budget = null;
    if (budgetM) {
      const n = Number(budgetM[1]);
      if (Number.isFinite(n) && n > 0) budget = /万|w|W/.test(budgetM[2]) ? Math.round(n * 10000) : Math.round(n);
    }
    const phone = (text.match(/(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/) || [])[1] || "";
    const email = (text.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/) || [])[1] || "";
    const wxM = text.match(/(?:微信|vx|wx)[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/i);
    const wechat = wxM ? wxM[1] : "";
    const highIntent = Boolean(machineM || budget || phone || wechat || /报价|多少钱|急找|求租|包月|含税|专票|试机/.test(text));
    return {
      sourceKind: "comment",
      platform: cleanPlatform,
      nickname,
      postTitle: cleanTitle || `${cleanPlatform}实采帖子`,
      sourceUrl: cleanUrl,
      modelText,
      inheritedFromPost: !modelM && Boolean(titleModel),
      machineCount: machineM ? Number(machineM[1]) : null,
      totalCards: cardsM ? Number(cardsM[1]) : null,
      rentMonths: Number.isFinite(rentMonths) && rentMonths > 0 ? rentMonths : null,
      budget,
      phone,
      wechat,
      email,
      bio,
      replyTo,
      metaTime: time || "刚通过插件采集",
      hostReplied: Boolean(hostReplied),
      needLevel: highIntent ? "high" : "normal",
      reasonWhyReal: isPostLevel
        ? `在${cleanPlatform}发帖询问算力租用，适合直接评论破冰或私信对接`
        : (hostReplied
          ? `在${cleanPlatform}热帖评论区主动询价/找卡（博主已回，可补位沟通差异化方案）`
          : `在${cleanPlatform}热帖评论区主动询价且博主尚未回复，适合优先联系`),
      rawText: text.slice(0, 260),
      summary: text.slice(0, 140)
    };
  };

  for (const item of normalizedComments) {
    if (item.isAuthor || /^回复\s*@/.test(item.text) || CLIP_NOISE_RE.test(item.text)) {
      filteredNoiseCount += 1;
      continue;
    }
    if (blockedNames && blockedNames.size > 0 && blockedNames.has(item.nickname.toLowerCase())) {
      filteredNoiseCount += 1;
      continue;
    }
    if (CLIP_SELLER_PEER_NICK_RE.test(`${item.nickname} ${item.bio}`) || CLIP_SELLER_PEER_TEXT_RE.test(item.text)) {
      filteredNoiseCount += 1;
      continue;
    }
    if (CLIP_DIY_GAMER_RE.test(item.text) || isClipCommentTooOld(item.time, today)) {
      filteredNoiseCount += 1;
      continue;
    }
    if (!CLIP_INTENT_RE.test(item.text)) {
      filteredNoiseCount += 1;
      continue;
    }
    const dedupKey = `${item.nickname.toLowerCase()}|${item.text.slice(0, 32).toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    leads.push(buildLeadFromText(item));
    if (leads.length >= 25) break;
  }

  // 优先置顶博主尚未回复（hostReplied === false）的鲜活高意向买家
  leads.sort((a, b) => {
    if (Boolean(a.hostReplied) !== Boolean(b.hostReplied)) return a.hostReplied ? 1 : -1;
    if (a.needLevel !== b.needLevel) return a.needLevel === "high" ? -1 : 1;
    return 0;
  });

  // 仅当页面本身没有有效评论且主帖标题/正文明确表达「求租/找卡」买方诉求时，才把发帖人作为线索收入（避免把卖卡科普主帖误收为买家）
  const POST_BUYER_SEEK_RE = /(?:求租|找卡|急找|急租|想租|需要租|求推荐.{0,8}(?:机房|算力|卡)|预算.{0,12}租|哪家.{0,8}算力靠谱)/i;
  if (leads.length === 0 && normalizedComments.length === 0 && cleanTitle && POST_BUYER_SEEK_RE.test(`${cleanTitle} ${String(rawText || "").slice(0, 400)}`)) {
    const bodyExcerpt = sanitizeForbiddenText(String(rawText || cleanTitle).trim()).slice(0, 220);
    if (!isJunkOrSellerAd({ title: cleanTitle, snippet: bodyExcerpt, url: cleanUrl }) && !CLIP_SELLER_PEER_TEXT_RE.test(bodyExcerpt)) {
      leads.push(buildLeadFromText({
        nickname: `${cleanPlatform}发帖买家`,
        text: `${cleanTitle}${bodyExcerpt && bodyExcerpt !== cleanTitle ? `：${bodyExcerpt}` : ""}`,
        time: "刚通过插件采集",
        isPostLevel: true
      }));
    }
  }

  return {
    platform: cleanPlatform,
    title: cleanTitle,
    url: cleanUrl,
    leads,
    filteredNoiseCount
  };
}

/**
 * 上游机房寻源专用社媒/论坛采集解析器（12 平台通用）：
 * 既抓发帖放盘的机房帖主，也抓找卡帖评论区里冒泡的「一手算力中心 / 包柜运营方 / 核心渠道」
 */
export function parseClippedUpstreamPayload({ platform = "", title = "", url = "", comments = [], rawText = "", blockedNames = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const cleanUrl = String(url || "").trim();
  const cleanPlatform = String(platform || "").trim()
    || (/xiaohongshu\.com|xhslink\.com/i.test(cleanUrl) ? "小红书"
      : /zhihu\.com/i.test(cleanUrl) ? "知乎"
        : /tieba\.baidu\.com/i.test(cleanUrl) ? "百度贴吧"
          : /bilibili\.com/i.test(cleanUrl) ? "B站"
            : /douyin\.com/i.test(cleanUrl) ? "抖音"
              : /v2ex\.com/i.test(cleanUrl) ? "V2EX"
                : /nodeseek\.com/i.test(cleanUrl) ? "NodeSeek"
                  : /hostloc\.com/i.test(cleanUrl) ? "Hostloc"
                    : /juejin\.cn/i.test(cleanUrl) ? "稀土掘金"
                      : /goofish\.com|2\.taobao\.com/i.test(cleanUrl) ? "闲鱼"
                        : /1688\.com/i.test(cleanUrl) ? "1688"
                          : /maimai\.cn/i.test(cleanUrl) ? "脉脉"
                            : /mp\.weixin\.qq\.com/i.test(cleanUrl) ? "微信公众号"
                              : "社媒插件");
  const cleanTitle = sanitizeForbiddenText(String(title || "").trim()).slice(0, 110);
  const titleModel = (cleanTitle.match(CLIP_MODEL_RE) || [])[1] || "";

  const candidates = [];
  if (Array.isArray(comments) && comments.length > 0) {
    for (const c of comments) {
      if (!c || typeof c !== "object") continue;
      const text = sanitizeForbiddenText(String(c.text || c.content || "").trim());
      if (!text || text.length < 4) continue;
      candidates.push({
        nickname: sanitizeForbiddenText(String(c.nickname || c.author || `${cleanPlatform}机房`).trim()).slice(0, 48) || `${cleanPlatform}机房`,
        text,
        time: String(c.time || "").trim().slice(0, 32),
        bio: sanitizeForbiddenText(String(c.bio || "").trim()).slice(0, 80),
        isPostLevel: Boolean(c.isAuthor)
      });
    }
  } else if (typeof rawText === "string" && rawText.trim()) {
    const blocks = rawText.trim().split(/\r?\n\s*\r?\n/);
    for (const blk of blocks) {
      const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (lines.length === 1) {
        candidates.push({ nickname: `${cleanPlatform}机房`, text: sanitizeForbiddenText(lines[0]), time: "", bio: "", isPostLevel: false });
      } else {
        const nick = lines[0].replace(/[:：]$/, "").trim();
        candidates.push({
          nickname: nick.slice(0, 48) || `${cleanPlatform}机房`,
          text: sanitizeForbiddenText(lines.slice(1).join(" ")),
          time: "",
          bio: "",
          isPostLevel: /作者|博主|楼主/.test(nick)
        });
      }
    }
  }

  // 主帖本身如果是机房放盘帖，也作为一条候选评估（不丢帖主）
  const bodySnippet = sanitizeForbiddenText(String(rawText || "").trim()).slice(0, 500);
  if (cleanTitle || bodySnippet) {
    const postAlreadyIn = candidates.some((c) => c.isPostLevel);
    if (!postAlreadyIn) {
      candidates.unshift({
        nickname: `${cleanPlatform}放盘帖主`,
        text: `${cleanTitle}${bodySnippet && !bodySnippet.includes(cleanTitle) ? `：${bodySnippet}` : ""}`.slice(0, 360),
        time: "主帖正文",
        bio: "",
        isPostLevel: true
      });
    }
  }

  let filteredNoiseCount = 0;
  const leads = [];
  const seen = new Set();
  const PURE_BUYER_ONLY_RE = /(?:^|[\s，,。.！!？?])(?:求租|急租|想租|求推荐|请问哪家|蹲一个|同蹲|帮顶|有靠谱推荐吗|求靠谱)/;

  for (const item of candidates) {
    if (CLIP_NOISE_RE.test(item.text)) {
      filteredNoiseCount += 1;
      continue;
    }
    if (PURE_BUYER_ONLY_RE.test(item.text) && !/(?:自有|自持|自家|直出|直租|可租|出租|放盘|有空机|有现货|报价\d|元\/台|万\/台)/.test(item.text)) {
      filteredNoiseCount += 1;
      continue;
    }
    const combinedText = `${item.bio ? `${item.bio} ` : ""}${item.text}`;
    const graded = classifyServerUpstreamCandidate({
      nickname: item.nickname,
      postTitle: cleanTitle,
      rawText: combinedText,
      modelText: titleModel
    }, { blockedNames });
    if (!graded.accepted) {
      filteredNoiseCount += 1;
      continue;
    }
    const dedupKey = `${item.nickname.toLowerCase()}|${item.text.slice(0, 28).toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const phone = (combinedText.match(/(1[3-9]\d{9}|0\d{2,3}-\d{7,8})/) || [])[1] || "";
    const email = (combinedText.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})/) || [])[1] || "";
    const wxM = combinedText.match(/(?:微信|vx|wx)[号：:\s]*([A-Za-z][A-Za-z0-9_-]{4,24})/i);
    const wechat = wxM ? wxM[1] : "";

    leads.push({
      leadRole: "upstream",
      sourceKind: "comment",
      leadSubKind: "social_upstream",
      platform: cleanPlatform,
      nickname: item.nickname,
      postTitle: cleanTitle || `${cleanPlatform}机房放盘`,
      sourceUrl: cleanUrl,
      upstreamTier: graded.upstreamTier,
      upstreamTierLabel: graded.upstreamTierLabel,
      isCarrier: graded.isCarrier,
      isNewLicense: graded.isNewLicense,
      isCarrierPartnerDc: graded.isCarrierPartnerDc,
      isClearance: graded.isClearance,
      deliveryType: graded.deliveryType,
      allInFlags: graded.allInFlags,
      riskLevel: graded.riskLevel,
      riskFlags: graded.riskFlags,
      specConflicts: graded.specConflicts,
      regionHint: graded.regionHint,
      canVisitDc: graded.canVisitDc,
      modelText: graded.modelText,
      machineCount: graded.machineCount,
      totalCards: graded.totalCards,
      quoteAmount: graded.quoteAmount,
      quoteUnit: graded.quoteUnit,
      priceMode: graded.priceMode,
      taxIncludedEst: graded.taxIncludedEst,
      phone,
      wechat,
      email,
      bio: item.bio,
      metaTime: item.time || "刚通过插件采集",
      publishedAt: today,
      needLevel: graded.needLevel,
      reasonWhyReal: item.isPostLevel
        ? `${cleanPlatform}原帖放盘 · ${graded.upstreamTierLabel}`
        : `${cleanPlatform}评论区机房/渠道冒泡 · ${graded.upstreamTierLabel}`,
      whyNowHook: [
        graded.upstreamTierLabel,
        graded.regionHint ? `${graded.regionHint}机房` : "",
        graded.machineCount ? `${graded.machineCount}台可排期` : "",
        graded.quoteAmount ? `初报 ¥${graded.quoteAmount.toLocaleString("zh-CN")}${graded.quoteUnit}` : ""
      ].filter(Boolean).join(" · "),
      signalChannels: [cleanPlatform],
      reachabilityLevel: (phone || wechat || email) ? "direct_contact" : "named_entity",
      reachabilityLabel: (phone || wechat) ? "留有直联方式" : "可循原帖核验底价",
      rawText: item.text.slice(0, 260),
      summary: item.text.slice(0, 140)
    });
    if (leads.length >= 25) break;
  }

  const tierRank = { tier_a: 3, tier_b: 2, tier_c_carrier: 1 };
  leads.sort((a, b) => (tierRank[b.upstreamTier] || 0) - (tierRank[a.upstreamTier] || 0));

  return {
    platform: cleanPlatform,
    title: cleanTitle,
    url: cleanUrl,
    leads,
    filteredNoiseCount
  };
}

const MAX_PAGE_EXCERPT_BYTES = 512 * 1024;

async function readBoundedText(resp, maxBytes = MAX_PAGE_EXCERPT_BYTES) {
  if (resp.body && typeof resp.body.getReader === "function") {
    const reader = resp.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remain = maxBytes - totalBytes;
      if (value.byteLength > remain) {
        if (remain > 0) chunks.push(Buffer.from(value.subarray(0, remain)));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(Buffer.from(value));
      totalBytes += value.byteLength;
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  return (await resp.text()).slice(0, maxBytes);
}

async function fetchPagePriceExcerpt(url) {
  if (!url || !/^https?:\/\//i.test(url)) return "";
  try {
    let currentUrl = url;
    let resp = null;
    for (let hop = 0; hop <= 3; hop += 1) {
      const parsed = new URL(currentUrl);
      if (!/^https?:$/i.test(parsed.protocol) || isPrivateOrMetadataHost(parsed.hostname)) return "";
      if (!(await isPublicDnsHost(parsed.hostname))) return "";
      resp = await fetchWithTimeout(currentUrl, {
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36" }
      }, 6000);
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get("location");
        await resp.body?.cancel?.().catch(() => {});
        if (!loc || hop === 3) return "";
        const nextUrl = new URL(loc, currentUrl);
        if (!/^https?:$/i.test(nextUrl.protocol) || isPrivateOrMetadataHost(nextUrl.hostname)) return "";
        currentUrl = nextUrl.toString();
        continue;
      }
      break;
    }
    if (!resp || !resp.ok) return "";
    const contentType = String(resp.headers.get("content-type") || "").toLowerCase();
    if (contentType && !/(text\/html|text\/plain|application\/xhtml\+xml)/.test(contentType)) {
      await resp.body?.cancel?.().catch(() => {});
      return "";
    }
    const contentLength = Number(resp.headers.get("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_PAGE_EXCERPT_BYTES) {
      await resp.body?.cancel?.().catch(() => {});
      return "";
    }
    const html = await readBoundedText(resp, MAX_PAGE_EXCERPT_BYTES);
    const body = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    const clean = decodeHtmlEntities(body);
    const hitIdx = clean.search(/(?:月租|元\/月|元\/台|元\/卡|万\/月|H200|H800|A800|910B)/i);
    if (hitIdx < 0) return "";
    const start = Math.max(0, hitIdx - 120);
    return clean.slice(start, start + 1400).trim();
  } catch {
    return "";
  }
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeMarketSuggestions(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const key = String(item.key || "").trim();
    if (!MARKET_MODEL_KEY_SET.has(key) || seen.has(key)) continue;
    const monthlyRef = Number(item.monthlyRef);
    if (!Number.isFinite(monthlyRef) || monthlyRef <= 0) continue;
    const rawLow = Number(item.low);
    const rawHigh = Number(item.high);
    const low = Number.isFinite(rawLow) && rawLow > 0 ? Math.round(rawLow) : Math.round(monthlyRef * 0.92);
    const high = Number.isFinite(rawHigh) && rawHigh >= low ? Math.round(rawHigh) : Math.round(Math.max(monthlyRef * 1.08, low));
    const rawTrend = String(item.trend || "").trim();
    const trend = ["微涨", "持平", "微跌"].includes(rawTrend) ? rawTrend : "持平";
    const modelMeta = MARKET_MODEL_CATALOG.find((m) => m.key === key);
    const sourceNote = sanitizeForbiddenText(item.sourceNote).slice(0, 30);
    seen.add(key);
    out.push({
      key,
      model: String(item.model || modelMeta?.model || key).trim().slice(0, 40),
      monthlyRef: Math.round(monthlyRef),
      low,
      high,
      trend,
      sourceNote
    });
  }
  return out;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function atomicWriteJson(filePath, data, mode = null) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, "w", mode != null ? mode : 0o666);
    fs.writeFileSync(fd, payload, "utf8");
    try { fs.fsyncSync(fd); } catch {}
    fs.closeSync(fd);
    fd = null;
    if (mode != null) {
      try { fs.chmodSync(tmpPath, mode); } catch {}
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function parseCookies(header) {
  const result = {};
  if (!header) return result;
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  });
  return result;
}

function signSession(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifySession(token, secret) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Number(parsed.exp) < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const raw = Buffer.from(JSON.stringify(data), "utf8");
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...SECURITY_BASE_HEADERS,
    ...extraHeaders
  };
  if (res._acceptsGzip && raw.length >= 1024 && !headers["Content-Encoding"]) {
    try {
      const gz = zlib.gzipSync(raw, { level: 6 });
      headers["Content-Encoding"] = "gzip";
      headers["Vary"] = headers["Vary"] ? `${headers["Vary"]}, Accept-Encoding` : "Accept-Encoding";
      headers["Content-Length"] = String(gz.length);
      res.writeHead(status, headers);
      res.end(gz);
      return;
    } catch {}
  }
  headers["Content-Length"] = String(raw.length);
  res.writeHead(status, headers);
  res.end(raw);
}

function readBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        const err = new Error("请求体过大（上限 20MB）");
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJsonBody(req, maxBytes = 20 * 1024 * 1024) {
  const raw = await readBody(req, maxBytes);
  if (!raw || !raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("无效的 JSON 请求体");
    err.statusCode = 400;
    throw err;
  }
}

function isLoopbackAddr(addr) {
  const ip = String(addr || "").trim();
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function getClientIp(req) {
  const remote = String(req.socket?.remoteAddress || "unknown").trim();
  if (isLoopbackAddr(remote)) {
    const realIp = String(req.headers["x-real-ip"] || "").trim();
    if (realIp) return realIp;
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded) return forwarded;
  }
  return remote;
}

function isPrivateOrMetadataHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return true;
  if (
    h === "localhost" || h.endsWith(".localhost")
    || h === "::1" || h === "0:0:0:0:0:0:0:1"
    || h === "0.0.0.0" || h === "::" || h === "0:0:0:0:0:0:0:0"
    || h === "metadata.google.internal" || h.endsWith(".internal") || h.endsWith(".local")
  ) return true;
  // IPv6-mapped IPv4 (dotted form ::ffff:169.254.169.254 or hex form ::ffff:a9fe:a9fe)
  const v6Dotted = h.match(/^(?:::(?:ffff:)?|(?:0*:){0,5}ffff:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v6Dotted) return isPrivateOrMetadataHost(v6Dotted[1]);
  const v6Hex = h.match(/^(?:::(?:ffff:)?|(?:0*:){0,5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v6Hex) {
    const hi = parseInt(v6Hex[1], 16);
    const lo = parseInt(v6Hex[2], 16);
    const mappedV4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    return isPrivateOrMetadataHost(mappedV4);
  }
  if (h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("ff")) return true;
  // Reject integer / hex / octal shorthand IPv4 hostnames (e.g. 2130706433, 0x7f000001)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(h)) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [, a, b] = ipv4.map(Number);
  if (a === 10 || a === 0 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

const TRUSTED_PUBLIC_API_HOSTS = new Set(["api.deepseek.com", "api.openai.com", "api.tavily.com", "api.bochaai.com"]);
const dnsPublicCache = new Map();

async function isPublicDnsHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isPrivateOrMetadataHost(h)) return false;
  if (TRUSTED_PUBLIC_API_HOSTS.has(h)) return true;
  const cached = dnsPublicCache.get(h);
  if (cached && Date.now() - cached.at < 60_000) return cached.ok;
  try {
    const records = await dns.promises.lookup(h, { all: true });
    if (Array.isArray(records) && records.length) {
      const ok = records.every((r) => !isPrivateOrMetadataHost(r.address));
      if (dnsPublicCache.size >= 200) {
        const oldestKey = dnsPublicCache.keys().next().value;
        if (oldestKey !== undefined) dnsPublicCache.delete(oldestKey);
      }
      dnsPublicCache.set(h, { ok, at: Date.now() });
      return ok;
    }
  } catch {
    // 离线或单测 mock fetch 场景由 fetch 自身处理；域名直连时若 DNS 解析到私网地址会被上面拦截
  }
  return true;
}

function isCrossSiteMutationRequest(req, pathname) {
  const method = String(req.method || "GET").toUpperCase();
  if (!["POST", "PUT", "DELETE", "PATCH"].includes(method)) return false;
  // 登录与浏览器扩展 clip / ext 接口有各自独立鉴权机制，不走 cookie CSRF 同源拦截
  if (pathname === "/api/auth/login" || pathname === "/api/fishpond/clip" || pathname.startsWith("/api/fishpond/ext/")) return false;
  const secFetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
  if (secFetchSite) {
    if (secFetchSite === "same-origin" || secFetchSite === "none") return false;
    if (secFetchSite === "cross-site") return true;
  }
  const origin = String(req.headers.origin || "").trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      const originHost = originUrl.host.toLowerCase();
      if (originHost === host) return false;
      // 本地开发代理场景（如 Vite 5180 代理到 127.0.0.1:3080）：仅在环回来源且 Origin 同为本机环回时放行
      const remoteLoopback = isLoopbackAddr(req.socket?.remoteAddress);
      const originLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(originUrl.hostname.toLowerCase());
      if (remoteLoopback && originLoopback) return false;
      return true;
    } catch {
      return true;
    }
  }
  return false;
}

export function createPlatformServer(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.env.DATA_DIR || path.join(DEFAULT_ROOT, "server-data"));
  const distDir = path.resolve(options.distDir || process.env.DIST_DIR || path.join(DEFAULT_ROOT, "dist-platform"));
  const adminUser = options.adminUser || process.env.ADMIN_USER || "admin";
  const initialPass = options.adminPass || process.env.ADMIN_PASS || "Suanli@2026";
  const cookieSecure = options.cookieSecure ?? process.env.COOKIE_SECURE === "true";
  const authFile = path.join(dataDir, "auth.json");
  const stateFile = path.join(dataDir, "state.json");
  const aiConfigFile = path.join(dataDir, "ai-config.json");
  const marketFile = path.join(dataDir, "market-prices.json");
  const autopatrolFile = path.join(dataDir, "fishpond-autopatrol.json");
  const feedbackFile = path.join(dataDir, "fishpond-feedback.json");
  const campaignsFile = path.join(dataDir, "outbound-campaigns.json");
  const mailboxesFile = path.join(dataDir, "outbound-mailboxes.json");
  const emailsFile = path.join(dataDir, "outbound-emails.json");
  const publicProjectsFile = path.join(dataDir, "public-projects.json");
  const backupDir = path.join(dataDir, "backups");
  const uploadsDir = path.join(dataDir, "uploads");
  const COOKIE_NAME = "suanli_session";

  function readAiConfig() {
    const fallback = {
      baseUrl: String(process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").trim(),
      model: String(process.env.DEEPSEEK_MODEL || "deepseek-chat").trim(),
      apiKey: String(process.env.DEEPSEEK_API_KEY || "").trim()
    };
    if (!fs.existsSync(aiConfigFile)) return fallback;
    try {
      const saved = JSON.parse(fs.readFileSync(aiConfigFile, "utf8"));
      return {
        baseUrl: String(saved.baseUrl || fallback.baseUrl).trim() || "https://api.deepseek.com",
        model: String(saved.model || fallback.model).trim() || "deepseek-chat",
        apiKey: saved.apiKey !== undefined ? String(saved.apiKey || "").trim() : fallback.apiKey
      };
    } catch {
      return fallback;
    }
  }

  function maskApiKey(key) {
    const k = String(key || "").trim();
    if (!k) return "";
    if (k.length <= 8) return "*".repeat(k.length);
    return `${k.slice(0, 5)}***${k.slice(-4)}`;
  }

  function validateAiBaseUrl(rawUrl) {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost")) {
      return u.toString().replace(/\/+$/, "");
    }
    if (u.protocol === "https:") {
      if (u.hostname === "127.0.0.1" || u.hostname === "localhost" || isPrivateOrMetadataHost(u.hostname)) {
        throw new Error("API 地址不允许指向内网或保留地址");
      }
      return u.toString().replace(/\/+$/, "");
    }
    throw new Error("API 地址仅支持 https://（或本机 http://127.0.0.1）");
  }

  async function callDeepSeek({ baseUrl, apiKey, model, messages, temperature = 0.2, jsonMode = false }) {
    const cleanBase = validateAiBaseUrl(baseUrl || "https://api.deepseek.com");
    const endpoint = cleanBase.endsWith("/chat/completions") ? cleanBase : `${cleanBase}/chat/completions`;
    const parsedEp = new URL(endpoint);
    if (parsedEp.protocol === "https:" && !(await isPublicDnsHost(parsedEp.hostname))) {
      throw new Error("API 地址不允许指向内网或保留地址");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const payload = {
        model: model || "deepseek-chat",
        messages,
        temperature
      };
      if (jsonMode) payload.response_format = { type: "json_object" };
      const resp = await fetch(endpoint, {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (resp.status >= 300 && resp.status < 400) {
        await resp.body?.cancel?.().catch(() => {});
        throw new Error("AI 接口拒绝重定向响应，请检查 API 地址");
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg = data?.error?.message || data?.message || `DeepSeek 接口返回 HTTP ${resp.status}`;
        throw new Error(errMsg);
      }
      return String(data?.choices?.[0]?.message?.content || "").trim();
    } finally {
      clearTimeout(timer);
    }
  }

  function defaultMarketState() {
    return {
      autoSyncEnabled: true,
      syncHour: 9,
      searchProvider: "builtin",
      searchApiKey: "",
      lastRunAt: null,
      lastRunDate: "",
      lastStatus: "idle",
      lastError: "",
      lastSnippetsCount: 0,
      pendingSuggestions: []
    };
  }

  function readMarketState() {
    const base = defaultMarketState();
    if (!fs.existsSync(marketFile)) return base;
    try {
      const saved = JSON.parse(fs.readFileSync(marketFile, "utf8"));
      const hourNum = Number(saved.syncHour);
      const provider = ["builtin", "tavily", "bocha"].includes(saved.searchProvider) ? saved.searchProvider : "builtin";
      return {
        autoSyncEnabled: saved.autoSyncEnabled !== undefined ? Boolean(saved.autoSyncEnabled) : base.autoSyncEnabled,
        syncHour: Number.isInteger(hourNum) && hourNum >= 0 && hourNum <= 23 ? hourNum : base.syncHour,
        searchProvider: provider,
        searchApiKey: String(saved.searchApiKey || "").trim(),
        lastRunAt: saved.lastRunAt ? String(saved.lastRunAt) : null,
        lastRunDate: String(saved.lastRunDate || ""),
        lastStatus: ["idle", "ok", "error"].includes(saved.lastStatus) ? saved.lastStatus : "idle",
        lastError: String(saved.lastError || ""),
        lastSnippetsCount: Number.isFinite(Number(saved.lastSnippetsCount)) ? Number(saved.lastSnippetsCount) : 0,
        pendingSuggestions: Array.isArray(saved.pendingSuggestions) ? saved.pendingSuggestions : []
      };
    } catch {
      return base;
    }
  }

  function saveMarketState(next) {
    const merged = { ...defaultMarketState(), ...next };
    atomicWriteJson(marketFile, merged, 0o600);
    return merged;
  }

  function sanitizeMarketState(st) {
    const { searchApiKey, ...rest } = st;
    return {
      ...rest,
      searchConfigured: Boolean(searchApiKey),
      maskedSearchKey: maskApiKey(searchApiKey)
    };
  }

  async function runUnifiedWebSearch(query, cfg, { freshness = "oneMonth", count = 8 } = {}) {
    const provider = cfg?.searchProvider || "builtin";
    const apiKey = String(cfg?.searchApiKey || "").trim();
    const out = [];

    if (provider === "tavily" && apiKey) {
      const resp = await fetchWithTimeout("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey, query, search_depth: "basic", max_results: count })
      }, 9000);
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        for (const r of (Array.isArray(data?.results) ? data.results : [])) {
          const title = stripHtmlAndCompact(r.title, 120);
          const snippet = stripHtmlAndCompact(r.content || r.snippet, 240);
          const url = String(r.url || "").trim();
          const pubDate = r.published_date ? String(r.published_date).slice(0, 10) : "";
          if (!title) continue;
          out.push({ title, snippet, url, pubDate, text: [title, snippet, pubDate ? `(${pubDate})` : ""].filter(Boolean).join(" | ") });
        }
      }
      return { providerUsed: "tavily", items: out };
    }

    if (provider === "bocha" && apiKey) {
      const resp = await fetchWithTimeout("https://api.bochaai.com/v1/web-search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
        body: JSON.stringify({ query, freshness, summary: true, count })
      }, 9000);
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        const rows = Array.isArray(data?.data?.webPages?.value)
          ? data.data.webPages.value
          : (Array.isArray(data?.results) ? data.results : []);
        for (const r of rows) {
          const title = stripHtmlAndCompact(r.name || r.title, 120);
          const snippet = stripHtmlAndCompact(r.summary || r.snippet, 240);
          const url = String(r.url || "").trim();
          const pubDate = r.dateLastCrawled ? String(r.dateLastCrawled).slice(0, 10) : "";
          if (!title) continue;
          out.push({ title, snippet, url, pubDate, text: [title, snippet, pubDate ? `(${pubDate})` : ""].filter(Boolean).join(" | ") });
        }
      }
      return { providerUsed: "bocha", items: out };
    }

    // builtin 免密钥三引擎容灾链路：搜狗网页优先（中文长词最稳）→ 360 搜索补齐 → Bing RSS 最后兜底（剔除单字词典污染）
    const BING_DICT_JUNK_RE = /(?:汉语文字|汉语汉字|汉典|汉语国学|的意思与解释|的拼音|的笔顺|_百度百科$)/;
    const seenUrls = new Set();
    const usedEngines = [];
    const pushDeduped = (rows = [], engineName = "") => {
      let added = 0;
      for (const row of rows) {
        if (!row?.title || !row?.url) continue;
        if (engineName === "bing" && BING_DICT_JUNK_RE.test(row.title)) continue;
        const normUrl = String(row.url).replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
        if (seenUrls.has(normUrl)) continue;
        seenUrls.add(normUrl);
        out.push(row);
        added += 1;
        if (out.length >= count) break;
      }
      if (added > 0 && engineName) usedEngines.push(engineName);
    };

    try {
      const sogouUrl = `https://www.sogou.com/web?query=${encodeURIComponent(query)}`;
      const resp = await fetchWithTimeout(sogouUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9"
        }
      }, 6000);
      if (resp.ok) {
        const html = await resp.text();
        pushDeduped(parseSogouSearchHtml(html), "sogou");
      }
    } catch {
      // 忽略单路异常，继续尝试 360 搜索
    }

    if (out.length < Math.min(3, count)) {
      try {
        const soUrl = `https://www.so.com/s?q=${encodeURIComponent(query)}`;
        const resp = await fetchWithTimeout(soUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9"
          }
        }, 5500);
        if (resp.ok) {
          const html = await resp.text();
          pushDeduped(parseSoSearchHtml(html), "so");
        }
      } catch {
        // 继续尝试 Bing RSS 兜底
      }
    }

    if (out.length < Math.min(2, count)) {
      try {
        const rssUrl = `https://cn.bing.com/search?format=rss&q=${encodeURIComponent(query)}`;
        const resp = await fetchWithTimeout(rssUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
          }
        }, 5500);
        if (resp.ok) {
          const xml = await resp.text();
          const bingRows = parseBingRssItems(xml).map((item) => ({
            title: item.title || item.text,
            snippet: item.snippet || "",
            url: item.link || "",
            pubDate: item.pubDate || "",
            text: item.text
          }));
          pushDeduped(bingRows, "bing");
        }
      } catch {
        // 兜底静默
      }
    }

    return { providerUsed: usedEngines.length ? `builtin:${usedEngines.join("+")}` : "builtin", items: out.slice(0, count) };
  }

  async function fetchSafeHtml(url, timeoutMs = 6000) {
    if (!url || !/^https?:\/\//i.test(url)) return "";
    try {
      let currentUrl = url;
      for (let hop = 0; hop <= 2; hop += 1) {
        const parsed = new URL(currentUrl);
        if (!/^https?:$/i.test(parsed.protocol) || isPrivateOrMetadataHost(parsed.hostname)) return "";
        if (!(await isPublicDnsHost(parsed.hostname))) return "";
        const resp = await fetchWithTimeout(currentUrl, {
          redirect: "manual",
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9"
          }
        }, timeoutMs);
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get("location");
          await resp.body?.cancel?.().catch(() => {});
          if (!loc || hop === 2) return "";
          currentUrl = new URL(loc, currentUrl).toString();
          continue;
        }
        if (!resp.ok) return "";
        const contentType = String(resp.headers.get("content-type") || "").toLowerCase();
        if (contentType && /^(?:image|video|audio)\/|application\/(?:octet-stream|zip|pdf)/i.test(contentType)) {
          await resp.body?.cancel?.().catch(() => {});
          return "";
        }
        return await readBoundedText(resp, MAX_PAGE_EXCERPT_BYTES);
      }
      return "";
    } catch {
      return "";
    }
  }

  async function fetchMarketSnippets(cfg) {
    const provider = cfg?.searchProvider || "builtin";
    const allSnippets = [];
    const candidateLinks = [];

    for (const query of MARKET_QUERIES) {
      try {
        const { items } = await runUnifiedWebSearch(query, cfg, { freshness: "oneMonth", count: 6 });
        for (const item of items) {
          if (item.text) allSnippets.push(item.text);
          if (item.url) candidateLinks.push(item.url);
        }
      } catch {
        // 单条查询失败不影响其他查询
      }
    }

    const deduped = Array.from(new Set(allSnippets)).slice(0, 18);
    if (provider === "builtin" && candidateLinks.length) {
      const uniqueLinks = Array.from(new Set(candidateLinks)).slice(0, 4);
      const excerpts = await Promise.all(uniqueLinks.map((u) => fetchPagePriceExcerpt(u)));
      excerpts.forEach((ex) => {
        if (ex) deduped.push(`网页正文摘录：${ex}`);
      });
    }
    return {
      snippets: deduped,
      text: deduped.map((line, i) => `${i + 1}. ${line}`).join("\n")
    };
  }

  // 站内真实搜客 15 分钟内存缓存（防止短时连点触发官招限流）
  const discoverCache = new Map();
  const DISCOVER_CACHE_TTL_MS = 15 * 60 * 1000;

  async function fetchCcgpCandidates({ kw = "算力", bidType = 0, days = 30, pageIndex = 1 }) {
    const end = new Date();
    const start = new Date(end.getTime() - Math.min(90, Math.max(3, Number(days) || 30)) * 86_400_000);
    const fmt = (d) => `${d.getFullYear()}:${String(d.getMonth() + 1).padStart(2, "0")}:${String(d.getDate()).padStart(2, "0")}`;
    const url = `http://search.ccgp.gov.cn/bxsearch?searchtype=1&page_index=${Math.max(1, Number(pageIndex) || 1)}&bidSort=0&buyerName=&projectId=&pinMu=0&bidType=${Number(bidType) || 0}&dbselect=bidx&kw=${encodeURIComponent(kw)}&start_time=${encodeURIComponent(fmt(start))}&end_time=${encodeURIComponent(fmt(end))}&timeType=2&displayZone=&zoneId=&pppStatus=0&agentName=`;
    try {
      const html = await fetchSafeHtml(url, 6500);
      if (!html) return { rateLimited: false, items: [] };
      return parseCcgpSearchHtml(html);
    } catch {
      return { rateLimited: false, items: [] };
    }
  }

  const FISHPOND_FEEDBACK_REASON_MAP = {
    seller_peer: "这是同行卖卡 / 运营商 / 云大厂，不是真买家",
    gov_heavy_bid: "这是政府发券 / 医院买断 / 空调维保，无居间空间",
    single_card_diy: "这是个人单卡 DIY / 玩游戏，不是企业包月客户",
    wrong_phone: "电话抓错（把甲方/代理电话当成了乙方电话）",
    converted_demand: "已转为正式客户需求（高价值真买家正例）",
    converted_resource: "已转为正式上游机房货源（高价值上游正例）"
  };

  function defaultFishpondFeedbackState() {
    return { items: [] };
  }

  function readFishpondFeedback() {
    if (!fs.existsSync(feedbackFile)) return defaultFishpondFeedbackState();
    try {
      const saved = JSON.parse(fs.readFileSync(feedbackFile, "utf8"));
      const items = Array.isArray(saved?.items) ? saved.items.filter((x) => x && typeof x === "object") : [];
      return { items: items.slice(0, 240) };
    } catch {
      return defaultFishpondFeedbackState();
    }
  }

  function saveFishpondFeedback(next) {
    const clean = { items: Array.isArray(next?.items) ? next.items.slice(0, 240) : [] };
    atomicWriteJson(feedbackFile, clean, 0o600);
    return clean;
  }

  function getFeedbackBlockSets() {
    const { items } = readFishpondFeedback();
    const blockedNames = new Set();
    const blockedUrls = new Set();
    const negativeItems = [];
    const positiveItems = [];
    for (const it of items) {
      const isPositive = it.direction === "positive" || it.reason === "converted_demand" || it.reason === "converted_resource";
      if (isPositive) {
        positiveItems.push(it);
        continue;
      }
      negativeItems.push(it);
      if (it.reason === "wrong_phone") continue;
      const names = [it.buyerName, it.nickname, it.winnerCompany];
      for (const n of names) {
        const clean = String(n || "").trim().toLowerCase();
        if (clean && clean.length >= 2) blockedNames.add(clean);
      }
      const u = String(it.sourceUrl || "").trim().toLowerCase();
      if (u) blockedUrls.add(u);
    }
    const recentExamples = negativeItems.slice(0, 12).map((it) => ({
      buyerName: String(it.buyerName || it.nickname || "").slice(0, 40),
      title: String(it.title || "").slice(0, 80),
      reason: it.reason,
      reasonLabel: FISHPOND_FEEDBACK_REASON_MAP[it.reason] || it.reasonLabel || ""
    }));
    const mapPositive = (it) => ({
      buyerName: String(it.buyerName || it.nickname || "").slice(0, 40),
      title: String(it.title || "").slice(0, 80),
      platform: String(it.platform || "").slice(0, 30),
      modelText: String(it.modelText || "").slice(0, 30),
      reason: it.reason || "converted_demand"
    });
    // 严格隔离下游买方正例与上游机房正例，防止上游机房反过来污染下游找真买家 AI 提示词
    const buyerPositives = positiveItems.filter((it) => it.reason !== "converted_resource");
    const upstreamPositives = positiveItems.filter((it) => it.reason === "converted_resource");
    const recentPositives = buyerPositives.slice(0, 8).map(mapPositive);
    const recentPositiveBuyers = recentPositives;
    const recentPositiveUpstreams = upstreamPositives.slice(0, 8).map(mapPositive);
    return { blockedNames, blockedUrls, recentExamples, recentPositives, recentPositiveBuyers, recentPositiveUpstreams };
  }

  function readOutboundCampaigns() {
    if (!fs.existsSync(campaignsFile)) return { items: [] };
    try {
      const saved = JSON.parse(fs.readFileSync(campaignsFile, "utf8"));
      const items = Array.isArray(saved?.items) ? saved.items.filter((x) => x && typeof x === "object") : [];
      return { items: items.slice(0, 60) };
    } catch {
      return { items: [] };
    }
  }

  function saveOutboundCampaigns(next) {
    const clean = { items: Array.isArray(next?.items) ? next.items.slice(0, 60) : [] };
    atomicWriteJson(campaignsFile, clean, 0o600);
    return clean;
  }

  // ==================== 第 2B 批：纯原生 AI 自主冷邮件外联、3 轮追客与 24h 自动盯回信 ====================
  function defaultMailboxesConfig() {
    return {
      mailboxes: [], // [{ id, label, providerId, senderName, email, password, smtpHost, smtpPort, smtpSecure, imapHost, imapPort, imapSecure, enabled, lastImapUid }]
      bossStyleSamples: [], // 5~8 句老板真实微信/邮件原话
      defaultMode: "semi_auto", // "semi_auto" | "full_auto"
      dailyCapPerMailbox: 25,
      minIntervalMinutes: 3,
      maxIntervalMinutes: 8,
      autoPollEnabled: true,
      lastPollAt: "",
      lastSendAt: ""
    };
  }

  function readMailboxesConfig() {
    const base = defaultMailboxesConfig();
    if (!fs.existsSync(mailboxesFile)) return base;
    try {
      const saved = JSON.parse(fs.readFileSync(mailboxesFile, "utf8"));
      return {
        ...base,
        ...saved,
        mailboxes: Array.isArray(saved?.mailboxes) ? saved.mailboxes.filter((m) => m && m.email) : [],
        bossStyleSamples: Array.isArray(saved?.bossStyleSamples)
          ? saved.bossStyleSamples.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 10)
          : [],
        defaultMode: saved?.defaultMode === "full_auto" ? "full_auto" : "semi_auto",
        dailyCapPerMailbox: Math.max(1, Math.min(50, Number(saved?.dailyCapPerMailbox) || 25)),
        minIntervalMinutes: Math.max(1, Math.min(30, Number(saved?.minIntervalMinutes) || 3)),
        maxIntervalMinutes: Math.max(3, Math.min(60, Number(saved?.maxIntervalMinutes) || 8)),
        autoPollEnabled: saved?.autoPollEnabled !== undefined ? Boolean(saved.autoPollEnabled) : true
      };
    } catch {
      return base;
    }
  }

  function saveMailboxesConfig(next) {
    const merged = { ...defaultMailboxesConfig(), ...next };
    atomicWriteJson(mailboxesFile, merged, 0o600);
    return merged;
  }

  function sanitizeMailboxesConfigForClient(cfg) {
    return {
      ...cfg,
      presets: MAILBOX_PROVIDER_PRESETS,
      mailboxes: (cfg.mailboxes || []).map(({ password, ...rest }) => ({
        ...rest,
        passwordConfigured: Boolean(password),
        maskedPass: maskApiKey(password)
      }))
    };
  }

  function defaultEmailsState() {
    return {
      queue: [],
      replies: [],
      optOutEmails: [], // [{ email, company, reason, createdAt }]
      dailySendCounts: {} // { "YYYY-MM-DD": { [mailboxId]: number } }
    };
  }

  function readEmailsState() {
    const base = defaultEmailsState();
    if (!fs.existsSync(emailsFile)) return base;
    try {
      const saved = JSON.parse(fs.readFileSync(emailsFile, "utf8"));
      return {
        queue: Array.isArray(saved?.queue) ? saved.queue : [],
        replies: Array.isArray(saved?.replies) ? saved.replies : [],
        optOutEmails: Array.isArray(saved?.optOutEmails) ? saved.optOutEmails : [],
        dailySendCounts: saved?.dailySendCounts && typeof saved.dailySendCounts === "object" ? saved.dailySendCounts : {}
      };
    } catch {
      return base;
    }
  }

  function saveEmailsState(next) {
    const clean = {
      queue: Array.isArray(next?.queue) ? next.queue.slice(0, 500) : [],
      replies: Array.isArray(next?.replies) ? next.replies.slice(0, 300) : [],
      optOutEmails: Array.isArray(next?.optOutEmails) ? next.optOutEmails.slice(0, 1000) : [],
      dailySendCounts: next?.dailySendCounts && typeof next.dailySendCounts === "object" ? next.dailySendCounts : {}
    };
    atomicWriteJson(emailsFile, clean, 0o600);
    return clean;
  }

  async function generateBossToneDraft({ lead, resource = null, round = 1, prevSubject = "" }) {
    const mailCfg = readMailboxesConfig();
    const aiCfg = readAiConfig();
    const fallback = buildBossToneOutreachEmail({
      lead,
      resource,
      bossStyleSamples: mailCfg.bossStyleSamples,
      round,
      prevSubject
    });
    if (!aiCfg.apiKey) return fallback;

    try {
      const roundRule = round === 1
        ? "这是第 1 封首联开发信：必须先点出 1 个真实可核实的业务钩子（whyNowHook），再顺带给 1 个脱敏后的机房亮点与轻量提问，严禁吹牛和客服套话。"
        : round === 2
          ? "这是第 3 天的同线程轻追信：承接上一封信换一个角度（如可发最新含税包电行情表、支持先远程实测吞吐），轻松自然不催促。"
          : "这是第 7 天的礼貌收口信：说明如果近期排期已定不再打扰，留个印象欢迎后续扩卡/比价随时回信。";
      const sys = [
        "你是算力居间撮合老板的私人写信分身。请完全模仿下面提供的老板真实原话风格（短句、实在、直白、像真人随手发的短邮件，绝不要“尊敬的”“期待您的回复”“祝商祺”这类模板油腻腔）。",
        roundRule,
        "硬性红线：",
        "1. 正文严格 ≤120 个汉字纯文本，禁止 Markdown 符号和 HTML；",
        "2. 严禁泄露任何上游机房/供应商真名、内部拿货底价或毛利；",
        "3. 严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁词；",
        "4. 严禁编造输入里不存在的客户动态或数字。",
        '严格返回 JSON：{ "subject": "≤26字自然短标题", "text": "≤120字真人短邮件正文" }'
      ].join("\n");
      const raw = await callDeepSeek({
        ...aiCfg,
        temperature: 0.45,
        jsonMode: true,
        messages: [
          { role: "system", content: sys },
          {
            role: "user",
            content: JSON.stringify({
              round,
              prevSubject,
              bossStyleSamples: mailCfg.bossStyleSamples.slice(0, 8),
              buyer: {
                company: lead.winnerCompany || lead.nickname || "",
                contactRole: lead.contactRole || "",
                modelText: lead.modelText || "",
                whyNowHook: lead.whyNowHook || lead.reasonWhyReal || "",
                platform: lead.platform || ""
              },
              matchedResourceDesensitized: resource ? {
                modelText: resource.modelText || resource.model || "",
                machines: resource.rentableMachines || 2,
                network: resource.clusterNetwork || "高速多机互联",
                invoiceType: resource.invoiceType || "专票",
                electricityIncluded: Boolean(resource.feeInclusions?.electricityIncluded),
                trialSupported: resource.trialSupported !== false
              } : null
            })
          }
        ]
      });
      const parsed = JSON.parse(raw);
      const subject = sanitizeEmailText(parsed?.subject || fallback.subject).slice(0, 60);
      const text = sanitizeEmailText(parsed?.text || fallback.text).slice(0, 120);
      if (!text || text.length < 18) return fallback;
      // 防御性脱敏：如果误包含供应商真名直接回退安全兜底
      if (resource?.supplierName && text.includes(resource.supplierName)) return fallback;
      return { subject: round > 1 && prevSubject && !subject.startsWith("Re:") ? `Re: ${prevSubject}` : subject, text };
    } catch {
      return fallback;
    }
  }

  async function classifyIncomingReply({ reply, matchedItem }) {
    const local = classifyReplyLocally({ subject: reply.subject, text: reply.text });
    // 明确退订/休假系统自动回复直接走高速规则零延迟
    if (local.category === "opt_out" || local.category === "auto_reply") return local;
    const aiCfg = readAiConfig();
    if (!aiCfg.apiKey) return local;
    try {
      const mailCfg = readMailboxesConfig();
      const sys = [
        "你是算力居间平台的邮件回信分拣官。请阅读客户回信原文，将其严格归类为以下 4 类之一：",
        "1) hot_reply（高意向热复：问价、要配置参数、留微信/电话、约试机、咨询排期或愿意沟通）；",
        "2) deferred（暂缓：目前暂不需要/下季度再看，但未反感）；",
        "3) auto_reply（系统自动回复、休假、退信）；",
        "4) opt_out（明确拒绝、要求退订或不要再发）。",
        "如果是 hot_reply 或 deferred，模仿老板说话风格生成 1 条 ≤110 字的自然口语接招草稿（严禁泄露机房真名/底价，严禁出现“锁货、锁库存、锁量、锁定、保证现货”）。",
        '严格返回 JSON：{ "category": "hot_reply|deferred|auto_reply|opt_out", "reason": "≤35字原因", "suggestedReply": "" }'
      ].join("\n");
      const raw = await callDeepSeek({
        ...aiCfg,
        temperature: 0.25,
        jsonMode: true,
        messages: [
          { role: "system", content: sys },
          {
            role: "user",
            content: JSON.stringify({
              bossStyleSamples: mailCfg.bossStyleSamples.slice(0, 6),
              sentContext: matchedItem ? { company: matchedItem.company, modelText: matchedItem.modelText, subject: matchedItem.subject } : null,
              reply: { from: reply.fromEmail, subject: reply.subject, text: reply.text.slice(0, 800) }
            })
          }
        ]
      });
      const parsed = JSON.parse(raw);
      const validCats = ["hot_reply", "deferred", "auto_reply", "opt_out"];
      const category = validCats.includes(parsed?.category) ? parsed.category : local.category;
      const labelMap = { hot_reply: "高意向热复", deferred: "暂缓需求", auto_reply: "自动回复 / 休假", opt_out: "拒绝 / 退订" };
      return {
        category,
        label: labelMap[category] || local.label,
        reason: sanitizeEmailText(parsed?.reason || local.reason).slice(0, 60),
        suggestedReply: category === "opt_out" || category === "auto_reply"
          ? ""
          : sanitizeEmailText(parsed?.suggestedReply || local.suggestedReply).slice(0, 180)
      };
    } catch {
      return local;
    }
  }

  let mailSendInFlight = false;
  async function processDueOutboundEmails({ bypassWindow = false, bypassInterval = false, maxToSend = 1 } = {}) {
    if (mailSendInFlight) return { ok: true, sentCount: 0, skippedReason: "busy" };
    mailSendInFlight = true;
    try {
      const cfg = readMailboxesConfig();
      const enabledBoxes = (cfg.mailboxes || []).filter((m) => m.enabled !== false && m.email && m.password && m.smtpHost);
      if (enabledBoxes.length === 0) {
        return { ok: true, sentCount: 0, skippedReason: "no_mailbox" };
      }
      if (!bypassWindow && !isWithinWorkdayWindow(new Date())) {
        return { ok: true, sentCount: 0, skippedReason: "outside_workday_window" };
      }
      const nowMs = Date.now();
      const minGapMs = (Number(cfg.minIntervalMinutes) || 3) * 60 * 1000;
      if (!bypassInterval && cfg.lastSendAt && nowMs - new Date(cfg.lastSendAt).getTime() < minGapMs) {
        return { ok: true, sentCount: 0, skippedReason: "rate_interval_cooldown" };
      }

      const todayStr = beijingDate();
      const cap = Number(cfg.dailyCapPerMailbox) || 25;
      const sentResults = [];
      let boxCursor = 0;

      // 先扫描到期任务：已放行首封(approved)、第3天待二轮追(sent_1 且 nextFollowAt<=now)、第7天待三轮收口(sent_2 且 nextFollowAt<=now)
      const snapshot = readEmailsState();
      const optOutSet = new Set((snapshot.optOutEmails || []).map((o) => String(o.email || "").trim().toLowerCase()));
      const dueItems = snapshot.queue.filter((item) => {
        if (!item || !item.toEmail) return false;
        if (optOutSet.has(String(item.toEmail).trim().toLowerCase())) return false;
        if (item.status === "approved") return true;
        if ((item.status === "sent_1" || item.status === "sent_2") && item.nextSendAt && new Date(item.nextSendAt).getTime() <= nowMs) {
          return true;
        }
        return false;
      }).slice(0, Math.max(1, maxToSend));

      for (const target of dueItems) {
        const curState = readEmailsState();
        const todayCounts = curState.dailySendCounts[todayStr] || {};
        // 轮换挑选今日未达上限的发件箱（若为同线程追信，优先使用首封同一个发件箱保持连贯）
        let chosenBox = null;
        if (target.mailboxId) {
          const sameBox = enabledBoxes.find((b) => b.id === target.mailboxId && (Number(todayCounts[b.id]) || 0) < cap);
          if (sameBox) chosenBox = sameBox;
        }
        if (!chosenBox) {
          for (let i = 0; i < enabledBoxes.length; i++) {
            const cand = enabledBoxes[(boxCursor + i) % enabledBoxes.length];
            if ((Number(todayCounts[cand.id]) || 0) < cap) {
              chosenBox = cand;
              boxCursor = (boxCursor + i + 1) % enabledBoxes.length;
              break;
            }
          }
        }
        if (!chosenBox) {
          return { ok: true, sentCount: sentResults.length, sent: sentResults, skippedReason: "daily_cap_reached" };
        }

        const nextRound = target.status === "approved" ? 1 : (target.status === "sent_1" ? 2 : 3);
        let subject = target.subject;
        let text = target.text;
        if (nextRound >= 2) {
          const gen = await generateBossToneDraft({
            lead: {
              nickname: target.company,
              winnerCompany: target.company,
              modelText: target.modelText,
              contactRole: target.contactRole,
              whyNowHook: target.whyNowHook,
              platform: target.channel
            },
            round: nextRound,
            prevSubject: target.subject
          });
          subject = gen.subject;
          text = gen.text;
        }

        try {
          const sendRes = await sendSmtpEmail(chosenBox, {
            to: target.toEmail,
            subject,
            text,
            inReplyTo: nextRound >= 2 ? (target.lastMessageId || "") : "",
            references: nextRound >= 2 ? (target.threadMessageIds || []).join(" ") : ""
          });

          const sentAtIso = new Date().toISOString();
          const randGapMin = (Number(cfg.minIntervalMinutes) || 3) + Math.random() * Math.max(1, (Number(cfg.maxIntervalMinutes) || 8) - (Number(cfg.minIntervalMinutes) || 3));
          // 第 1 轮后 3 天轻追，第 2 轮后 4 天（即第 7 天）礼貌收口，第 3 轮后自动休眠
          const nextSendAt = nextRound === 1
            ? new Date(Date.now() + 3 * 86_400_000).toISOString()
            : (nextRound === 2 ? new Date(Date.now() + 4 * 86_400_000).toISOString() : "");
          const nextStatus = nextRound === 1 ? "sent_1" : (nextRound === 2 ? "sent_2" : "dormant");

          await withMailWriteLock(() => {
            const st = readEmailsState();
            const row = st.queue.find((q) => q.id === target.id);
            if (row) {
              row.status = nextStatus;
              row.round = nextRound;
              row.mailboxId = chosenBox.id;
              row.mailboxEmail = chosenBox.email;
              row.lastMessageId = sendRes.messageId;
              row.threadMessageIds = [...(Array.isArray(row.threadMessageIds) ? row.threadMessageIds : []), sendRes.messageId];
              row.lastSentAt = sentAtIso;
              row.nextSendAt = nextSendAt;
              row.lastError = "";
              row.history = [
                ...(Array.isArray(row.history) ? row.history : []),
                { round: nextRound, subject, text, sentAt: sentAtIso, messageId: sendRes.messageId, mailboxEmail: chosenBox.email }
              ];
            }
            if (!st.dailySendCounts[todayStr]) st.dailySendCounts[todayStr] = {};
            st.dailySendCounts[todayStr][chosenBox.id] = (Number(st.dailySendCounts[todayStr][chosenBox.id]) || 0) + 1;
            saveEmailsState(st);
            const latestCfg = readMailboxesConfig();
            saveMailboxesConfig({ ...latestCfg, lastSendAt: sentAtIso, nextScheduledAt: new Date(Date.now() + randGapMin * 60 * 1000).toISOString() });
          });

          sentResults.push({ id: target.id, toEmail: target.toEmail, round: nextRound, messageId: sendRes.messageId });
        } catch (err) {
          await withMailWriteLock(() => {
            const st = readEmailsState();
            const row = st.queue.find((q) => q.id === target.id);
            if (row) {
              row.lastError = String(err?.message || "发送失败").slice(0, 140);
              if (nextRound === 1) row.status = "failed";
            }
            saveEmailsState(st);
          });
        }
      }

      return { ok: true, sentCount: sentResults.length, sent: sentResults };
    } finally {
      mailSendInFlight = false;
    }
  }

  let mailPollInFlight = false;
  async function pollAllMailboxesForReplies() {
    if (mailPollInFlight) return { ok: true, newRepliesCount: 0, skippedReason: "busy" };
    mailPollInFlight = true;
    try {
      const cfg = readMailboxesConfig();
      const imapBoxes = (cfg.mailboxes || []).filter((m) => m.enabled !== false && m.email && m.password && m.imapHost);
      if (imapBoxes.length === 0) return { ok: true, newRepliesCount: 0, skippedReason: "no_imap_mailbox" };

      const newReplies = [];
      let hotCount = 0;
      const boxHighestUids = {};

      for (const box of imapBoxes) {
        try {
          const fetched = await fetchImapRecentReplies(box, { sinceUid: Number(box.lastImapUid) || 0, maxMessages: 25 });
          boxHighestUids[box.id] = fetched.highestUid;
          const stNow = readEmailsState();
          const seenMsgIds = new Set(stNow.replies.map((r) => r.messageId).filter(Boolean));
          const selfEmail = String(box.email || "").trim().toLowerCase();

          for (const msg of fetched.messages) {
            if (!msg.fromEmail || msg.fromEmail === selfEmail) continue;
            if (msg.messageId && seenMsgIds.has(msg.messageId)) continue;

            // 精准匹配回对应潜客外联记录（优先 In-Reply-To / References 线程匹配，其次收件邮箱匹配）
            const matchedItem = stNow.queue.find((q) => {
              const ids = Array.isArray(q.threadMessageIds) ? q.threadMessageIds : (q.lastMessageId ? [q.lastMessageId] : []);
              if (msg.inReplyTo && ids.some((id) => msg.inReplyTo.includes(id))) return true;
              if (msg.references && ids.some((id) => msg.references.includes(id))) return true;
              return String(q.toEmail || "").trim().toLowerCase() === msg.fromEmail;
            }) || null;

            if (!matchedItem) continue;

            const cls = await classifyIncomingReply({ reply: msg, matchedItem });
            const replyRecord = {
              id: `rep_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
              queueId: matchedItem.id,
              leadId: matchedItem.leadId || "",
              company: matchedItem.company || msg.fromName,
              modelText: matchedItem.modelText || "",
              channel: matchedItem.channel || "",
              mailboxId: box.id,
              mailboxEmail: box.email,
              fromEmail: msg.fromEmail,
              fromName: msg.fromName,
              subject: msg.subject,
              messageId: msg.messageId,
              inReplyTo: msg.inReplyTo,
              text: msg.text,
              snippet: msg.snippet,
              category: cls.category,
              categoryLabel: cls.label,
              aiReason: cls.reason,
              suggestedReply: cls.suggestedReply,
              unread: cls.category === "hot_reply",
              receivedAt: new Date().toISOString()
            };
            newReplies.push({ replyRecord, queueId: matchedItem.id, category: cls.category });
            if (cls.category === "hot_reply") hotCount += 1;
          }
        } catch {
          // 单箱异常不阻断其他邮箱巡检
        }
      }

      await withMailWriteLock(() => {
        const latestCfg = readMailboxesConfig();
        latestCfg.mailboxes = latestCfg.mailboxes.map((b) => (
          boxHighestUids[b.id] != null ? { ...b, lastImapUid: Math.max(Number(b.lastImapUid) || 0, Number(boxHighestUids[b.id]) || 0) } : b
        ));
        latestCfg.lastPollAt = new Date().toISOString();
        saveMailboxesConfig(latestCfg);

        if (newReplies.length > 0) {
          const st = readEmailsState();
          for (const { replyRecord, queueId, category } of newReplies) {
            st.replies.unshift(replyRecord);
            const row = st.queue.find((q) => q.id === queueId);
            if (row) {
              row.lastReplyAt = replyRecord.receivedAt;
              row.lastReplyCategory = category;
              row.lastReplySnippet = replyRecord.snippet;
              if (category === "hot_reply") {
                row.status = "replied_hot";
                row.nextSendAt = "";
              } else if (category === "deferred") {
                row.status = "replied_deferred";
                row.nextSendAt = "";
              } else if (category === "auto_reply") {
                // 休假自动回复：顺延 3 天后再继续原计划追信
                row.nextSendAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
              } else if (category === "opt_out") {
                row.status = "replied_optout";
                row.nextSendAt = "";
                const lower = replyRecord.fromEmail.toLowerCase();
                if (!st.optOutEmails.some((o) => String(o.email || "").toLowerCase() === lower)) {
                  st.optOutEmails.unshift({
                    email: lower,
                    company: row.company || replyRecord.fromName,
                    reason: replyRecord.aiReason || "对方回复退订/不需要",
                    createdAt: replyRecord.receivedAt
                  });
                }
              }
            }
          }
          saveEmailsState(st);
        }
      });

      return { ok: true, newRepliesCount: newReplies.length, hotCount, replies: newReplies.map((x) => x.replyRecord) };
    } finally {
      mailPollInFlight = false;
    }
  }

  const PRIVATE_COMPANY_FOR_ENRICH_RE = /(?:科技有限公司|智能科技有限公司|信息技术有限公司|人工智能有限公司|数据科技有限公司|网络科技有限公司|软件有限公司|电子科技有限公司|云计算有限公司|有限责任公司|股份有限公司|AI 团队|实验室)$/;
  const NON_PRIVATE_ENRICH_EXCLUDE_RE = /(?:中国移动|中国联通|中国电信|通信集团|通信有限公司|广播电视网络|阿里云|腾讯云|华为云|百度智能云|火山引擎|天翼云|移动云|联通云|人民政府|大数据局|发展改革|科技局|财政局|经信局|海关|医院|大学|学院|疾控|气候中心|特检院|规划院)/;

  async function enrichMissingCompanyContacts(leads = [], marketCfg = {}, aiCfg = {}) {
    const targets = leads
      .filter((it) => (!it.phone && !it.email) && it.sourceKind !== "comment")
      .filter((it) => {
        const name = String(it.winnerCompany || it.nickname || "").trim();
        return (name.length >= 4 && PRIVATE_COMPANY_FOR_ENRICH_RE.test(name) && !NON_PRIVATE_ENRICH_EXCLUDE_RE.test(name))
          || Boolean(it.githubOrg);
      })
      .slice(0, 5);

    if (targets.length === 0) return;

    await Promise.all(targets.map((lead) => waterfallEnrichCompanyContact(lead, {
      runUnifiedWebSearch,
      fetchSafeHtml,
      callDeepSeek,
      aiCfg,
      marketCfg,
      buyerOrAgentPhones: lead._buyerOrAgentPhones || []
    })));
  }

  async function discoverRealLeads({ scene = "voucher_table", keyword = "", days = 30, forceRefresh = false } = {}) {
    const normalizedScene = scene === "ai_company" ? "voucher_table" : scene;
    const validDiscoveryScenes = ["voucher_table", "github_ai", "ai_funding_hiring", "bid_winner", "policy_company", "web_buyer", "gov_tender"];
    const cleanScene = validDiscoveryScenes.includes(normalizedScene) ? normalizedScene : "voucher_table";
    const cleanKw = String(keyword || "").trim().slice(0, 40);
    const numDays = Number(days);
    const cleanDays = numDays === 3 ? 3 : (numDays === 7 ? 7 : 30);
    const cacheKey = `${cleanScene}|${cleanKw.toLowerCase()}|${cleanDays}`;

    if (!forceRefresh) {
      const cached = discoverCache.get(cacheKey);
      if (cached && Date.now() - cached.at < DISCOVER_CACHE_TTL_MS) {
        return { ...cached.payload, cached: true, fromCache: true };
      }
    }

    const todayStr = beijingDate();
    const curYear = todayStr.slice(0, 4);
    const isVoucherScene = cleanScene === "voucher_table" || cleanScene === "policy_company";
    const maxAgeDays = isVoucherScene || cleanScene === "ai_funding_hiring"
      ? (cleanDays <= 7 ? 35 : 75)
      : (cleanDays <= 3 ? 7 : (cleanDays <= 7 ? 16 : 45));
    const marketCfg = readMarketState();
    const feedbackBlocks = getFeedbackBlockSets();
    const freshness = cleanDays <= 7 ? "oneWeek" : "oneMonth";
    const rawPool = [];
    let scannedCount = 0;
    let filteredJunkCount = 0;
    let providerUsed = marketCfg.searchProvider || "builtin";

    // 1. 按场景拉取对应水源（重型政采仅保留在手动 gov_tender，默认 4 路全为民营真客水源）
    if (cleanScene === "gov_tender" || cleanScene === "bid_winner") {
      const bidType = cleanScene === "bid_winner" ? 7 : 0;
      const webQueries = buildOutboundDiscoveryQueries(cleanScene, { keyword: cleanKw, year: curYear });
      const ccgpTasks = cleanKw
        ? [
            fetchCcgpCandidates({ kw: cleanKw, bidType, days: cleanDays, pageIndex: 1 }),
            fetchCcgpCandidates({ kw: cleanKw, bidType, days: cleanDays, pageIndex: 2 })
          ]
        : [
            fetchCcgpCandidates({ kw: "算力", bidType, days: cleanDays, pageIndex: 1 }),
            fetchCcgpCandidates({ kw: "算力", bidType, days: cleanDays, pageIndex: 2 }),
            fetchCcgpCandidates({ kw: "智算", bidType, days: cleanDays, pageIndex: 1 }),
            fetchCcgpCandidates({ kw: "GPU", bidType, days: cleanDays, pageIndex: 1 })
          ];

      const [ccgpResults, webRes] = await Promise.all([
        Promise.all(ccgpTasks),
        runUnifiedWebSearch(webQueries[0], marketCfg, { freshness, count: 8 })
      ]);
      const ccgpItems = ccgpResults.flatMap((r) => (Array.isArray(r?.items) ? r.items : []));
      const ccgpRes = { items: ccgpItems };
      providerUsed = ccgpRes.items.length ? `ccgp+${webRes.providerUsed}` : webRes.providerUsed;

      for (const it of ccgpRes.items) {
        scannedCount += 1;
        const isResultNotice = /中标|成交|结果公告|结果公示|废标|终止/.test(it.title);
        if (cleanScene === "gov_tender" && isResultNotice) {
          filteredJunkCount += 1;
          continue;
        }
        if (cleanScene === "bid_winner" && !/中标|成交/.test(it.title)) {
          filteredJunkCount += 1;
          continue;
        }
        if (isStaleDiscoveryItem(it, { maxDays: maxAgeDays, today: todayStr })) {
          filteredJunkCount += 1;
          continue;
        }
        rawPool.push({
          sourceChannel: cleanScene === "bid_winner" ? "中标民营乙方" : "高校科研询价",
          title: it.title,
          url: it.url,
          publishedAt: it.publishedAt,
          buyerHint: it.buyerHint,
          agentHint: it.agentHint || "",
          snippet: it.snippet,
          isOfficialTender: true
        });
      }

      for (const it of webRes.items) {
        scannedCount += 1;
        if (isJunkOrSellerAd(it) || isStaleDiscoveryItem({ ...it, publishedAt: it.pubDate }, { maxDays: maxAgeDays, today: todayStr })) {
          filteredJunkCount += 1;
          continue;
        }
        rawPool.push({
          sourceChannel: cleanScene === "bid_winner" ? "中标民营乙方" : "高校科研询价",
          title: it.title,
          url: it.url,
          publishedAt: it.pubDate || extractLikelyDateFromItem(it),
          buyerHint: "",
          agentHint: "",
          snippet: it.snippet,
          isOfficialTender: /ccgp\.gov\.cn|\.edu\.cn|\.gov\.cn/.test(it.url)
        });
      }
    } else if (cleanScene === "github_ai") {
      const queries = buildOutboundDiscoveryQueries("github_ai", { keyword: cleanKw, year: curYear });
      const ghItems = [];
      for (const q of queries) {
        const webRes = await runUnifiedWebSearch(q, marketCfg, { freshness: "oneMonth", count: 8 });
        providerUsed = webRes.providerUsed;
        for (const it of webRes.items) {
          scannedCount += 1;
          ghItems.push(it);
        }
      }
      const extracted = extractGithubOrgCandidates(ghItems, { today: todayStr })
        .filter((lead) => !isInvalidBrokerageEntity(lead, feedbackBlocks));
      const aiCfg = readAiConfig();
      await enrichMissingCompanyContacts(extracted, marketCfg, aiCfg);
      const payload = {
        ok: true,
        scene: cleanScene,
        provider: providerUsed,
        providerUsed,
        aiFiltered: false,
        scannedCount,
        filteredAdCount: Math.max(0, scannedCount - extracted.length),
        filteredJunkCount: Math.max(0, scannedCount - extracted.length),
        leads: extracted
      };
      discoverCache.set(cacheKey, { at: Date.now(), payload });
      return { ...payload, cached: false, fromCache: false };
    } else {
      const queries = buildOutboundDiscoveryQueries(cleanScene, { keyword: cleanKw, year: curYear });
      const channelLabel = isVoucherScene
        ? "算力券拟申领名单"
        : (cleanScene === "ai_funding_hiring" ? "AI 融资与扩招信号" : "企业公开求租");

      for (const q of queries) {
        const webRes = await runUnifiedWebSearch(q, marketCfg, { freshness, count: 8 });
        providerUsed = webRes.providerUsed;
        for (const it of webRes.items) {
          scannedCount += 1;
          if (isJunkOrSellerAd(it) || isStaleDiscoveryItem({ ...it, publishedAt: it.pubDate }, { maxDays: maxAgeDays, today: todayStr })) {
            filteredJunkCount += 1;
            continue;
          }
          rawPool.push({
            sourceChannel: channelLabel,
            title: it.title,
            url: it.url,
            publishedAt: it.pubDate || extractLikelyDateFromItem(it),
            buyerHint: "",
            agentHint: "",
            snippet: it.snippet,
            isOfficialTender: /ccgp\.gov\.cn|\.edu\.cn|\.gov\.cn/.test(it.url)
          });
        }
      }
    }

    // URL + 项目编号 + 剥离地方转发前缀标题的强去重（彻底杜绝同一中标单出现两条重复卡片）
    const normalizeTenderDedupKey = (title = "") => {
      const cleanT = String(title || "")
        .replace(/^[［\[]\s*[^］\]]{2,24}\s*[］\]]\s*/g, "")
        .replace(/\s+/g, "")
        .trim();
      const projCodeM = cleanT.match(/(?:项目编号|招标编号|采购编号)[:：]?\s*([A-Za-z0-9\-_]{6,32})/i)
        || cleanT.match(/[（(]\s*([A-Za-z]{2,8}\d{4}[A-Za-z0-9\-_]{3,20})\s*[）)]/);
      if (projCodeM) return `code:${projCodeM[1].toUpperCase()}`;
      return `title:${cleanT.slice(0, 46).toLowerCase()}`;
    };
    const isCcgpScene = cleanScene === "bid_winner" || cleanScene === "gov_tender";
    const poolCap = isCcgpScene ? 22 : 10;
    const detailCap = isCcgpScene ? 18 : 8;
    const uniquePool = [];
    const seenUrls = new Set();
    const seenDedupKeys = new Set();
    for (const row of rawPool) {
      const urlKey = row.url || row.title;
      const tenderKey = normalizeTenderDedupKey(row.title);
      if (!urlKey || seenUrls.has(urlKey) || (tenderKey && seenDedupKeys.has(tenderKey))) continue;
      seenUrls.add(urlKey);
      if (tenderKey) seenDedupKeys.add(tenderKey);
      uniquePool.push(row);
      if (uniquePool.length >= poolCap) break;
    }

    // 2. 分批并发抓取详情正文（政采通道扩宽至 18 条，提升单轮真实可打通单量）
    for (let i = 0; i < Math.min(uniquePool.length, detailCap); i += 6) {
      await Promise.all(uniquePool.slice(i, i + 6).map(async (row) => {
        if (!row.url) return;
        const html = await fetchSafeHtml(row.url, 5500);
        if (!html) return;
        const detail = parseTenderDetailHtml(html, row.title);
        if (detail) row.detail = detail;
      }));
    }

    const INVALID_BUYER_TITLE_RE = /^(?:20\d{2}\s*年度?|关于|公示|通知|公告|第[一二三四五六七八九十\d]+批)|(?:拟立项?|拟资助|拟支持|拟入选|拟发放|拟兑现|公示名单|通知公告|管理办法|实施方案|申报指南)$/;
    const GENERIC_TECH_CONCEPT_RE = /(?:大模型|大语言模型|语言模型|语音模型|多模态模型|视觉模型|模型训练|算法模型|算力平台|算力服务|解决方案|算力券|智算券|补贴资金|专项资金)$/;
    const cleanBuyerCandidate = (val) => {
      const s = String(val || "").replace(/\s+/g, " ").trim();
      if (!s || s.length < 3 || /^[A-Za-z0-9_.-]+$/.test(s)) return "";
      if (INVALID_BUYER_TITLE_RE.test(s)) return "";
      if (GENERIC_TECH_CONCEPT_RE.test(s) && !CONCRETE_ORG_SUFFIX_RE.test(s)) return "";
      return s;
    };

    // 3. 抓正文后二次门禁 + 算力券表格逐行裂变（1 份公示表格拆 1~30 家独立民营买家）
    let ruleLeads = [];
    let seqIdx = 0;
    for (let idx = 0; idx < uniquePool.length; idx++) {
      const row = uniquePool[idx];
      const d = row.detail || {};
      const effectivePubDate = d.publishedAt || row.publishedAt || "";
      const combinedSnippet = `${row.snippet || ""} ${d.excerpt || ""}`.trim();

      if (isJunkOrSellerAd({ title: row.title, snippet: combinedSnippet, url: row.url })) {
        filteredJunkCount += 1;
        continue;
      }
      if (isStaleDiscoveryItem({
        publishedAt: effectivePubDate,
        url: row.url,
        title: row.title,
        snippet: combinedSnippet
      }, { maxDays: maxAgeDays, today: todayStr })) {
        filteredJunkCount += 1;
        continue;
      }

      // 算力券拟申领公示：优先走表格逐行裂变器拆出正文表格内的全部民营企业
      if (isVoucherScene && d.tableExcerpt) {
        const splitLeads = splitVoucherTableCompanies(d.tableExcerpt, {
          title: sanitizeForbiddenText(row.title).slice(0, 110),
          url: row.url || "",
          publishedAt: effectivePubDate,
          platform: "算力券拟申领名单",
          isInvalidEntity: (cand) => isInvalidBrokerageEntity(cand, feedbackBlocks)
        });
        if (splitLeads.length > 0) {
          for (const sl of splitLeads) {
            ruleLeads.push({
              ...sl,
              idx: seqIdx++,
              _tableExcerpt: sl.rawText,
              _buyerOrAgentPhones: d.contactPhone ? [d.contactPhone] : []
            });
          }
          continue;
        }
      }

      const validHint = cleanBuyerCandidate(row.buyerHint);
      const titleFallback = row.title
        .replace(/^(?:关于|公示|转发关于|通知|公告)[:：\s]*/, "")
        .replace(/(?:竞争性谈判|竞争性磋商|公开招标|询价公告|采购公告|中标公告|成交公告|结果公告|采购意向公开|算力券|项目).*$/, "")
        .trim()
        .slice(0, 28);

      const leadSubKind = cleanScene === "bid_winner"
        ? "bid_winner"
        : isVoucherScene
          ? (/采购意向/.test(row.title) ? "gov_tender" : "policy_subsidy")
          : cleanScene === "ai_funding_hiring"
            ? "ai_growth"
            : (cleanScene === "gov_tender" || row.isOfficialTender ? "gov_tender" : "enterprise_inquiry");

      const extractedWinnerClean = cleanBuyerCandidate(d.winnerCompany);
      if (cleanScene === "bid_winner") {
        // 中标总包场景严禁把采购甲方高校/医院/机关错标成中标总包
        if (!extractedWinnerClean || /(?:大学|学院|医院|政府|局|委|厅|办|研究院|研究所|中心)$/.test(extractedWinnerClean)) {
          filteredJunkCount += 1;
          continue;
        }
      }
      const cleanTitleFallback = cleanBuyerCandidate(titleFallback);
      const validTitleEntity = cleanTitleFallback && CONCRETE_ORG_SUFFIX_RE.test(cleanTitleFallback) ? cleanTitleFallback : "";
      const unitName = cleanScene === "bid_winner"
        ? extractedWinnerClean
        : isVoucherScene
          ? (cleanBuyerCandidate(d.subsidyCompany) || cleanBuyerCandidate(d.buyerUnit) || validHint || validTitleEntity)
          : (cleanBuyerCandidate(d.subsidyCompany) || cleanBuyerCandidate(d.buyerUnit) || validHint || validTitleEntity);
      if (!unitName) {
        filteredJunkCount += 1;
        continue;
      }

      let daysLeft = null;
      let isExpired = false;
      if (d.deadline) {
        daysLeft = Math.round((new Date(d.deadline + "T00:00:00Z").getTime() - new Date(todayStr + "T00:00:00Z").getTime()) / 86_400_000);
        if (daysLeft < 0) isExpired = true;
      }
      if (isExpired) {
        filteredJunkCount += 1;
        continue;
      }

      const isWinnerOrSubsidy = leadSubKind === "bid_winner" || leadSubKind === "policy_subsidy";
      const cleanTitle = sanitizeForbiddenText(row.title).slice(0, 110);
      const cleanPhone = isWinnerOrSubsidy ? (d.winnerPhone || "") : (d.contactPhone || "");
      const cleanContactName = isWinnerOrSubsidy && !d.winnerPhone ? "" : sanitizeForbiddenText(d.contactName || "");
      const cleanEmail = isWinnerOrSubsidy ? "" : (d.contactEmail || "");
      const whyNowHook = leadSubKind === "bid_winner"
        ? `近期刚中标「${cleanTitle.slice(0, 28)}」，总包方常需外采现成整机配合交付验收`
        : leadSubKind === "policy_subsidy"
          ? `刚入选「${cleanTitle.slice(0, 28)}」，需在额度有效期内对接合规专票机房`
          : leadSubKind === "ai_growth"
            ? `近期公开释放扩招/大模型研发或云排队用卡信号，正处算力扩张窗口期`
            : (row.isOfficialTender ? `公开询价项目（${d.deadline ? `截止 ${d.deadline}` : "近期挂网"}），预算与主体明确` : "近期公开算力询价与比选需求");

      const candidate = {
        idx: seqIdx++,
        sourceKind: (cleanScene === "gov_tender" || (row.isOfficialTender && leadSubKind === "gov_tender")) ? "tender" : "web_lead",
        leadSubKind,
        platform: row.sourceChannel,
        nickname: sanitizeForbiddenText(unitName).slice(0, 60) || "潜在算力采购方",
        buyerUnit: sanitizeForbiddenText(d.buyerUnit || row.buyerHint || "").slice(0, 60),
        winnerCompany: sanitizeForbiddenText(d.winnerCompany || "").slice(0, 60),
        agentName: sanitizeForbiddenText(d.agentName || row.agentHint || "").slice(0, 60),
        title: cleanTitle,
        postTitle: cleanTitle,
        sourceUrl: row.url || "",
        publishedAt: effectivePubDate,
        metaTime: effectivePubDate,
        modelText: sanitizeForbiddenText(d.modelText || cleanKw || "GPU算力服务器"),
        budget: d.budget || null,
        deadline: d.deadline || "",
        daysLeft,
        isExpired: false,
        contactName: cleanContactName,
        phone: cleanPhone,
        contactPhone: cleanPhone,
        phoneVerifiedForWinner: isWinnerOrSubsidy ? Boolean(d.winnerPhone) : Boolean(cleanPhone),
        email: cleanEmail,
        contactEmail: cleanEmail,
        contactRole: "",
        contactSource: "",
        whyNowHook,
        signalChannels: [row.sourceChannel],
        needLevel: (d.budget >= 100000 || cleanPhone || (row.isOfficialTender && leadSubKind === "gov_tender")) ? "high" : "normal",
        reasonWhyReal: whyNowHook.slice(0, 90),
        summary: sanitizeForbiddenText(d.excerpt || row.snippet || row.title).slice(0, 160),
        rawText: sanitizeForbiddenText(d.excerpt || row.snippet || row.title).slice(0, 220),
        _tableExcerpt: d.tableExcerpt || d.excerpt || row.snippet || row.title,
        _buyerOrAgentPhones: d.contactPhone ? [d.contactPhone] : []
      };

      if (isInvalidBrokerageEntity(candidate, feedbackBlocks)) {
        filteredJunkCount += 1;
        continue;
      }

      const reach = evaluateLeadReachability(candidate);
      if (reach.reachabilityLevel === "unreachable") {
        filteredJunkCount += 1;
        continue;
      }
      candidate.reachabilityLevel = reach.reachabilityLevel;
      candidate.reachabilityLabel = isWinnerOrSubsidy && !cleanPhone ? "实名民营·待查官网" : reach.reachabilityLabel;
      ruleLeads.push(candidate);
    }

    // 4. DeepSeek 四关一票否决严审（双路注入：反面错单教训 + 转正式需求正例）
    const aiCfg = readAiConfig();
    let aiFiltered = false;
    if (aiCfg.apiKey && ruleLeads.length > 0) {
      try {
        const sys = [
          "你是算力居间撮合平台的严格线索审核官。我们是「纯居间撮合（客户与机房直签、我们赚服务费、不垫资、不买卖二手/物理硬件）」模式。",
          "请对每条候选线索逐一执行【四关一票否决】，任何一关不通过立即剔除（不要放进 kept 数组）：",
          "【第 1 关·主体身份关】：凡是三大运营商（移动/联通/电信及产业互联网子公司）、云大厂（华为云/阿里云/腾讯云/百度云/火山引擎）、政府发券主管机关（大数据局/发改委/经信/科技/财政）、海关/疾控/气象气候/特检院/规划院、公立医院，以及算力券「供给方/服务商目录」或「拟兑现/结算/报销」名单，一票否决！只保留真正要对外租卡的民营 AI/科技企业、中标民营系统集成商、高校/科研算力租赁课题组。",
          "【第 2 关·采购模式关】：凡是机房精密空调/UPS/供配电/装修维保、纯买断办公电脑/医疗硬件大标、纯软件开发、或政府发券政策通知，一票否决！只留有明显 GPU/算力租用或外采交付空间的真实需求。",
          "【第 3 关·联系方式归属关】：仔细核对 tableExcerpt 里的表格与正文！如果是中标公告，公告末尾「采购人信息/代理机构信息」里的座机是甲方或代理的电话，绝不能算作中标乙方电话，此时 verifiedPhone 必须返回空字符串 \"\"；只有当正文明确写明属于采购人本人（询价公告）或中标乙方自身栏位电话时，才填入 verifiedPhone。",
          "【第 4 关·商机鲜活度关】：必须未过截止日、非陈年旧闻、非卖卡同行软文。",
          "请参考输入里的 recentNegativeFeedback（老板标错的反面教材）同类剔除，并参考 recentPositiveFeedback（老板转成正式需求的成功正例）优先保留类似高价值客户！",
          '严格返回 JSON：{ "kept": [ { "idx": 原序号数字, "buyerName": "真实买方或中标民营企业中文全称（≤30字）", "modelText": "推断所需卡型或算力类型", "verifiedPhone": "核实归属正确的电话，不确定或属甲方代理时必须留空串", "needLevel": "high 或 normal", "whyNowHook": "≤45字可核实的真实今日破冰理由", "reasonWhyReal": "≤45字大白话说明为什么是纯居间可跟的真买方及切入点" } ] }',
          "严禁编造原文没有的电话或预算；严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁词。"
        ].join("\n");
        const compactInput = ruleLeads.slice(0, 24).map((r) => ({
          idx: r.idx,
          leadSubKind: r.leadSubKind,
          title: r.title,
          unit: r.nickname,
          winnerCompany: r.winnerCompany,
          buyerUnit: r.buyerUnit,
          url: r.sourceUrl,
          publishedAt: r.publishedAt,
          budget: r.budget,
          deadline: r.deadline,
          phone: r.phone,
          tableExcerpt: String(r._tableExcerpt || r.summary || "").slice(0, 2500)
        }));
        const rawAi = await callDeepSeek({
          ...aiCfg,
          temperature: 0.1,
          jsonMode: true,
          messages: [
            { role: "system", content: sys },
            {
              role: "user",
              content: JSON.stringify({
                scene: cleanScene,
                recentNegativeFeedback: feedbackBlocks.recentExamples,
                recentPositiveFeedback: feedbackBlocks.recentPositives,
                candidates: compactInput
              })
            }
          ]
        });
        const parsedAi = JSON.parse(rawAi);
        if (Array.isArray(parsedAi?.kept)) {
          const keptMap = new Map(parsedAi.kept.map((k) => [Number(k.idx), k]));
          const beforeLen = ruleLeads.length;
          const nextLeads = [];
          for (const base of ruleLeads) {
            const hit = keptMap.get(base.idx);
            if (!hit) continue;
            const aiBuyer = cleanBuyerCandidate(hit.buyerName);
            const isWinnerOrSub = base.leadSubKind === "bid_winner" || base.leadSubKind === "policy_subsidy";
            const rawAiPhone = String(hit.verifiedPhone || "").trim();
            const safeAiPhone = /^(?:1[3-9]\d{9}|0\d{2,3}-\d{7,8})$/.test(rawAiPhone)
              && !(isWinnerOrSub && base._buyerOrAgentPhones?.includes(rawAiPhone))
              ? rawAiPhone
              : "";
            const nextPhone = isWinnerOrSub
              ? (hit.verifiedPhone !== undefined ? safeAiPhone : base.phone)
              : (safeAiPhone || base.phone);
            const updated = {
              ...base,
              nickname: sanitizeForbiddenText(aiBuyer || base.nickname).slice(0, 60) || base.nickname,
              winnerCompany: isWinnerOrSub && aiBuyer ? sanitizeForbiddenText(aiBuyer).slice(0, 60) : base.winnerCompany,
              modelText: sanitizeForbiddenText(hit.modelText || base.modelText).slice(0, 40) || base.modelText,
              phone: nextPhone,
              contactPhone: nextPhone,
              phoneVerifiedForWinner: Boolean(nextPhone),
              needLevel: hit.needLevel === "high" ? "high" : base.needLevel,
              whyNowHook: sanitizeForbiddenText(hit.whyNowHook || base.whyNowHook || "").slice(0, 80),
              reasonWhyReal: sanitizeForbiddenText(hit.reasonWhyReal || base.reasonWhyReal).slice(0, 90)
            };
            if (isInvalidBrokerageEntity(updated, feedbackBlocks)) continue;
            const reach = evaluateLeadReachability(updated);
            if (reach.reachabilityLevel === "unreachable") continue;
            updated.reachabilityLevel = reach.reachabilityLevel;
            updated.reachabilityLabel = isWinnerOrSub && !nextPhone ? "实名民营·待查官网" : reach.reachabilityLabel;
            nextLeads.push(updated);
          }
          filteredJunkCount += Math.max(0, beforeLen - nextLeads.length);
          ruleLeads = nextLeads;
          aiFiltered = true;
        }
      } catch {
        // AI 超时或失败时平滑保留规则提取结果
      }
    }

    // 5. 三阶瀑布挖决策人直连邮箱与电话（官网 -> GitHub 组织主页 -> 公开招聘）
    await enrichMissingCompanyContacts(ruleLeads, marketCfg, aiCfg);

    // 按直连电话/CTO邮箱 > 临期急单 > 10万+预算大单排序
    ruleLeads.sort((a, b) => {
      const aDirect = a.phone ? 0 : (a.email ? 1 : 2);
      const bDirect = b.phone ? 0 : (b.email ? 1 : 2);
      if (aDirect !== bDirect) return aDirect - bDirect;
      if (a.daysLeft != null && b.daysLeft != null && a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return (Number(b.budget) || 0) - (Number(a.budget) || 0);
    });

    const payload = {
      ok: true,
      scene: cleanScene,
      provider: providerUsed,
      providerUsed,
      aiFiltered,
      scannedCount,
      filteredAdCount: filteredJunkCount,
      filteredJunkCount,
      leads: ruleLeads.map(({ idx: _omit, _tableExcerpt: _omit2, _buyerOrAgentPhones: _omit3, ...rest }) => rest)
    };
    if (discoverCache.size >= 100) {
      const oldestKey = discoverCache.keys().next().value;
      if (oldestKey !== undefined) discoverCache.delete(oldestKey);
    }
    discoverCache.set(cacheKey, { at: Date.now(), payload });
    return { ...payload, cached: false, fromCache: false };
  }

  async function runCargoToBuyerCampaign(resource = {}, { forceRefresh = false } = {}) {
    const strategy = buildCargoToBuyerStrategy(resource);
    const nowIso = new Date().toISOString();
    const collected = [];
    let totalScanned = 0;
    let totalFiltered = 0;

    for (const sc of strategy.scenes) {
      try {
        const res = await discoverRealLeads({
          scene: sc,
          keyword: strategy.keyword,
          days: sc === "voucher_table" || sc === "ai_funding_hiring" ? 30 : 14,
          forceRefresh
        });
        totalScanned += Number(res.scannedCount) || 0;
        totalFiltered += Number(res.filteredJunkCount || res.filteredAdCount) || 0;
        if (Array.isArray(res.leads)) {
          collected.push(...res.leads.slice(0, 8).map((l) => ({
            ...l,
            matchedResourceId: resource.id || "",
            matchedResourceLabel: `${strategy.modelFamily}${strategy.regionText ? ` · ${strategy.regionText}` : ""}`,
            whyNowHook: l.whyNowHook || `定向匹配手头「${strategy.modelFamily}」货源：${strategy.pitchAngle}`
          })));
        }
      } catch {}
    }

    const directContactCount = collected.filter((l) => l.phone || l.email).length;
    const { addedCount, addedItems } = await withPatrolWriteLock(() => mergeIntoPatrolInbox(collected, { origin: "cargo_campaign" }));

    const campaign = {
      id: `cmp_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
      resourceId: String(resource.id || ""),
      resourceLabel: sanitizeForbiddenText(`${resource.modelText || resource.model || strategy.modelFamily}${strategy.regionText ? ` · ${strategy.regionText}` : ""}`).slice(0, 60),
      modelFamily: strategy.modelFamily,
      targetPersona: strategy.targetPersona,
      scenes: strategy.scenes,
      keyword: strategy.keyword,
      pitchAngle: strategy.pitchAngle,
      scannedCount: totalScanned,
      filteredCount: totalFiltered,
      foundCount: collected.length,
      addedCount,
      directContactCount,
      status: "completed",
      createdAt: nowIso
    };

    const savedCampaigns = await withCampaignWriteLock(() => {
      const cur = readOutboundCampaigns();
      return saveOutboundCampaigns({ items: [campaign, ...cur.items].slice(0, 60) });
    });

    return {
      ok: true,
      campaign,
      campaigns: savedCampaigns.items,
      leads: addedItems.length ? addedItems : collected,
      addedCount,
      directContactCount
    };
  }

  function defaultAutoPatrolState() {
    return {
      enabled: true,
      hours: [8, 13],
      scenes: [...DEFAULT_AUTOPATROL_SCENES],
      keyword: "",
      clipToken: crypto.randomBytes(20).toString("hex"),
      lastRunAt: "",
      lastRunSlot: "",
      lastStatus: "",
      lastError: "",
      lastNewCount: 0,
      inbox: [],
      recentExtReplies: [],
      lastExtPatrolSummary: null
    };
  }

  let fallbackClipToken = "";
  function readAutoPatrolState() {
    if (!fs.existsSync(autopatrolFile)) {
      const init = defaultAutoPatrolState();
      if (!fallbackClipToken) fallbackClipToken = init.clipToken;
      init.clipToken = fallbackClipToken;
      return init;
    }
    try {
      const saved = JSON.parse(fs.readFileSync(autopatrolFile, "utf8"));
      const fallback = defaultAutoPatrolState();
      const hours = Array.isArray(saved.hours) && saved.hours.length
        ? [...new Set(saved.hours.map((h) => Number(h)).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))].sort((a, b) => a - b)
        : fallback.hours;
      const validScenes = ["voucher_table", "github_ai", "ai_funding_hiring", "bid_winner", "policy_company", "web_buyer", "gov_tender"];
      const rawScenes = Array.isArray(saved.scenes) && saved.scenes.length ? saved.scenes : fallback.scenes;
      // 若仍是早期默认旧 4 场景组合（含 gov_tender），自动升级换血为 4 路纯民营真客水源
      const isLegacyDefault4 = rawScenes.length === 4
        && rawScenes.includes("gov_tender")
        && rawScenes.includes("web_buyer")
        && rawScenes.includes("policy_company");
      const scenes = isLegacyDefault4
        ? [...DEFAULT_AUTOPATROL_SCENES]
        : [...new Set(rawScenes.map((s) => (s === "ai_company" ? "voucher_table" : s)).filter((s) => validScenes.includes(s)))];
      const clipToken = String(saved.clipToken || "").trim() || fallbackClipToken || fallback.clipToken;
      if (!fallbackClipToken) fallbackClipToken = clipToken;
      const todayStr = beijingDate();
      const feedbackBlocks = getFeedbackBlockSets();
      const rawInbox = Array.isArray(saved.inbox) ? saved.inbox : [];
      const cleanInbox = rawInbox
        .filter((it) => !shouldPurgeInvalidLead(it, { today: todayStr, maxDays: 60, ...feedbackBlocks }))
        .slice(0, 80)
        .map((it) => {
          const nextSummary = cleanNoticeBodyText(it.summary || "");
          const nextRaw = cleanNoticeBodyText(it.rawText || "");
          const fixedDl = extractTenderDeadlineFromText(`${nextRaw} ${nextSummary}`);
          let nextDeadline = it.deadline || "";
          let nextDaysLeft = it.daysLeft ?? null;
          if (fixedDl && (!nextDeadline || nextDeadline < fixedDl)) {
            nextDeadline = fixedDl;
            nextDaysLeft = Math.round((new Date(`${fixedDl}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime()) / 86_400_000);
          }
          // 清洗历史中标/算力券卡片中误带的公告末尾甲方/代理座机
          const isWinnerOrSub = it.leadSubKind === "bid_winner" || it.leadSubKind === "policy_subsidy";
          const rawPhone = String(it.phone || it.contactPhone || "").trim();
          const suspectBuyerLandline = isWinnerOrSub
            && !it.phoneVerifiedForWinner
            && /^0\d{2,3}-\d{7,8}$/.test(rawPhone);
          const nextPhone = suspectBuyerLandline ? "" : rawPhone;
          const nextContactName = suspectBuyerLandline ? "" : (it.contactName || "");
          const nextReachLabel = suspectBuyerLandline ? "实名民营·待查官网" : it.reachabilityLabel;
          const nextReachLevel = suspectBuyerLandline ? "named_entity" : it.reachabilityLevel;
          if (
            nextSummary !== (it.summary || "")
            || nextRaw !== (it.rawText || "")
            || nextDeadline !== (it.deadline || "")
            || suspectBuyerLandline
          ) {
            return {
              ...it,
              summary: nextSummary.slice(0, 160),
              rawText: nextRaw.slice(0, 220),
              deadline: nextDeadline,
              daysLeft: nextDaysLeft,
              phone: nextPhone,
              contactPhone: nextPhone,
              contactName: nextContactName,
              reachabilityLabel: nextReachLabel,
              reachabilityLevel: nextReachLevel
            };
          }
          return it;
        });
      return {
        enabled: saved.enabled !== undefined ? Boolean(saved.enabled) : true,
        hours: hours.length ? hours : fallback.hours,
        scenes: scenes.length ? scenes : fallback.scenes,
        keyword: String(saved.keyword || "").trim().slice(0, 40),
        clipToken,
        lastRunAt: String(saved.lastRunAt || ""),
        lastRunSlot: String(saved.lastRunSlot || ""),
        lastStatus: String(saved.lastStatus || ""),
        lastError: String(saved.lastError || ""),
        lastNewCount: Number(saved.lastNewCount) || 0,
        inbox: cleanInbox,
        recentExtReplies: Array.isArray(saved.recentExtReplies)
          ? saved.recentExtReplies
              .filter((r) => r && typeof r.text === "string" && r.text.trim())
              .slice(0, 20)
          : [],
        lastExtPatrolSummary: saved.lastExtPatrolSummary && typeof saved.lastExtPatrolSummary === "object"
          ? saved.lastExtPatrolSummary
          : null
      };
    } catch {
      return defaultAutoPatrolState();
    }
  }

  function saveAutoPatrolState(next) {
    atomicWriteJson(autopatrolFile, next, 0o600);
    return next;
  }

  function verifyClipToken(req) {
    const authHeader = String(req.headers.authorization || "").trim();
    const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
    if (!bearer) return false;
    const expected = readAutoPatrolState().clipToken;
    if (!expected) return false;
    const a = Buffer.from(bearer);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function clipCorsHeaders(req) {
    const origin = String(req.headers.origin || "").trim();
    if (/^(?:chrome|moz|edge)-extension:\/\//i.test(origin)) {
      return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Vary": "Origin"
      };
    }
    return {};
  }

  function beijingDatePlusDays(days = 0) {
    return new Date(Date.now() + 8 * 3600 * 1000 + Number(days || 0) * 86_400_000).toISOString().slice(0, 10);
  }

  function beijingDateTimeMinute() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  }

  function readStateSnapshotSafe() {
    if (!fs.existsSync(stateFile)) return null;
    try {
      const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      return raw?.state && typeof raw.state === "object" ? raw.state : raw;
    } catch {
      return null;
    }
  }

  function desensitizeRegionForExt(rawRegion = "") {
    const r = String(rawRegion || "").trim();
    if (!r) return "主流算力节点";
    if (/北京|天津|河北|廊坊|张家口|怀来|内蒙|乌兰察布|呼和浩特|山西|大同/.test(r)) return "华北节点";
    if (/上海|江苏|苏州|无锡|昆山|南京|浙江|杭州|宁波|安徽|芜湖|合肥|福建|山东/.test(r)) return "华东节点";
    if (/广东|深圳|广州|东莞|韶关|佛山|香港|广西|海南/.test(r)) return "华南节点";
    if (/四川|成都|重庆|贵州|贵阳|贵安|云南/.test(r)) return "西南节点";
    if (/宁夏|中卫|甘肃|庆阳|青海|新疆|陕西|西安/.test(r)) return "西北节点";
    if (/湖北|武汉|湖南|长沙|河南|郑州|江西/.test(r)) return "华中节点";
    return "合规智算节点";
  }

  function formatDesensitizedRangePrice(resource = {}) {
    const unitPrice = Number(resource.unitPrice || resource.quotePrice || resource.price || 0);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return "";
    const unit = String(resource.priceUnit || resource.unit || "").trim();
    // 严禁把原始拿货底价直接输出，统一按 8%~15% 上浮折算为对外参考活口区间
    const low = unitPrice * 1.08;
    const high = unitPrice * 1.15;
    if (unit.includes("小时") || unit.includes("时") || unitPrice < 100) {
      return `约 ¥${low.toFixed(1)}~${high.toFixed(1)}/${unit || "卡/小时"}起`;
    }
    if (low >= 10000) {
      return `约 ¥${(low / 10000).toFixed(1)}~${(high / 10000).toFixed(1)}万/${unit || "台/月"}起`;
    }
    return `约 ¥${Math.round(low / 100) * 100}~${Math.round(high / 100) * 100}/${unit || "台/月"}起`;
  }

  // 严格脱敏的库存速查：绝不返回供应商名称、机房真名、底价、毛利或内部 ID
  function buildDesensitizedResourceHint(stateObj, modelText = "") {
    const resources = Array.isArray(stateObj?.resources) ? stateObj.resources : [];
    const target = String(modelText || "").trim().toUpperCase();
    const active = resources.filter((r) => {
      if (!r || r.isDemo) return false;
      if (String(r.status || "").includes("不可用") || String(r.status || "").includes("停")) return false;
      const count = Number(r.rentableMachines ?? r.machineCount ?? 1);
      return Number.isFinite(count) ? count > 0 : true;
    });
    const normModel = (r) => `${r.gpuModel || ""} ${r.model || ""} ${r.title || ""} ${r.spec || ""}`.toUpperCase();
    const matched = target
      ? active.filter((r) => {
          const hay = normModel(r);
          return hay.includes(target) || (target === "4090" && hay.includes("4090")) || (target === "910B" && /910B|昇腾/.test(hay));
        })
      : [];
    // 优先整机包月资源
    const sortPref = (a, b) => {
      const aMonthly = /月/.test(String(a.priceUnit || a.unit || "")) ? 1 : 0;
      const bMonthly = /月/.test(String(b.priceUnit || b.unit || "")) ? 1 : 0;
      return bMonthly - aMonthly;
    };
    const pool = matched.length ? [...matched].sort(sortPref) : [];
    const pick = pool[0] || null;
    if (!pick) {
      return {
        hasInventory: false,
        matchedModel: modelText || "",
        region: "",
        priceHint: "",
        invoiceNote: "正规含税专票，支持先测吞吐再定"
      };
    }
    const region = desensitizeRegionForExt(pick.region || pick.city || "");
    const priceHint = formatDesensitizedRangePrice(pick);
    const hasIb = /IB|InfiniBand|RoCE|NVLink/i.test(`${pick.network || ""} ${pick.spec || ""} ${pick.remark || ""}`);
    const invoiceNote = `${hasIb ? "高速互联、" : ""}含税专票包电，可先远程测脚本`;
    return {
      hasInventory: true,
      matchedModel: String(pick.gpuModel || pick.model || modelText || "").trim().slice(0, 32),
      region,
      priceHint,
      invoiceNote
    };
  }

  function computeReplySimilarity(a = "", b = "") {
    const s1 = String(a || "").replace(/\s+/g, "");
    const s2 = String(b || "").replace(/\s+/g, "");
    if (!s1 || !s2) return 0;
    if (s1 === s2) return 1;
    let score = s1.slice(0, 6) === s2.slice(0, 6) ? 0.55 : 0;
    const grams = new Set();
    for (let i = 0; i < s1.length - 1; i++) grams.add(s1.slice(i, i + 2));
    if (!grams.size) return score;
    let hit = 0;
    for (let i = 0; i < s2.length - 1; i++) {
      if (grams.has(s2.slice(i, i + 2))) hit += 1;
    }
    return Math.min(1, score + hit / Math.max(grams.size, 1));
  }

  function stripSensitiveReplyLeaks(raw = "") {
    let text = sanitizeForbiddenText(String(raw || ""))
      .replace(/[\r\n]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/(?:微信|vx|wx|V信|加我|电话|手机号|企微)\s*[:：]?\s*[A-Za-z0-9_-]{5,}/gi, "私信细聊")
      .replace(/1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/g, "")
      .trim();
    return text.slice(0, 110);
  }

  function buildLocalAntiFoldReply({ platform = "", commentText = "", modelText = "", inventoryHint = {}, recentReplies = [], bossStyleSamples = [] } = {}) {
    const model = modelText || inventoryHint.matchedModel || "多卡整机";
    const regionPart = inventoryHint.region ? `${inventoryHint.region}` : "华东/华北合规节点";
    const pricePart = inventoryHint.priceHint ? `近期行情大概${inventoryHint.priceHint}` : "按卡数和租期阶梯谈";
    const isTraining = /训|微调|多机|集群|预训练|DeepSeek|大模型/i.test(commentText);
    const isInference = /推理|并发|部署|API|在线/i.test(commentText);
    const sceneTip = isTraining ? "多机互联和显存带宽得先实测" : isInference ? "推理主要看显存和稳定带宽" : "具体看你们卡数和租期";
    const bossTag = bossStyleSamples.length > 0 && /不走虚|实报|实价|哥们|老铁/.test(bossStyleSamples.join(" "))
      ? "不走虚的，"
      : "";

    const candidates = [
      `${model}目前${regionPart}排期还算宽裕，${pricePart}，含专票包电，可以先远程跑脚本看实测吞吐。你们大概几卡、租多久？`,
      `看你在找${model}，${sceneTip}。${bossTag}最近${pricePart}，开正规专票，有需要我按你卡数拉个实盘对比表参考下。`,
      `${model}这块建议先核清楚是否含电和互联规格，免得后期踩坑。${regionPart}这边${pricePart}，能先测环境再拍板，打算用多久？`,
      `近期${model}价格波动不大，${pricePart}（专票包电口径）。${bossTag}如果这周要起项目，发我卡数和节点偏好，给你核个直连实价。`,
      `跑${isTraining ? "训练" : isInference ? "推理" : "算力"}用${model}的话，${regionPart}排期挺稳，支持先压测再签。你们是按月还是长租？我帮你对照下配置。`,
      `${model}选整机别只看单卡报价，电费和网络带宽差不少。${bossTag}我们手头${regionPart}${pricePart}，方便的话私下发你脱敏配置单比比。`
    ];

    const recentTexts = (Array.isArray(recentReplies) ? recentReplies : [])
      .map((r) => (typeof r === "string" ? r : String(r?.text || "")))
      .filter(Boolean);

    let best = candidates[0];
    let lowestSim = Infinity;
    candidates.forEach((cand, idx) => {
      const maxSim = recentTexts.reduce((acc, prev) => Math.max(acc, computeReplySimilarity(cand, prev)), 0);
      // 轻微错峰，避免无历史时每次固定选第 0 条
      const tieBreak = recentTexts.length === 0 ? ((platform.length + commentText.length + idx) % candidates.length) * 0.001 : idx * 0.0001;
      if (maxSim + tieBreak < lowestSim) {
        lowestSim = maxSim + tieBreak;
        best = cand;
      }
    });
    return stripSensitiveReplyLeaks(best);
  }

  async function generateExtQuickReply({ platform = "", postTitle = "", commentText = "", nickname = "", modelHint = "", avoidText = "" } = {}) {
    const combinedText = `${commentText} ${postTitle} ${modelHint}`;
    const detectedModel = String(modelHint || "").trim() || (combinedText.match(CLIP_MODEL_RE) || [])[1] || "";
    const stateObj = readStateSnapshotSafe();
    const inventoryHint = buildDesensitizedResourceHint(stateObj, detectedModel);
    const mailCfg = readMailboxesConfig();
    const bossStyleSamples = Array.isArray(mailCfg.bossStyleSamples) ? mailCfg.bossStyleSamples.slice(0, 8) : [];
    const patrol = readAutoPatrolState();
    const recentReplies = [
      ...(avoidText ? [{ text: avoidText }] : []),
      ...(Array.isArray(patrol.recentExtReplies) ? patrol.recentExtReplies : [])
    ].slice(0, 20);

    let replyText = buildLocalAntiFoldReply({
      platform,
      commentText,
      modelText: detectedModel,
      inventoryHint,
      recentReplies,
      bossStyleSamples
    });
    let aiPowered = false;

    const aiCfg = readAiConfig();
    if (aiCfg.apiKey && commentText.trim()) {
      try {
        const sys = [
          "你是算力居间老板本人，正在小红书/知乎/贴吧评论区顺手回复一条问卡/问价的评论。",
          "硬性要求：",
          "1. 字数严格控制在 35~75 字之间，像真人内行随口答疑，自然口语，严禁出现“您好、我们公司、专业提供、欢迎咨询”等客服推销腔；",
          "2. 严禁泄露任何上游机房真名、供应商名称或拿货底价，价格只说参考区间活口或按租期核实价；",
          "3. 严禁出现微信号、手机号、二维码引导（防平台折叠/封号），可自然问一句卡数/租期或引导站内私信；",
          "4. 严禁出现“锁货、锁库存、锁量、锁定、保证现货”等 5 个违禁词；",
          "5. 绝对不能与下方 recentReplies 中的任何一条句式或开头雷同（防止被评论区折叠）；",
          "6. 如果提供了 bossStyleSamples，尽量贴近老板本人的说话口吻和节奏。",
          '严格返回 JSON：{ "replyText": "35~75字防折叠真人短评" }'
        ].join("\n");
        const rawAi = await callDeepSeek({
          ...aiCfg,
          temperature: 0.72,
          jsonMode: true,
          messages: [
            { role: "system", content: sys },
            {
              role: "user",
              content: JSON.stringify({
                platform,
                postTitle: String(postTitle || "").slice(0, 80),
                buyerNickname: String(nickname || "").slice(0, 30),
                buyerComment: String(commentText || "").slice(0, 240),
                detectedModel: detectedModel || inventoryHint.matchedModel || "",
                desensitizedInventory: inventoryHint,
                bossStyleSamples,
                recentReplies: recentReplies.slice(0, 12).map((r) => (typeof r === "string" ? r : r.text))
              })
            }
          ]
        });
        const parsed = JSON.parse(rawAi);
        const candidate = stripSensitiveReplyLeaks(parsed?.replyText || "");
        if (candidate.length >= 16) {
          replyText = candidate;
          aiPowered = true;
        }
      } catch {
        // AI 超时或失败平滑回退本地差异化模板
      }
    }

    return {
      replyText,
      matchedModel: detectedModel || inventoryHint.matchedModel || "",
      hasInventory: Boolean(inventoryHint.hasInventory),
      regionHint: inventoryHint.region || "",
      priceHint: inventoryHint.priceHint || "",
      invoiceNote: inventoryHint.invoiceNote || "",
      styleApplied: bossStyleSamples.length > 0,
      aiPowered,
      antiFoldTip: "100% 人工 Ctrl+V 粘贴回复，已自动避开近 20 条句式雷同且绝不含机房真名/底价"
    };
  }

  function mergeIntoPatrolInbox(newLeads = [], { origin = "auto_patrol" } = {}) {
    const prev = readAutoPatrolState();
    const existing = Array.isArray(prev.inbox) ? [...prev.inbox] : [];
    const nowIso = new Date().toISOString();
    const prepared = (Array.isArray(newLeads) ? newLeads : [])
      .filter((lead) => lead && typeof lead === "object")
      .map((lead) => ({
        ...lead,
        inboxId: lead.inboxId || `inb_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
        origin,
        isNewArrival: true,
        collectedAt: nowIso
      }));

    // 跨渠道同公司/同微信号/同手机/同企业域名自动合档升温
    const { leads: mergedAll, addedCount } = mergeCrossChannelLeads(existing, prepared);
    const trimmed = mergedAll.slice(0, 100);
    const addedItems = trimmed.filter((it) => it.collectedAt === nowIso);
    const saved = saveAutoPatrolState({ ...prev, inbox: trimmed });
    return { saved, addedCount, addedItems };
  }

  let autoPatrolPromise = null;
  async function runAutoPatrolSweep({ forceRefresh = false } = {}) {
    if (autoPatrolPromise) return autoPatrolPromise;
    autoPatrolPromise = (async () => {
      const prev = readAutoPatrolState();
      const nowIso = new Date().toISOString();
      const nowBj = new Date(Date.now() + 8 * 3600 * 1000);
      const slot = `${nowBj.toISOString().slice(0, 10)}@${nowBj.getUTCHours()}`;
      const collected = [];
      let totalScanned = 0;
      let totalFiltered = 0;
      const scenes = prev.scenes.length ? prev.scenes : [...DEFAULT_AUTOPATROL_SCENES];
      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        try {
          const res = await discoverRealLeads({
            scene: sc,
            keyword: prev.keyword,
            days: sc === "voucher_table" || sc === "policy_company" || sc === "ai_funding_hiring" ? 30 : 14,
            forceRefresh
          });
          totalScanned += Number(res.scannedCount) || 0;
          totalFiltered += Number(res.filteredAdCount) || 0;
          if (Array.isArray(res.leads)) {
            collected.push(...res.leads.slice(0, sc === "voucher_table" ? 12 : 6));
          }
        } catch {}
        if (i < scenes.length - 1) {
          await new Promise((r) => setTimeout(r, 900));
        }
      }
      // 同步顺手跑一轮上游 3 路公开寻源（算力券白名单 + 硬核 IDC 论坛 + 智算中心招商）
      try {
        const upRes = await runUpstreamDiscoverySweep({
          keyword: prev.keyword,
          marketCfg: readMarketState(),
          aiCfg: readAiConfig(),
          runUnifiedWebSearch,
          fetchSafeHtml,
          fetchCcgpCandidates,
          extractHtmlTablePreservingText,
          callDeepSeek,
          blockedNames: getFeedbackBlockSets().blockedNames,
          existingLibraryKeys: buildExistingLibraryKeySet(readStateSnapshotSafe() || {}),
          today: beijingDate()
        });
        totalScanned += Number(upRes.scannedCount) || 0;
        totalFiltered += Number(upRes.filteredCount) || 0;
        if (Array.isArray(upRes.leads)) {
          collected.push(...upRes.leads.slice(0, 15));
        }
      } catch {}
      const { saved, addedCount } = await withPatrolWriteLock(() => {
        const merged = mergeIntoPatrolInbox(collected, { origin: "auto_patrol" });
        const finalState = saveAutoPatrolState({
          ...merged.saved,
          lastRunAt: nowIso,
          lastRunSlot: slot,
          lastStatus: "ok",
          lastError: "",
          lastNewCount: merged.addedCount
        });
        return { saved: finalState, addedCount: merged.addedCount };
      });
      return {
        ok: true,
        addedCount,
        totalScanned,
        totalFiltered,
        state: saved
      };
    })();
    try {
      return await autoPatrolPromise;
    } finally {
      autoPatrolPromise = null;
    }
  }

  let marketSyncPromise = null;
  async function runMarketPriceSync() {
    if (marketSyncPromise) return marketSyncPromise;
    marketSyncPromise = (async () => {
      const prev = readMarketState();
      const nowIso = new Date().toISOString();
      const aiCfg = readAiConfig();
      if (!aiCfg.apiKey) {
        const msg = "请先在「系统设置 → AI 助手设置」配置 DeepSeek API Key";
        saveMarketState({ ...prev, lastRunAt: nowIso, lastStatus: "error", lastError: msg });
        throw new Error(msg);
      }

      const { snippets, text } = await fetchMarketSnippets(prev);
      if (snippets.length === 0) {
        const msg = "未获取到有效全网行情素材，请检查网络连通性或配置搜索 API Key";
        saveMarketState({ ...prev, lastRunAt: nowIso, lastStatus: "error", lastError: msg, lastSnippetsCount: 0 });
        throw new Error(msg);
      }

      const sysPrompt = [
        "你是算力居间交易台的行情整理助手。请严格仅根据提供的最新公开联网搜索素材，提取主流 GPU / 国产算力服务器的 8 卡整机市场参考月租（元/台/月，纯数字）。",
        "规则要求：",
        "1. 每条建议包含字段：key（必须严格从标准机型列表选取）、model（机型名称）、monthlyRef（8卡整机参考月租纯数字）、low（区间下限纯数字）、high（区间上限纯数字）、trend（仅限：微涨、持平、微跌）、sourceNote（简短来源依据，不超过30字）。",
        "2. 素材中没有明确价格依据的机型不要编造，直接省略。",
        "3. 严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁表述。",
        '4. 严格返回 JSON：{ "suggestions": [ ... ] }'
      ].join("\n");

      const userPrompt = [
        "标准机型 key 映射列表：",
        MARKET_MODEL_CATALOG.map((m) => `- ${m.key}: ${m.model}`).join("\n"),
        "",
        "最新联网搜索素材：",
        text
      ].join("\n");

      let rawText = "";
      try {
        rawText = await callDeepSeek({
          ...aiCfg,
          temperature: 0.1,
          jsonMode: true,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt }
          ]
        });
      } catch (err) {
        const msg = err?.name === "AbortError" ? "DeepSeek 汇总行情超时，请稍后重试" : (err?.message || "DeepSeek 汇总行情失败");
        saveMarketState({ ...prev, lastRunAt: nowIso, lastStatus: "error", lastError: msg, lastSnippetsCount: snippets.length });
        throw new Error(msg);
      }

      let parsed = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const msg = "AI 返回行情 JSON 格式异常，请重试";
        saveMarketState({ ...prev, lastRunAt: nowIso, lastStatus: "error", lastError: msg, lastSnippetsCount: snippets.length });
        throw new Error(msg);
      }

      const suggestions = sanitizeMarketSuggestions(parsed?.suggestions);
      const next = await withMarketWriteLock(() => {
        const latest = readMarketState();
        return saveMarketState({
          ...latest,
          lastRunAt: nowIso,
          lastRunDate: beijingDate(),
          lastStatus: "ok",
          lastError: "",
          lastSnippetsCount: snippets.length,
          pendingSuggestions: suggestions
        });
      });
      return sanitizeMarketState(next);
    })();

    try {
      return await marketSyncPromise;
    } finally {
      marketSyncPromise = null;
    }
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });
  if (!fs.existsSync(autopatrolFile)) {
    try { atomicWriteJson(autopatrolFile, defaultAutoPatrolState(), 0o600); } catch {}
  }

  function loadOrInitAuth() {
    if (fs.existsSync(authFile)) {
      return JSON.parse(fs.readFileSync(authFile, "utf8"));
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const secret = options.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
    const auth = {
      username: adminUser,
      salt,
      passwordHash: hashPassword(initialPass, salt),
      sessionSecret: secret,
      defaultPassword: initialPass === "Suanli@2026",
      updatedAt: new Date().toISOString()
    };
    atomicWriteJson(authFile, auth, 0o600);
    return auth;
  }

  let auth = loadOrInitAuth();
  if (auth.tokenVersion == null) auth.tokenVersion = 0;

  // 登录限流：同一 IP 15 分钟内最多 10 次失败（上限 2000 个 IP 键防止内存膨胀）
  const loginAttempts = new Map();
  function loginBlocked(ip) {
    const nowMs = Date.now();
    for (const [k, v] of loginAttempts.entries()) {
      if (nowMs > v.resetAt) loginAttempts.delete(k);
    }
    const rec = loginAttempts.get(ip);
    if (!rec || nowMs > rec.resetAt) {
      if (loginAttempts.size >= 2000) {
        const oldestKey = loginAttempts.keys().next().value;
        if (oldestKey !== undefined) loginAttempts.delete(oldestKey);
      }
      loginAttempts.set(ip, { count: 0, resetAt: nowMs + 15 * 60 * 1000 });
      return false;
    }
    return rec.count >= 10;
  }
  function loginFailed(ip) {
    const rec = loginAttempts.get(ip);
    if (rec) rec.count += 1;
  }

  // AI 接口每分钟调用限流
  const aiRateLimit = Number(options.aiRateLimitPerMinute ?? 30);
  const aiCallsWindow = [];
  function checkAiRateLimit() {
    if (!(aiRateLimit > 0)) return false;
    const nowMs = Date.now();
    while (aiCallsWindow.length && nowMs - aiCallsWindow[0] > 60_000) {
      aiCallsWindow.shift();
    }
    if (aiCallsWindow.length >= aiRateLimit) return true;
    aiCallsWindow.push(nowMs);
    return false;
  }

  // 轻量滑动窗口速率限制器（按 IP 隔离，上限 2000 键）
  function createRateLimiter(limit, windowMs = 60_000) {
    const buckets = new Map();
    return (key) => {
      if (!(limit > 0)) return false;
      const nowMs = Date.now();
      for (const [k, arr] of buckets.entries()) {
        const fresh = arr.filter((t) => nowMs - t <= windowMs);
        if (fresh.length) buckets.set(k, fresh);
        else buckets.delete(k);
      }
      const list = buckets.get(key) || [];
      if (list.length >= limit) return true;
      if (!buckets.has(key) && buckets.size >= 2000) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      list.push(nowMs);
      buckets.set(key, list);
      return false;
    };
  }
  const checkPasswordRateLimit = createRateLimiter(Number(options.passwordRateLimitPerMinute ?? 10));
  const checkMarketSyncRateLimit = createRateLimiter(Number(options.marketSyncRateLimitPerMinute ?? 6));
  const checkUploadRateLimit = createRateLimiter(Number(options.uploadRateLimitPerMinute ?? 30));
  const checkClipRateLimit = createRateLimiter(Number(options.clipRateLimitPerMinute ?? 60));

  // 各核心 JSON 落盘串行队列，防止并发请求覆盖/损坏
  let stateWriteChain = Promise.resolve();
  function withStateWriteLock(fn) {
    const next = stateWriteChain.then(fn, fn);
    stateWriteChain = next.catch(() => {});
    return next;
  }

  let marketWriteChain = Promise.resolve();
  function withMarketWriteLock(fn) {
    const next = marketWriteChain.then(fn, fn);
    marketWriteChain = next.catch(() => {});
    return next;
  }

  let patrolWriteChain = Promise.resolve();
  function withPatrolWriteLock(fn) {
    const next = patrolWriteChain.then(fn, fn);
    patrolWriteChain = next.catch(() => {});
    return next;
  }

  let feedbackWriteChain = Promise.resolve();
  function withFeedbackWriteLock(fn) {
    const next = feedbackWriteChain.then(fn, fn);
    feedbackWriteChain = next.catch(() => {});
    return next;
  }

  let campaignWriteChain = Promise.resolve();
  function withCampaignWriteLock(fn) {
    const next = campaignWriteChain.then(fn, fn);
    campaignWriteChain = next.catch(() => {});
    return next;
  }

  let publicProjectsWriteChain = Promise.resolve();
  let publicProjectsIndexCache = null;
  function withPublicProjectsLock(fn) {
    const next = publicProjectsWriteChain.then(fn, fn);
    publicProjectsWriteChain = next.catch(() => {});
    return next;
  }
  function readPublicProjectsStore() {
    if (!fs.existsSync(publicProjectsFile)) {
      const empty = createEmptyPublicProjectsStore();
      publicProjectsIndexCache = buildPublicProjectIndexes(empty);
      return empty;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(publicProjectsFile, "utf8"));
      const normalized = normalizePublicProjectsStore(parsed);
      publicProjectsIndexCache = buildPublicProjectIndexes(normalized);
      return normalized;
    } catch {
      const empty = createEmptyPublicProjectsStore();
      publicProjectsIndexCache = buildPublicProjectIndexes(empty);
      return empty;
    }
  }
  function savePublicProjectsStore(store) {
    const clean = normalizePublicProjectsStore(store);
    atomicWriteJson(publicProjectsFile, clean, 0o600);
    publicProjectsIndexCache = buildPublicProjectIndexes(clean);
    return clean;
  }
  function getActiveDemandsForPublicProjects() {
    try {
      const snap = readStateSnapshotSafe();
      const list = Array.isArray(snap?.demands) ? snap.demands : [];
      return list.filter((d) => d && !d.isDemo && !["已转撮合单", "无效·暂停", "已关闭"].includes(d.status || ""));
    } catch {
      return [];
    }
  }

  let mailWriteChain = Promise.resolve();
  function withMailWriteLock(fn) {
    const next = mailWriteChain.then(fn, fn);
    mailWriteChain = next.catch(() => {});
    return next;
  }

  // uploads/cleanup 串行锁，防止并发清理竞争
  let uploadCleanupChain = Promise.resolve();
  function withUploadCleanupLock(fn) {
    const next = uploadCleanupChain.then(fn, fn);
    uploadCleanupChain = next.catch(() => {});
    return next;
  }

  let stateRevCache = null;
  function getCachedStateRev() {
    if (stateRevCache) return stateRevCache;
    if (!fs.existsSync(stateFile)) {
      stateRevCache = { exists: false, rev: 0, updatedAt: null };
      return stateRevCache;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      stateRevCache = { exists: true, rev: Number(raw.rev) || 0, updatedAt: raw.updatedAt || null };
      return stateRevCache;
    } catch {
      return { exists: false, rev: 0, updatedAt: null };
    }
  }

  function runUploadCleanup() {
    return withUploadCleanupLock(() => {
      const minAgeMs = Number(options.uploadCleanupMinAgeMs ?? 24 * 3600 * 1000);
      const referenced = new Set();
      const collectRefs = (raw) => {
        if (!raw) return;
        const re = /\/api\/uploads\/([a-zA-Z0-9._-]+)/g;
        let m;
        while ((m = re.exec(raw)) !== null) {
          referenced.add(m[1]);
        }
      };
      if (fs.existsSync(stateFile)) {
        try { collectRefs(fs.readFileSync(stateFile, "utf8")); } catch {}
      }
      if (fs.existsSync(backupDir)) {
        for (const bName of fs.readdirSync(backupDir)) {
          if (!bName.endsWith(".json")) continue;
          try { collectRefs(fs.readFileSync(path.join(backupDir, bName), "utf8")); } catch {}
        }
      }
      const files = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];
      let scanned = 0;
      let removed = 0;
      let freedBytes = 0;
      let keptRecent = 0;
      const nowMs = Date.now();
      for (const name of files) {
        if (!/^[a-zA-Z0-9._-]+$/.test(name) || name.endsWith(".tmp")) continue;
        const full = path.join(uploadsDir, name);
        let st;
        try {
          st = fs.statSync(full);
        } catch {
          continue;
        }
        if (!st.isFile()) continue;
        scanned += 1;
        if (referenced.has(name)) continue;
        if (minAgeMs > 0 && nowMs - st.mtimeMs < minAgeMs) {
          keptRecent += 1;
          continue;
        }
        try {
          fs.unlinkSync(full);
          removed += 1;
          freedBytes += st.size;
        } catch {}
      }
      return { ok: true, scanned, removed, freedBytes, keptRecent };
    });
  }

  function bumpTokenVersion() {
    auth = { ...auth, tokenVersion: (auth.tokenVersion || 0) + 1 };
    atomicWriteJson(authFile, auth, 0o600);
  }

  const beijingDate = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const rollingBackupMinIntervalMs = Number(options.rollingBackupMinIntervalMs ?? 10 * 60 * 1000);
  let lastRollingBackupAt = 0;

  function writeBackups(prevRecord, newRecord, { forceRolling = false } = {}) {
    try {
      // 滚动快照按节流间隔写入（默认至少隔 10 分钟一份，防止频繁自动同步 1 小时冲刷光 20 份历史）
      const nowMs = Date.now();
      if (prevRecord && (forceRolling || lastRollingBackupAt === 0 || nowMs - lastRollingBackupAt >= rollingBackupMinIntervalMs)) {
        const stamp = new Date(nowMs).toISOString().replace(/[:.]/g, "-");
        atomicWriteJson(path.join(backupDir, `prev-${stamp}.json`), prevRecord);
        lastRollingBackupAt = nowMs;
        const prevs = fs.readdirSync(backupDir).filter((f) => f.startsWith("prev-")).sort();
        while (prevs.length > 20) {
          try { fs.unlinkSync(path.join(backupDir, prevs.shift())); } catch {}
        }
      }
      // 每日备份按北京时间换日，始终保留当天最新一次保存
      atomicWriteJson(path.join(backupDir, `${beijingDate()}.json`), newRecord);
      const days = fs.readdirSync(backupDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
      while (days.length > 30) {
        try { fs.unlinkSync(path.join(backupDir, days.shift())); } catch {}
      }
    } catch (err) {
      console.error("[suanli-platform] backup write warning:", err?.message || err);
    }
  }

  function makeCookieHeader(token, maxAgeSeconds) {
    const parts = [
      `${COOKIE_NAME}=${encodeURIComponent(token)}`,
      "HttpOnly",
      "Path=/",
      "SameSite=Lax",
      `Max-Age=${maxAgeSeconds}`
    ];
    if (cookieSecure) parts.push("Secure");
    return parts.join("; ");
  }

  function getSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const session = verifySession(cookies[COOKIE_NAME], auth.sessionSecret);
    if (!session) return null;
    if (Number(session.ver || 0) !== Number(auth.tokenVersion || 0)) return null;
    return session;
  }

  const server = http.createServer(async (req, res) => {
    try {
      res._acceptsGzip = /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""));
      const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = urlObj.pathname;
      if (pathname === "/api/health" && req.method === "GET") {
        try {
          fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
          return sendJson(res, 200, { ok: true, mode: "cloud", uptimeSec: Math.floor(process.uptime()) });
        } catch {
          return sendJson(res, 503, { ok: false, error: "数据目录不可读写" });
        }
      }

      if (pathname.startsWith("/api/") && isCrossSiteMutationRequest(req, pathname)) {
        return sendJson(res, 403, { error: "拒绝跨站写请求（Origin / Fetch-Site 校验未通过）" });
      }

      if (pathname === "/api/auth/me" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 200, { authenticated: false });
        return sendJson(res, 200, {
          authenticated: true,
          username: session.username,
          defaultPassword: Boolean(auth.defaultPassword)
        });
      }

      if (pathname === "/api/auth/login" && req.method === "POST") {
        const ip = getClientIp(req);
        if (loginBlocked(ip)) {
          return sendJson(res, 429, { error: "尝试过于频繁，请 15 分钟后再试" });
        }
        const body = await readJsonBody(req);
        const u = String(body.username || "").trim();
        const p = String(body.password || "");
        if (u !== auth.username || !verifyPassword(p, auth.salt, auth.passwordHash)) {
          loginFailed(ip);
          return sendJson(res, 401, { error: "账号或密码错误" });
        }
        loginAttempts.delete(ip);
        const token = signSession({ username: auth.username, exp: Date.now() + 7 * 86400 * 1000, ver: auth.tokenVersion || 0 }, auth.sessionSecret);
        return sendJson(
          res,
          200,
          { ok: true, username: auth.username, defaultPassword: Boolean(auth.defaultPassword) },
          { "Set-Cookie": makeCookieHeader(token, 7 * 86400) }
        );
      }

      if (pathname === "/api/auth/logout" && req.method === "POST") {
        const session = getSession(req);
        if (session) bumpTokenVersion();
        return sendJson(res, 200, { ok: true }, { "Set-Cookie": makeCookieHeader("", 0) });
      }

      if (pathname === "/api/auth/password" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "请先登录" });
        if (checkPasswordRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "修改密码过于频繁，请 1 分钟后再试" });
        }
        const body = await readJsonBody(req);
        const oldPass = String(body.oldPassword || "");
        const newPass = String(body.newPassword || "");
        if (!verifyPassword(oldPass, auth.salt, auth.passwordHash)) {
          return sendJson(res, 400, { error: "原密码不正确" });
        }
        if (newPass.length < 6) {
          return sendJson(res, 400, { error: "新密码至少需要 6 位" });
        }
        const newSalt = crypto.randomBytes(16).toString("hex");
        auth = {
          ...auth,
          salt: newSalt,
          passwordHash: hashPassword(newPass, newSalt),
          defaultPassword: false,
          tokenVersion: (auth.tokenVersion || 0) + 1,
          updatedAt: new Date().toISOString()
        };
        atomicWriteJson(authFile, auth, 0o600);
        const newToken = signSession({ username: auth.username, exp: Date.now() + 7 * 86400 * 1000, ver: auth.tokenVersion }, auth.sessionSecret);
        return sendJson(res, 200, { ok: true }, { "Set-Cookie": makeCookieHeader(newToken, 7 * 86400) });
      }

      if (pathname === "/api/state/rev" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        return sendJson(res, 200, getCachedStateRev());
      }

      if (pathname === "/api/backups" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (!fs.existsSync(backupDir)) {
          return sendJson(res, 200, { ok: true, backups: [] });
        }
        const files = fs.readdirSync(backupDir).filter((f) => f.endsWith(".json"));
        const backups = files.map((name) => {
          const stat = fs.statSync(path.join(backupDir, name));
          return {
            name,
            type: name.startsWith("prev-") ? "rolling" : "daily",
            size: stat.size,
            mtime: stat.mtime.toISOString(),
            mtimeMs: stat.mtimeMs
          };
        }).sort((a, b) => b.mtimeMs - a.mtimeMs).map(({ mtimeMs, ...rest }) => rest);
        return sendJson(res, 200, { ok: true, backups });
      }

      if (pathname === "/api/backups/restore" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req);
        const name = String(body.name || "").trim();
        if (!name || name.includes("/") || name.includes("\\") || name.includes("..") || !/^[a-zA-Z0-9._-]+\.json$/.test(name)) {
          return sendJson(res, 403, { error: "Forbidden" });
        }
        const targetPath = path.resolve(backupDir, name);
        if (!targetPath.startsWith(backupDir + path.sep)) {
          return sendJson(res, 403, { error: "Forbidden" });
        }
        if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
          return sendJson(res, 404, { error: "快照文件不存在" });
        }
        const parsed = JSON.parse(fs.readFileSync(targetPath, "utf8"));
        const payload = parsed?.state && typeof parsed.state === "object" ? parsed.state : parsed;
        if (!payload || !Array.isArray(payload.demands) || !Array.isArray(payload.resources) || !Array.isArray(payload.deals)) {
          return sendJson(res, 400, { error: "无效的快照业务数据格式" });
        }
        const record = await withStateWriteLock(() => {
          const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
          const currentRev = Number(prev?.rev) || 0;
          const nextRec = { updatedAt: new Date().toISOString(), rev: currentRev + 1, state: payload };
          atomicWriteJson(stateFile, nextRec);
          stateRevCache = { exists: true, rev: nextRec.rev, updatedAt: nextRec.updatedAt };
          if (prev) writeBackups(prev, nextRec, { forceRolling: true });
          return nextRec;
        });
        return sendJson(res, 200, { ok: true, rev: record.rev, updatedAt: record.updatedAt, state: payload });
      }

      if (pathname === "/api/ai/config" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const cfg = readAiConfig();
        return sendJson(res, 200, {
          configured: Boolean(cfg.apiKey),
          maskedKey: maskApiKey(cfg.apiKey),
          baseUrl: cfg.baseUrl,
          model: cfg.model
        });
      }

      if (pathname === "/api/ai/config" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req);
        const prev = readAiConfig();
        let nextBaseUrl = prev.baseUrl;
        if (body.baseUrl !== undefined && String(body.baseUrl).trim()) {
          try {
            nextBaseUrl = validateAiBaseUrl(body.baseUrl);
          } catch (e) {
            return sendJson(res, 400, { error: e.message || "API 地址无效" });
          }
        }
        const nextModel = String(body.model || prev.model || "deepseek-chat").trim();
        let nextKey = prev.apiKey;
        if (body.clearKey) {
          nextKey = "";
        } else if (typeof body.apiKey === "string" && body.apiKey.trim()) {
          nextKey = body.apiKey.trim();
        }
        const saved = { baseUrl: nextBaseUrl, model: nextModel, apiKey: nextKey, updatedAt: new Date().toISOString() };
        atomicWriteJson(aiConfigFile, saved, 0o600);
        return sendJson(res, 200, {
          ok: true,
          configured: Boolean(saved.apiKey),
          maskedKey: maskApiKey(saved.apiKey),
          baseUrl: saved.baseUrl,
          model: saved.model
        });
      }

      if (pathname === "/api/ai/chat" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (checkAiRateLimit()) {
          return sendJson(res, 429, { error: "AI 调用过于频繁，请 1 分钟后再试" });
        }
        const cfg = readAiConfig();
        if (!cfg.apiKey) {
          return sendJson(res, 400, { error: "尚未配置 DeepSeek API Key，请先到「系统设置 → AI 助手」填写并保存" });
        }
        const body = await readJsonBody(req);
        const task = String(body.task || "").trim();
        const input = String(body.input || "").trim();
        const context = body.context && typeof body.context === "object" ? body.context : {};
        const started = Date.now();
        try {
          if (task === "ping") {
            const reply = await callDeepSeek({
              ...cfg,
              temperature: 0,
              messages: [{ role: "user", content: "请仅回复：连接成功" }]
            });
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, reply });
          }
          if (task === "parse") {
            if (!input) return sendJson(res, 400, { error: "请先粘贴要解析的聊天记录或配置表" });
            const sys = [
              "你是中国 GPU/NPU 算力租赁纯居间撮合平台的智能结构化助手。",
              "请从用户粘贴的微信聊天或设备配置表中，提取客户需求（demand）或机房货源（resource），严格返回合法 JSON 对象，格式：",
              "{",
              '  "demand": null 或 { "customerName": "", "customerBrand": "NVIDIA|华为昇腾|AMD|其他|", "modelText": "", "model": "", "machineCount": 数字或null, "totalCards": 数字或null, "rentMonths": 数字或null, "budget": 数字或null, "budgetPeriod": "月|年|总额", "budgetTaxIncluded": true/false, "region": "", "networkNeed": "需多机高速互联（IB / RoCE）|单机即可|待确认", "invoiceRequirement": "专票|普票|不限", "paymentPreference": "押一付三|月结|预付|待确认", "purpose": "", "contactName": "", "contactPhone": "", "contactWechat": "" },',
              '  "resource": null 或 { "supplierName": "", "machineBrand": "", "modelText": "", "model": "", "vram": "", "cardsPerMachine": 数字或null, "rentableMachines": 数字或null, "region": "", "quoteAmount": 数字或null, "quoteUnit": "元 / 台 / 月|元 / 卡 / 月|元 / 卡 / 小时|元 / 柜 / 月", "priceMode": "含税|未税", "taxRate": 数字或null, "invoiceType": "专票|普票|无票|待补", "deliveryMode": "现货即时开机|3天内交付|1周内交付|期货排期|待确认", "clusterNetwork": "IB 组网（多机互联）|RoCE 组网|普通以太网|待确认", "paymentMethod": "", "rentTerm": "", "trialSupported": true/false, "electricityIncluded": true/false, "bandwidthIncluded": true/false, "cpu": "", "memory": "", "storage": "", "bandwidth": "", "contactName": "", "contactPhone": "", "contactWechat": "" }',
              "}",
              "关键提取规则（必须严格遵守）：",
              "1. 含税/未税区分：出现“不含税、未税、裸价、净价、税前”时 priceMode 必须填“未税”（demand 的 budgetTaxIncluded 填 false）；出现“含税”时填“含税”（budgetTaxIncluded 填 true）。",
              "2. 票种与税率：识别“专票/普票/无票”以及具体税点（如“6个点/13%”对应 taxRate: 6 或 13）。",
              "3. 报价单位与金额：quoteUnit 必须严格归一化为“元 / 台 / 月”、“元 / 卡 / 月”、“元 / 卡 / 小时”或“元 / 柜 / 月”；遇到“4.2万”“4.2w”须折算为纯数字 42000。",
              "4. 联系人识别：微信聊天行首昵称/人名（如“张总：”）提取到 contactName，11位手机号提取到 contactPhone，vx/wx/微信后的账号提取到 contactWechat。",
              "只提取文本中明确出现的信息，没有的字段留空字符串或 null，绝不编造。"
            ].join("\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.1,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: input }]
            });
            const data = normalizeAiParseResult(JSON.parse(rawText));
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, data });
          }
          if (task === "parse_batch") {
            if (!input) return sendJson(res, 400, { error: "请先粘贴要筛选的群聊记录" });
            const trimmedInput = input.slice(0, 14000);
            const sys = [
              "你是中国 GPU/NPU 算力租赁纯居间撮合平台的群聊批量淘金助手。",
              "用户粘贴了一段已经过初筛的微信/QQ算力群聊天片段。请自动忽略纯闲聊水贴，将里面所有有价值的线索拆分成独立条目数组返回。",
              "若同一个人一条消息挂了多种不同型号的卡（一贴多卖），必须拆成多条独立的 resource 条目，并共用该发言人的称呼与联系方式。",
              "若某条消息是没有具体台数和报价的同行自我介绍/递名片，提取为 kind: \"intermediary\"。",
              "严格返回合法 JSON 对象，格式：",
              "{",
              '  "items": [',
              '    { "kind": "demand", "speaker": "发言人群昵称", "demand": { "customerName": "", "customerBrand": "NVIDIA|华为昇腾|AMD|其他|", "modelText": "", "model": "", "machineCount": 数字或null, "totalCards": 数字或null, "rentMonths": 数字或null, "budget": 数字或null, "budgetPeriod": "月|年|总额", "budgetTaxIncluded": true/false, "region": "", "networkNeed": "需多机高速互联（IB / RoCE）|单机即可|待确认", "invoiceRequirement": "专票|普票|不限", "paymentPreference": "押一付三|月结|预付|待确认", "purpose": "", "contactName": "", "contactPhone": "", "contactWechat": "", "contactQq": "" } },',
              '    { "kind": "resource", "speaker": "发言人群昵称", "resource": { "supplierName": "", "machineBrand": "", "modelText": "", "model": "", "vram": "", "cardsPerMachine": 数字或null, "rentableMachines": 数字或null, "region": "", "quoteAmount": 数字或null, "quoteUnit": "元 / 台 / 月|元 / 卡 / 月|元 / 卡 / 小时|元 / 柜 / 月", "priceMode": "含税|未税", "taxRate": 数字或null, "invoiceType": "专票|普票|无票|待补", "deliveryMode": "现货即时开机|3天内交付|1周内交付|期货排期|待确认", "clusterNetwork": "IB 组网（多机互联）|RoCE 组网|普通以太网|待确认", "paymentMethod": "", "rentTerm": "", "trialSupported": true/false, "electricityIncluded": true/false, "bandwidthIncluded": true/false, "contactName": "", "contactPhone": "", "contactWechat": "", "contactQq": "" } },',
              '    { "kind": "intermediary", "speaker": "发言人群昵称", "intermediary": { "name": "", "type": "公司|个人", "channelRole": "上游找货同行|下游带客同行|双向合作同行", "contactName": "", "contactPhone": "", "contactWechat": "", "contactQq": "", "specialtyTags": "", "notes": "" } }',
              "  ]",
              "}",
              "关键规则：",
              "1. 金额遇到“13.5万/13.5w”必须折算为纯数字 135000；若需求明确写“单台预算14万且共2台”，budget 填整单月总预算 280000。",
              "2. quoteUnit 严格归一化为“元 / 台 / 月”、“元 / 卡 / 月”、“元 / 卡 / 小时”或“元 / 柜 / 月”。",
              "3. 只提取文本中真实出现的信息，缺失留空字符串或 null，绝不编造。"
            ].join("\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.1,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: trimmedInput }]
            });
            const data = normalizeAiBatchParseResult(JSON.parse(rawText));
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, data });
          }
          if (task === "reply") {
            const counterpartMessage = String(body.counterpartMessage || "").trim().slice(0, 1200);
            if (!input && !counterpartMessage) return sendJson(res, 400, { error: "请先输入一句话沟通场景，或粘贴对方原话" });
            const dealCtx = context.deal && typeof context.deal === "object" ? context.deal : null;
            const sys = [
              "你是资深算力租赁居间经纪人的微信沟通副驾驶（供需直签、单列居间费、不垫资）。",
              "严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁承诺词。",
              ...(dealCtx ? [
                "下面会给你这笔商机的真实账本（客户、机型台数、租期、当前对客报价、配置亮点，可能还有机房底价 upstreamFloorPrice）。",
                "硬性规则：1) 回复里绝对不能出现机房底价数字、机房/供应商名称或任何能让客户绕开我们直接找机房的信息；",
                "2) 如果对方压价，让利后的价格不得低于机房底价，优先用配置亮点、交付速度、试机支持、服务保障来守价，必要时可给有条件的小幅让步（如加长租期、预付）；",
                "3) 价格只能引用账本里的对客报价，不要编造新数字；",
                "4) 若账本提供了客户联系人 contact，请直接使用该联系人称呼（例如“张老师”），未提供时统一称“您好”，禁止自行编造姓氏（如“王总”）。"
              ] : []),
              "请生成 3 条不同风格的自然口语微信回复（不要像客服机器人，像真人老板发微信），严格返回 JSON：",
              '{ "replies": [ { "style": "简短口语版", "text": "..." }, { "style": "专业稳重版", "text": "..." }, { "style": "顺势推进版", "text": "..." } ] }'
            ].join("\n");
            const { deal: _omitDeal, ...restCtx } = context;
            const userMsg = [
              `当前工作台背景：${JSON.stringify(restCtx)}`,
              dealCtx ? `关联商机账本：${JSON.stringify(dealCtx)}` : "",
              counterpartMessage ? `对方原话：${counterpartMessage}` : "",
              input ? `我想表达的意思 / 沟通场景：${input}` : "请针对对方原话给出得体回复"
            ].filter(Boolean).join("\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.6,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: userMsg }]
            });
            const data = JSON.parse(rawText);
            const replies = (Array.isArray(data.replies) ? data.replies : [])
              .filter((r) => r && typeof r === "object")
              .map((r) => ({ style: String(r.style || "").trim(), text: sanitizeForbiddenText(r.text) }))
              .filter((r) => r.text);
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, replies });
          }
          if (task === "brief") {
            const candidates = (Array.isArray(context.candidates) ? context.candidates : [])
              .filter((c) => c && typeof c === "object" && String(c.ref || "").trim())
              .slice(0, 12)
              .map((c) => ({
                ref: String(c.ref).trim(),
                kind: String(c.kind || ""),
                tag: String(c.tag || "").slice(0, 30),
                title: String(c.title || "").slice(0, 60),
                facts: (Array.isArray(c.facts) ? c.facts : []).map((f) => String(f).slice(0, 80)).slice(0, 8)
              }));
            if (candidates.length) {
              const sys = [
                "你是算力居间交易台的谈单军师。下面是今天盘面上的候选事项清单，每条有唯一编号 ref 和真实事实 facts。",
                "请只从清单里挑出今天最值得先干的 3 件事（优先：离钱最近、快要丢掉、金额最大），不能编造清单以外的事项或数字。",
                "每条返回：ref（原样照抄）、tag（2-4 字动作标签，如 抓大单/防丢单/催回款/保续租/抢配对）、",
                "reason（≤50 字，说透今天具体怎么打，不要说“梳理/关注/跟进一下”这类空话）、",
                "wechat（≤110 字，我今天要发给对方的第一条微信，像真人老板的自然口语，不要客套模板腔）。",
                "硬性规则：wechat 里绝不能出现机房底价、机房/供应商名称、我们的利润或服务费比例；严禁出现“锁货、锁库存、锁量、锁定、保证现货”等表述。",
                '严格返回 JSON：{ "cards": [ { "ref": "", "tag": "", "reason": "", "wechat": "" } ] }'
              ].join("\n");
              const rawText = await callDeepSeek({
                ...cfg,
                temperature: 0.4,
                jsonMode: true,
                messages: [{ role: "system", content: sys }, { role: "user", content: JSON.stringify({ today: context.today || "", candidates }) }]
              });
              const cards = normalizeAiBriefCards(JSON.parse(rawText), candidates.map((c) => c.ref));
              return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, cards });
            }
            const sys = [
              "你是算力居间交易台的分析助手。请根据当前盘面摘要，给出 3 条今天最值得优先推进的具体动作建议，每条不超过 45 字。",
              "严禁出现“锁货、锁库存、锁量、锁定、保证现货”等表述。",
              '严格返回 JSON：{ "points": ["...", "...", "..."] }'
            ].join("\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.3,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: JSON.stringify(context) }]
            });
            const data = JSON.parse(rawText);
            const points = (Array.isArray(data.points) ? data.points : [])
              .map((p) => sanitizeForbiddenText(p))
              .filter(Boolean);
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, points });
          }
          if (task === "fishpond_parse") {
            if (!input) return sendJson(res, 400, { error: "请先粘贴评论区内容或招采询价公告" });
            const postCtx = context.post && typeof context.post === "object" ? context.post : null;
            const sys = [
              "你是算力居间工作台的潜客线索清洗助手。请从用户粘贴的社媒评论区或高校/政企算力招采询价文本中，提取真正有 GPU/NPU 算力租赁意向的潜客。",
              "规则：",
              "1. 剔除纯水贴（如“蹲/666/求资料/收藏”）和帖主自回，但记录对应评论是否已被帖主回复（hostReplied）。",
              "2. 每条线索提取：sourceKind（comment 或 tender）、nickname、contactName、phone、email、modelText（若评论未写卡型可继承所属帖型号）、machineCount（纯数字或null）、rentMonths（纯数字或null）、budget（元纯数字或null）、deadline（YYYY-MM-DD或空）、hostReplied（布尔）、needLevel（high/normal）、summary（≤70字真实需求摘要）。",
              "3. 严禁编造联系方式或价格，严禁出现“锁货、锁库存、锁量、锁定、保证现货”等表述。",
              '严格返回 JSON：{ "leads": [ ... ] }'
            ].join("\n");
            const userMsg = [
              postCtx ? `所属鱼塘帖背景：${JSON.stringify({ title: postCtx.title || "", platform: postCtx.platform || "", model: postCtx.model || "" })}` : "",
              `待清洗原文：\n${input.slice(0, 12000)}`
            ].filter(Boolean).join("\n\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.15,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: userMsg }]
            });
            const data = JSON.parse(rawText);
            const leads = (Array.isArray(data.leads) ? data.leads : [])
              .filter((item) => item && typeof item === "object")
              .slice(0, 30)
              .map((item) => ({
                sourceKind: item.sourceKind === "tender" ? "tender" : "comment",
                nickname: sanitizeForbiddenText(String(item.nickname || item.contactName || "潜客").trim()).slice(0, 60),
                contactName: sanitizeForbiddenText(String(item.contactName || item.nickname || "").trim()).slice(0, 40),
                phone: String(item.phone || "").trim().slice(0, 32),
                email: String(item.email || "").trim().slice(0, 80),
                modelText: sanitizeForbiddenText(String(item.modelText || postCtx?.model || "").trim()).slice(0, 80),
                machineCount: Number(item.machineCount) > 0 ? Math.round(Number(item.machineCount)) : null,
                rentMonths: Number(item.rentMonths) > 0 ? Math.round(Number(item.rentMonths)) : null,
                budget: Number(item.budget) > 0 ? Math.round(Number(item.budget)) : null,
                deadline: /^\d{4}-\d{2}-\d{2}$/.test(String(item.deadline || "").trim()) ? String(item.deadline).trim() : "",
                hostReplied: Boolean(item.hostReplied),
                needLevel: item.needLevel === "high" ? "high" : "normal",
                summary: sanitizeForbiddenText(String(item.summary || "").trim()).slice(0, 120),
                rawText: sanitizeForbiddenText(String(item.rawText || item.summary || "").trim()).slice(0, 300)
              }))
              .filter((item) => item.summary || item.modelText);
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, leads });
          }
          if (task === "followup_summary") {
            if (!input) return sendJson(res, 400, { error: "请先粘贴微信私聊记录" });
            const sys = [
              "你是算力居间经纪人的跟进记录提炼助手。请将 1 对 1 微信私聊记录提炼成一句清晰的商机进展，并识别约定跟进日期与客户还价。",
              "规则：",
              "1. summary：≤80 字的一句话进展（客观写清客户态度、卡点、还价或试机结论）。",
              "2. nextStep：≤40 字建议下一步动作。",
              "3. nextDate：如有明确或相对日期（按 today 换算），输出 YYYY-MM-DD，否则空字符串。",
              "4. counterOfferPrice：如果客户明确还价或提出心理单价，折算为元纯数字，否则 null。",
              "5. 严禁出现“锁货、锁库存、锁量、锁定、保证现货”等表述。",
              '严格返回 JSON：{ "summary": "", "nextStep": "", "nextDate": "", "counterOfferPrice": null }'
            ].join("\n");
            const userMsg = [
              `今天日期：${String(context.today || "").slice(0, 10)}`,
              context.dealTitle ? `关联商机：${String(context.dealTitle).slice(0, 80)}` : "",
              `私聊原文：\n${input.slice(0, 6000)}`
            ].filter(Boolean).join("\n");
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.2,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: userMsg }]
            });
            const data = JSON.parse(rawText);
            return sendJson(res, 200, {
              ok: true,
              model: cfg.model,
              latencyMs: Date.now() - started,
              data: {
                summary: sanitizeForbiddenText(String(data.summary || "").trim()).slice(0, 140),
                nextStep: sanitizeForbiddenText(String(data.nextStep || "").trim()).slice(0, 80),
                nextDate: /^\d{4}-\d{2}-\d{2}$/.test(String(data.nextDate || "").trim()) ? String(data.nextDate).trim() : "",
                counterOfferPrice: Number(data.counterOfferPrice) > 0 ? Math.round(Number(data.counterOfferPrice)) : null
              }
            });
          }
          return sendJson(res, 400, { error: "不支持的 AI 任务类型" });
        } catch (err) {
          return sendJson(res, 502, { error: err?.name === "AbortError" ? "DeepSeek 请求超时，请稍后重试" : (err?.message || "DeepSeek 调用失败") });
        }
      }

      if (pathname === "/api/market/prices" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        return sendJson(res, 200, { ok: true, ...sanitizeMarketState(readMarketState()) });
      }

      if (pathname === "/api/market/config" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req);
        const prev = readMarketState();
        let nextSyncHour = prev.syncHour;
        if (body.syncHour !== undefined) {
          const h = Number(body.syncHour);
          if (!Number.isInteger(h) || h < 0 || h > 23) {
            return sendJson(res, 400, { error: "syncHour 必须为 0~23 的整数" });
          }
          nextSyncHour = h;
        }
        let nextProvider = prev.searchProvider;
        if (body.searchProvider !== undefined) {
          const p = String(body.searchProvider).trim();
          if (!["builtin", "tavily", "bocha"].includes(p)) {
            return sendJson(res, 400, { error: "不支持的搜索源类型" });
          }
          nextProvider = p;
        }
        let nextKey = prev.searchApiKey;
        if (body.clearSearchKey) {
          nextKey = "";
        } else if (typeof body.searchApiKey === "string" && body.searchApiKey.trim()) {
          nextKey = body.searchApiKey.trim();
        }
        const saved = await withMarketWriteLock(() => {
          const cur = readMarketState();
          return saveMarketState({
            ...cur,
            autoSyncEnabled: body.autoSyncEnabled !== undefined ? Boolean(body.autoSyncEnabled) : cur.autoSyncEnabled,
            syncHour: nextSyncHour,
            searchProvider: nextProvider,
            searchApiKey: body.clearSearchKey ? "" : (typeof body.searchApiKey === "string" && body.searchApiKey.trim() ? body.searchApiKey.trim() : cur.searchApiKey)
          });
        });
        return sendJson(res, 200, { ok: true, ...sanitizeMarketState(saved) });
      }

      if (pathname === "/api/market/sync" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (checkMarketSyncRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "行情同步触发过于频繁，请 1 分钟后再试" });
        }
        try {
          const result = await runMarketPriceSync();
          return sendJson(res, 200, { ok: true, ...result });
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "行情抓取同步失败" });
        }
      }

      if (pathname === "/api/market/clear" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const removeKeys = Array.isArray(body?.keys) && body.keys.length > 0
          ? new Set(body.keys.map((k) => String(k || "").trim()))
          : null;
        const saved = await withMarketWriteLock(() => {
          const cur = readMarketState();
          const nextSuggestions = removeKeys
            ? cur.pendingSuggestions.filter((item) => !removeKeys.has(item.key))
            : [];
          return saveMarketState({
            ...cur,
            pendingSuggestions: nextSuggestions
          });
        });
        return sendJson(res, 200, { ok: true, ...sanitizeMarketState(saved) });
      }

      if (pathname === "/api/market/test" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = readMarketState();
        const tempCfg = {
          searchProvider: ["builtin", "tavily", "bocha"].includes(body.searchProvider) ? body.searchProvider : saved.searchProvider,
          searchApiKey: typeof body.searchApiKey === "string" && body.searchApiKey.trim() ? body.searchApiKey.trim() : saved.searchApiKey
        };
        if ((tempCfg.searchProvider === "tavily" || tempCfg.searchProvider === "bocha") && !tempCfg.searchApiKey) {
          return sendJson(res, 400, { error: `请先输入 ${tempCfg.searchProvider === "bocha" ? "博查 AI" : "Tavily"} 搜索密钥` });
        }
        const started = Date.now();
        try {
          const { providerUsed, items } = await runUnifiedWebSearch("算力租赁 询价公告", tempCfg, { freshness: "oneMonth", count: 5 });
          const labelMap = {
            so_builtin: "国内网页免密钥直连",
            bing_builtin: "免密钥兜底检索",
            builtin: "免密钥直连",
            bocha: "博查 AI 全网搜索",
            tavily: "Tavily 搜索"
          };
          return sendJson(res, 200, {
            ok: true,
            provider: providerUsed,
            providerUsed,
            providerLabel: labelMap[providerUsed] || providerUsed,
            count: items.length,
            latencyMs: Date.now() - started,
            sampleTitle: items[0]?.title || ""
          });
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "联网搜索连通测试失败" });
        }
      }

      if (pathname === "/api/fishpond/discover" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        try {
          const result = await discoverRealLeads({
            scene: body.scene,
            keyword: body.keyword,
            days: body.days,
            forceRefresh: Boolean(body.forceRefresh)
          });
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "站内联网搜客失败，请稍后重试" });
        }
      }

      if (pathname === "/api/fishpond/clip" && req.method === "OPTIONS") {
        res.writeHead(204, { ...clipCorsHeaders(req), "Cache-Control": "no-store" });
        res.end();
        return;
      }

      if (pathname === "/api/fishpond/clip" && req.method === "POST") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "收客推送过于频繁，请 1 分钟后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请从平台重新复制专属收客密钥" }, cors);
        }
        const body = await readJsonBody(req, 2 * 1024 * 1024).catch(() => ({}));
        const feedbackBlocks = getFeedbackBlockSets();
        const clipMode = String(body.mode || "downstream").trim().toLowerCase() === "upstream" ? "upstream" : "downstream";
        const parsed = clipMode === "upstream"
          ? parseClippedUpstreamPayload({
            platform: body.platform,
            title: body.title,
            url: body.url,
            comments: body.comments,
            rawText: body.rawText,
            blockedNames: feedbackBlocks.blockedNames,
            today: beijingDate()
          })
          : parseClippedSocialPayload({
            platform: body.platform,
            title: body.title,
            url: body.url,
            comments: body.comments,
            rawText: body.rawText,
            blockedNames: feedbackBlocks.blockedNames,
            today: beijingDate()
          });

        // 若已配置 DeepSeek，过一道社媒评论 AI 语义去伪（按上游机房 / 下游买家双模式分别过滤）
        let finalLeads = parsed.leads;
        let extraNoiseCount = 0;
        let aiFiltered = false;
        const aiCfg = readAiConfig();
        if (aiCfg.apiKey && finalLeads.length > 0) {
          try {
            const sys = clipMode === "upstream"
              ? [
                "你是算力居间撮合平台的上游机房甄别专家。我们需要筛选真正手握 GPU/国产算力整机资源的民营算力运营方、地方智算中心或靠谱核心渠道。",
                "请逐条判断候选帖主/评论，以下 3 类一票否决（不要放进 kept）：",
                "1. 个人二手单卡卖家、网吧退机矿卡、游戏 DIY 装机；",
                "2. 大厂公有云官方自营推广；",
                "3. 纯空壳中介垃圾广告（无城市、无台数、无报价、只会喊全型号最低价私我）。",
                "对真实机房/核心渠道保留，标记 upstreamTier（tier_a=疑似一手自持机房，tier_b=核心渠道待验手数，tier_c_carrier=三大运营商）。",
                '严格返回 JSON：{ "kept": [ { "idx": 原序号数字, "modelText": "卡型或算力类型", "upstreamTier": "tier_a 或 tier_b 或 tier_c_carrier", "reasonWhyReal": "≤40字大白话说明为何值得核验底价" } ] }',
                "严禁编造联系方式，严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁词。"
              ].join("\n")
              : [
                "你是算力居间撮合平台的社媒评论区去伪专家。我们只服务真正有 GPU/算力租用需求的 B 端企业/团队/高校买家。",
                "请逐条判断候选评论是否为真实买方，以下 4 类一票否决（不要放进 kept）：",
                "1. 同行卖卡马甲/双簧小号（例如假装问价实则引流、声称自己有卡/机房资源、互捧托儿）；",
                "2. 个人游戏/学生单卡 DIY 装机党、买二手显卡或几块钱按小时租单卡玩游戏；",
                "3. 纯闲聊、抬杠、吃瓜吐槽、无实际租用卡算力意图；",
                "4. 明显超过 7 天的过期老评或已结束需求。",
                "对真实买家保留，优先给尚未被博主回复（hostReplied=false）且需求清晰的买家标记 needLevel=high。",
                '严格返回 JSON：{ "kept": [ { "idx": 原序号数字, "modelText": "卡型或算力类型", "needLevel": "high 或 normal", "reasonWhyReal": "≤40字大白话说明为何是真买家及破冰切入点" } ] }',
                "严禁编造联系方式，严禁出现“锁货、锁库存、锁量、锁定、保证现货”等违禁词。"
              ].join("\n");
            const compactComments = finalLeads.map((l, idx) => ({
              idx,
              nickname: l.nickname,
              bio: l.bio || "",
              time: l.metaTime || "",
              hostReplied: Boolean(l.hostReplied),
              replyTo: l.replyTo || "",
              text: l.rawText || l.summary || ""
            }));
            const rawAi = await callDeepSeek({
              ...aiCfg,
              temperature: 0.1,
              jsonMode: true,
              messages: [
                { role: "system", content: sys },
                {
                  role: "user",
                  content: JSON.stringify({
                    platform: parsed.platform,
                    postTitle: parsed.title,
                    postExcerpt: String(body.rawText || "").slice(0, 600),
                    recentNegativeFeedback: feedbackBlocks.recentExamples,
                    comments: compactComments
                  })
                }
              ]
            });
            const parsedAi = JSON.parse(rawAi);
            if (Array.isArray(parsedAi?.kept)) {
              const keptMap = new Map(parsedAi.kept.map((k) => [Number(k.idx), k]));
              const beforeLen = finalLeads.length;
              finalLeads = finalLeads
                .map((lead, idx) => {
                  const hit = keptMap.get(idx);
                  if (!hit) return null;
                  return {
                    ...lead,
                    modelText: sanitizeForbiddenText(hit.modelText || lead.modelText).slice(0, 40) || lead.modelText,
                    ...(clipMode === "upstream" && hit.upstreamTier
                      ? {
                        upstreamTier: hit.upstreamTier,
                        isCarrier: hit.upstreamTier === "tier_c_carrier",
                        upstreamTierLabel: hit.upstreamTier === "tier_c_carrier"
                          ? "运营商机房"
                          : (hit.upstreamTier === "tier_a" ? "疑似一手实盘" : "核心渠道·待验手数"),
                        needLevel: hit.upstreamTier === "tier_a" ? "high" : "normal"
                      }
                      : { needLevel: hit.needLevel === "high" ? "high" : lead.needLevel }),
                    reasonWhyReal: sanitizeForbiddenText(hit.reasonWhyReal || lead.reasonWhyReal).slice(0, 90)
                  };
                })
                .filter(Boolean);
              extraNoiseCount = Math.max(0, beforeLen - finalLeads.length);
              aiFiltered = true;
            }
          } catch {
            // AI 超时或异常平滑回退规则结果
          }
        }

        const { addedCount, addedItems } = await withPatrolWriteLock(() => mergeIntoPatrolInbox(finalLeads, { origin: "extension" }));
        return sendJson(res, 200, {
          ok: true,
          mode: clipMode,
          platform: parsed.platform,
          aiFiltered,
          totalExtracted: finalLeads.length,
          addedCount,
          filteredNoiseCount: parsed.filteredNoiseCount + extraNoiseCount,
          leads: addedItems.length ? addedItems : finalLeads
        }, cors);
      }

      // ===== 第 2C 批：浏览器插件原网页 0 切窗答疑 & 常看热帖一键慢巡 =====
      if (pathname.startsWith("/api/fishpond/ext/") && req.method === "OPTIONS") {
        res.writeHead(204, { ...clipCorsHeaders(req), "Cache-Control": "no-store" });
        res.end();
        return;
      }

      if (pathname === "/api/fishpond/ext/quick-reply" && req.method === "POST") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "请求过于频繁，请稍后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请重新绑定插件连接码" }, cors);
        }
        const body = await readJsonBody(req, 256 * 1024).catch(() => ({}));
        const result = await generateExtQuickReply({
          platform: String(body.platform || "社媒").slice(0, 30),
          postTitle: String(body.postTitle || body.title || "").slice(0, 120),
          commentText: String(body.commentText || body.text || "").slice(0, 500),
          nickname: String(body.nickname || "").slice(0, 60),
          modelHint: String(body.modelHint || body.modelText || "").slice(0, 40),
          avoidText: String(body.avoidText || "").slice(0, 140)
        });
        return sendJson(res, 200, { ok: true, ...result }, cors);
      }

      if (pathname === "/api/fishpond/ext/mark-contacted" && req.method === "POST") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "请求过于频繁，请稍后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请重新绑定插件连接码" }, cors);
        }
        const body = await readJsonBody(req, 256 * 1024).catch(() => ({}));
        const platform = String(body.platform || "社媒").trim().slice(0, 30);
        const nickname = String(body.nickname || "社媒买家").trim().slice(0, 60) || "社媒买家";
        const postTitle = String(body.postTitle || body.title || "").trim().slice(0, 120);
        const sourceUrl = String(body.url || body.sourceUrl || "").trim().slice(0, 300);
        const commentText = sanitizeForbiddenText(String(body.commentText || body.text || "").trim()).slice(0, 300);
        const replyText = stripSensitiveReplyLeaks(body.replyText || "");
        const detectedModel = String(body.modelText || body.modelHint || "").trim().slice(0, 40)
          || ((`${commentText} ${postTitle}`).match(CLIP_MODEL_RE) || [])[1]
          || "";
        const todayStr = beijingDate();
        const followUpDate = beijingDatePlusDays(2);
        const nowIso = new Date().toISOString();

        // 1. 记录近 20 条短评历史，供下次自动避开句式雷同
        let replyCountRecorded = 0;
        if (replyText) {
          const savedPatrol = await withPatrolWriteLock(() => {
            const cur = readAutoPatrolState();
            const prevList = Array.isArray(cur.recentExtReplies) ? cur.recentExtReplies : [];
            const nextList = [
              { text: replyText, platform, nickname, at: nowIso },
              ...prevList.filter((r) => String(r?.text || "").trim() !== replyText)
            ].slice(0, 20);
            return saveAutoPatrolState({ ...cur, recentExtReplies: nextList });
          });
          replyCountRecorded = savedPatrol.recentExtReplies.length;
        }

        // 2. 一步入账到鱼塘名单并标为已联系 + 约 2 天后回访
        const stateResult = await withStateWriteLock(() => {
          const prevRec = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
          const prevState = prevRec?.state && typeof prevRec.state === "object"
            ? prevRec.state
            : { demands: [], resources: [], deals: [], fishpondLeads: [], fishpondPosts: [] };
          const leads = Array.isArray(prevState.fishpondLeads) ? [...prevState.fishpondLeads] : [];
          const normNick = nickname.toLowerCase();
          const idx = leads.findIndex((l) => {
            if (!l || l.isDemo) return false;
            const sameNick = String(l.nickname || "").trim().toLowerCase() === normNick;
            if (!sameNick) return false;
            const samePlatform = !platform || String(l.platform || "").trim() === platform;
            const sameUrl = sourceUrl && String(l.sourceUrl || "").trim() === sourceUrl;
            return samePlatform || sameUrl;
          });

          let leadId = "";
          let created = false;
          if (idx >= 0) {
            const curLead = leads[idx];
            leadId = curLead.id;
            leads[idx] = {
              ...curLead,
              status: curLead.status === "converted" ? "converted" : "contacted",
              contactedAt: todayStr,
              nextFollowUpDate: followUpDate,
              lastReplyText: replyText || curLead.lastReplyText || "",
              modelText: curLead.modelText || detectedModel,
              sourceUrl: curLead.sourceUrl || sourceUrl,
              postTitle: curLead.postTitle || postTitle,
              updatedAt: nowIso
            };
          } else {
            created = true;
            leadId = `fp_ext_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
            leads.unshift({
              id: leadId,
              isDemo: false,
              status: "contacted",
              nickname,
              company: "",
              platform,
              sourceChannel: "社媒评论",
              leadKind: "social_comment",
              modelText: detectedModel,
              needLevel: "high",
              summary: commentText || postTitle || `${platform}问卡评论`,
              rawText: commentText,
              postTitle,
              sourceUrl,
              reachabilityLevel: "social_reply",
              reachabilityLabel: `${platform}原评已答疑`,
              reasonWhyReal: "插件原网页就地答疑并人工复制发送",
              contactedAt: todayStr,
              nextFollowUpDate: followUpDate,
              lastReplyText: replyText,
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }

          const nextState = { ...prevState, fishpondLeads: leads };
          const currentRev = Number(prevRec?.rev) || 0;
          const record = { updatedAt: nowIso, rev: currentRev + 1, state: nextState };
          atomicWriteJson(stateFile, record);
          stateRevCache = { exists: true, rev: record.rev, updatedAt: record.updatedAt };
          return { leadId, created, rev: record.rev };
        });

        return sendJson(res, 200, {
          ok: true,
          leadId: stateResult.leadId,
          created: stateResult.created,
          contactedAt: todayStr,
          nextFollowUpDate: followUpDate,
          replyCountRecorded
        }, cors);
      }

      if (pathname === "/api/fishpond/ext/mark-peer" && req.method === "POST") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "请求过于频繁，请稍后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请重新绑定插件连接码" }, cors);
        }
        const body = await readJsonBody(req, 128 * 1024).catch(() => ({}));
        const nickname = String(body.nickname || "").trim().slice(0, 80);
        if (!nickname) {
          return sendJson(res, 400, { error: "请提供需要拉黑的同行昵称" }, cors);
        }
        const reason = FISHPOND_FEEDBACK_REASON_MAP[String(body.reason || "peer_seller")] ? String(body.reason || "peer_seller") : "peer_seller";
        const platform = String(body.platform || "社媒").trim().slice(0, 30);
        const title = String(body.postTitle || body.title || "").trim().slice(0, 120);
        const sourceUrl = String(body.url || body.sourceUrl || "").trim().slice(0, 300);
        const snippet = sanitizeForbiddenText(String(body.commentText || body.text || "").trim()).slice(0, 160);

        const entry = {
          id: `fb_ext_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
          direction: "negative",
          reason,
          reasonLabel: FISHPOND_FEEDBACK_REASON_MAP[reason],
          name: nickname,
          title,
          platform,
          sourceUrl,
          snippet,
          createdAt: new Date().toISOString()
        };

        // 同步清理收件箱同昵称项
        await withPatrolWriteLock(() => {
          const prev = readAutoPatrolState();
          const normNick = nickname.toLowerCase();
          const nextInbox = prev.inbox.filter((it) => String(it.nickname || "").trim().toLowerCase() !== normNick);
          if (nextInbox.length === prev.inbox.length) return prev;
          return saveAutoPatrolState({ ...prev, inbox: nextInbox });
        });

        const saved = await withFeedbackWriteLock(() => {
          const cur = readFishpondFeedback();
          const normNick = nickname.toLowerCase();
          const filtered = cur.items.filter((it) => String(it.name || "").trim().toLowerCase() !== normNick);
          return saveFishpondFeedback({ items: [entry, ...filtered].slice(0, 240) });
        });

        return sendJson(res, 200, {
          ok: true,
          blocked: true,
          nickname,
          reason,
          reasonLabel: entry.reasonLabel,
          totalFeedbackCount: saved.items.length
        }, cors);
      }

      if (pathname === "/api/fishpond/ext/watchlist" && req.method === "GET") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "请求过于频繁，请稍后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请重新绑定插件连接码" }, cors);
        }
        const stateObj = readStateSnapshotSafe();
        const rawPosts = Array.isArray(stateObj?.fishpondPosts) ? stateObj.fishpondPosts : [];
        const validPosts = rawPosts
          .filter((p) => p && !p.isDemo && /^https?:\/\//i.test(String(p.url || "").trim()))
          .sort((a, b) => String(a.lastCheckedAt || "").localeCompare(String(b.lastCheckedAt || "")));
        const MAX_PER_RUN = 8;
        const posts = validPosts.slice(0, MAX_PER_RUN).map((p) => ({
          id: String(p.id || ""),
          title: String(p.title || "常看热帖").slice(0, 80),
          platform: String(p.platform || "社媒").slice(0, 30),
          model: String(p.model || "").slice(0, 40),
          url: String(p.url || "").trim(),
          lastCheckedAt: String(p.lastCheckedAt || ""),
          lastPatrolNote: String(p.lastPatrolNote || "")
        }));
        const feedback = readFishpondFeedback();
        const recentBlockedNicknames = feedback.items
          .filter((it) => it && it.direction !== "positive" && it.reason !== "wrong_phone" && it.name)
          .map((it) => String(it.name).trim())
          .filter(Boolean)
          .slice(0, 120);
        const patrol = readAutoPatrolState();
        return sendJson(res, 200, {
          ok: true,
          posts,
          totalCount: validPosts.length,
          maxPerRun: MAX_PER_RUN,
          recentBlockedNicknames,
          lastExtPatrolSummary: patrol.lastExtPatrolSummary || null
        }, cors);
      }

      if (pathname === "/api/fishpond/ext/watchlist/report" && req.method === "POST") {
        const cors = clipCorsHeaders(req);
        if (checkClipRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "请求过于频繁，请稍后再试" }, cors);
        }
        const session = getSession(req);
        const tokenOk = verifyClipToken(req);
        if (!session && !tokenOk) {
          return sendJson(res, 401, { error: "收客密钥无效或未登录，请重新绑定插件连接码" }, cors);
        }
        const body = await readJsonBody(req, 128 * 1024).catch(() => ({}));
        const postId = String(body.postId || "").trim();
        const checkedAt = beijingDateTimeMinute();
        const addedCount = Math.max(0, Number(body.addedCount) || 0);
        const totalExtracted = Math.max(0, Number(body.totalExtracted) || 0);
        const filteredNoiseCount = Math.max(0, Number(body.filteredNoiseCount) || 0);
        const status = String(body.status || "ok").trim().slice(0, 20);
        const patrolNote = status === "error"
          ? `巡检跳过（${String(body.error || "页面未加载完毕").slice(0, 40)}）`
          : addedCount > 0
            ? `新收 ${addedCount} 位买家 · 滤 ${filteredNoiseCount} 条水贴`
            : totalExtracted > 0
              ? `发现 ${totalExtracted} 位买家（已去重）`
              : `已慢巡 · 暂无新增问卡评论`;

        let updatedPost = false;
        if (postId) {
          updatedPost = await withStateWriteLock(() => {
            if (!fs.existsSync(stateFile)) return false;
            const prevRec = JSON.parse(fs.readFileSync(stateFile, "utf8"));
            const prevState = prevRec?.state && typeof prevRec.state === "object" ? prevRec.state : prevRec;
            const posts = Array.isArray(prevState?.fishpondPosts) ? [...prevState.fishpondPosts] : [];
            const idx = posts.findIndex((p) => p && String(p.id) === postId);
            if (idx < 0) return false;
            posts[idx] = {
              ...posts[idx],
              lastCheckedAt: checkedAt,
              lastPatrolNote: patrolNote
            };
            const nextState = { ...prevState, fishpondPosts: posts };
            const currentRev = Number(prevRec?.rev) || 0;
            const record = { updatedAt: new Date().toISOString(), rev: currentRev + 1, state: nextState };
            atomicWriteJson(stateFile, record);
            stateRevCache = { exists: true, rev: record.rev, updatedAt: record.updatedAt };
            return true;
          });
        }

        if (body.summary && typeof body.summary === "object") {
          await withPatrolWriteLock(() => {
            const cur = readAutoPatrolState();
            return saveAutoPatrolState({
              ...cur,
              lastExtPatrolSummary: {
                finishedAt: checkedAt,
                checkedCount: Math.max(0, Number(body.summary.checkedCount) || 0),
                totalAdded: Math.max(0, Number(body.summary.totalAdded) || 0),
                totalNoise: Math.max(0, Number(body.summary.totalNoise) || 0),
                stoppedEarly: Boolean(body.summary.stoppedEarly)
              }
            });
          });
        }

        return sendJson(res, 200, {
          ok: true,
          postId,
          updatedPost,
          lastCheckedAt: checkedAt,
          lastPatrolNote: patrolNote
        }, cors);
      }

      if (pathname === "/api/fishpond/feedback" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const { items } = readFishpondFeedback();
        const negativeItems = items.filter((it) => it.direction !== "positive" && it.reason !== "converted_demand" && it.reason !== "converted_resource");
        const positiveItems = items.filter((it) => it.direction === "positive" || it.reason === "converted_demand" || it.reason === "converted_resource");
        const blockedCount = negativeItems.filter((it) => it.reason !== "wrong_phone").length;
        return sendJson(res, 200, {
          ok: true,
          items,
          total: items.length,
          blockedCount,
          positiveCount: positiveItems.length,
          negativeCount: negativeItems.length
        });
      }

      if (pathname === "/api/fishpond/feedback" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const direction = body.direction === "positive" || body.reason === "converted_demand" || body.reason === "converted_resource" ? "positive" : "negative";
        const rawReason = String(body.reason || "").trim();
        const reason = direction === "positive" ? (rawReason === "converted_resource" ? "converted_resource" : "converted_demand") : rawReason;
        if (!FISHPOND_FEEDBACK_REASON_MAP[reason]) {
          return sendJson(res, 400, { error: "请选择有效的错单原因" });
        }
        const buyerName = sanitizeForbiddenText(String(body.buyerName || body.nickname || "").trim()).slice(0, 60);
        const nickname = sanitizeForbiddenText(String(body.nickname || body.buyerName || "").trim()).slice(0, 60);
        const winnerCompany = sanitizeForbiddenText(String(body.winnerCompany || "").trim()).slice(0, 60);
        const sourceUrl = String(body.sourceUrl || "").trim().slice(0, 400);
        const title = sanitizeForbiddenText(String(body.title || body.postTitle || "").trim()).slice(0, 120);
        const platform = sanitizeForbiddenText(String(body.platform || "").trim()).slice(0, 40);
        const modelText = sanitizeForbiddenText(String(body.modelText || "").trim()).slice(0, 40);
        const inboxId = String(body.inboxId || "").trim();
        if (!buyerName && !sourceUrl && !title) {
          return sendJson(res, 400, { error: "缺少错单主体或链接信息" });
        }
        const entry = {
          id: `fb_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
          direction,
          reason,
          reasonLabel: FISHPOND_FEEDBACK_REASON_MAP[reason],
          buyerName: buyerName || nickname || title.slice(0, 30),
          nickname: nickname || buyerName,
          winnerCompany,
          title,
          sourceUrl,
          platform,
          modelText,
          note: sanitizeForbiddenText(String(body.note || "").trim()).slice(0, 120),
          createdAt: new Date().toISOString()
        };

        let savedPatrol = readAutoPatrolState();
        let removedInboxCount = 0;
        if (direction === "negative") {
          // 反例：先从收件箱移出匹配的错单，再写入持久反馈库
          const out = await withPatrolWriteLock(() => {
            const prev = readAutoPatrolState();
            const norm = (s) => String(s || "").trim().toLowerCase();
            const nameSet = new Set([norm(entry.buyerName), norm(entry.nickname), norm(entry.winnerCompany)].filter(Boolean));
            const beforeLen = prev.inbox.length;
            const nextInbox = prev.inbox.filter((it) => {
              if (inboxId && it.inboxId === inboxId) return false;
              if (entry.sourceUrl && it.sourceUrl && norm(it.sourceUrl) === norm(entry.sourceUrl)) return false;
              if (entry.reason !== "wrong_phone" && nameSet.size > 0) {
                if (nameSet.has(norm(it.nickname)) || nameSet.has(norm(it.winnerCompany))) return false;
              }
              return true;
            });
            const savedState = saveAutoPatrolState({ ...prev, inbox: nextInbox });
            return { savedPatrol: savedState, removedInboxCount: Math.max(0, beforeLen - nextInbox.length) };
          });
          savedPatrol = out.savedPatrol;
          removedInboxCount = out.removedInboxCount;
        }

        const savedFb = await withFeedbackWriteLock(() => {
          const cur = readFishpondFeedback();
          const norm = (s) => String(s || "").trim().toLowerCase();
          const filtered = cur.items.filter((it) => {
            if (it.reason !== entry.reason) return true;
            if (entry.sourceUrl && it.sourceUrl && norm(it.sourceUrl) === norm(entry.sourceUrl)) return false;
            if (entry.buyerName && it.buyerName && norm(it.buyerName) === norm(entry.buyerName)) return false;
            return true;
          });
          return saveFishpondFeedback({ items: [entry, ...filtered].slice(0, 240) });
        });

        discoverCache.clear();
        return sendJson(res, 200, {
          ok: true,
          item: entry,
          removedInboxCount,
          items: savedFb.items,
          inbox: savedPatrol.inbox
        });
      }

      if (pathname === "/api/fishpond/feedback" && req.method === "DELETE") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const targetId = String(urlObj.searchParams.get("id") || body.id || "").trim();
        if (!targetId) return sendJson(res, 400, { error: "请提供要撤销的反馈记录 id" });
        const savedFb = await withFeedbackWriteLock(() => {
          const cur = readFishpondFeedback();
          return saveFishpondFeedback({ items: cur.items.filter((it) => it.id !== targetId) });
        });
        discoverCache.clear();
        return sendJson(res, 200, { ok: true, items: savedFb.items, total: savedFb.items.length });
      }

      if (pathname === "/api/fishpond/campaigns" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const { items } = readOutboundCampaigns();
        const todayStr = beijingDate();
        const todayItems = items.filter((c) => String(c.createdAt || "").slice(0, 10) === todayStr);
        return sendJson(res, 200, {
          ok: true,
          items,
          todayStats: {
            campaigns: todayItems.length,
            scanned: todayItems.reduce((s, c) => s + (Number(c.scannedCount) || 0), 0),
            found: todayItems.reduce((s, c) => s + (Number(c.foundCount) || 0), 0),
            directContacts: todayItems.reduce((s, c) => s + (Number(c.directContactCount) || 0), 0)
          }
        });
      }

      if (pathname === "/api/fishpond/campaigns" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const resource = body.resource && typeof body.resource === "object" ? body.resource : {
          id: body.resourceId || "",
          modelText: body.modelText || body.model || "GPU 算力整机",
          rentableMachines: Number(body.rentableMachines || body.quantity) || 1,
          region: body.region || ""
        };
        try {
          const result = await runCargoToBuyerCampaign(resource, { forceRefresh: Boolean(body.forceRefresh) });
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "发起 AI 拓客战役失败，请稍后重试" });
        }
      }

      if (pathname === "/api/fishpond/campaigns" && req.method === "DELETE") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const targetId = String(urlObj.searchParams.get("id") || body.id || "").trim();
        if (!targetId) return sendJson(res, 400, { error: "缺少要删除的战役 id" });
        const saved = await withCampaignWriteLock(() => {
          const cur = readOutboundCampaigns();
          return saveOutboundCampaigns({ items: cur.items.filter((c) => c.id !== targetId) });
        });
        return sendJson(res, 200, { ok: true, items: saved.items });
      }

      // ==================== 第 2B 批：AI 自主冷邮件外联 & 24h 盯回信接口 ====================
      if (pathname === "/api/mail/config" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        return sendJson(res, 200, { ok: true, ...sanitizeMailboxesConfigForClient(readMailboxesConfig()) });
      }

      if (pathname === "/api/mail/config" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await withMailWriteLock(() => {
          const cur = readMailboxesConfig();
          const prevMap = new Map((cur.mailboxes || []).map((m) => [m.id, m]));
          let nextBoxes = cur.mailboxes;
          if (Array.isArray(body.mailboxes)) {
            nextBoxes = body.mailboxes
              .filter((m) => m && typeof m === "object" && String(m.email || "").trim())
              .slice(0, 10)
              .map((m) => {
                const id = String(m.id || "").trim() || `mb_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
                const prev = prevMap.get(id);
                const pass = typeof m.password === "string" && m.password.trim()
                  ? m.password.trim()
                  : (prev?.password || "");
                return {
                  id,
                  label: sanitizeForbiddenText(String(m.label || m.email).trim()).slice(0, 40),
                  providerId: String(m.providerId || prev?.providerId || "custom").trim().slice(0, 30),
                  senderName: sanitizeForbiddenText(String(m.senderName || "").trim()).slice(0, 30),
                  email: String(m.email || "").trim(),
                  password: pass,
                  smtpHost: String(m.smtpHost || prev?.smtpHost || "").trim(),
                  smtpPort: Number(m.smtpPort) || Number(prev?.smtpPort) || 465,
                  smtpSecure: ["ssl", "starttls", "plain"].includes(String(m.smtpSecure || "").toLowerCase())
                    ? String(m.smtpSecure).toLowerCase()
                    : (prev?.smtpSecure || "ssl"),
                  imapHost: String(m.imapHost ?? prev?.imapHost ?? "").trim(),
                  imapPort: Number(m.imapPort) || Number(prev?.imapPort) || 993,
                  imapSecure: ["ssl", "plain"].includes(String(m.imapSecure || "").toLowerCase())
                    ? String(m.imapSecure).toLowerCase()
                    : (prev?.imapSecure || "ssl"),
                  enabled: m.enabled !== undefined ? Boolean(m.enabled) : true,
                  lastImapUid: Number(prev?.lastImapUid) || 0
                };
              });
          }
          const nextSamples = Array.isArray(body.bossStyleSamples)
            ? body.bossStyleSamples.map((s) => sanitizeForbiddenText(String(s || "").trim()).slice(0, 180)).filter(Boolean).slice(0, 10)
            : cur.bossStyleSamples;
          return saveMailboxesConfig({
            ...cur,
            mailboxes: nextBoxes,
            bossStyleSamples: nextSamples,
            defaultMode: body.defaultMode === "full_auto" ? "full_auto" : (body.defaultMode === "semi_auto" ? "semi_auto" : cur.defaultMode),
            dailyCapPerMailbox: body.dailyCapPerMailbox !== undefined ? Math.max(1, Math.min(50, Number(body.dailyCapPerMailbox) || 25)) : cur.dailyCapPerMailbox,
            minIntervalMinutes: body.minIntervalMinutes !== undefined ? Math.max(1, Math.min(30, Number(body.minIntervalMinutes) || 3)) : cur.minIntervalMinutes,
            maxIntervalMinutes: body.maxIntervalMinutes !== undefined ? Math.max(3, Math.min(60, Number(body.maxIntervalMinutes) || 8)) : cur.maxIntervalMinutes,
            autoPollEnabled: body.autoPollEnabled !== undefined ? Boolean(body.autoPollEnabled) : cur.autoPollEnabled
          });
        });
        return sendJson(res, 200, { ok: true, ...sanitizeMailboxesConfigForClient(saved) });
      }

      if (pathname === "/api/mail/test" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const cfg = readMailboxesConfig();
        const savedBox = body.mailboxId ? (cfg.mailboxes || []).find((m) => m.id === body.mailboxId) : null;
        const targetBox = {
          ...(savedBox || {}),
          ...(body.mailbox && typeof body.mailbox === "object" ? body.mailbox : {}),
          password: (body.mailbox?.password && String(body.mailbox.password).trim()) || savedBox?.password || ""
        };
        try {
          const result = await testMailboxConnection(targetBox);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err?.message || "发件箱连通性测试失败" });
        }
      }

      if (pathname === "/api/mail/queue" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const st = readEmailsState();
        const cfg = readMailboxesConfig();
        const todayStr = beijingDate();
        const todaySentMap = st.dailySendCounts[todayStr] || {};
        const todaySentTotal = Object.values(todaySentMap).reduce((s, n) => s + (Number(n) || 0), 0);
        const pendingCount = st.queue.filter((q) => q.status === "pending_approval").length;
        const approvedCount = st.queue.filter((q) => q.status === "approved").length;
        const activeFollowCount = st.queue.filter((q) => q.status === "sent_1" || q.status === "sent_2").length;
        const hotReplies = st.replies.filter((r) => r.category === "hot_reply");
        const unreadHotCount = hotReplies.filter((r) => r.unread).length;
        return sendJson(res, 200, {
          ok: true,
          queue: st.queue,
          replies: st.replies,
          optOutEmails: st.optOutEmails,
          stats: {
            configuredMailboxes: (cfg.mailboxes || []).filter((m) => m.enabled !== false && m.password).length,
            defaultMode: cfg.defaultMode,
            dailyCapPerMailbox: cfg.dailyCapPerMailbox,
            todaySentTotal,
            pendingCount,
            approvedCount,
            activeFollowCount,
            totalReplies: st.replies.length,
            hotReplyCount: hotReplies.length,
            unreadHotCount,
            optOutCount: st.optOutEmails.length,
            lastPollAt: cfg.lastPollAt || "",
            lastSendAt: cfg.lastSendAt || ""
          }
        });
      }

      if (pathname === "/api/mail/drafts/generate" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const incomingLeads = Array.isArray(body.leads) ? body.leads.slice(0, 25) : [];
        if (incomingLeads.length === 0) {
          return sendJson(res, 400, { error: "请先选择至少 1 位有邮箱的意向买家" });
        }
        const cfg = readMailboxesConfig();
        const mode = body.mode === "full_auto" ? "full_auto" : (body.mode === "semi_auto" ? "semi_auto" : cfg.defaultMode);
        const resource = body.resource && typeof body.resource === "object" ? body.resource : null;
        const curState = readEmailsState();
        const optOutSet = new Set((curState.optOutEmails || []).map((o) => String(o.email || "").trim().toLowerCase()));
        const existingEmailSet = new Set((curState.queue || []).map((q) => String(q.toEmail || "").trim().toLowerCase()));

        const created = [];
        let skippedOptOut = 0;
        let skippedDup = 0;

        for (const lead of incomingLeads) {
          const toEmail = String(lead?.email || lead?.contactEmail || "").trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) continue;
          if (optOutSet.has(toEmail)) {
            skippedOptOut += 1;
            continue;
          }
          if (existingEmailSet.has(toEmail) && !body.allowDuplicate) {
            skippedDup += 1;
            continue;
          }
          const draft = await generateBossToneDraft({ lead, resource, round: 1 });
          const item = {
            id: `eml_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
            leadId: String(lead.id || ""),
            company: sanitizeForbiddenText(String(lead.winnerCompany || lead.nickname || "意向客户").trim()).slice(0, 60),
            toEmail,
            contactRole: sanitizeForbiddenText(String(lead.contactRole || "").trim()).slice(0, 30),
            modelText: sanitizeForbiddenText(String(lead.modelText || resource?.modelText || "GPU算力整机").trim()).slice(0, 40),
            channel: sanitizeForbiddenText(String(lead.platform || "全网侦察").trim()).slice(0, 30),
            whyNowHook: sanitizeForbiddenText(String(lead.whyNowHook || lead.reasonWhyReal || "").trim()).slice(0, 90),
            mode,
            status: mode === "full_auto" ? "approved" : "pending_approval",
            round: 0,
            subject: draft.subject,
            text: draft.text,
            mailboxId: "",
            mailboxEmail: "",
            lastMessageId: "",
            threadMessageIds: [],
            history: [],
            nextSendAt: "",
            lastSentAt: "",
            lastError: "",
            createdAt: new Date().toISOString()
          };
          existingEmailSet.add(toEmail);
          created.push(item);
        }

        const saved = await withMailWriteLock(() => {
          const st = readEmailsState();
          st.queue = [...created, ...st.queue].slice(0, 500);
          return saveEmailsState(st);
        });

        return sendJson(res, 200, {
          ok: true,
          mode,
          createdCount: created.length,
          skippedOptOut,
          skippedDup,
          created,
          queue: saved.queue
        });
      }

      if (pathname === "/api/mail/queue/approve" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const action = String(body.action || "approve").trim(); // approve | edit | remove | switch_mode
        const ids = Array.isArray(body.ids) ? new Set(body.ids.map(String)) : new Set(body.id ? [String(body.id)] : []);
        const saved = await withMailWriteLock(() => {
          const st = readEmailsState();
          if (action === "remove") {
            st.queue = st.queue.filter((q) => !ids.has(q.id));
          } else {
            for (const q of st.queue) {
              if (!ids.has(q.id)) continue;
              if (action === "edit") {
                if (typeof body.subject === "string" && body.subject.trim()) q.subject = sanitizeEmailText(body.subject).slice(0, 80);
                if (typeof body.text === "string" && body.text.trim()) q.text = sanitizeEmailText(body.text).slice(0, 200);
              } else if (action === "approve") {
                if (typeof body.subject === "string" && body.subject.trim()) q.subject = sanitizeEmailText(body.subject).slice(0, 80);
                if (typeof body.text === "string" && body.text.trim()) q.text = sanitizeEmailText(body.text).slice(0, 200);
                if (q.status === "pending_approval" || q.status === "failed") {
                  q.status = "approved";
                  q.lastError = "";
                }
              } else if (action === "switch_mode") {
                q.mode = body.mode === "full_auto" ? "full_auto" : "semi_auto";
                if (q.mode === "full_auto" && q.status === "pending_approval") q.status = "approved";
              }
            }
          }
          return saveEmailsState(st);
        });
        return sendJson(res, 200, { ok: true, queue: saved.queue });
      }

      if (pathname === "/api/mail/queue/send-due" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const result = await processDueOutboundEmails({
          bypassWindow: Boolean(body.bypassWindow),
          bypassInterval: Boolean(body.bypassInterval),
          maxToSend: Math.min(10, Math.max(1, Number(body.maxToSend) || 1))
        });
        return sendJson(res, 200, { ...result, queue: readEmailsState().queue });
      }

      if (pathname === "/api/mail/inbox/poll" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const result = await pollAllMailboxesForReplies();
        const st = readEmailsState();
        return sendJson(res, 200, { ...result, queue: st.queue, replies: st.replies, optOutEmails: st.optOutEmails });
      }

      if (pathname === "/api/mail/replies/read" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await withMailWriteLock(() => {
          const st = readEmailsState();
          for (const r of st.replies) {
            if (body.all || r.id === body.id) r.unread = false;
          }
          return saveEmailsState(st);
        });
        return sendJson(res, 200, { ok: true, replies: saved.replies });
      }

      if (pathname === "/api/mail/replies/send" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const replyId = String(body.replyId || "").trim();
        const text = sanitizeEmailText(body.text || "").slice(0, 600);
        if (!replyId || !text) return sendJson(res, 400, { error: "请填写要回复给客户的邮件内容" });
        const st = readEmailsState();
        const rep = st.replies.find((r) => r.id === replyId);
        if (!rep) return sendJson(res, 404, { error: "找不到该回信记录" });
        const cfg = readMailboxesConfig();
        const box = (cfg.mailboxes || []).find((b) => b.id === rep.mailboxId && b.password)
          || (cfg.mailboxes || []).find((b) => b.enabled !== false && b.password);
        if (!box) return sendJson(res, 400, { error: "请先在「系统设置」配置并启用发件箱" });
        try {
          const subject = rep.subject?.startsWith("Re:") ? rep.subject : `Re: ${rep.subject || "算力整机配置参考"}`;
          const sent = await sendSmtpEmail(box, {
            to: rep.fromEmail,
            subject,
            text,
            inReplyTo: rep.messageId || "",
            references: [rep.inReplyTo, rep.messageId].filter(Boolean).join(" ")
          });
          await withMailWriteLock(() => {
            const cur = readEmailsState();
            const target = cur.replies.find((r) => r.id === replyId);
            if (target) {
              target.unread = false;
              target.repliedBackAt = new Date().toISOString();
              target.repliedBackText = text;
            }
            saveEmailsState(cur);
          });
          return sendJson(res, 200, { ok: true, messageId: sent.messageId });
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "发送回复邮件失败" });
        }
      }

      if (pathname === "/api/mail/optout" && req.method === "DELETE") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const email = String(urlObj.searchParams.get("email") || "").trim().toLowerCase();
        if (!email) return sendJson(res, 400, { error: "请提供要解除免打扰的邮箱" });
        const saved = await withMailWriteLock(() => {
          const st = readEmailsState();
          st.optOutEmails = st.optOutEmails.filter((o) => String(o.email || "").toLowerCase() !== email);
          return saveEmailsState(st);
        });
        return sendJson(res, 200, { ok: true, optOutEmails: saved.optOutEmails });
      }

      if (pathname === "/api/fishpond/autopatrol" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const st = readAutoPatrolState();
        return sendJson(res, 200, {
          ok: true,
          enabled: st.enabled,
          hours: st.hours,
          scenes: st.scenes,
          keyword: st.keyword,
          clipToken: st.clipToken,
          clipTokenMasked: maskApiKey(st.clipToken),
          lastRunAt: st.lastRunAt,
          lastRunSlot: st.lastRunSlot,
          lastStatus: st.lastStatus,
          lastError: st.lastError,
          lastNewCount: st.lastNewCount,
          inbox: st.inbox
        });
      }

      if (pathname === "/api/fishpond/autopatrol/config" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await withPatrolWriteLock(() => {
          const prev = readAutoPatrolState();
          const validScenes = ["voucher_table", "github_ai", "ai_funding_hiring", "bid_winner", "policy_company", "web_buyer", "gov_tender"];
          const nextHours = Array.isArray(body.hours) && body.hours.length
            ? [...new Set(body.hours.map((h) => Number(h)).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))].sort((a, b) => a - b)
            : prev.hours;
          const nextScenes = Array.isArray(body.scenes) && body.scenes.length
            ? [...new Set(body.scenes.map((s) => (s === "ai_company" ? "voucher_table" : s)).filter((s) => validScenes.includes(s)))]
            : prev.scenes;
          const nextToken = body.rotateClipToken ? crypto.randomBytes(20).toString("hex") : prev.clipToken;
          return saveAutoPatrolState({
            ...prev,
            enabled: body.enabled !== undefined ? Boolean(body.enabled) : prev.enabled,
            hours: nextHours.length ? nextHours : prev.hours,
            scenes: nextScenes.length ? nextScenes : prev.scenes,
            keyword: body.keyword !== undefined ? String(body.keyword || "").trim().slice(0, 40) : prev.keyword,
            clipToken: nextToken
          });
        });
        return sendJson(res, 200, {
          ok: true,
          enabled: saved.enabled,
          hours: saved.hours,
          scenes: saved.scenes,
          keyword: saved.keyword,
          clipToken: saved.clipToken,
          clipTokenMasked: maskApiKey(saved.clipToken),
          lastRunAt: saved.lastRunAt,
          lastStatus: saved.lastStatus,
          lastNewCount: saved.lastNewCount,
          inbox: saved.inbox
        });
      }

      if (pathname === "/api/fishpond/upstream/discover" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        try {
          const feedbackBlocks = getFeedbackBlockSets();
          const sweep = await runUpstreamDiscoverySweep({
            keyword: String(body.keyword || "").trim(),
            marketCfg: readMarketState(),
            aiCfg: readAiConfig(),
            runUnifiedWebSearch,
            fetchSafeHtml,
            fetchCcgpCandidates,
            extractHtmlTablePreservingText,
            callDeepSeek,
            blockedNames: feedbackBlocks.blockedNames,
            existingLibraryKeys: buildExistingLibraryKeySet(readStateSnapshotSafe() || {}),
            today: beijingDate()
          });
          const { saved, addedCount } = await withPatrolWriteLock(() => mergeIntoPatrolInbox(sweep.leads, { origin: "upstream_patrol" }));
          return sendJson(res, 200, {
            ok: true,
            scannedCount: sweep.scannedCount,
            filteredCount: sweep.filteredCount,
            staleFilteredCount: sweep.staleFilteredCount || 0,
            skippedExistingCount: sweep.skippedExistingCount || 0,
            addedCount,
            leads: sweep.leads,
            inbox: saved.inbox
          });
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "上游巡源失败，请稍后重试" });
        }
      }

      if (pathname === "/api/fishpond/autopatrol/run" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        try {
          const result = await runAutoPatrolSweep({ forceRefresh: Boolean(body.forceRefresh) });
          return sendJson(res, 200, {
            ok: true,
            addedCount: result.addedCount,
            totalScanned: result.totalScanned,
            totalFiltered: result.totalFiltered,
            lastRunAt: result.state.lastRunAt,
            inbox: result.state.inbox
          });
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || "自动巡客失败，请稍后重试" });
        }
      }

      if (pathname === "/api/fishpond/autopatrol/inbox/dismiss" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await withPatrolWriteLock(() => {
          const prev = readAutoPatrolState();
          const nextInbox = body.all
            ? []
            : prev.inbox.filter((item) => !(Array.isArray(body.inboxIds) && body.inboxIds.includes(item.inboxId)));
          return saveAutoPatrolState({ ...prev, inbox: nextInbox });
        });
        return sendJson(res, 200, { ok: true, inbox: saved.inbox });
      }

      // ==================== 全国公开算力项目拓客独立渠道 API（第一阶段） ====================
      if (pathname === "/api/public-projects/config" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const store = readPublicProjectsStore();
        return sendJson(res, 200, {
          ok: true,
          config: store.config,
          outreachScripts: UNIFIED_OUTREACH_SCRIPTS,
          indexStats: publicProjectsIndexCache
            ? {
              provinces: publicProjectsIndexCache.byProvince.size,
              evidences: publicProjectsIndexCache.byContentHash.size,
              creditCodes: publicProjectsIndexCache.byCreditCode.size
            }
            : null
        });
      }

      if (pathname === "/api/public-projects/config" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await withPublicProjectsLock(() => {
          const store = readPublicProjectsStore();
          if (typeof body.enabled === "boolean") store.config.enabled = body.enabled;
          if (Number(body.dailyPriorityLimit) >= 1 && Number(body.dailyPriorityLimit) <= 30) {
            store.config.dailyPriorityLimit = Math.round(Number(body.dailyPriorityLimit));
          }
          store.auditLogs.unshift({
            auditId: `au_${Date.now().toString(36)}`,
            action: "config_update",
            operator: session.user || "admin",
            at: new Date().toISOString(),
            enabled: store.config.enabled
          });
          return savePublicProjectsStore(store);
        });
        return sendJson(res, 200, { ok: true, config: saved.config });
      }

      if (pathname.startsWith("/api/public-projects")) {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const todayStr = beijingDate();
        const operator = session.user || "admin";

        const guardStore = readPublicProjectsStore();
        if (guardStore.config?.enabled === false) {
          return sendJson(res, 503, { error: "全国公开项目渠道当前已关闭，可在设置中重新启用", disabled: true });
        }

        if (pathname === "/api/public-projects" && req.method === "GET") {
          const filters = {
            direction: urlObj.searchParams.get("direction") || "",
            province: urlObj.searchParams.get("province") || "",
            city: urlObj.searchParams.get("city") || "",
            stage: urlObj.searchParams.get("stage") || "",
            queue: urlObj.searchParams.get("queue") || "",
            contactType: urlObj.searchParams.get("contactType") || "",
            riskLevel: urlObj.searchParams.get("riskLevel") || "",
            verifyStatus: urlObj.searchParams.get("verifyStatus") || "",
            q: urlObj.searchParams.get("q") || "",
            includeAllPriority: urlObj.searchParams.get("includeAllPriority") === "1"
          };
          const result = queryPublicProjects(guardStore, filters, {
            today: todayStr,
            activeDemands: getActiveDemandsForPublicProjects()
          });
          return sendJson(res, 200, {
            ok: true,
            ...result,
            config: guardStore.config,
            patrolState: guardStore.patrolState,
            patrolRegionsCount: NATIONAL_PATROL_REGIONS.length,
            outreachScripts: UNIFIED_OUTREACH_SCRIPTS
          });
        }

        if (pathname === "/api/public-projects/patrol/run" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          try {
            const summary = await withPublicProjectsLock(async () => {
              const store = readPublicProjectsStore();
              const resPatrol = await runNationalPublicProjectsPatrol(store, {
                provinces: Array.isArray(body.provinces) ? body.provinces : (body.province ? [body.province] : []),
                direction: String(body.direction || "upstream").trim(),
                keyword: String(body.keyword || "").trim(),
                batchSize: Number(body.batchSize) || 2,
                includeXinjiang: Boolean(body.includeXinjiang),
                marketCfg: readMarketState(),
                activeDemands: getActiveDemandsForPublicProjects(),
                runUnifiedWebSearch,
                fetchSafeHtml,
                operator,
                today: todayStr
              });
              savePublicProjectsStore(store);
              return resPatrol;
            });
            return sendJson(res, 200, { ok: true, summary });
          } catch (err) {
            return sendJson(res, 502, { error: err?.message || "全国公开项目轮换找源失败" });
          }
        }

        if (pathname === "/api/public-projects/link-social" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          try {
            const out = await withPublicProjectsLock(() => {
              const store = readPublicProjectsStore();
              const r = linkSocialLeadToPublicProject(store, {
                targetProjectId: String(body.targetProjectId || "").trim(),
                lead: body.lead && typeof body.lead === "object" ? body.lead : body,
                operator,
                today: todayStr
              });
              savePublicProjectsStore(store);
              const { _computed, ...cleanProj } = r.project || {};
              return { ...r, project: cleanProj };
            });
            return sendJson(res, 200, { ok: true, ...out });
          } catch (err) {
            return sendJson(res, 400, { error: err?.message || "归并社媒线索失败" });
          }
        }

        if (pathname === "/api/public-projects" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          try {
            const out = await withPublicProjectsLock(() => {
              const store = readPublicProjectsStore();
              const resUpsert = upsertPublicProject(store, body, { operator, today: todayStr });
              savePublicProjectsStore(store);
              return resUpsert;
            });
            return sendJson(res, 200, { ok: true, ...out });
          } catch (err) {
            return sendJson(res, 400, { error: err?.message || "创建项目主档失败" });
          }
        }

        if (pathname === "/api/public-projects/import-seed" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          const rows = Array.isArray(body.rows) ? body.rows : (Array.isArray(body) ? body : []);
          if (!rows.length) return sendJson(res, 400, { error: "请提供至少 1 条待导入的项目种子数据" });
          const report = await withPublicProjectsLock(() => {
            const store = readPublicProjectsStore();
            const r = importSeedProjects(store, rows, { operator, today: todayStr });
            savePublicProjectsStore(store);
            return r;
          });
          return sendJson(res, 200, { ok: true, report });
        }

        if (pathname === "/api/public-projects/merge/confirm" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          try {
            const out = await withPublicProjectsLock(() => {
              const store = readPublicProjectsStore();
              const r = confirmProjectMerge(store, {
                primaryProjectId: String(body.primaryProjectId || "").trim(),
                secondaryProjectId: String(body.secondaryProjectId || "").trim(),
                candidateId: String(body.candidateId || "").trim(),
                operator,
                reason: String(body.reason || "").trim()
              });
              savePublicProjectsStore(store);
              return r;
            });
            return sendJson(res, 200, out);
          } catch (err) {
            return sendJson(res, 400, { error: err?.message || "归并失败" });
          }
        }

        if (pathname === "/api/public-projects/merge/undo" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          try {
            const out = await withPublicProjectsLock(() => {
              const store = readPublicProjectsStore();
              const r = undoProjectMerge(store, {
                mergeAuditId: String(body.mergeAuditId || "").trim(),
                secondaryProjectId: String(body.secondaryProjectId || "").trim(),
                operator,
                reason: String(body.reason || "").trim()
              });
              savePublicProjectsStore(store);
              return r;
            });
            return sendJson(res, 200, out);
          } catch (err) {
            return sendJson(res, 400, { error: err?.message || "撤销归并失败" });
          }
        }

        if (pathname === "/api/public-projects/merge/dismiss" && req.method === "POST") {
          const body = await readJsonBody(req).catch(() => ({}));
          const candidateId = String(body.candidateId || "").trim();
          if (!candidateId) return sendJson(res, 400, { error: "缺少 candidateId" });
          await withPublicProjectsLock(() => {
            const store = readPublicProjectsStore();
            const mc = store.mergeCandidates.find((x) => x.candidateId === candidateId);
            if (mc) {
              mc.status = "dismissed";
              mc.resolvedAt = new Date().toISOString();
              mc.resolvedBy = operator;
              mc.resolveNote = String(body.reason || "人工确认非同一项目").trim();
            }
            savePublicProjectsStore(store);
          });
          return sendJson(res, 200, { ok: true });
        }

        const subMatch = pathname.match(/^\/api\/public-projects\/([^/]+)(?:\/(entities|contacts|evidences|verify|convert|queue))?$/);
        if (subMatch) {
          const projectId = decodeURIComponent(subMatch[1]);
          const subAction = subMatch[2] || "";

          if (!subAction && req.method === "GET") {
            const proj = guardStore.projects.find((p) => p.id === projectId);
            if (!proj) return sendJson(res, 404, { error: "项目主档不存在" });
            const view = hydrateProjectView(guardStore, proj, { today: todayStr });
            const { _computed, ...cleanView } = view;
            return sendJson(res, 200, { ok: true, project: cleanView });
          }

          if (!subAction && req.method === "PATCH") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const updated = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const proj = store.projects.find((p) => p.id === projectId);
                if (!proj) throw new Error("项目主档不存在");
                if (body.projectName !== undefined && String(body.projectName).trim()) proj.projectName = String(body.projectName).trim();
                if (body.province !== undefined) proj.province = String(body.province || "").trim();
                if (body.city !== undefined) proj.city = String(body.city || "").trim();
                if (body.district !== undefined) proj.district = String(body.district || "").trim();
                if (body.park !== undefined) proj.park = String(body.park || "").trim();
                if (body.modelHints !== undefined) proj.modelHints = String(body.modelHints || "").trim();
                if (body.resourceRole !== undefined) proj.resourceRole = String(body.resourceRole || "").trim();
                if (body.nextAction !== undefined) proj.nextAction = String(body.nextAction || "").trim();
                if (body.nextActionAt !== undefined) proj.nextActionAt = String(body.nextActionAt || "").slice(0, 10);
                proj.updatedAt = new Date().toISOString();
                const view = hydrateProjectView(store, proj, { today: todayStr });
                savePublicProjectsStore(store);
                const { _computed, ...cleanView } = view;
                return cleanView;
              });
              return sendJson(res, 200, { ok: true, project: updated });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "更新失败" });
            }
          }

          if (subAction === "queue" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const view = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const v = adjustProjectQueueManually(store, projectId, {
                  queue: body.queue,
                  reason: body.reason,
                  operator,
                  today: todayStr
                });
                savePublicProjectsStore(store);
                const { _computed, ...cleanView } = v;
                return cleanView;
              });
              return sendJson(res, 200, { ok: true, project: view });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "调整队列失败" });
            }
          }

          if (subAction === "entities" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const out = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const proj = store.projects.find((p) => p.id === projectId);
                if (!proj) throw new Error("项目主档不存在");
                const r = upsertPublicProject(store, { id: proj.id, direction: proj.direction, projectName: proj.projectName, entities: [body] }, { operator, today: todayStr });
                savePublicProjectsStore(store);
                const { _computed, ...cleanProj } = r.project;
                return { project: cleanProj, addedEntities: r.addedEntities, newMergeCandidates: r.newMergeCandidates };
              });
              return sendJson(res, 200, { ok: true, ...out });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "添加关联主体失败" });
            }
          }

          if (subAction === "contacts" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const out = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const proj = store.projects.find((p) => p.id === projectId);
                if (!proj) throw new Error("项目主档不存在");
                const r = upsertPublicProject(store, { id: proj.id, direction: proj.direction, projectName: proj.projectName, contacts: [body] }, { operator, today: todayStr });
                savePublicProjectsStore(store);
                const { _computed, ...cleanProj } = r.project;
                return { project: cleanProj, addedContacts: r.addedContacts, newMergeCandidates: r.newMergeCandidates };
              });
              return sendJson(res, 200, { ok: true, ...out });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "添加联系方式失败" });
            }
          }

          if (subAction === "evidences" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const out = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const proj = store.projects.find((p) => p.id === projectId);
                if (!proj) throw new Error("项目主档不存在");
                const r = upsertPublicProject(store, { id: proj.id, direction: proj.direction, projectName: proj.projectName, evidences: [body] }, { operator, today: todayStr });
                savePublicProjectsStore(store);
                const { _computed, ...cleanProj } = r.project;
                return { project: cleanProj, addedEvidences: r.addedEvidences };
              });
              return sendJson(res, 200, { ok: true, ...out });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "添加项目证据失败" });
            }
          }

          if (subAction === "verify" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const out = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const r = appendVerificationLog(store, projectId, body, { operator, today: todayStr });
                savePublicProjectsStore(store);
                const { _computed, ...cleanProj } = r.project;
                return { log: r.log, project: cleanProj };
              });
              return sendJson(res, 200, { ok: true, ...out });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "保存核验记录失败" });
            }
          }

          if (subAction === "convert" && req.method === "POST") {
            const body = await readJsonBody(req).catch(() => ({}));
            try {
              const out = await withPublicProjectsLock(() => {
                const store = readPublicProjectsStore();
                const proj = store.projects.find((p) => p.id === projectId);
                if (!proj) throw new Error("项目主档不存在");
                const entities = store.entities.filter((e) => e.projectId === proj.id);
                const contacts = store.contacts.filter((c) => c.projectId === proj.id);
                const evidences = store.evidences.filter((ev) => ev.projectId === proj.id);
                const verificationLogs = store.verificationLogs.filter((vl) => vl.projectId === proj.id);
                const verdict = validateConvertToFormal(proj, {
                  entities,
                  contacts,
                  evidences,
                  verificationLogs,
                  payload: body,
                  today: todayStr
                });
                if (!verdict.ok) {
                  return { blocked: true, errors: verdict.errors };
                }
                if (body.convertedResourceId) proj.convertedResourceId = String(body.convertedResourceId);
                if (body.convertedDemandId) proj.convertedDemandId = String(body.convertedDemandId);
                proj.updatedAt = new Date().toISOString();
                store.auditLogs.unshift({
                  auditId: `au_${Date.now().toString(36)}`,
                  action: proj.direction === "upstream" ? "convert_to_resource" : "convert_to_demand",
                  operator,
                  at: proj.updatedAt,
                  projectId: proj.id
                });
                savePublicProjectsStore(store);
                const view = hydrateProjectView(store, proj, { today: todayStr });
                const { _computed, ...cleanProj } = view;
                return { blocked: false, formalDraft: verdict.formalDraft, project: cleanProj };
              });
              if (out.blocked) {
                return sendJson(res, 400, {
                  ok: false,
                  error: out.errors.join("；"),
                  errors: out.errors
                });
              }
              return sendJson(res, 200, { ok: true, formalDraft: out.formalDraft, project: out.project });
            } catch (err) {
              return sendJson(res, 400, { error: err?.message || "转正式库校验失败" });
            }
          }
        }
      }

      if (pathname === "/api/state" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (!fs.existsSync(stateFile)) {
          return sendJson(res, 200, { exists: false, state: null, updatedAt: null });
        }
        const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
        return sendJson(res, 200, { exists: true, state: raw.state || raw, updatedAt: raw.updatedAt || null, rev: Number(raw.rev) || 0 });
      }

      if ((pathname === "/api/state" && req.method === "PUT") || (pathname === "/api/state/beacon" && req.method === "POST")) {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = await readJsonBody(req);
        const payload = body.state && typeof body.state === "object" ? body.state : body;
        if (!payload || !Array.isArray(payload.demands) || !Array.isArray(payload.resources) || !Array.isArray(payload.deals)) {
          return sendJson(res, 400, { error: "无效的业务数据格式" });
        }
        const result = await withStateWriteLock(() => {
          const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
          const currentRev = Number(prev?.rev) || 0;
          if (body.baseRev != null && prev && Number(body.baseRev) !== currentRev) {
            return { conflict: true, currentRev, updatedAt: prev.updatedAt || null };
          }
          const record = { updatedAt: new Date().toISOString(), rev: currentRev + 1, state: payload };
          atomicWriteJson(stateFile, record);
          stateRevCache = { exists: true, rev: record.rev, updatedAt: record.updatedAt };
          writeBackups(prev, record);
          return { conflict: false, record };
        });
        if (result.conflict) {
          return sendJson(res, 409, { error: "云端数据已被其他设备更新", rev: result.currentRev, updatedAt: result.updatedAt });
        }
        return sendJson(res, 200, { ok: true, rev: result.record.rev, updatedAt: result.record.updatedAt });
      }

      if (pathname === "/api/uploads/cleanup" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const result = await runUploadCleanup();
        return sendJson(res, 200, result);
      }

      if (pathname === "/api/uploads" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (checkUploadRateLimit(getClientIp(req))) {
          return sendJson(res, 429, { error: "图片上传过于频繁，请 1 分钟后再试" });
        }
        const body = await readJsonBody(req);
        const rawDataUrl = String(body.dataUrl || "");
        const match = rawDataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\r\n]+)$/);
        if (!match) {
          return sendJson(res, 400, { error: "无效的文件数据格式" });
        }
        const mimeType = match[1].toLowerCase();
        const ext = UPLOAD_MIME_EXT[mimeType];
        if (!ext) {
          return sendJson(res, 400, { error: "不支持的文件类型：" + mimeType });
        }
        const buf = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
        if (buf.length === 0) {
          return sendJson(res, 400, { error: "文件内容为空" });
        }
        if (buf.length > MAX_UPLOAD_BYTES) {
          return sendJson(res, 413, { error: "文件过大（上限 5MB）" });
        }
        if (!verifyUploadMagicBytes(buf, mimeType)) {
          return sendJson(res, 400, { error: "文件内容与声明类型不匹配，已拒绝上传" });
        }
        const id = `upl_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}${ext}`;
        const destPath = path.join(uploadsDir, id);
        const tmpPath = `${destPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`;
        try {
          fs.writeFileSync(tmpPath, buf);
          fs.renameSync(tmpPath, destPath);
        } catch (err) {
          try { fs.unlinkSync(tmpPath); } catch {}
          throw err;
        }
        return sendJson(res, 201, {
          ok: true,
          id,
          url: `/api/uploads/${id}`,
          size: buf.length,
          mimeType,
          fileName: String(body.fileName || id).slice(0, 180)
        });
      }

      if (pathname.startsWith("/api/uploads/") && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        let id = "";
        try {
          id = decodeURIComponent(pathname.slice("/api/uploads/".length));
        } catch {
          return sendJson(res, 400, { error: "无效的文件标识" });
        }
        if (!id || id.includes("/") || id.includes("\\") || id.includes("..") || !/^[a-zA-Z0-9._-]+$/.test(id)) {
          return sendJson(res, 403, { error: "Forbidden" });
        }
        const uploadPath = path.resolve(uploadsDir, id);
        if (!uploadPath.startsWith(uploadsDir + path.sep)) {
          return sendJson(res, 403, { error: "Forbidden" });
        }
        let stat;
        try {
          stat = fs.statSync(uploadPath);
        } catch {
          return sendJson(res, 404, { error: "文件不存在" });
        }
        if (stat.isDirectory()) {
          return sendJson(res, 404, { error: "文件不存在" });
        }
        const ext = path.extname(uploadPath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": UPLOAD_EXT_MIME[ext] || "application/octet-stream",
          "Content-Length": String(stat.size),
          "Content-Disposition": `inline; filename="${id}"`,
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "Cache-Control": "private, max-age=86400",
          ...SECURITY_BASE_HEADERS
        });
        const stream = fs.createReadStream(uploadPath);
        stream.on("error", () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        stream.pipe(res);
        return;
      }

      // 未知 /api/* 路径直接返回 404 JSON，避免误吐 SPA HTML
      if (pathname.startsWith("/api/")) {
        return sendJson(res, 404, { error: "接口不存在：" + pathname });
      }

      // 静态资源托管（支持 ETag 304 协商与原生 Gzip 压缩）
      let decodedPath = pathname;
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        return sendJson(res, 400, { error: "Bad Request" });
      }
      if (decodedPath.includes("\\")) {
        return sendJson(res, 403, { error: "Forbidden" });
      }
      let reqRel = decodedPath === "/" ? "platform.html" : decodedPath.replace(/^\/+/, "");
      let filePath = path.resolve(distDir, reqRel);
      if (filePath !== distDir && !filePath.startsWith(distDir + path.sep)) {
        return sendJson(res, 403, { error: "Forbidden" });
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, "platform.html");
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("dist-platform/platform.html not found. Run vite build first.");
        return;
      }
      const stat = fs.statSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const assetsDir = path.resolve(distDir, "assets");
      const cacheControl = filePath.startsWith(assetsDir + path.sep)
        ? "public, max-age=2592000, immutable"
        : "no-cache";
      const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, {
          "ETag": etag,
          "Cache-Control": cacheControl,
          ...SECURITY_BASE_HEADERS
        });
        res.end();
        return;
      }
      const useGzip = Boolean(res._acceptsGzip && COMPRESSIBLE_EXTS.has(ext) && stat.size >= 1024);
      const staticHeaders = {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": cacheControl,
        "ETag": etag,
        ...SECURITY_BASE_HEADERS
      };
      if (useGzip) {
        staticHeaders["Content-Encoding"] = "gzip";
        staticHeaders["Vary"] = "Accept-Encoding";
      } else {
        staticHeaders["Content-Length"] = String(stat.size);
      }
      res.writeHead(200, staticHeaders);
      const fileStream = fs.createReadStream(filePath);
      fileStream.on("error", () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      if (useGzip) {
        const gzip = zlib.createGzip({ level: 6 });
        gzip.on("error", () => res.end());
        fileStream.pipe(gzip).pipe(res);
      } else {
        fileStream.pipe(res);
      }
    } catch (err) {
      const code = Number(err?.statusCode) || 500;
      if (code >= 500) {
        console.error("[suanli-platform]", req.method, req.url, err?.message || err);
      }
      sendJson(res, code, { error: err?.message || "服务器内部错误" });
    }
  });

  let autoSyncAttempt = { date: "", failures: 0, locked: false };
  const marketTimer = setInterval(() => {
    const st = readMarketState();
    if (!st.autoSyncEnabled) return;
    const nowBj = new Date(Date.now() + 8 * 3600 * 1000);
    const today = nowBj.toISOString().slice(0, 10);
    const hour = nowBj.getUTCHours();
    if (autoSyncAttempt.date !== today) {
      autoSyncAttempt = { date: today, failures: 0, locked: false };
    }
    if (hour < st.syncHour || st.lastRunDate === today || autoSyncAttempt.locked || autoSyncAttempt.failures >= 3 || marketSyncPromise) return;
    const aiCfg = readAiConfig();
    if (!aiCfg.apiKey) return;
    runMarketPriceSync()
      .then(() => {
        autoSyncAttempt.locked = true;
      })
      .catch((err) => {
        autoSyncAttempt.failures += 1;
        if (autoSyncAttempt.failures >= 3) autoSyncAttempt.locked = true;
        console.error("[suanli-platform] auto market sync failed:", err?.message || err);
      });
  }, 30 * 60 * 1000);
  marketTimer.unref?.();

  const patrolTimer = setInterval(() => {
    const st = readAutoPatrolState();
    if (!st.enabled || autoPatrolPromise) return;
    const nowBj = new Date(Date.now() + 8 * 3600 * 1000);
    const today = nowBj.toISOString().slice(0, 10);
    const hour = nowBj.getUTCHours();
    if (!st.hours.includes(hour)) return;
    const slot = `${today}@${hour}`;
    if (st.lastRunSlot === slot) return;
    runAutoPatrolSweep({ forceRefresh: false }).catch((err) => {
      console.error("[suanli-platform] auto patrol failed:", err?.message || err);
    });
    const ppStore = readPublicProjectsStore();
    if (ppStore.config?.enabled !== false) {
      withPublicProjectsLock(async () => {
        const cur = readPublicProjectsStore();
        if (cur.config?.enabled === false) return;
        await runNationalPublicProjectsPatrol(cur, {
          direction: "both",
          batchSize: 2,
          marketCfg: readMarketState(),
          activeDemands: getActiveDemandsForPublicProjects(),
          runUnifiedWebSearch,
          fetchSafeHtml,
          operator: "scheduled_patrol",
          today
        });
        savePublicProjectsStore(cur);
      }).catch((err) => {
        console.error("[suanli-platform] auto public-projects patrol failed:", err?.message || err);
      });
    }
  }, 20 * 60 * 1000);
  patrolTimer.unref?.();

  const uploadGcTimer = setInterval(() => {
    runUploadCleanup().catch((err) => {
      console.error("[suanli-platform] auto upload gc failed:", err?.message || err);
    });
  }, 24 * 60 * 60 * 1000);
  uploadGcTimer.unref?.();

  // 每 10 分钟自动盯一次 IMAP 收件箱分拣回信
  const mailPollTimer = setInterval(() => {
    const cfg = readMailboxesConfig();
    if (!cfg.autoPollEnabled || !cfg.mailboxes.some((m) => m.enabled !== false && m.imapHost && m.password)) return;
    pollAllMailboxesForReplies().catch((err) => {
      console.error("[suanli-platform] auto mail poll failed:", err?.message || err);
    });
  }, 10 * 60 * 1000);
  mailPollTimer.unref?.();

  // 每 3 分钟检查一次已放行/到期的 3 轮追客队列（工作日白天、防封限流平滑发信）
  const mailSendTimer = setInterval(() => {
    const cfg = readMailboxesConfig();
    if (!cfg.mailboxes.some((m) => m.enabled !== false && m.smtpHost && m.password)) return;
    processDueOutboundEmails({ bypassWindow: false, bypassInterval: false, maxToSend: 1 }).catch((err) => {
      console.error("[suanli-platform] auto mail send failed:", err?.message || err);
    });
  }, 3 * 60 * 1000);
  mailSendTimer.unref?.();

  server.drainWrites = () => Promise.allSettled([
    stateWriteChain,
    marketWriteChain,
    patrolWriteChain,
    feedbackWriteChain,
    campaignWriteChain,
    publicProjectsWriteChain,
    mailWriteChain,
    uploadCleanupChain
  ]);

  server.on("close", () => {
    clearInterval(marketTimer);
    clearInterval(patrolTimer);
    clearInterval(uploadGcTimer);
    clearInterval(mailPollTimer);
    clearInterval(mailSendTimer);
  });

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3080);
  const host = process.env.HOST || "0.0.0.0";
  const server = createPlatformServer();
  server.listen(port, host, () => {
    console.log(`[suanli-platform] running at http://${host}:${port}`);
  });

  let shuttingDown = false;
  const gracefulShutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[suanli-platform] received ${signal}, draining in-flight writes...`);
    const forceExit = setTimeout(() => process.exit(0), 10000);
    forceExit.unref?.();
    server.close(async () => {
      try {
        await server.drainWrites?.();
      } finally {
        clearTimeout(forceExit);
        process.exit(0);
      }
    });
  };
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
}
