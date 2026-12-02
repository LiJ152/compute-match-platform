// 纯 Node 原生 SMTP / IMAP 轻量合规冷邮件引擎（严守 0 外部 npm 依赖）
// 支持 TLS 465 / STARTTLS 587 / IMAP 993、中文 UTF-8/GB18030 解码、同线程 In-Reply-To 追客与 4 类回信分拣
import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";

export const MAILBOX_PROVIDER_PRESETS = [
  { id: "qq_exmail", label: "腾讯企业邮", smtpHost: "smtp.exmail.qq.com", smtpPort: 465, smtpSecure: "ssl", imapHost: "imap.exmail.qq.com", imapPort: 993, imapSecure: "ssl" },
  { id: "aliyun_exmail", label: "阿里企业邮", smtpHost: "smtp.qiye.aliyun.com", smtpPort: 465, smtpSecure: "ssl", imapHost: "imap.qiye.aliyun.com", imapPort: 993, imapSecure: "ssl" },
  { id: "feishu_mail", label: "飞书企业邮箱", smtpHost: "smtp.feishu.cn", smtpPort: 465, smtpSecure: "ssl", imapHost: "imap.feishu.cn", imapPort: 993, imapSecure: "ssl" },
  { id: "netease_exmail", label: "网易企业邮", smtpHost: "smtphz.qiye.163.com", smtpPort: 465, smtpSecure: "ssl", imapHost: "imaphz.qiye.163.com", imapPort: 993, imapSecure: "ssl" },
  { id: "qq_mail", label: "QQ 邮箱（授权码）", smtpHost: "smtp.qq.com", smtpPort: 465, smtpSecure: "ssl", imapHost: "imap.qq.com", imapPort: 993, imapSecure: "ssl" },
  { id: "163_mail", label: "163 邮箱（授权码）", smtpHost: "smtp.163.com", smtpPort: 465, smtpSecure: "ssl", imapHost: "imap.163.com", imapPort: 993, imapSecure: "ssl" }
];

const FORBIDDEN_BROKER_WORDS_RE = /(锁货|锁库存|锁量|锁定|保证现货)/g;
const SANITIZE_MAP = {
  锁货: "核实排期",
  锁库存: "核实排期",
  锁量: "按排期预留",
  锁定: "确认排期",
  保证现货: "实时核实可排期机器"
};

export function sanitizeEmailText(raw = "") {
  return String(raw || "")
    .replace(FORBIDDEN_BROKER_WORDS_RE, (m) => SANITIZE_MAP[m] || "核实排期")
    .trim();
}

function assertSafeHeaderValue(val = "", label = "字段") {
  const s = String(val || "").trim();
  if (/[\r\n]/.test(s)) throw new Error(`${label}不允许包含换行符`);
  return s;
}

function encodeMimeHeaderUtf8(str = "") {
  const clean = assertSafeHeaderValue(str, "邮件头");
  if (!clean) return "";
  if (/^[\x20-\x7E]+$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function formatRfc2822Date(date = new Date()) {
  return date.toUTCString();
}

function wrapBase64Lines(str = "") {
  const b64 = Buffer.from(String(str || ""), "utf8").toString("base64");
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

export function isWithinWorkdayWindow(now = new Date()) {
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  const day = bj.getUTCDay(); // 0 周日, 6 周六
  if (day === 0 || day === 6) return false;
  const mins = bj.getUTCHours() * 60 + bj.getUTCMinutes();
  // 北京时间工作日 09:00 ~ 18:30
  return mins >= 9 * 60 && mins <= 18 * 60 + 30;
}

export function buildMimePlainMessage({
  fromEmail,
  fromName = "",
  toEmail,
  subject,
  text,
  messageId = "",
  inReplyTo = "",
  references = ""
}) {
  const safeFrom = assertSafeHeaderValue(fromEmail, "发件邮箱");
  const safeTo = assertSafeHeaderValue(toEmail, "收件邮箱");
  const safeSubject = encodeMimeHeaderUtf8(sanitizeEmailText(subject));
  const domain = safeFrom.split("@")[1] || "mail.local";
  const finalMsgId = messageId || `<suanli.${Date.now()}.${crypto.randomBytes(6).toString("hex")}@${domain}>`;
  const fromHeader = fromName ? `${encodeMimeHeaderUtf8(fromName)} <${safeFrom}>` : `<${safeFrom}>`;

  const headers = [
    `From: ${fromHeader}`,
    `To: <${safeTo}>`,
    `Subject: ${safeSubject}`,
    `Date: ${formatRfc2822Date()}`,
    `Message-ID: ${finalMsgId}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`
  ];
  if (inReplyTo) headers.push(`In-Reply-To: ${assertSafeHeaderValue(inReplyTo, "In-Reply-To")}`);
  if (references) headers.push(`References: ${assertSafeHeaderValue(references, "References")}`);

  const body = wrapBase64Lines(sanitizeEmailText(text));
  return {
    messageId: finalMsgId,
    raw: `${headers.join("\r\n")}\r\n\r\n${body}\r\n`
  };
}

function createLineSocketReader(socket) {
  let buffer = "";
  const lines = [];
  let closed = false;
  let closedErr = null;
  let waiter = null;

  const flush = () => {
    if (!waiter) return;
    if (lines.length > 0) {
      const w = waiter;
      waiter = null;
      w.resolve(lines.shift());
    } else if (closed) {
      const w = waiter;
      waiter = null;
      w.reject(closedErr || new Error("邮件服务器连接已断开"));
    }
  };

  socket.on("data", (chunk) => {
    buffer += chunk.toString("latin1");
    let idx;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).replace(/\r$/, "");
      buffer = buffer.slice(idx + 1);
      lines.push(line);
    }
    flush();
  });
  socket.on("error", (err) => {
    closed = true;
    closedErr = err;
    flush();
  });
  socket.on("close", () => {
    closed = true;
    flush();
  });

  return {
    nextLine(timeoutMs = 15000) {
      if (lines.length > 0) return Promise.resolve(lines.shift());
      if (closed) return Promise.reject(closedErr || new Error("邮件服务器连接已断开"));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (waiter) waiter = null;
          reject(new Error("等待邮件服务器响应超时"));
        }, timeoutMs);
        waiter = {
          resolve: (val) => { clearTimeout(timer); resolve(val); },
          reject: (err) => { clearTimeout(timer); reject(err); }
        };
      });
    },
    async readSmtpResponse(timeoutMs = 15000) {
      const all = [];
      let code = 0;
      while (true) {
        const line = await this.nextLine(timeoutMs);
        all.push(line);
        const m = line.match(/^(\d{3})([ -])(.*)$/);
        if (m) {
          code = Number(m[1]);
          if (m[2] === " ") break;
        } else {
          break;
        }
      }
      return { code, text: all.join("\n") };
    },
    destroy() {
      try { socket.destroy(); } catch {}
    }
  };
}

async function openSocket({ host, port, secure = "ssl", timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, sock) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(sock);
    };
    const timer = setTimeout(() => {
      done(new Error(`连接邮件服务器 ${host}:${port} 超时`));
    }, timeoutMs);

    const sock = secure === "ssl"
      ? tls.connect({ host, port: Number(port), servername: host, rejectUnauthorized: true }, () => done(null, sock))
      : net.connect({ host, port: Number(port) }, () => done(null, sock));
    sock.on("error", (err) => done(err));
  });
}

async function upgradeSocketToTls(plainSocket, host, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, sock) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(sock);
    };
    const timer = setTimeout(() => done(new Error("STARTTLS 握手超时")), timeoutMs);
    const tlsSock = tls.connect({ socket: plainSocket, servername: host, rejectUnauthorized: true }, () => done(null, tlsSock));
    tlsSock.on("error", (err) => done(err));
  });
}

async function openSmtpSession(mailbox, { timeoutMs = 15000 } = {}) {
  const host = String(mailbox?.smtpHost || "").trim();
  const port = Number(mailbox?.smtpPort) || (mailbox?.smtpSecure === "starttls" ? 587 : 465);
  const secure = String(mailbox?.smtpSecure || (port === 465 ? "ssl" : "starttls")).toLowerCase();
  const user = String(mailbox?.email || mailbox?.username || "").trim();
  const pass = String(mailbox?.password || "").trim();
  if (!host || !user || !pass) throw new Error("发件箱缺少 SMTP 地址、账号或授权码");
  if (secure === "plain" && host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("公网发件箱必须启用 SSL (465) 或 STARTTLS (587) 加密");
  }

  let sock = await openSocket({ host, port, secure: secure === "ssl" ? "ssl" : "plain", timeoutMs });
  let reader = createLineSocketReader(sock);
  const sendCmd = async (cmd) => {
    sock.write(`${cmd}\r\n`);
    return reader.readSmtpResponse(timeoutMs);
  };

  try {
    const greeting = await reader.readSmtpResponse(timeoutMs);
    if (greeting.code !== 220) throw new Error(`SMTP 握手失败: ${greeting.text}`);

    const ehlo1 = await sendCmd("EHLO suanli-platform.local");
    if (ehlo1.code !== 250) throw new Error(`EHLO 失败: ${ehlo1.text}`);

    if (secure === "starttls") {
      const st = await sendCmd("STARTTLS");
      if (st.code !== 220) throw new Error(`STARTTLS 被拒绝: ${st.text}`);
      sock.removeAllListeners("data");
      sock.removeAllListeners("error");
      sock.removeAllListeners("close");
      sock = await upgradeSocketToTls(sock, host, timeoutMs);
      reader = createLineSocketReader(sock);
      const ehlo2 = await sendCmd("EHLO suanli-platform.local");
      if (ehlo2.code !== 250) throw new Error(`TLS 后 EHLO 失败: ${ehlo2.text}`);
    }

    // AUTH LOGIN（国内企业邮/QQ/163 最通用），若返回 504/502 自动回退 AUTH PLAIN
    let authResp = await sendCmd("AUTH LOGIN");
    if (authResp.code === 334) {
      const uResp = await sendCmd(Buffer.from(user, "utf8").toString("base64"));
      if (uResp.code !== 334) throw new Error(`邮箱账号校验失败: ${uResp.text}`);
      authResp = await sendCmd(Buffer.from(pass, "utf8").toString("base64"));
    } else {
      const plainToken = Buffer.from(`\0${user}\0${pass}`, "utf8").toString("base64");
      authResp = await sendCmd(`AUTH PLAIN ${plainToken}`);
    }
    if (authResp.code !== 235) {
      throw new Error(`发件箱登录失败（请检查邮箱账号或客户端授权码）: ${authResp.text}`);
    }

    return {
      banner: greeting.text,
      sendCmd,
      writeData(rawMime) {
        // RFC 5321 dot-stuffing
        const stuffed = String(rawMime).replace(/(^|\r\n)\./g, "$1..");
        sock.write(`${stuffed}\r\n.\r\n`);
        return reader.readSmtpResponse(timeoutMs);
      },
      async close() {
        try { await sendCmd("QUIT"); } catch {}
        reader.destroy();
      }
    };
  } catch (err) {
    reader.destroy();
    throw err;
  }
}

export async function sendSmtpEmail(mailbox, {
  to,
  subject,
  text,
  messageId = "",
  inReplyTo = "",
  references = ""
} = {}) {
  const fromEmail = String(mailbox?.email || mailbox?.username || "").trim();
  const toEmail = assertSafeHeaderValue(to, "收件人邮箱");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    throw new Error(`收件人邮箱格式无效: ${toEmail}`);
  }
  const mime = buildMimePlainMessage({
    fromEmail,
    fromName: mailbox?.senderName || "",
    toEmail,
    subject,
    text,
    messageId,
    inReplyTo,
    references
  });

  const session = await openSmtpSession(mailbox);
  try {
    const rFrom = await session.sendCmd(`MAIL FROM:<${fromEmail}>`);
    if (rFrom.code !== 250) throw new Error(`发件人被拒: ${rFrom.text}`);
    const rTo = await session.sendCmd(`RCPT TO:<${toEmail}>`);
    if (rTo.code !== 250 && rTo.code !== 251) throw new Error(`收件人被拒: ${rTo.text}`);
    const rData = await session.sendCmd("DATA");
    if (rData.code !== 354) throw new Error(`DATA 指令被拒: ${rData.text}`);
    const rSent = await session.writeData(mime.raw);
    if (rSent.code !== 250) throw new Error(`邮件投递失败: ${rSent.text}`);
    return { ok: true, messageId: mime.messageId, response: rSent.text };
  } finally {
    await session.close();
  }
}

// ==================== 原生 IMAP 客户端与轻量 MIME 解码器 ====================
export function decodeMimeHeader(raw = "") {
  return String(raw || "").replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, charset, enc, payload) => {
    try {
      let buf;
      if (enc.toUpperCase() === "B") {
        buf = Buffer.from(payload, "base64");
      } else {
        const bytes = [];
        const qp = payload.replace(/_/g, " ");
        for (let i = 0; i < qp.length; i++) {
          if (qp[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(qp.slice(i + 1, i + 3))) {
            bytes.push(parseInt(qp.slice(i + 1, i + 3), 16));
            i += 2;
          } else {
            bytes.push(qp.charCodeAt(i));
          }
        }
        buf = Buffer.from(bytes);
      }
      const normCharset = /^gb/i.test(charset) ? "gb18030" : charset.toLowerCase();
      return new TextDecoder(normCharset, { fatal: false }).decode(buf);
    } catch {
      return payload;
    }
  }).trim();
}

function decodeQuotedPrintable(str = "", charset = "utf-8") {
  const unfolded = String(str || "").replace(/=\r?\n/g, "");
  const bytes = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (unfolded[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(unfolded.charCodeAt(i) & 0xff);
    }
  }
  const normCharset = /^gb/i.test(charset) ? "gb18030" : (charset || "utf-8").toLowerCase();
  try {
    return new TextDecoder(normCharset, { fatal: false }).decode(Buffer.from(bytes));
  } catch {
    return Buffer.from(bytes).toString("utf8");
  }
}

export function decodeEmailBody(rawBody = "", contentType = "", transferEncoding = "") {
  let text = String(rawBody || "");
  const ct = String(contentType || "").toLowerCase();
  const enc = String(transferEncoding || "").toLowerCase();
  const charsetM = ct.match(/charset=["']?([^"';\s]+)/i);
  const charset = charsetM ? charsetM[1] : "utf-8";

  // multipart 拆出 text/plain 优先，否则 text/html
  const boundaryM = String(contentType || "").match(/boundary=["']?([^"';\s]+)/i);
  if (boundaryM) {
    const parts = text.split(`--${boundaryM[1]}`).slice(1).filter((p) => !p.startsWith("--"));
    let plainPart = "";
    let htmlPart = "";
    for (const part of parts) {
      const splitIdx = part.search(/\r?\n\r?\n/);
      if (splitIdx < 0) continue;
      const pHead = part.slice(0, splitIdx);
      const pBody = part.slice(splitIdx).replace(/^\r?\n\r?\n/, "");
      const pCt = (pHead.match(/^Content-Type:\s*([^\r\n]+(?:\r?\n[ \t]+[^\r\n]+)*)/im) || [])[1] || "";
      const pEnc = (pHead.match(/^Content-Transfer-Encoding:\s*([^\r\n]+)/im) || [])[1] || "";
      if (/text\/plain/i.test(pCt) && !plainPart) plainPart = decodeEmailBody(pBody, pCt, pEnc);
      else if (/text\/html/i.test(pCt) && !htmlPart) htmlPart = decodeEmailBody(pBody, pCt, pEnc);
    }
    text = plainPart || htmlPart || text;
  } else if (enc.includes("base64")) {
    try {
      const buf = Buffer.from(text.replace(/\s+/g, ""), "base64");
      const normCharset = /^gb/i.test(charset) ? "gb18030" : charset.toLowerCase();
      text = new TextDecoder(normCharset, { fatal: false }).decode(buf);
    } catch {}
  } else if (enc.includes("quoted-printable")) {
    text = decodeQuotedPrintable(text, charset);
  }

  // 去除 HTML 标签与常见历史引用原文，只留客户最新回复
  if (/<(?:div|p|br|html|body|table|span)\b/i.test(text)) {
    text = text
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
  }
  const cutReply = text
    .split(/\r?\n(?:[-_]{4,}\s*原始邮件|On\s.+wrote:|发件人[:：]|From[:：]|在\s*20\d\d.+写道[:：])/i)[0]
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith(">"))
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
  return cutReply.slice(0, 1200);
}

function parseRawImapMessage(raw = "", uid = 0) {
  const splitIdx = raw.search(/\r?\n\r?\n/);
  const headStr = splitIdx >= 0 ? raw.slice(0, splitIdx) : raw;
  const bodyStr = splitIdx >= 0 ? raw.slice(splitIdx).replace(/^\r?\n\r?\n/, "") : "";
  const unfoldedHead = headStr.replace(/\r?\n[ \t]+/g, " ");
  const pickHeader = (name) => {
    const re = new RegExp(`^${name}:\\s*(.+)$`, "im");
    const m = unfoldedHead.match(re);
    return m ? m[1].trim() : "";
  };
  const fromRaw = decodeMimeHeader(pickHeader("From"));
  const emailM = fromRaw.match(/<([^>\s]+@[^>\s]+)>/) || fromRaw.match(/([^\s<>]+@[^\s<>]+)/);
  const fromEmail = emailM ? emailM[1].trim().toLowerCase() : "";
  const fromName = fromRaw.replace(/<[^>]+>/g, "").replace(/["']/g, "").trim() || fromEmail;
  const subject = decodeMimeHeader(pickHeader("Subject"));
  const date = pickHeader("Date");
  const messageId = pickHeader("Message-ID");
  const inReplyTo = pickHeader("In-Reply-To");
  const references = pickHeader("References");
  const contentType = pickHeader("Content-Type");
  const transferEncoding = pickHeader("Content-Transfer-Encoding");
  const text = decodeEmailBody(bodyStr, contentType, transferEncoding);
  return {
    uid: Number(uid) || 0,
    fromEmail,
    fromName,
    subject,
    date,
    messageId,
    inReplyTo,
    references,
    text,
    snippet: text.slice(0, 180)
  };
}

function quoteImapString(str = "") {
  return `"${String(str || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function openImapSession(mailbox, { timeoutMs = 15000 } = {}) {
  const host = String(mailbox?.imapHost || "").trim();
  const port = Number(mailbox?.imapPort) || 993;
  const secure = String(mailbox?.imapSecure || "ssl").toLowerCase();
  const user = String(mailbox?.email || mailbox?.username || "").trim();
  const pass = String(mailbox?.password || "").trim();
  if (!host || !user || !pass) throw new Error("未配置 IMAP 收信服务器或账号授权码");
  if (secure === "plain" && host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("公网 IMAP 必须启用 SSL (993) 加密");
  }

  const sock = await openSocket({ host, port, secure: secure === "ssl" ? "ssl" : "plain", timeoutMs });
  const reader = createLineSocketReader(sock);
  let tagSeq = 0;

  const readTagged = async (tag) => {
    const lines = [];
    while (true) {
      const line = await reader.nextLine(timeoutMs);
      if (line.startsWith(`${tag} `)) {
        const ok = line.startsWith(`${tag} OK`);
        return { ok, statusLine: line, lines };
      }
      lines.push(line);
    }
  };

  const sendCmd = async (cmd) => {
    const tag = `A${String(++tagSeq).padStart(4, "0")}`;
    sock.write(`${tag} ${cmd}\r\n`);
    return readTagged(tag);
  };

  try {
    const greeting = await reader.nextLine(timeoutMs);
    if (!/^\*\s+OK/i.test(greeting)) throw new Error(`IMAP 握手失败: ${greeting}`);
    const loginRes = await sendCmd(`LOGIN ${quoteImapString(user)} ${quoteImapString(pass)}`);
    if (!loginRes.ok) throw new Error(`IMAP 登录失败: ${loginRes.statusLine}`);
    const selRes = await sendCmd("SELECT INBOX");
    if (!selRes.ok) throw new Error(`打开收件箱失败: ${selRes.statusLine}`);
    return {
      sendCmd,
      async close() {
        try { await sendCmd("LOGOUT"); } catch {}
        reader.destroy();
      }
    };
  } catch (err) {
    reader.destroy();
    throw err;
  }
}

export async function fetchImapRecentReplies(mailbox, { sinceUid = 0, maxMessages = 25 } = {}) {
  const session = await openImapSession(mailbox);
  try {
    const range = Number(sinceUid) > 0 ? `${Number(sinceUid) + 1}:*` : "1:*";
    const searchRes = await session.sendCmd(`UID SEARCH UID ${range}`);
    if (!searchRes.ok) return { ok: true, highestUid: Number(sinceUid) || 0, messages: [] };
    const uids = [];
    for (const line of searchRes.lines) {
      const m = line.match(/^\*\s+SEARCH\s+(.+)$/i);
      if (m) {
        m[1].trim().split(/\s+/).forEach((u) => {
          const n = Number(u);
          if (Number.isInteger(n) && n > Number(sinceUid)) uids.push(n);
        });
      }
    }
    const targetUids = [...new Set(uids)].sort((a, b) => a - b).slice(-Math.max(1, maxMessages));
    if (targetUids.length === 0) {
      return { ok: true, highestUid: Number(sinceUid) || 0, messages: [] };
    }

    const messages = [];
    let highestUid = Number(sinceUid) || 0;
    for (const uid of targetUids) {
      const fetchRes = await session.sendCmd(`UID FETCH ${uid} (BODY.PEEK[])`);
      if (!fetchRes.ok) continue;
      // 剥离首行 `* N FETCH (UID X BODY[] {len}` 与尾行 `)`
      const bodyLines = [...fetchRes.lines];
      if (bodyLines.length && /^\*\s+\d+\s+FETCH/i.test(bodyLines[0])) bodyLines.shift();
      while (bodyLines.length && bodyLines[bodyLines.length - 1].trim() === ")") bodyLines.pop();
      const rawMime = bodyLines.join("\r\n");
      if (rawMime) {
        messages.push(parseRawImapMessage(rawMime, uid));
      }
      if (uid > highestUid) highestUid = uid;
    }
    return { ok: true, highestUid, messages };
  } finally {
    await session.close();
  }
}

export async function testMailboxConnection(mailbox) {
  const started = Date.now();
  const smtp = await openSmtpSession(mailbox);
  const banner = smtp.banner;
  await smtp.close();

  let imapOk = null;
  if (mailbox?.imapHost) {
    const imap = await openImapSession(mailbox);
    await imap.close();
    imapOk = true;
  }
  return {
    ok: true,
    smtpOk: true,
    imapOk,
    latencyMs: Date.now() - started,
    banner: String(banner || "").slice(0, 100)
  };
}

// ==================== 回信 4 分类引擎 & 老板口吻真人短开发信 ====================
const OPT_OUT_RE = /(?:退订|取消订阅|不要再发|别再发|不需要|无需联系|拉黑|拒收|骚扰|unsubscribe|stop emailing|remove me|do not contact)/i;
const AUTO_REPLY_RE = /(?:自动回复|休假中|不在办公室|外出休假|已收到您的邮件|Auto-?Reply|Out of Office|Automatic reply|vacation|Undelivered Mail|Mail Delivery Subsystem|退信)/i;
const DEFERRED_RE = /(?:暂时不用|目前不缺|下个?季度|下个月|下半年|过阵子|回头再联系|先留着|有需要再找|暂时没预算|年底再看)/i;
const HOT_REPLY_RE = /(?:报价|多少钱|价格|配置|参数|发份方案|发一下|加个?微信|微信号|vx|wx|电话|联系我|1[3-9]\d{9}|试机|测试|什么时候能|排期|几台|聊聊|详谈|可以沟通|有兴趣|需要)/i;

export function classifyReplyLocally({ subject = "", text = "" } = {}) {
  const combined = `${subject} ${text}`.trim();
  if (OPT_OUT_RE.test(combined)) {
    return {
      category: "opt_out",
      label: "拒绝 / 退订",
      reason: "对方明确表示不需要或退订，已秒进全局永久免打扰黑名单",
      suggestedReply: ""
    };
  }
  if (AUTO_REPLY_RE.test(combined)) {
    return {
      category: "auto_reply",
      label: "自动回复 / 休假",
      reason: "检测到休假或系统自动回复，已自动顺延 3 天后再跟进",
      suggestedReply: ""
    };
  }
  if (HOT_REPLY_RE.test(combined)) {
    return {
      category: "hot_reply",
      label: "高意向热复",
      reason: "对方主动问价、要配置、留联系方式或表达试机意向，建议立刻跟进",
      suggestedReply: "收到，感谢回复！我这边整理好脱敏后的节点参数和含税含电参考区间，马上发您核对；如果方便加个微信沟通更快，您看什么时候方便远程实测一下？"
    };
  }
  if (DEFERRED_RE.test(combined)) {
    return {
      category: "deferred",
      label: "暂缓需求",
      reason: "对方目前暂不需要但未拒绝，已停止追信并转入远期回访",
      suggestedReply: "明白，完全不打扰您当前节奏。我先给您备个档，后续您这边有扩卡或比价需要时随时喊我即可。"
    };
  }
  return {
    category: "hot_reply",
    label: "高意向热复",
    reason: "收到真人人工回复，已停止自动追信并推送老板优先查看",
    suggestedReply: "感谢您抽空回复！您这边目前主要看哪款卡型和大概租期？我马上按含税含电口径给您拉一份脱敏对比表参考。"
  };
}

export function buildBossToneOutreachEmail({
  lead = {},
  resource = null,
  bossStyleSamples = [],
  round = 1,
  prevSubject = ""
} = {}) {
  const company = String(lead.winnerCompany || lead.nickname || "贵团队").trim();
  const model = String(resource?.modelText || resource?.model || lead.modelText || "GPU 八卡整机").trim();
  const roleTitle = String(lead.contactRole || "").includes("CTO")
    ? "技术负责人您好"
    : String(lead.contactRole || "").includes("创始人")
      ? "老板您好"
      : `${company.slice(0, 12)}负责老师您好`;
  const hook = String(lead.whyNowHook || "").trim();
  const shortHook = hook
    ? hook.slice(0, 38).replace(/[，。；,.]+$/, "")
    : `看到贵司近期在推进 ${model} 相关算力业务`;

  const hasBossTone = Array.isArray(bossStyleSamples) && bossStyleSamples.some((s) => String(s || "").trim().length >= 6);
  const opening = hasBossTone ? `${roleTitle}，冒昧打扰一句。` : `${roleTitle}：`;

  if (round === 2) {
    const subject = prevSubject ? (prevSubject.startsWith("Re:") ? prevSubject : `Re: ${prevSubject}`) : `Re: ${model} 裸金属整机排期参考`;
    const text = sanitizeEmailText(
      `${roleTitle}，前两天给您发过一封信，怕被淹没再轻补一句。手头刚整理出最新一批合规专票节点 ${model} 含税包电行情表，支持先远程跑自己脚本实测吞吐再走排期。如果最近正好在比价，回个“要表”我直接发您参考，不合适也没关系。`
    ).slice(0, 120);
    return { subject, text };
  }

  if (round >= 3) {
    const subject = prevSubject ? (prevSubject.startsWith("Re:") ? prevSubject : `Re: ${prevSubject}`) : `Re: ${model} 算力整机对接`;
    const text = sanitizeEmailText(
      `${roleTitle}，最后轻问一句，如果贵司近期算力排期已定我就不反复打扰了。我们专注供需直签与合规专票算力撮合，后续扩卡或算力券核销比价需要多看一两家一线节点，随时回信找我即可，祝项目顺利！`
    ).slice(0, 120);
    return { subject, text };
  }

  const subject = `${company.slice(0, 10)} · ${model.slice(0, 14)} 含税包电排期参考`;
  const text = sanitizeEmailText(
    `${opening}${shortHook}。我们专注一线合规机房供需直签，手头正好有 ${model} 整机可核实排期，含税专票包电、支持先远程实测吞吐。如近期有比价或扩容计划，方便回信或留个微信发您一份脱敏行情表参考吗？`
  ).slice(0, 120);
  return { subject, text };
}
