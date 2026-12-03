(() => {
  // 防止重复注入
  if (window.__SUANLI_FP_CONTENT_INIT__) return;
  window.__SUANLI_FP_CONTENT_INIT__ = true;

  const NOISE_RE = /^(?:蹲|同蹲|蹲一个|蹲一下|插眼|马住|mark|收藏|已藏|赞|好厉害|学习了|感谢分享|谢谢分享|厉害|牛+|666+|哈哈哈+|确实|有道理|支持|顶|沙发|打卡|dd|滴滴|私|已私|求私|私信你了|求带)[\s!！。.~～?？]*$/i;
  const INTENT_RE = /(?:租|算力|机房|整机|八卡|8卡|4卡|多卡|几台|报价|多少钱|价格|预算|试机|测试|微调|训练|推理|显存|专票|含税|包电|怎么联系|有货|能接|求推|推荐|排期|H200|H100|H800|H20|B200|A100|A800|L40S?|4090|5090|910B|昇腾)/i;
  const SELLER_PEER_RE = /(?:自家机房|一手资源|机房直出|欢迎同行|同业合作|返佣|找我租|私我报价|有现货可出|全网最低价|需要联系我|随时可看机|我们机房|算力直供|源头机房|出租各种卡)/i;
  const SELLER_NICK_RE = /(?:算力租赁|智算中心|机房直供|IDC机房|GPU出租|显卡出租|服务器租售|算力云|算力渠道|一手资源|算力销售|算力顾问|机柜托管)/i;
  const DIY_GAMER_RE = /(?:自己装机|组装电脑|打游戏|黑神话|吃鸡|显卡天梯|买一张|单卡玩|笔记本电脑|二手显卡卖|装机配置单|学生党.*按小时|毕设.*按小时)/i;
  const UPSTREAM_OFFER_RE = /(?:自有|自持|自家机房|机房直出|机房直租|一手资源|智算中心|算力中心|算力池|IDC|包柜|空机|整机出租|可看机房|支持考察|包月|清仓|余卡|可排期|裸金属)/i;
  const MODEL_RE = /(H200|H100|H800|H20|B200|A100|A800|A30|L40S?|L20|(?:RTX\s*)?(?:5090|4090D?|3090)|910B\d?|昇腾\s*910B)/i;

  let inlineEnabled = true;
  let configured = false;
  let clipMode = "upstream";
  let blockedSet = new Set();
  let activePopover = null;
  let scanTimer = null;

  function detectCurrentPlatform() {
    const h = location.hostname;
    if (/xiaohongshu\.com/i.test(h)) return "小红书";
    if (/zhihu\.com/i.test(h)) return "知乎";
    if (/tieba\.baidu\.com/i.test(h)) return "百度贴吧";
    if (/v2ex\.com/i.test(h)) return "V2EX";
    if (/nodeseek\.com/i.test(h)) return "NodeSeek";
    if (/hostloc\.com/i.test(h)) return "Hostloc";
    if (/juejin\.cn/i.test(h)) return "稀土掘金";
    if (/bilibili\.com/i.test(h)) return "B站";
    if (/douyin\.com/i.test(h)) return "抖音";
    return "社媒";
  }

  function isSuspectedUpstreamComment({ nickname, text }) {
    const cleanText = String(text || "").replace(/\s+/g, " ").trim();
    const cleanNick = String(nickname || "").replace(/\s+/g, " ").trim();
    if (!cleanText || cleanText.length < 6) return false;
    if (cleanNick && blockedSet.has(cleanNick.toLowerCase())) return false;
    if (NOISE_RE.test(cleanText)) return false;
    if (DIY_GAMER_RE.test(cleanText)) return false;
    return SELLER_NICK_RE.test(cleanNick) || SELLER_PEER_RE.test(cleanText) || (UPSTREAM_OFFER_RE.test(cleanText) && (MODEL_RE.test(cleanText) || /机房|算力|整机|机柜|包月/.test(cleanText)));
  }

  function isSuspectedBuyerComment({ nickname, text, isAuthor }) {
    if (isAuthor) return false;
    const cleanText = String(text || "").replace(/\s+/g, " ").trim();
    const cleanNick = String(nickname || "").replace(/\s+/g, " ").trim();
    if (!cleanText || cleanText.length < 4) return false;
    if (cleanNick && blockedSet.has(cleanNick.toLowerCase())) return false;
    if (NOISE_RE.test(cleanText)) return false;
    if (SELLER_NICK_RE.test(cleanNick) || SELLER_PEER_RE.test(cleanText)) return false;
    if (DIY_GAMER_RE.test(cleanText)) return false;
    return INTENT_RE.test(cleanText);
  }

  function sendBgMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: "扩展后台休眠中，请刷新页面后重试" });
            return;
          }
          resolve(resp || { ok: false, error: "无响应" });
        });
      } catch {
        resolve({ ok: false, error: "扩展连接已更新，请刷新网页后重试" });
      }
    });
  }

  function closeActivePopover() {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
  }

  function removeButtonsByNickname(nickname) {
    const norm = String(nickname || "").trim().toLowerCase();
    if (!norm) return;
    document.querySelectorAll(".sl-fp-inline-btn").forEach((btn) => {
      if (String(btn.dataset.slNick || "").trim().toLowerCase() === norm) {
        btn.remove();
      }
    });
  }

  function removeAllInlineButtons() {
    closeActivePopover();
    document.querySelectorAll(".sl-fp-inline-btn").forEach((b) => b.remove());
    document.querySelectorAll("[data-sl-fp-bound='1']").forEach((el) => {
      delete el.dataset.slFpBound;
    });
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        return true;
      } catch {
        return false;
      }
    }
  }

  function positionPopoverNearButton(pop, anchorBtn) {
    const rect = anchorBtn.getBoundingClientRect();
    const popW = 348;
    const popH = 270;
    let left = rect.left;
    if (left + popW > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popW - 12);
    }
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 6);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  async function openQuickReplyPopover(anchorBtn, info) {
    closeActivePopover();
    const pop = document.createElement("div");
    pop.className = "sl-fp-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "算力答疑短评");

    const head = document.createElement("div");
    head.className = "sl-fp-pop-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "sl-fp-pop-title";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = `答疑 · ${info.nickname}`;
    titleWrap.appendChild(titleSpan);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sl-fp-pop-close";
    closeBtn.textContent = "×";
    closeBtn.title = "关闭";
    closeBtn.addEventListener("click", closeActivePopover);
    head.appendChild(titleWrap);
    head.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "sl-fp-pop-body";

    const metaRow = document.createElement("div");
    metaRow.className = "sl-fp-pop-meta";
    const loadingPill = document.createElement("span");
    loadingPill.className = "sl-fp-pill";
    loadingPill.textContent = "正在按老板口吻生成防折叠短评…";
    metaRow.appendChild(loadingPill);

    const textarea = document.createElement("textarea");
    textarea.className = "sl-fp-pop-textarea";
    textarea.placeholder = "正在生成脱敏短评…";
    textarea.disabled = true;

    const tipRow = document.createElement("div");
    tipRow.className = "sl-fp-pop-tip";
    const tipLeft = document.createElement("span");
    tipLeft.textContent = "100% 人工 Ctrl+V 发送，不自动发评";
    const charCount = document.createElement("span");
    charCount.textContent = "0 字";
    tipRow.appendChild(tipLeft);
    tipRow.appendChild(charCount);

    textarea.addEventListener("input", () => {
      charCount.textContent = `${textarea.value.trim().length} 字`;
    });

    const actions = document.createElement("div");
    actions.className = "sl-fp-pop-actions";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "sl-fp-btn-pri";
    copyBtn.textContent = "复制回复并记已联系";
    copyBtn.disabled = true;

    const swapBtn = document.createElement("button");
    swapBtn.type = "button";
    swapBtn.className = "sl-fp-btn-ghost";
    swapBtn.textContent = "换一句";
    swapBtn.disabled = true;

    actions.appendChild(copyBtn);
    actions.appendChild(swapBtn);

    const foot = document.createElement("div");
    foot.className = "sl-fp-pop-foot";
    const statusMsg = document.createElement("span");
    statusMsg.className = "sl-fp-status-msg";
    statusMsg.textContent = "";

    const peerBtn = document.createElement("button");
    peerBtn.type = "button";
    peerBtn.className = "sl-fp-peer-btn";
    peerBtn.textContent = "✕ 标为同行";
    peerBtn.title = "把该账号送进平台拉黑学习库，以后不再提醒";

    foot.appendChild(statusMsg);
    foot.appendChild(peerBtn);

    body.appendChild(metaRow);
    body.appendChild(textarea);
    body.appendChild(tipRow);
    body.appendChild(actions);
    body.appendChild(foot);
    pop.appendChild(head);
    pop.appendChild(body);
    document.body.appendChild(pop);
    activePopover = pop;
    positionPopoverNearButton(pop, anchorBtn);

    let lastGeneratedModel = info.modelHint || "";

    const loadDraft = async (avoidText = "") => {
      copyBtn.disabled = true;
      swapBtn.disabled = true;
      textarea.disabled = true;
      statusMsg.className = "sl-fp-status-msg";
      statusMsg.textContent = "";
      const res = await sendBgMessage({
        type: "EXT_QUICK_REPLY",
        payload: {
          platform: info.platform,
          postTitle: info.postTitle,
          url: location.href,
          nickname: info.nickname,
          commentText: info.text,
          modelHint: info.modelHint,
          avoidText
        }
      });
      if (!res.ok) {
        metaRow.innerHTML = "";
        const errPill = document.createElement("span");
        errPill.className = "sl-fp-pill";
        errPill.textContent = "未连上平台";
        metaRow.appendChild(errPill);
        statusMsg.className = "sl-fp-status-msg err";
        statusMsg.textContent = res.error || "生成失败，请检查插件连接码";
        return;
      }
      const d = res.data || {};
      lastGeneratedModel = d.matchedModel || info.modelHint || "";
      metaRow.innerHTML = "";
      if (lastGeneratedModel) {
        const p1 = document.createElement("span");
        p1.className = "sl-fp-pill";
        p1.textContent = lastGeneratedModel;
        metaRow.appendChild(p1);
      }
      if (d.priceHint) {
        const p2 = document.createElement("span");
        p2.className = "sl-fp-pill ok";
        p2.textContent = `参考区间 ${d.priceHint}`;
        metaRow.appendChild(p2);
      } else {
        const p2 = document.createElement("span");
        p2.className = "sl-fp-pill";
        p2.textContent = d.styleApplied ? "已套用老板口吻" : "防折叠脱敏短评";
        metaRow.appendChild(p2);
      }
      textarea.value = d.replyText || "";
      textarea.disabled = false;
      charCount.textContent = `${textarea.value.trim().length} 字`;
      copyBtn.disabled = false;
      swapBtn.disabled = false;
    };

    swapBtn.addEventListener("click", () => {
      loadDraft(textarea.value.trim());
    });

    copyBtn.addEventListener("click", async () => {
      const textToCopy = textarea.value.trim();
      if (!textToCopy) return;
      copyBtn.disabled = true;
      const copied = await copyToClipboard(textToCopy);
      const saveRes = await sendBgMessage({
        type: "EXT_MARK_CONTACTED",
        payload: {
          platform: info.platform,
          postTitle: info.postTitle,
          url: location.href,
          nickname: info.nickname,
          commentText: info.text,
          modelText: lastGeneratedModel,
          replyText: textToCopy
        }
      });
      copyBtn.disabled = false;
      if (saveRes.ok) {
        anchorBtn.textContent = "已记联系";
        anchorBtn.classList.add("is-done");
        const followDate = saveRes.data?.nextFollowUpDate || "2 天后";
        statusMsg.className = "sl-fp-status-msg";
        statusMsg.textContent = copied
          ? `已复制！请 Ctrl+V 粘贴（已记入鱼塘，约 ${followDate} 回访）`
          : `已记入鱼塘（约 ${followDate} 回访），请手动复制上方文字`;
      } else {
        statusMsg.className = "sl-fp-status-msg err";
        statusMsg.textContent = copied
          ? `已复制文字，但记账失败：${saveRes.error || ""}`
          : (saveRes.error || "记账失败");
      }
    });

    peerBtn.addEventListener("click", async () => {
      peerBtn.disabled = true;
      const res = await sendBgMessage({
        type: "EXT_MARK_PEER",
        payload: {
          nickname: info.nickname,
          platform: info.platform,
          postTitle: info.postTitle,
          url: location.href,
          commentText: info.text,
          reason: "peer_seller"
        }
      });
      if (res.ok) {
        blockedSet.add(info.nickname.toLowerCase());
        removeButtonsByNickname(info.nickname);
        closeActivePopover();
      } else {
        peerBtn.disabled = false;
        statusMsg.className = "sl-fp-status-msg err";
        statusMsg.textContent = res.error || "拉黑失败";
      }
    });

    await loadDraft("");
  }

  function attachButtonToComment(containerEl, mountTargetEl, info, mode = "downstream") {
    if (!containerEl || !mountTargetEl || containerEl.dataset.slFpBound === "1") return;
    containerEl.dataset.slFpBound = "1";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sl-fp-inline-btn";
    btn.dataset.slNick = info.nickname;
    if (mode === "upstream") {
      btn.textContent = "+ 收为上游";
      btn.title = "一键收入算力整合平台「找上游机房」线索池，自动分级与折算含税价";
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = "收录中…";
        const res = await sendBgMessage({
          type: "EXT_CLIP_SINGLE_UPSTREAM",
          payload: {
            platform: info.platform,
            postTitle: info.postTitle,
            url: location.href,
            nickname: info.nickname,
            text: info.text,
            isAuthor: Boolean(info.isAuthor)
          }
        });
        if (res?.ok && (res.data?.totalExtracted > 0 || res.data?.addedCount > 0)) {
          btn.textContent = "✓ 已收上游";
          btn.classList.add("is-done");
        } else {
          btn.disabled = false;
          btn.textContent = res?.ok ? "已过滤" : "重试收录";
        }
      });
    } else {
      btn.textContent = "答疑";
      btn.title = "按老板口吻生成脱敏防折叠短评（人工 Ctrl+V 发送，零封号）";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openQuickReplyPopover(btn, info);
      });
    }
    mountTargetEl.appendChild(btn);
  }

  function scanCommentsAndMount() {
    if (!inlineEnabled || !configured) return;
    const platform = detectCurrentPlatform();
    const postTitle = (document.title || "").trim();
    const isUp = clipMode !== "downstream";
    const matchComment = (payload) => (isUp ? isSuspectedUpstreamComment(payload) : isSuspectedBuyerComment(payload));

    if (platform === "小红书") {
      document.querySelectorAll(".comment-item, [class*='comment-item']").forEach((el) => {
        if (el.dataset.slFpBound === "1") return;
        const nickEl = el.querySelector(".author-wrapper .name, .author .name, a.name, .name");
        const textEl = el.querySelector(".content .note-text, .note-text, .content span, [class*='content']");
        const authorZone = el.querySelector(":scope > .right .author-wrapper, :scope > .author-wrapper, .author-wrapper, .author");
        let isAuthor = false;
        if (authorZone) {
          authorZone.querySelectorAll(".tag, .author-tag, [class*='author-tag']").forEach((t) => {
            if (/作者/.test(t.textContent || "")) isAuthor = true;
          });
        }
        const nickname = String(nickEl?.textContent || "").trim() || (isUp ? "小红书机房" : "小红书买家");
        const text = String(textEl?.textContent || "").replace(/\s+/g, " ").trim();
        if (!matchComment({ nickname, text, isAuthor })) return;
        const modelHint = ((`${text} ${postTitle}`).match(MODEL_RE) || [])[1] || "";
        const mount = authorZone || nickEl?.parentElement || textEl?.parentElement;
        attachButtonToComment(el, mount, { platform, postTitle, nickname, text, modelHint, isAuthor }, isUp ? "upstream" : "downstream");
      });
    } else if (platform === "知乎") {
      document.querySelectorAll(".CommentItemV2, [class*='CommentContent'], .List-item").forEach((el) => {
        if (el.dataset.slFpBound === "1") return;
        const nickEl = el.querySelector(".UserLink-link, .AuthorInfo-name a, a[href*='/people/']");
        const textEl = el.querySelector(".RichText, .CommentContent, p");
        const authorTag = el.querySelector("[class*='AuthorTag'], .Tag");
        const isAuthor = Boolean(authorTag && /作者/.test(authorTag.textContent || ""));
        const nickname = String(nickEl?.textContent || "").trim() || (isUp ? "知乎机房" : "知乎买家");
        const text = String(textEl?.textContent || "").replace(/\s+/g, " ").trim();
        if (!matchComment({ nickname, text, isAuthor })) return;
        const modelHint = ((`${text} ${postTitle}`).match(MODEL_RE) || [])[1] || "";
        const mount = nickEl?.parentElement || textEl?.parentElement;
        attachButtonToComment(el, mount, { platform, postTitle, nickname, text, modelHint, isAuthor }, isUp ? "upstream" : "downstream");
      });
    } else if (platform === "百度贴吧") {
      document.querySelectorAll(".l_post, .lzl_single_post").forEach((el) => {
        if (el.dataset.slFpBound === "1") return;
        const isSub = el.classList.contains("lzl_single_post");
        const nickEl = el.querySelector(isSub ? "a.j_user_card" : ".p_author_name, .d_name a");
        const textEl = el.querySelector(isSub ? ".lzl_content_main" : ".d_post_content, .j_d_post_content");
        const isAuthor = !isSub && Boolean(el.querySelector(".louzhubiaoshi_wrap, .louzhubiaoshi"));
        const nickname = String(nickEl?.textContent || "").trim() || (isUp ? "贴吧机房" : "贴吧买家");
        const text = String(textEl?.textContent || "").replace(/\s+/g, " ").trim();
        if (!matchComment({ nickname, text, isAuthor })) return;
        const modelHint = ((`${text} ${postTitle}`).match(MODEL_RE) || [])[1] || "";
        const mount = nickEl?.parentElement || textEl?.parentElement;
        attachButtonToComment(el, mount, { platform, postTitle, nickname, text, modelHint, isAuthor }, isUp ? "upstream" : "downstream");
      });
    } else if (isUp && (platform === "V2EX" || platform === "NodeSeek" || platform === "Hostloc" || platform === "稀土掘金")) {
      const sel = platform === "V2EX" ? "[id^='r_']"
        : platform === "NodeSeek" ? ".content-item, .post-item"
          : platform === "Hostloc" ? "[id^='post_']"
            : ".comment-item, .sub-comment-item";
      document.querySelectorAll(sel).forEach((el) => {
        if (el.dataset.slFpBound === "1") return;
        const nickEl = el.querySelector("strong a.dark, .author-name, .authi a, .user-box .name, .username");
        const textEl = el.querySelector(".reply_content, .post-content, .t_f, .content, .comment-content");
        const nickname = String(nickEl?.textContent || "").trim() || `${platform}机房`;
        const text = String(textEl?.textContent || "").replace(/\s+/g, " ").trim();
        if (!isSuspectedUpstreamComment({ nickname, text })) return;
        const modelHint = ((`${text} ${postTitle}`).match(MODEL_RE) || [])[1] || "";
        const mount = nickEl?.parentElement || textEl?.parentElement;
        attachButtonToComment(el, mount, { platform, postTitle, nickname, text, modelHint, isAuthor: false }, "upstream");
      });
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanCommentsAndMount();
    }, 500);
  }

  // 点击空白处或按 Esc 优雅关闭浮窗
  document.addEventListener("click", (e) => {
    if (!activePopover) return;
    if (activePopover.contains(e.target)) return;
    if (e.target.closest?.(".sl-fp-inline-btn")) return;
    closeActivePopover();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeActivePopover();
  });

  // 监听 popup 开关与上下游模式实时切换
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.suanli_clipper_cfg) return;
    const next = changes.suanli_clipper_cfg.newValue || {};
    const prevMode = clipMode;
    configured = Boolean(next.serverUrl && next.clipToken);
    inlineEnabled = next.inlineReplyEnabled !== false;
    clipMode = next.clipMode === "downstream" ? "downstream" : "upstream";
    if (!inlineEnabled || !configured || prevMode !== clipMode) {
      removeAllInlineButtons();
    }
    if (inlineEnabled && configured) {
      scheduleScan();
    }
  });

  async function bootstrap() {
    const res = await sendBgMessage({ type: "EXT_GET_BOOTSTRAP" });
    if (!res?.ok) return;
    configured = Boolean(res.configured);
    inlineEnabled = res.inlineReplyEnabled !== false;
    clipMode = res.clipMode === "downstream" ? "downstream" : "upstream";
    blockedSet = new Set(
      (Array.isArray(res.blockedNicknames) ? res.blockedNicknames : [])
        .map((n) => String(n || "").trim().toLowerCase())
        .filter(Boolean)
    );
    if (configured && inlineEnabled) {
      scanCommentsAndMount();
    }
    const observer = new MutationObserver(() => {
      if (configured && inlineEnabled) scheduleScan();
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  bootstrap();
})();
