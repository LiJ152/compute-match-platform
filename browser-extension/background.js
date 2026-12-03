const STORAGE_KEY = "suanli_clipper_cfg";
const PATROL_STATE_KEY = "suanli_watchlist_patrol_state";
const MAX_WATCHLIST_PER_RUN = 8;

let patrolAbortRequested = false;
let patrolRunning = false;
let activeTempTabId = null;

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
  if (/ccgp\.gov\.cn|\.edu\.cn|\.gov\.cn/i.test(url)) return "招采公示";
  return "公开网页";
}

async function loadConfig() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const cfg = stored[STORAGE_KEY] || {};
  return {
    serverUrl: String(cfg.serverUrl || "").trim().replace(/\/+$/, ""),
    clipToken: String(cfg.clipToken || "").trim(),
    inlineReplyEnabled: cfg.inlineReplyEnabled !== false,
    clipMode: cfg.clipMode === "downstream" ? "downstream" : "upstream"
  };
}

async function callPlatformApi(endpoint, { method = "POST", body = null } = {}) {
  const cfg = await loadConfig();
  if (!cfg.serverUrl || !cfg.clipToken) {
    return { ok: false, status: 400, error: "请先在浏览器插件里粘贴平台专属连接码并保存。" };
  }
  const init = {
    method,
    headers: {
      "Authorization": `Bearer ${cfg.clipToken}`
    }
  };
  if (method !== "GET" && body !== null) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  try {
    const res = await fetch(`${cfg.serverUrl}${endpoint}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      return { ok: false, status: res.status, error: data.error || `请求失败（HTTP ${res.status}）`, data };
    }
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, error: "连不上算力整合平台，请确认平台正在运行且网址正确。" };
  }
}

// 注入到临时巡检标签页的只读评论提取函数（绝不点赞、绝不发评、绝不模拟点击）
function extractPageSnapshotForPatrol() {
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
    const extractOneXhsItem = (node, { hostReplied = false } = {}) => {
      if (!node) return;
      const nickEl = node.querySelector(".author-wrapper .name, .author .name, a.name, .name");
      const textEl = node.querySelector(".content .note-text, .note-text, .content span, [class*='content']");
      const timeEl = node.querySelector(".info .date, .date, [class*='date']");
      if (textEl) {
        pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, {
          isAuthor: hasOwnAuthorTag(node),
          hostReplied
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
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, { isAuthor });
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
      const timeEl = el.querySelector("time, [class*='Time'], [class*='date']");
      const authorTag = el.querySelector("[class*='AuthorTag'], .Tag");
      const isAuthor = Boolean(authorTag && /作者/.test(authorTag.textContent || ""));
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, { isAuthor });
    });
  } else if (/bilibili\.com/i.test(url)) {
    document.querySelectorAll(".reply-item, .sub-reply-item").forEach((el) => {
      const nickEl = el.querySelector(".user-name, a[data-user-id]");
      const textEl = el.querySelector(".reply-content, .sub-reply-content");
      const timeEl = el.querySelector(".reply-time, .sub-reply-time");
      if (textEl) pushComment(nickEl?.textContent, textEl.textContent, timeEl?.textContent, { isAuthor: false });
    });
  }

  const rawText = (document.body?.innerText || "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 14000);
  return { url, title, comments: comments.slice(0, 120), rawText };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      clearTimeout(timer);
      resolve(ok);
    };
    const onUpdated = (updatedId, changeInfo) => {
      if (updatedId === tabId && changeInfo.status === "complete") finish(true);
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    const timer = setTimeout(() => finish(false), timeoutMs);
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) finish(false);
      else if (tab?.status === "complete") finish(true);
    });
  });
}

async function savePatrolState(next) {
  await chrome.storage.local.set({ [PATROL_STATE_KEY]: next });
  return next;
}

async function readPatrolState() {
  const stored = await chrome.storage.local.get(PATROL_STATE_KEY);
  return stored[PATROL_STATE_KEY] || {
    running: false,
    total: 0,
    currentIndex: 0,
    currentTitle: "",
    phaseText: "",
    addedCount: 0,
    noiseCount: 0,
    finishedAt: "",
    lastMessage: ""
  };
}

async function safeCloseTab(tabId) {
  if (!tabId) return;
  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // 标签页已被用户手动关闭时忽略
  }
}

async function runWatchlistSlowPatrol() {
  if (patrolRunning) {
    return { ok: true, alreadyRunning: true, state: await readPatrolState() };
  }
  const listRes = await callPlatformApi("/api/fishpond/ext/watchlist", { method: "GET" });
  if (!listRes.ok) {
    return { ok: false, error: listRes.error };
  }
  const posts = Array.isArray(listRes.data?.posts) ? listRes.data.posts.slice(0, MAX_WATCHLIST_PER_RUN) : [];
  if (!posts.length) {
    const emptyState = await savePatrolState({
      running: false,
      total: 0,
      currentIndex: 0,
      currentTitle: "",
      phaseText: "",
      addedCount: 0,
      noiseCount: 0,
      finishedAt: new Date().toISOString(),
      lastMessage: "平台「常看热帖收藏夹」里暂无带链接的热帖，请先在鱼塘添加常看网址。"
    });
    return { ok: true, empty: true, state: emptyState };
  }

  patrolRunning = true;
  patrolAbortRequested = false;
  let totalAdded = 0;
  let totalNoise = 0;
  let checkedCount = 0;

  await savePatrolState({
    running: true,
    total: posts.length,
    currentIndex: 0,
    currentTitle: posts[0].title,
    phaseText: `准备慢巡 ${posts.length} 篇常看热帖（每次仅开 1 页、拟人停顿 6~10 秒）…`,
    addedCount: 0,
    noiseCount: 0,
    finishedAt: "",
    lastMessage: ""
  });

  // 后台异步慢巡，不阻塞 popup 立即返回
  (async () => {
    try {
      for (let i = 0; i < posts.length; i++) {
        if (patrolAbortRequested) break;
        const post = posts[i];
        const humanWaitMs = 6000 + Math.floor(Math.random() * 4001); // 6~10 秒拟人停顿
        await savePatrolState({
          running: true,
          total: posts.length,
          currentIndex: i + 1,
          currentTitle: post.title,
          phaseText: `正在后台打开第 ${i + 1}/${posts.length} 篇：${post.title}`,
          addedCount: totalAdded,
          noiseCount: totalNoise,
          finishedAt: "",
          lastMessage: ""
        });

        let tempTab = null;
        try {
          tempTab = await chrome.tabs.create({ url: post.url, active: false });
          activeTempTabId = tempTab.id;
          await waitTabComplete(tempTab.id, 15000);
          if (patrolAbortRequested) break;

          await savePatrolState({
            running: true,
            total: posts.length,
            currentIndex: i + 1,
            currentTitle: post.title,
            phaseText: `第 ${i + 1}/${posts.length} 篇已加载，拟人静候 ${(humanWaitMs / 1000).toFixed(1)} 秒后读评论…`,
            addedCount: totalAdded,
            noiseCount: totalNoise,
            finishedAt: "",
            lastMessage: ""
          });

          // 分片等待，方便随时响应停止按钮
          const slices = Math.ceil(humanWaitMs / 500);
          for (let s = 0; s < slices; s++) {
            if (patrolAbortRequested) break;
            await sleep(500);
          }
          if (patrolAbortRequested) break;

          const injected = await chrome.scripting.executeScript({
            target: { tabId: tempTab.id },
            func: extractPageSnapshotForPatrol
          });
          const snap = injected?.[0]?.result;
          if (snap) {
            const curCfg = await loadConfig();
            const clipRes = await callPlatformApi("/api/fishpond/clip", {
              method: "POST",
              body: {
                mode: curCfg.clipMode || "upstream",
                platform: post.platform || detectPlatform(snap.url),
                title: snap.title || post.title,
                url: snap.url || post.url,
                comments: snap.comments,
                rawText: snap.rawText
              }
            });
            if (clipRes.ok) {
              const added = Number(clipRes.data?.addedCount) || 0;
              const extracted = Number(clipRes.data?.totalExtracted) || 0;
              const noise = Number(clipRes.data?.filteredNoiseCount) || 0;
              totalAdded += added;
              totalNoise += noise;
              checkedCount += 1;
              await callPlatformApi("/api/fishpond/ext/watchlist/report", {
                method: "POST",
                body: {
                  postId: post.id,
                  addedCount: added,
                  totalExtracted: extracted,
                  filteredNoiseCount: noise,
                  status: "ok"
                }
              });
            } else {
              await callPlatformApi("/api/fishpond/ext/watchlist/report", {
                method: "POST",
                body: { postId: post.id, status: "error", error: clipRes.error || "抓取失败" }
              });
            }
          }
        } catch {
          await callPlatformApi("/api/fishpond/ext/watchlist/report", {
            method: "POST",
            body: { postId: post.id, status: "error", error: "临时页读取超时" }
          });
        } finally {
          if (tempTab?.id) {
            await safeCloseTab(tempTab.id);
          }
          activeTempTabId = null;
        }

        // 篇与篇之间留 2~3 秒自然间隔
        if (i < posts.length - 1 && !patrolAbortRequested) {
          await sleep(2000 + Math.floor(Math.random() * 1200));
        }
      }
    } finally {
      const stoppedEarly = patrolAbortRequested;
      patrolRunning = false;
      patrolAbortRequested = false;
      if (activeTempTabId) {
        await safeCloseTab(activeTempTabId);
        activeTempTabId = null;
      }
      await callPlatformApi("/api/fishpond/ext/watchlist/report", {
        method: "POST",
        body: {
          summary: {
            checkedCount,
            totalAdded,
            totalNoise,
            stoppedEarly
          }
        }
      });
      await savePatrolState({
        running: false,
        total: posts.length,
        currentIndex: checkedCount,
        currentTitle: "",
        phaseText: "",
        addedCount: totalAdded,
        noiseCount: totalNoise,
        finishedAt: new Date().toISOString(),
        lastMessage: stoppedEarly
          ? `已手动停止慢巡：已巡完 ${checkedCount}/${posts.length} 篇，新收 ${totalAdded} 位真买家，过滤 ${totalNoise} 条水贴。`
          : `慢巡完成！共巡检 ${checkedCount} 篇常看热帖，新收 ${totalAdded} 位真买家，自动过滤 ${totalNoise} 条水贴/同行。`
      });
    }
  })();

  return { ok: true, started: true, total: posts.length };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    const type = msg?.type;
    if (type === "EXT_GET_BOOTSTRAP") {
      const cfg = await loadConfig();
      if (!cfg.serverUrl || !cfg.clipToken) {
        sendResponse({ ok: true, configured: false, inlineReplyEnabled: cfg.inlineReplyEnabled, clipMode: cfg.clipMode, blockedNicknames: [] });
        return;
      }
      const watchRes = await callPlatformApi("/api/fishpond/ext/watchlist", { method: "GET" });
      sendResponse({
        ok: true,
        configured: true,
        inlineReplyEnabled: cfg.inlineReplyEnabled,
        clipMode: cfg.clipMode,
        blockedNicknames: Array.isArray(watchRes.data?.recentBlockedNicknames) ? watchRes.data.recentBlockedNicknames : []
      });
      return;
    }

    if (type === "EXT_CLIP_SINGLE_UPSTREAM") {
      const p = msg.payload || {};
      const res = await callPlatformApi("/api/fishpond/clip", {
        method: "POST",
        body: {
          mode: "upstream",
          platform: p.platform || "",
          title: p.postTitle || "",
          url: p.url || "",
          comments: [{
            nickname: p.nickname || "上游机房",
            text: p.text || "",
            isAuthor: Boolean(p.isAuthor)
          }]
        }
      });
      sendResponse(res);
      return;
    }

    if (type === "EXT_QUICK_REPLY") {
      const res = await callPlatformApi("/api/fishpond/ext/quick-reply", {
        method: "POST",
        body: msg.payload || {}
      });
      sendResponse(res);
      return;
    }

    if (type === "EXT_MARK_CONTACTED") {
      const res = await callPlatformApi("/api/fishpond/ext/mark-contacted", {
        method: "POST",
        body: msg.payload || {}
      });
      sendResponse(res);
      return;
    }

    if (type === "EXT_MARK_PEER") {
      const res = await callPlatformApi("/api/fishpond/ext/mark-peer", {
        method: "POST",
        body: msg.payload || {}
      });
      sendResponse(res);
      return;
    }

    if (type === "EXT_FETCH_WATCHLIST") {
      const res = await callPlatformApi("/api/fishpond/ext/watchlist", { method: "GET" });
      sendResponse(res);
      return;
    }

    if (type === "EXT_START_WATCHLIST_PATROL") {
      const res = await runWatchlistSlowPatrol();
      sendResponse(res);
      return;
    }

    if (type === "EXT_STOP_WATCHLIST_PATROL") {
      patrolAbortRequested = true;
      if (activeTempTabId) {
        await safeCloseTab(activeTempTabId);
        activeTempTabId = null;
      }
      sendResponse({ ok: true, stopping: true });
      return;
    }

    if (type === "EXT_GET_PATROL_STATE") {
      const state = await readPatrolState();
      sendResponse({ ok: true, state: { ...state, running: patrolRunning || state.running } });
      return;
    }

    sendResponse({ ok: false, error: "未知指令" });
  })();
  return true;
});
