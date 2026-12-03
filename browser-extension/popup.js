const STORAGE_KEY = "suanli_clipper_cfg";
let patrolPollTimer = null;

function detectPlatform(url = "") {
  if (/xiaohongshu\.com|xhslink\.com/i.test(url)) return "小红书";
  if (/zhihu\.com/i.test(url)) return "知乎";
  if (/tieba\.baidu\.com/i.test(url)) return "百度贴吧";
  if (/bilibili\.com/i.test(url)) return "B站";
  if (/douyin\.com/i.test(url)) return "抖音";
  if (/v2ex\.com/i.test(url)) return "V2EX";
  if (/nodeseek\.com/i.test(url)) return "NodeSeek";
  if (/hostloc\.com/i.test(url)) return "Hostloc";
  if (/juejin\.cn/i.test(url)) return "稀土掘金";
  if (/goofish\.com|2\.taobao\.com/i.test(url)) return "闲鱼";
  if (/1688\.com/i.test(url)) return "1688";
  if (/maimai\.cn/i.test(url)) return "脉脉";
  if (/mp\.weixin\.qq\.com/i.test(url)) return "微信公众号";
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

function sendBg(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (resp) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: "扩展后台初始化中，请重试" });
        return;
      }
      resolve(resp || { ok: false, error: "无响应" });
    });
  });
}

// 注入到当前打开页面的只读 DOM 提取函数（仅读取用户肉眼可见的评论与正文）
function extractPageSnapshotInTab() {
  const url = location.href;
  const title = (document.title || "").trim();
  const comments = [];
  const seen = new Set();

  const pushComment = (nickname, text, time = "", extra = {}) => {
    const cleanText = String(text || "").replace(/\s+/g, " ").trim();
    const cleanNick = String(nickname || "").replace(/\s+/g, " ").trim() || "社媒买家";
    if (!cleanText || cleanText.length < 3) return;
    const key = `${cleanNick}|${cleanText.slice(0, 36)}`;
    if (seen.has(key)) return;
    seen.add(key);
    comments.push({
      nickname: cleanNick,
      text: cleanText.slice(0, 260),
      time: String(time || "").trim().slice(0, 32),
      isAuthor: Boolean(extra.isAuthor),
      hostReplied: Boolean(extra.hostReplied),
      bio: String(extra.bio || "").replace(/\s+/g, " ").trim().slice(0, 80),
      replyTo: String(extra.replyTo || "").replace(/\s+/g, " ").trim().slice(0, 40)
    });
  };

  if (/xiaohongshu\.com/i.test(url)) {
    const hasOwnAuthorTag = (node) => {
      if (!node) return false;
      const authorZone = node.querySelector(":scope > .right .author-wrapper, :scope > .author-wrapper, .author-wrapper, .author");
      const scope = authorZone || node;
      const tags = scope.querySelectorAll(".tag, .author-tag, [class*='author-tag']");
      for (const t of tags) {
        if (/作者/.test(t.textContent || "")) return true;
      }
      return false;
    };
    const extractOwnBio = (node) => {
      if (!node) return "";
      const authorZone = node.querySelector(":scope > .right .author-wrapper, :scope > .author-wrapper, .author-wrapper, .author");
      if (!authorZone) return "";
      const badges = Array.from(authorZone.querySelectorAll(".tag, .desc, [class*='badge'], [class*='title']"))
        .map((n) => String(n.textContent || "").trim())
        .filter((s) => s && !/^作者$/.test(s));
      return badges.join(" ");
    };
    const extractOneXhsItem = (node, { hostReplied = false } = {}) => {
      if (!node) return;
      const nickEl = node.querySelector(".author-wrapper .name, .author .name, a.name, .name");
      const textEl = node.querySelector(".content .note-text, .note-text, .content span, [class*='content']");
      const timeEl = node.querySelector(".info .date, .date, [class*='date']");
      const rawTextVal = textEl?.textContent || "";
      const replyMatch = rawTextVal.match(/^回复\s*([^\s:：]{1,24})\s*[:：]/);
      const replyToEl = node.querySelector(".reply-to, [class*='reply-name']");
      const replyTo = (replyToEl?.textContent || (replyMatch ? replyMatch[1] : "")).trim();
      if (textEl) {
        pushComment(nickEl?.textContent, rawTextVal, timeEl?.textContent, {
          isAuthor: hasOwnAuthorTag(node),
          hostReplied,
          bio: extractOwnBio(node),
          replyTo
        });
      }
    };

    const parentGroups = document.querySelectorAll(".parent-comment");
    if (parentGroups.length > 0) {
      parentGroups.forEach((parentEl) => {
        const subNodes = Array.from(parentEl.querySelectorAll(".reply-container .comment-item, .list-container .comment-item, .comment-item-sub"));
        const subSet = new Set(subNodes);
        const hostReplied = subNodes.some((sub) => hasOwnAuthorTag(sub));
        const allItems = Array.from(parentEl.querySelectorAll(".comment-item, [class*='comment-item']"));
        const mainItem = allItems.find((n) => !subSet.has(n)) || null;
        if (mainItem) extractOneXhsItem(mainItem, { hostReplied });
        subNodes.forEach((sub) => extractOneXhsItem(sub, { hostReplied: false }));
      });
    } else {
      document.querySelectorAll(".comment-item, [class*='comment-item']").forEach((el) => extractOneXhsItem(el, { hostReplied: false }));
    }
  } else if (/tieba\.baidu\.com/i.test(url)) {
    document.querySelectorAll(".l_post, [data-field*='author']").forEach((el) => {
      const nickEl = el.querySelector(".p_author_name, .d_name a");
      const textEl = el.querySelector(".d_post_content, .j_d_post_content");
      const timeEl = el.querySelector(".tail-info");
      const isAuthor = Boolean(el.querySelector(".louzhubiaoshi_wrap, .louzhubiaoshi"));
      const bioEl = el.querySelector(".d_badge_title, .p_badge");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, { isAuthor, bio: bioEl?.textContent });
    });
    document.querySelectorAll(".lzl_single_post").forEach((el) => {
      const nickEl = el.querySelector("a.j_user_card");
      const textEl = el.querySelector(".lzl_content_main");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, "", { isAuthor: false });
    });
  } else if (/zhihu\.com/i.test(url)) {
    document.querySelectorAll("[class*='CommentContent'], .CommentItemV2, .List-item").forEach((el) => {
      const nickEl = el.querySelector(".UserLink-link, .AuthorInfo-name a, a[href*='/people/']");
      const textEl = el.querySelector(".RichText, .CommentContent, p");
      const bioEl = el.querySelector(".AuthorInfo-badgeText, .UserItem-title");
      const timeEl = el.querySelector("time, [class*='Time'], [class*='date']");
      const authorTag = el.querySelector("[class*='AuthorTag'], .Tag");
      const isAuthor = Boolean(authorTag && /作者/.test(authorTag.textContent || ""));
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, { isAuthor, bio: bioEl?.textContent });
    });
  } else if (/bilibili\.com/i.test(url)) {
    const collectBili = (root) => {
      if (!root) return;
      root.querySelectorAll(".reply-item, .sub-reply-item, bili-comment-renderer, bili-comment-reply-renderer").forEach((el) => {
        const sr = el.shadowRoot || el;
        const nickEl = sr.querySelector("#user-name, .user-name, a[data-user-id]");
        const textEl = sr.querySelector("#content, .reply-content, .sub-reply-content, bili-rich-text");
        const timeEl = sr.querySelector("#pubdate, .reply-time, .sub-reply-time");
        const upTag = sr.querySelector(".up-icon, [class*='up-tag']");
        const contentText = textEl?.shadowRoot ? textEl.shadowRoot.textContent : textEl?.textContent;
        if (contentText) pushComment(nickEl?.textContent, contentText, timeEl?.textContent, { isAuthor: Boolean(upTag) });
      });
    };
    collectBili(document);
    const host = document.querySelector("bili-comments");
    if (host?.shadowRoot) {
      host.shadowRoot.querySelectorAll("bili-comment-thread-renderer").forEach((th) => {
        if (th.shadowRoot) collectBili(th.shadowRoot);
      });
    }
  } else if (/v2ex\.com/i.test(url)) {
    const topicAuthor = document.querySelector(".header small a, .gray a")?.textContent || "V2EX帖主";
    const topicBody = document.querySelector(".topic_content")?.textContent || "";
    if (topicBody.trim()) pushComment(topicAuthor, topicBody, "主帖", { isAuthor: true });
    document.querySelectorAll("[id^='r_']").forEach((el) => {
      const nick = el.querySelector("strong a.dark, a.dark")?.textContent;
      const body = el.querySelector(".reply_content")?.textContent;
      const time = el.querySelector(".ago")?.textContent;
      if (body) pushComment(nick, body, time, { isAuthor: false });
    });
  } else if (/nodeseek\.com/i.test(url)) {
    document.querySelectorAll(".content-item, .post-item, article").forEach((el, idx) => {
      const nick = el.querySelector(".author-name, a[href*='/space/']")?.textContent;
      const body = el.querySelector(".post-content, .markdown-body")?.textContent;
      const time = el.querySelector("time")?.textContent;
      if (body) pushComment(nick || (idx === 0 ? "NodeSeek帖主" : "NodeSeek回复"), body, time, { isAuthor: idx === 0 });
    });
  } else if (/hostloc\.com/i.test(url)) {
    document.querySelectorAll("[id^='post_']").forEach((el, idx) => {
      const nick = el.querySelector(".authi a.xw1, .authi a")?.textContent;
      const body = el.querySelector(".t_f")?.textContent;
      const time = el.querySelector(".authi em")?.textContent;
      if (body) pushComment(nick || (idx === 0 ? "Hostloc帖主" : "Hostloc回复"), body, time, { isAuthor: idx === 0 });
    });
  } else if (/juejin\.cn/i.test(url)) {
    const artAuthor = document.querySelector(".author-name .name, .username")?.textContent || "掘金作者";
    const artBody = document.querySelector(".article-content, .markdown-body")?.textContent || "";
    if (artBody.trim()) pushComment(artAuthor, artBody.slice(0, 600), "正文", { isAuthor: true });
    document.querySelectorAll(".comment-item, .sub-comment-item").forEach((el) => {
      const nick = el.querySelector(".user-box .name, .username")?.textContent;
      const body = el.querySelector(".content, .comment-content")?.textContent;
      if (body) pushComment(nick, body, "", { isAuthor: false });
    });
  } else if (/mp\.weixin\.qq\.com/i.test(url)) {
    const account = document.querySelector("#js_name, .rich_media_meta_nickname")?.textContent || "微信公众号";
    const body = document.querySelector("#js_content")?.textContent || "";
    if (body.trim()) pushComment(account, body.slice(0, 1200), "公众号推文", { isAuthor: true });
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
  const cfg = stored[STORAGE_KEY] || {};
  return {
    serverUrl: cfg.serverUrl || "",
    clipToken: cfg.clipToken || "",
    inlineReplyEnabled: cfg.inlineReplyEnabled !== false,
    clipMode: cfg.clipMode === "downstream" ? "downstream" : "upstream"
  };
}

function renderClipMode(mode = "upstream") {
  const isUp = mode !== "downstream";
  const upBtn = document.getElementById("modeUpstreamBtn");
  const downBtn = document.getElementById("modeDownstreamBtn");
  const clipBtn = document.getElementById("clipBtn");
  const tipEl = document.getElementById("clipModeTip");
  if (upBtn) upBtn.classList.toggle("active", isUp);
  if (downBtn) downBtn.classList.toggle("active", !isUp);
  if (clipBtn && !clipBtn.disabled) {
    clipBtn.textContent = isUp ? "一键抓取本页上游机房 / 渠道" : "一键抓取本页找卡买家";
  }
  if (tipEl) {
    tipEl.textContent = isUp
      ? "默认捞取机房放盘帖与评论区源头报价，自动踢单卡/空壳广告"
      : "仅读当前页可见找卡评论，自动过滤同行广告，绝不自动发评";
  }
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

function renderPatrolState(st = {}) {
  const progressWrap = document.getElementById("patrolProgressWrap");
  const progressBar = document.getElementById("patrolProgressBar");
  const phaseText = document.getElementById("patrolPhaseText");
  const lastMsg = document.getElementById("patrolLastMsg");
  const startBtn = document.getElementById("startPatrolBtn");
  const stopBtn = document.getElementById("stopPatrolBtn");

  if (st.running) {
    const total = Math.max(1, Number(st.total) || 1);
    const cur = Math.min(total, Math.max(0, Number(st.currentIndex) || 0));
    const pct = Math.max(8, Math.round((cur / total) * 100));
    progressWrap.classList.remove("hidden");
    progressBar.style.width = `${pct}%`;
    phaseText.textContent = st.phaseText || `正在慢巡第 ${cur}/${total} 篇…`;
    lastMsg.classList.add("hidden");
    startBtn.disabled = true;
    startBtn.textContent = `后台慢巡中 (${cur}/${total})…`;
    stopBtn.classList.remove("hidden");
    return true;
  }

  progressWrap.classList.add("hidden");
  startBtn.disabled = false;
  startBtn.textContent = "一键慢速巡检常看热帖夹";
  stopBtn.classList.add("hidden");
  if (st.lastMessage) {
    lastMsg.textContent = st.lastMessage;
    lastMsg.classList.remove("hidden");
    if (st.addedCount > 0) {
      document.getElementById("openAppWrap").classList.remove("hidden");
    }
  }
  return false;
}

async function refreshWatchlistMeta() {
  const countPill = document.getElementById("watchlistCountPill");
  const res = await sendBg({ type: "EXT_FETCH_WATCHLIST" });
  if (!res?.ok) {
    countPill.textContent = "未连接";
    return;
  }
  const posts = Array.isArray(res.data?.posts) ? res.data.posts : [];
  const total = Number(res.data?.totalCount) || posts.length;
  countPill.textContent = total > 8 ? `每次 8 / 共 ${total} 篇` : `${posts.length} 篇可巡`;
}

function startPollingPatrolState() {
  if (patrolPollTimer) clearInterval(patrolPollTimer);
  patrolPollTimer = setInterval(async () => {
    const res = await sendBg({ type: "EXT_GET_PATROL_STATE" });
    if (res?.ok && res.state) {
      const stillRunning = renderPatrolState(res.state);
      if (!stillRunning) {
        clearInterval(patrolPollTimer);
        patrolPollTimer = null;
        refreshWatchlistMeta();
      }
    }
  }, 1000);
}

async function init() {
  const cfg = await loadConfig();
  document.getElementById("serverUrlInput").value = cfg.serverUrl || "";
  document.getElementById("clipTokenInput").value = cfg.clipToken || "";
  document.getElementById("inlineToggle").checked = cfg.inlineReplyEnabled !== false;
  renderClipMode(cfg.clipMode);
  renderConnStatus(cfg);

  const switchMode = async (nextMode) => {
    const latest = await loadConfig();
    const cleanMode = nextMode === "downstream" ? "downstream" : "upstream";
    await chrome.storage.local.set({ [STORAGE_KEY]: { ...latest, clipMode: cleanMode } });
    renderClipMode(cleanMode);
  };
  document.getElementById("modeUpstreamBtn")?.addEventListener("click", () => switchMode("upstream"));
  document.getElementById("modeDownstreamBtn")?.addEventListener("click", () => switchMode("downstream"));

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabUrl = tab?.url || "";
  document.getElementById("siteBadge").textContent = detectPlatform(tabUrl);
  document.getElementById("pageTitle").textContent = tab?.title || tabUrl || "未识别当前标签页";

  if (cfg.serverUrl && cfg.clipToken) {
    refreshWatchlistMeta();
  }
  const patrolRes = await sendBg({ type: "EXT_GET_PATROL_STATE" });
  if (patrolRes?.ok && patrolRes.state) {
    const running = renderPatrolState(patrolRes.state);
    if (running) startPollingPatrolState();
  }

  document.getElementById("inlineToggle").addEventListener("change", async (e) => {
    const latest = await loadConfig();
    await chrome.storage.local.set({
      [STORAGE_KEY]: { ...latest, inlineReplyEnabled: Boolean(e.target.checked) }
    });
  });

  document.getElementById("quickPairInput").addEventListener("input", (e) => {
    const parsed = parseQuickPairCode(e.target.value);
    if (parsed) {
      document.getElementById("serverUrlInput").value = parsed.serverUrl;
      document.getElementById("clipTokenInput").value = parsed.clipToken;
    }
  });

  document.getElementById("saveCfgBtn").addEventListener("click", async () => {
    const latest = await loadConfig();
    const quick = parseQuickPairCode(document.getElementById("quickPairInput").value);
    const serverUrl = quick?.serverUrl || normalizeBaseUrl(document.getElementById("serverUrlInput").value);
    const clipToken = quick?.clipToken || document.getElementById("clipTokenInput").value.trim();
    const msgEl = document.getElementById("cfgMsg");
    if (!serverUrl || !clipToken) {
      msgEl.style.color = "#B91C1C";
      msgEl.textContent = "请填写正确的平台网址和专属收客密钥";
      return;
    }
    const next = { ...latest, serverUrl, clipToken };
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    document.getElementById("serverUrlInput").value = serverUrl;
    document.getElementById("clipTokenInput").value = clipToken;
    document.getElementById("quickPairInput").value = "";
    renderConnStatus(next);
    refreshWatchlistMeta();
    msgEl.style.color = "#0F6E51";
    msgEl.textContent = "连接设置已保存！现在可抓取、慢巡或原网页答疑。";
  });

  document.getElementById("openAppBtn").addEventListener("click", async () => {
    const latest = await loadConfig();
    if (!latest.serverUrl) return;
    await chrome.tabs.create({ url: `${latest.serverUrl}/platform.html#/fishpond` });
  });

  document.getElementById("startPatrolBtn").addEventListener("click", async () => {
    const latest = await loadConfig();
    if (!latest.serverUrl || !latest.clipToken) {
      document.getElementById("settingsBox").open = true;
      showResult("warn", "请先在下方「平台连接设置」粘贴专属连接码并保存。");
      return;
    }
    const startBtn = document.getElementById("startPatrolBtn");
    startBtn.disabled = true;
    startBtn.textContent = "正在拉取常看热帖清单…";
    const res = await sendBg({ type: "EXT_START_WATCHLIST_PATROL" });
    if (!res?.ok) {
      startBtn.disabled = false;
      startBtn.textContent = "一键慢速巡检常看热帖夹";
      showResult("err", res?.error || "启动慢巡失败，请检查平台连接");
      return;
    }
    if (res.empty && res.state) {
      renderPatrolState(res.state);
      return;
    }
    const stRes = await sendBg({ type: "EXT_GET_PATROL_STATE" });
    if (stRes?.ok && stRes.state) renderPatrolState(stRes.state);
    startPollingPatrolState();
  });

  document.getElementById("stopPatrolBtn").addEventListener("click", async () => {
    await sendBg({ type: "EXT_STOP_WATCHLIST_PATROL" });
    const stRes = await sendBg({ type: "EXT_GET_PATROL_STATE" });
    if (stRes?.ok && stRes.state) renderPatrolState(stRes.state);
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
      const activeMode = latest.clipMode === "downstream" ? "downstream" : "upstream";
      const res = await fetch(`${latest.serverUrl}/api/fishpond/clip`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${latest.clipToken}`
        },
        body: JSON.stringify({
          mode: activeMode,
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
      const targetWord = activeMode === "upstream" ? "上游机房/渠道" : "找卡买家";
      if (data.totalExtracted > 0) {
        const addedNote = data.addedCount > 0
          ? `新收进工作台 ${data.addedCount} 条${targetWord}`
          : `提取到 ${data.totalExtracted} 条${targetWord}（均已在鱼塘中，已自动去重）`;
        const aiTag = data.aiFiltered ? " · AI 已语义去伪" : "";
        showResult("ok", `抓取成功！${addedNote} · 自动过滤 ${data.filteredNoiseCount || 0} 条水贴/垃圾${aiTag}。`);
        document.getElementById("openAppWrap").classList.remove("hidden");
      } else {
        showResult("warn", `已检查本页内容（过滤 ${data.filteredNoiseCount || 0} 条无效内容），暂未发现明确${targetWord}。建议展开评论区后再点一次。`);
      }
    } catch {
      showResult("err", "连不上平台服务，请确认平台正在运行且网址填写正确。");
    } finally {
      btn.disabled = false;
      const latestAfter = await loadConfig();
      renderClipMode(latestAfter.clipMode);
    }
  });
}

window.addEventListener("unload", () => {
  if (patrolPollTimer) clearInterval(patrolPollTimer);
});

init();
