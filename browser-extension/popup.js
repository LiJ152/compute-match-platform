const STORAGE_KEY = "suanli_clipper_cfg";

function detectPlatform(url = "") {
  if (/xiaohongshu\.com|xhslink\.com/i.test(url)) return "小红书";
  if (/zhihu\.com/i.test(url)) return "知乎";
  if (/tieba\.baidu\.com/i.test(url)) return "百度贴吧";
  if (/bilibili\.com/i.test(url)) return "B站";
  if (/douyin\.com/i.test(url)) return "抖音";
  if (/csdn\.net/i.test(url)) return "CSDN";
  if (/ccgp\.gov\.cn|\.edu\.cn|\.gov\.cn/i.test(url)) return "招采公示";
  return "公开网页";
}

function normalizeBaseUrl(raw = "") {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  try {
    const u = new URL(s);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "";
  }
}

function parseQuickPairCode(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (s.startsWith("{")) {
    try {
      const obj = JSON.parse(s);
      if (obj.url && obj.token) return { serverUrl: normalizeBaseUrl(obj.url), clipToken: String(obj.token).trim() };
    } catch {}
  }
  const idx = s.indexOf("|");
  if (idx > 0) {
    const serverUrl = normalizeBaseUrl(s.slice(0, idx));
    const clipToken = s.slice(idx + 1).trim();
    if (serverUrl && clipToken) return { serverUrl, clipToken };
  }
  return null;
}

// 注入到当前打开页面的只读 DOM 提取函数（仅读取用户肉眼可见的评论与正文）
function extractPageSnapshotInTab() {
  const url = location.href;
  const title = (document.title || "").trim();
  const comments = [];
  const seen = new Set();

  const pushComment = (nickname, text, time = "", isAuthor = false) => {
    const cleanText = String(text || "").replace(/\s+/g, " ").trim();
    const cleanNick = String(nickname || "").replace(/\s+/g, " ").trim() || "社媒买家";
    if (!cleanText || cleanText.length < 3) return;
    const key = `${cleanNick}|${cleanText.slice(0, 36)}`;
    if (seen.has(key)) return;
    seen.add(key);
    comments.push({ nickname: cleanNick, text: cleanText.slice(0, 260), time: String(time || "").trim().slice(0, 32), isAuthor });
  };

  if (/xiaohongshu\.com/i.test(url)) {
    const items = document.querySelectorAll(".comment-item, .parent-comment, [class*='comment-item']");
    items.forEach((el) => {
      const nickEl = el.querySelector(".author-wrapper .name, .name, [class*='author'] a, a.name");
      const textEl = el.querySelector(".content .note-text, .note-text, .content span, [class*='content']");
      const timeEl = el.querySelector(".date, .info .date, [class*='date']");
      const isAuthor = Boolean(el.querySelector(".tag, .author-tag") && /作者/.test(el.textContent || ""));
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, isAuthor);
    });
  } else if (/tieba\.baidu\.com/i.test(url)) {
    const floors = document.querySelectorAll(".l_post, [data-field*='author']");
    floors.forEach((el) => {
      const nickEl = el.querySelector(".p_author_name, .d_name a");
      const textEl = el.querySelector(".d_post_content, .j_d_post_content");
      const timeEl = el.querySelector(".tail-info");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, false);
    });
    const subReplies = document.querySelectorAll(".lzl_single_post");
    subReplies.forEach((el) => {
      const nickEl = el.querySelector("a.j_user_card");
      const textEl = el.querySelector(".lzl_content_main");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, "", false);
    });
  } else if (/zhihu\.com/i.test(url)) {
    const commentNodes = document.querySelectorAll("[class*='CommentContent'], .CommentItemV2, .List-item");
    commentNodes.forEach((el) => {
      const nickEl = el.querySelector(".UserLink-link, .AuthorInfo-name a, a[href*='/people/']");
      const textEl = el.querySelector(".RichText, .CommentContent, p");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, "", false);
    });
  } else if (/bilibili\.com/i.test(url)) {
    const collectBili = (root) => {
      if (!root) return;
      root.querySelectorAll(".reply-item, .sub-reply-item, bili-comment-renderer, bili-comment-reply-renderer").forEach((el) => {
        const sr = el.shadowRoot || el;
        const nickEl = sr.querySelector("#user-name, .user-name, a[data-user-id]");
        const textEl = sr.querySelector("#content, .reply-content, .sub-reply-content, bili-rich-text");
        const contentText = textEl?.shadowRoot ? textEl.shadowRoot.textContent : textEl?.textContent;
        if (contentText) pushComment(nickEl?.textContent, contentText, "", false);
      });
    };
    collectBili(document);
    const host = document.querySelector("bili-comments");
    if (host?.shadowRoot) {
      host.shadowRoot.querySelectorAll("bili-comment-thread-renderer").forEach((th) => {
        if (th.shadowRoot) collectBili(th.shadowRoot);
      });
    }
  }

  const rawText = (document.body?.innerText || "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 14000);
  return { url, title, comments: comments.slice(0, 120), rawText };
}

function showResult(type, htmlText) {
  const box = document.getElementById("resultBox");
  box.className = `ext-result ${type}`;
  box.textContent = htmlText;
}

async function loadConfig() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return stored[STORAGE_KEY] || { serverUrl: "", clipToken: "" };
}

function renderConnStatus(cfg) {
  const pill = document.getElementById("connStatus");
  const details = document.getElementById("settingsBox");
  if (cfg.serverUrl && cfg.clipToken) {
    pill.textContent = "已连接";
    pill.classList.add("ready");
  } else {
    pill.textContent = "待配置";
    pill.classList.remove("ready");
    details.open = true;
  }
}

async function init() {
  const cfg = await loadConfig();
  document.getElementById("serverUrlInput").value = cfg.serverUrl || "";
  document.getElementById("clipTokenInput").value = cfg.clipToken || "";
  renderConnStatus(cfg);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabUrl = tab?.url || "";
  document.getElementById("siteBadge").textContent = detectPlatform(tabUrl);
  document.getElementById("pageTitle").textContent = tab?.title || tabUrl || "未识别当前标签页";

  document.getElementById("quickPairInput").addEventListener("input", (e) => {
    const parsed = parseQuickPairCode(e.target.value);
    if (parsed) {
      document.getElementById("serverUrlInput").value = parsed.serverUrl;
      document.getElementById("clipTokenInput").value = parsed.clipToken;
    }
  });

  document.getElementById("saveCfgBtn").addEventListener("click", async () => {
    const quick = parseQuickPairCode(document.getElementById("quickPairInput").value);
    const serverUrl = quick?.serverUrl || normalizeBaseUrl(document.getElementById("serverUrlInput").value);
    const clipToken = quick?.clipToken || document.getElementById("clipTokenInput").value.trim();
    const msgEl = document.getElementById("cfgMsg");
    if (!serverUrl || !clipToken) {
      msgEl.style.color = "#B91C1C";
      msgEl.textContent = "请填写正确的平台网址和专属收客密钥";
      return;
    }
    const next = { serverUrl, clipToken };
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    document.getElementById("serverUrlInput").value = serverUrl;
    document.getElementById("clipTokenInput").value = clipToken;
    document.getElementById("quickPairInput").value = "";
    renderConnStatus(next);
    msgEl.style.color = "#0F6E51";
    msgEl.textContent = "连接设置已保存！现在可直接点上方按钮收客。";
  });

  document.getElementById("openAppBtn").addEventListener("click", async () => {
    const latest = await loadConfig();
    if (!latest.serverUrl) return;
    await chrome.tabs.create({ url: `${latest.serverUrl}/platform.html#/fishpond` });
  });

  document.getElementById("clipBtn").addEventListener("click", async () => {
    const latest = await loadConfig();
    if (!latest.serverUrl || !latest.clipToken) {
      document.getElementById("settingsBox").open = true;
      showResult("warn", "请先在下方「平台连接设置」粘贴专属连接码并保存。");
      return;
    }
    if (!tab?.id || !/^https?:\/\//i.test(tabUrl)) {
      showResult("warn", "请先切换到小红书、知乎、贴吧、B站或招采网页后再点抓取。");
      return;
    }

    const btn = document.getElementById("clipBtn");
    btn.disabled = true;
    btn.textContent = "正在读取本页评论并清洗水贴…";
    try {
      const injected = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractPageSnapshotInTab
      });
      const snap = injected?.[0]?.result;
      if (!snap) {
        showResult("err", "未能读取当前页面内容，请刷新网页后重试。");
        return;
      }
      const platform = detectPlatform(snap.url);
      const res = await fetch(`${latest.serverUrl}/api/fishpond/clip`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${latest.clipToken}`
        },
        body: JSON.stringify({
          platform,
          title: snap.title,
          url: snap.url,
          comments: snap.comments,
          rawText: snap.rawText
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        showResult("err", data.error || "发送失败，请检查平台网址和专属收客密钥是否正确。");
        return;
      }
      if (data.totalExtracted > 0) {
        const addedNote = data.addedCount > 0
          ? `新收进工作台 ${data.addedCount} 位真买家`
          : `提取到 ${data.totalExtracted} 位买家（均已在工作台收件箱中，已自动去重）`;
        showResult("ok", `抓取成功！${addedNote} · 自动过滤 ${data.filteredNoiseCount || 0} 条水贴。`);
        document.getElementById("openAppWrap").classList.remove("hidden");
      } else {
        showResult("warn", `已检查本页内容（过滤 ${data.filteredNoiseCount || 0} 条无关评论），暂未发现明确找卡买家。建议展开评论区后再点一次。`);
      }
    } catch {
      showResult("err", "连不上平台服务，请确认平台正在运行且网址填写正确。");
    } finally {
      btn.disabled = false;
      btn.textContent = "一键抓取本页找卡买家";
    }
  });
}

init();
