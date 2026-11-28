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
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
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
        reject(new Error("请求体过大（上限 20MB）"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export function createPlatformServer(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.env.DATA_DIR || path.join(DEFAULT_ROOT, "server-data"));
  const distDir = path.resolve(options.distDir || process.env.DIST_DIR || path.join(DEFAULT_ROOT, "dist-platform"));
  const adminUser = options.adminUser || process.env.ADMIN_USER || "admin";
  const initialPass = options.adminPass || process.env.ADMIN_PASS || "Suanli@2026";
  const cookieSecure = options.cookieSecure ?? process.env.COOKIE_SECURE === "true";
  const authFile = path.join(dataDir, "auth.json");
  const stateFile = path.join(dataDir, "state.json");
  const backupDir = path.join(dataDir, "backups");
  const COOKIE_NAME = "suanli_session";

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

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
    atomicWriteJson(authFile, auth);
    return auth;
  }

  let auth = loadOrInitAuth();

  function writeDailyBackup(snapshot) {
    const today = new Date().toISOString().slice(0, 10);
    const todayBackup = path.join(backupDir, `${today}.json`);
    if (!fs.existsSync(todayBackup)) {
      atomicWriteJson(todayBackup, snapshot);
    }
    const files = fs.readdirSync(backupDir).filter((f) => f.endsWith(".json")).sort();
    while (files.length > 30) {
      const oldest = files.shift();
      try { fs.unlinkSync(path.join(backupDir, oldest)); } catch {}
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
    return verifySession(cookies[COOKIE_NAME], auth.sessionSecret);
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = urlObj.pathname;

    try {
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
        const body = JSON.parse((await readBody(req)) || "{}");
        const u = String(body.username || "").trim();
        const p = String(body.password || "");
        if (u !== auth.username || !verifyPassword(p, auth.salt, auth.passwordHash)) {
          return sendJson(res, 401, { error: "账号或密码错误" });
        }
        const token = signSession({ username: auth.username, exp: Date.now() + 7 * 86400 * 1000 }, auth.sessionSecret);
        return sendJson(
          res,
          200,
          { ok: true, username: auth.username, defaultPassword: Boolean(auth.defaultPassword) },
          { "Set-Cookie": makeCookieHeader(token, 7 * 86400) }
        );
      }

      if (pathname === "/api/auth/logout" && req.method === "POST") {
        return sendJson(res, 200, { ok: true }, { "Set-Cookie": makeCookieHeader("", 0) });
      }

      if (pathname === "/api/auth/password" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "请先登录" });
        const body = JSON.parse((await readBody(req)) || "{}");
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
          updatedAt: new Date().toISOString()
        };
        atomicWriteJson(authFile, auth);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === "/api/state" && req.method === "GET") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        if (!fs.existsSync(stateFile)) {
          return sendJson(res, 200, { exists: false, state: null, updatedAt: null });
        }
        const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
        return sendJson(res, 200, { exists: true, state: raw.state || raw, updatedAt: raw.updatedAt || null });
      }

      if (pathname === "/api/state" && req.method === "PUT") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = JSON.parse((await readBody(req)) || "{}");
        const payload = body.state && typeof body.state === "object" ? body.state : body;
        if (!payload || !Array.isArray(payload.demands) || !Array.isArray(payload.resources) || !Array.isArray(payload.deals)) {
          return sendJson(res, 400, { error: "无效的业务数据格式" });
        }
        const record = { updatedAt: new Date().toISOString(), state: payload };
        atomicWriteJson(stateFile, record);
        writeDailyBackup(record);
        return sendJson(res, 200, { ok: true, updatedAt: record.updatedAt });
      }

      // 静态资源托管
      let reqRel = pathname === "/" ? "platform.html" : pathname.replace(/^\/+/, "");
      let filePath = path.resolve(distDir, reqRel);
      if (!filePath.startsWith(distDir)) {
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
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN"
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      sendJson(res, 500, { error: err?.message || "服务器内部错误" });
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
