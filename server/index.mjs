import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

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
    out.resource = r;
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
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const writeOpts = mode != null ? { encoding: "utf8", mode } : "utf8";
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), writeOpts);
  if (mode != null) {
    try { fs.chmodSync(tmpPath, mode); } catch {}
  }
  fs.renameSync(tmpPath, filePath);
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
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    ...extraHeaders
  });
  res.end(body);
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
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "0.0.0.0" || h === "::" || h === "metadata.google.internal" || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [, a, b] = ipv4.map(Number);
  if (a === 10 || a === 0 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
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
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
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

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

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

  // 登录限流：同一 IP 15 分钟内最多 10 次失败
  const loginAttempts = new Map();
  function loginBlocked(ip) {
    const nowMs = Date.now();
    for (const [k, v] of loginAttempts.entries()) {
      if (nowMs > v.resetAt) loginAttempts.delete(k);
    }
    const rec = loginAttempts.get(ip);
    if (!rec || nowMs > rec.resetAt) {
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

  // state.json 串行写入队列，防止并发请求覆盖/损坏
  let stateWriteChain = Promise.resolve();
  function withStateWriteLock(fn) {
    const next = stateWriteChain.then(fn, fn);
    stateWriteChain = next.catch(() => {});
    return next;
  }

  function bumpTokenVersion() {
    auth = { ...auth, tokenVersion: (auth.tokenVersion || 0) + 1 };
    atomicWriteJson(authFile, auth, 0o600);
  }

  const beijingDate = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

  function writeBackups(prevRecord, newRecord) {
    // 每次覆盖前保留旧版本滚动快照（最近 20 份）
    if (prevRecord) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      atomicWriteJson(path.join(backupDir, `prev-${stamp}.json`), prevRecord);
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
      const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = urlObj.pathname;
      if (pathname === "/api/health" && req.method === "GET") {
        return sendJson(res, 200, { ok: true, mode: "cloud" });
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
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === "/api/state/rev" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (!fs.existsSync(stateFile)) {
          return sendJson(res, 200, { exists: false, rev: 0, updatedAt: null });
        }
        const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
        return sendJson(res, 200, { exists: true, rev: Number(raw.rev) || 0, updatedAt: raw.updatedAt || null });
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
          if (prev) writeBackups(prev, nextRec);
          atomicWriteJson(stateFile, nextRec);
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
              '  "resource": null 或 { "supplierName": "", "machineBrand": "", "modelText": "", "model": "", "vram": "", "cardsPerMachine": 数字或null, "rentableMachines": 数字或null, "region": "", "quoteAmount": 数字或null, "quoteUnit": "元 / 台 / 月|元 / 卡 / 月|元 / 卡 / 小时|元 / 柜 / 月", "priceMode": "含税|未税", "taxRate": 数字或null, "invoiceType": "专票|普票|无票|待补", "deliveryMode": "现货即时开机|需排期交付|待确认", "clusterNetwork": "IB 组网（多机互联）|RoCE 组网|普通以太网|待确认", "paymentMethod": "", "rentTerm": "", "trialSupported": true/false, "electricityIncluded": true/false, "bandwidthIncluded": true/false, "cpu": "", "memory": "", "storage": "", "bandwidth": "", "contactName": "", "contactPhone": "", "contactWechat": "" }',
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
          if (task === "reply") {
            if (!input) return sendJson(res, 400, { error: "请先输入一句话沟通场景" });
            const sys = [
              "你是资深算力租赁居间经纪人的微信沟通副驾驶（供需直签、单列居间费、不垫资）。",
              "严禁出现“锁货、锁库存、锁量、保证现货”等违禁承诺词。",
              "请针对用户输入的场景，生成 2 条不同风格的自然口语微信回复（不要像客服机器人，像真人老板发微信），严格返回 JSON：",
              '{ "replies": [ { "style": "简短口语版", "text": "..." }, { "style": "专业稳重版", "text": "..." } ] }'
            ].join("\n");
            const userMsg = `当前工作台背景：${JSON.stringify(context)}\n本次沟通场景：${input}`;
            const rawText = await callDeepSeek({
              ...cfg,
              temperature: 0.6,
              jsonMode: true,
              messages: [{ role: "system", content: sys }, { role: "user", content: userMsg }]
            });
            const data = JSON.parse(rawText);
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, replies: Array.isArray(data.replies) ? data.replies : [] });
          }
          if (task === "brief") {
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
            return sendJson(res, 200, { ok: true, model: cfg.model, latencyMs: Date.now() - started, points: Array.isArray(data.points) ? data.points : [] });
          }
          return sendJson(res, 400, { error: "不支持的 AI 任务类型" });
        } catch (err) {
          return sendJson(res, 502, { error: err?.name === "AbortError" ? "DeepSeek 请求超时，请稍后重试" : (err?.message || "DeepSeek 调用失败") });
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
        const minAgeMs = Number(options.uploadCleanupMinAgeMs ?? 24 * 3600 * 1000);
        const stateRaw = fs.existsSync(stateFile) ? fs.readFileSync(stateFile, "utf8") : "";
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
          if (stateRaw.includes(`/api/uploads/${name}`)) continue;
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
        return sendJson(res, 200, { ok: true, scanned, removed, freedBytes, keptRecent });
      }

      if (pathname === "/api/uploads" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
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
        const id = `upl_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}${ext}`;
        const destPath = path.join(uploadsDir, id);
        const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
        fs.writeFileSync(tmpPath, buf);
        fs.renameSync(tmpPath, destPath);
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
        if (!fs.existsSync(uploadPath) || fs.statSync(uploadPath).isDirectory()) {
          return sendJson(res, 404, { error: "文件不存在" });
        }
        const ext = path.extname(uploadPath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": UPLOAD_EXT_MIME[ext] || "application/octet-stream",
          "Cache-Control": "private, max-age=86400",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "SAMEORIGIN"
        });
        fs.createReadStream(uploadPath).pipe(res);
        return;
      }

      // 静态资源托管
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
      const ext = path.extname(filePath).toLowerCase();
      const assetsDir = path.resolve(distDir, "assets");
      const cacheControl = filePath.startsWith(assetsDir + path.sep)
        ? "public, max-age=2592000, immutable"
        : "no-cache";
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": cacheControl,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN"
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      const code = Number(err?.statusCode) || 500;
      if (code >= 500) {
        console.error("[suanli-platform]", req.method, req.url, err?.message || err);
      }
      sendJson(res, code, { error: err?.message || "服务器内部错误" });
    }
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
}
