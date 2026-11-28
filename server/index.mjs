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
  const uploadsDir = path.join(dataDir, "uploads");
  const COOKIE_NAME = "suanli_session";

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
    atomicWriteJson(authFile, auth);
    return auth;
  }

  let auth = loadOrInitAuth();
  if (auth.tokenVersion == null) auth.tokenVersion = 0;

  // 登录限流：同一 IP 15 分钟内最多 10 次失败
  const loginAttempts = new Map();
  function loginBlocked(ip) {
    const rec = loginAttempts.get(ip);
    if (!rec || Date.now() > rec.resetAt) {
      loginAttempts.set(ip, { count: 0, resetAt: Date.now() + 15 * 60 * 1000 });
      return false;
    }
    return rec.count >= 10;
  }
  function loginFailed(ip) {
    const rec = loginAttempts.get(ip);
    if (rec) rec.count += 1;
  }

  function bumpTokenVersion() {
    auth = { ...auth, tokenVersion: (auth.tokenVersion || 0) + 1 };
    atomicWriteJson(authFile, auth);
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
        const ip = req.socket.remoteAddress || "unknown";
        if (loginBlocked(ip)) {
          return sendJson(res, 429, { error: "尝试过于频繁，请 15 分钟后再试" });
        }
        const body = JSON.parse((await readBody(req)) || "{}");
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
        bumpTokenVersion();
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
          tokenVersion: (auth.tokenVersion || 0) + 1,
          updatedAt: new Date().toISOString()
        };
        atomicWriteJson(authFile, auth);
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
        const body = JSON.parse((await readBody(req)) || "{}");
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
        const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
        const currentRev = Number(prev?.rev) || 0;
        const record = { updatedAt: new Date().toISOString(), rev: currentRev + 1, state: payload };
        if (prev) writeBackups(prev, record);
        atomicWriteJson(stateFile, record);
        return sendJson(res, 200, { ok: true, rev: record.rev, updatedAt: record.updatedAt, state: payload });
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
        const body = JSON.parse((await readBody(req)) || "{}");
        const payload = body.state && typeof body.state === "object" ? body.state : body;
        if (!payload || !Array.isArray(payload.demands) || !Array.isArray(payload.resources) || !Array.isArray(payload.deals)) {
          return sendJson(res, 400, { error: "无效的业务数据格式" });
        }
        const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : null;
        const currentRev = Number(prev?.rev) || 0;
        if (body.baseRev != null && prev && Number(body.baseRev) !== currentRev) {
          return sendJson(res, 409, { error: "云端数据已被其他设备更新", rev: currentRev, updatedAt: prev.updatedAt || null });
        }
        const record = { updatedAt: new Date().toISOString(), rev: currentRev + 1, state: payload };
        atomicWriteJson(stateFile, record);
        writeBackups(prev, record);
        return sendJson(res, 200, { ok: true, rev: record.rev, updatedAt: record.updatedAt });
      }

      if (pathname === "/api/uploads" && req.method === "POST") {
        const session = getSession(req);
        if (!session) return sendJson(res, 401, { error: "未登录" });
        const body = JSON.parse((await readBody(req)) || "{}");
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
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN"
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      console.error("[suanli-platform]", req.method, req.url, err?.message || err);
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
