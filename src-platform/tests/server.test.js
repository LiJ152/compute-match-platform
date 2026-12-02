import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPlatformServer, normalizeAiParseResult, normalizeAiBatchParseResult, normalizeAiBriefCards } from "../../server/index.mjs";

test("今日策略作战卡归一化：只认清单编号、去重、截断并清洗违禁词", () => {
  const cards = normalizeAiBriefCards({
    cards: [
      { ref: "deal:a", tag: "抓大单", reason: "今天推签约", wechat: "张总，机器给您锁定了，今天能签吗？" },
      { ref: "deal:fake", tag: "编造", reason: "x", wechat: "x" },
      { ref: "deal:a", tag: "重复", reason: "y", wechat: "y" },
      { ref: "fee:b:n1", tag: "催回款", reason: "r".repeat(200), wechat: "w" },
      "garbage"
    ]
  }, ["deal:a", "fee:b:n1"]);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((c) => c.ref), ["deal:a", "fee:b:n1"]);
  assert.equal(/锁定/.test(cards[0].wechat), false);
  assert.ok(cards[1].reason.length <= 80);
  assert.deepEqual(normalizeAiBriefCards(null, ["deal:a"]), []);
});

test("AI 接口：今日策略按候选清单返回作战卡，微信回话关联商机时带守价与防泄露约束", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-copilot-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  fs.writeFileSync(path.join(tmpDir, "ai-config.json"), JSON.stringify({ apiKey: "sk-test-copilot", model: "deepseek-chat", baseUrl: "https://api.deepseek.com" }), "utf8");
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("api.deepseek.com")) {
      const body = JSON.parse(init.body);
      captured.push(body);
      const sys = body.messages[0].content;
      const content = sys.includes("谈单军师")
        ? JSON.stringify({ cards: [
          { ref: "deal:real", tag: "防丢单", reason: "今天问清审批卡点", wechat: "王总，审批到哪步了？" },
          { ref: "deal:invented", tag: "抓大单", reason: "编的", wechat: "编的" }
        ] })
        : sys.includes("今天最值得优先推进")
          ? JSON.stringify({ points: ["旧版要点一"] })
          : JSON.stringify({ replies: [{ style: "简短口语版", text: "价格已经很实在了，我们支持先测再签" }] });
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return origFetch(url, init);
  };
  const server = createPlatformServer({ dataDir: tmpDir, distDir, adminUser: "admin", adminPass: "Suanli@2026" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await origFetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const post = (payload) => origFetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(payload)
    }).then((r) => r.json());

    const brief = await post({ task: "brief", context: { today: "2026-12-01", candidates: [
      { ref: "deal:real", kind: "deal-stale", tag: "防丢单 · 沉睡5天", title: "某客户 · H200", facts: ["已 5 天无跟进"] }
    ] } });
    assert.deepEqual(brief.cards.map((c) => c.ref), ["deal:real"]);
    assert.equal(brief.points, undefined);

    const legacy = await post({ task: "brief", context: { activeDeals: [] } });
    assert.deepEqual(legacy.points, ["旧版要点一"]);

    const reply = await post({
      task: "reply",
      input: "",
      counterpartMessage: "友商报 13.8 万，你们能不能再降点？",
      context: { deal: { customer: "某客户", customerPrice: "145000 元 / 台 / 月", upstreamFloorPrice: "130000 元 / 台 / 月" } }
    });
    assert.equal(reply.replies.length, 1);
    const replyCall = captured[captured.length - 1];
    assert.ok(replyCall.messages[0].content.includes("绝对不能出现机房底价"));
    assert.ok(replyCall.messages[1].content.includes("对方原话：友商报 13.8 万"));

    const emptyReply = await origFetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ task: "reply", input: "", counterpartMessage: "" })
    });
    assert.equal(emptyReply.status, 400);
  } finally {
    globalThis.fetch = origFetch;
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("云端服务端：鉴权门禁、原子持久化、每日快照与密码修改全链路", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-srv-"));
  const server = createPlatformServer({
    dataDir: tmpDir,
    distDir: path.resolve("dist-platform"),
    adminUser: "admin",
    adminPass: "Suanli@2026"
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. 未登录拦截
    const unauthGet = await fetch(`${base}/api/state`);
    assert.equal(unauthGet.status, 401);
    const unauthPut = await fetch(`${base}/api/state`, { method: "PUT", body: "{}" });
    assert.equal(unauthPut.status, 401);

    // 2. 错密码登录返回 401
    const badLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "wrong" })
    });
    assert.equal(badLogin.status, 401);

    // 3. 正确密码登录签发 HttpOnly Cookie
    const goodLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get("set-cookie");
    assert.ok(setCookie && setCookie.includes("suanli_session="));
    const cookieHeader = setCookie.split(";")[0];

    // 4. 写入业务状态并生成每日快照
    const payload = {
      demands: [{ id: "d1", customerName: "云端测试客户" }],
      resources: [],
      deals: []
    };
    const putRes = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ state: payload })
    });
    assert.equal(putRes.status, 200);

    const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    assert.ok(fs.existsSync(path.join(tmpDir, "backups", `${today}.json`)));

    // 5. 读回状态
    const getRes = await fetch(`${base}/api/state`, { headers: { Cookie: cookieHeader } });
    const getData = await getRes.json();
    assert.equal(getData.exists, true);
    assert.equal(getData.state.demands[0].customerName, "云端测试客户");

    // 6. 修改密码后旧密码失效，新密码生效
    const chgRes = await fetch(`${base}/api/auth/password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ oldPassword: "Suanli@2026", newPassword: "NewPass#999" })
    });
    assert.equal(chgRes.status, 200);

    const oldPassLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(oldPassLogin.status, 401);

    const newPassLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "NewPass#999" })
    });
    assert.equal(newPassLogin.status, 200);
    const newCookie = newPassLogin.headers.get("set-cookie").split(";")[0];

    // 7. 删除 backups 目录后 GET /api/backups 判空返回 200 + []
    fs.rmSync(path.join(tmpDir, "backups"), { recursive: true, force: true });
    const emptyBackupsRes = await fetch(`${base}/api/backups`, { headers: { Cookie: newCookie } });
    assert.equal(emptyBackupsRes.status, 200);
    const emptyBackupsData = await emptyBackupsRes.json();
    assert.equal(emptyBackupsData.ok, true);
    assert.deepEqual(emptyBackupsData.backups, []);

    // 8. 退出登录
    const logoutRes = await fetch(`${base}/api/auth/logout`, { method: "POST" });
    assert.equal(logoutRes.status, 200);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("DeepSeek AI 配置鉴权、脱敏读取、未配置拦截与清除", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-ai-test-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const unauth = await fetch(`${base}/api/ai/config`);
    assert.equal(unauth.status, 401);

    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const saveRes = await fetch(`${base}/api/ai/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ apiKey: "sk-test-secret-12345678", model: "deepseek-chat", baseUrl: "https://api.deepseek.com" })
    });
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();
    assert.equal(saved.configured, true);
    assert.ok(!saved.maskedKey.includes("12345678"));
    assert.ok(saved.maskedKey.endsWith("5678"));

    const clearRes = await fetch(`${base}/api/ai/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ clearKey: true })
    });
    const cleared = await clearRes.json();
    assert.equal(cleared.configured, false);
    assert.equal(cleared.maskedKey, "");

    const chatNoKey = await fetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ task: "ping" })
    });
    assert.equal(chatNoKey.status, 400);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("P0安全加固：反代IP隔离限流、防匿名踢出、SSRF拦截、AI限流、JSON400与并发串行写盘", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-p0-sec-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir, aiRateLimitPerMinute: 2 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    // 1. 反代 X-Real-IP 隔离限流：攻击 IP 失败 10 次封锁，正常 IP 仍可登录
    for (let i = 0; i < 10; i++) {
      await fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Real-IP": "203.0.113.10" },
        body: JSON.stringify({ username: "admin", password: "wrong" })
      });
    }
    const blockedRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Real-IP": "203.0.113.10" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(blockedRes.status, 429);

    const normalRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Real-IP": "203.0.113.99" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(normalRes.status, 200);
    const cookie = normalRes.headers.get("set-cookie").split(";")[0];

    // 2. 匿名 POST /api/auth/logout 不应踢掉已登录管理员会话
    const anonLogout = await fetch(`${base}/api/auth/logout`, { method: "POST" });
    assert.equal(anonLogout.status, 200);
    const stillValid = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } });
    assert.equal((await stillValid.json()).authenticated, true);

    // 3. 畸形 JSON 返回 400 而非 500
    const badJson = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: "{bad-json"
    });
    assert.equal(badJson.status, 400);

    // 4. AI 配置拦截内网 / 云元数据 SSRF 地址
    for (const badUrl of ["https://169.254.169.254", "https://10.0.0.1", "https://192.168.1.1"]) {
      const ssrfRes = await fetch(`${base}/api/ai/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ baseUrl: badUrl })
      });
      assert.equal(ssrfRes.status, 400);
    }

    // 5. AI 接口每分钟限流（aiRateLimitPerMinute = 2，第 3 次返回 429）
    for (let i = 0; i < 2; i++) {
      await fetch(`${base}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ task: "ping" })
      });
    }
    const aiLimited = await fetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ task: "ping" })
    });
    assert.equal(aiLimited.status, 429);

    // 6. 并发 PUT /api/state 串行落盘，版本号连续递增
    const writes = await Promise.all([1, 2, 3, 4].map((n) =>
      fetch(`${base}/api/state`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ state: { demands: [{ id: `d_${n}`, customerName: `并发_${n}` }], resources: [], deals: [] } })
      }).then((r) => r.json())
    ));
    const revs = writes.map((w) => w.rev).sort((a, b) => a - b);
    assert.deepEqual(revs, [1, 2, 3, 4]);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("清理无用旧图：保留已引用与新上传图片，安全删除超龄孤儿文件", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-cleanup-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir, uploadCleanupMinAgeMs: 5000 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const png1px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const upUsed = await (await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: png1px, fileName: "used.png" }) })).json();
    const upRecent = await (await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: png1px, fileName: "recent.png" }) })).json();
    const upOld = await (await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: png1px, fileName: "old.png" }) })).json();

    // 把 upOld 修改时间调回 1 小时前，模拟超龄孤儿文件
    const oldTime = new Date(Date.now() - 3600 * 1000);
    fs.utimesSync(path.join(tmpDir, "uploads", upOld.id), oldTime, oldTime);

    await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ state: { demands: [], resources: [], deals: [], evidence: [{ id: "ev_1", url: upUsed.url }] } })
    });

    const cleanRes = await fetch(`${base}/api/uploads/cleanup`, { method: "POST", headers: { Cookie: cookie } });
    assert.equal(cleanRes.status, 200);
    const cleanData = await cleanRes.json();
    assert.equal(cleanData.removed, 1);
    assert.equal(cleanData.keptRecent, 1);
    assert.ok(fs.existsSync(path.join(tmpDir, "uploads", upUsed.id)));
    assert.ok(fs.existsSync(path.join(tmpDir, "uploads", upRecent.id)));
    assert.ok(!fs.existsSync(path.join(tmpDir, "uploads", upOld.id)));
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("静态资源托管：/assets/* 强缓存、入口文件 no-cache 与反斜杠 403 拦截", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-static-"));
  const distDir = path.join(tmpDir, "dist");
  const assetsDir = path.join(distDir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  fs.writeFileSync(path.join(assetsDir, "app-hash123.js"), "console.log('ok');", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const homeRes = await fetch(`${base}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get("cache-control"), "no-cache");

    const assetRes = await fetch(`${base}/assets/app-hash123.js`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get("cache-control"), "public, max-age=2592000, immutable");

    const backslashRes = await fetch(`${base}/%5Cplatform.html`);
    assert.equal(backslashRes.status, 403);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("AI 拆单结果归一化：含税/未税、万转元、单位、票种与联系方式清洗", () => {
  const normalized = normalizeAiParseResult({
    demand: {
      customerName: "星辰科技",
      budget: "15万",
      budgetTaxIncluded: "不含税",
      invoiceRequirement: "增值税专用发票",
      contactPhone: "138 0013-8000",
      contactWechat: "vx: xingchen_888"
    },
    resource: {
      supplierName: "西部机房",
      quoteAmount: "4.2万",
      quoteUnit: "卡时",
      priceMode: "裸价",
      taxRate: "13%",
      invoiceType: "普通发票",
      contactPhone: "139-1234-5678",
      contactWechat: "微信：xibu_ops"
    }
  });
  assert.equal(normalized.demand.budget, 150000);
  assert.equal(normalized.demand.budgetTaxIncluded, false);
  assert.equal(normalized.demand.invoiceRequirement, "专票");
  assert.equal(normalized.demand.contactPhone, "13800138000");
  assert.equal(normalized.demand.contactWechat, "xingchen_888");

  assert.equal(normalized.resource.quoteAmount, 42000);
  assert.equal(normalized.resource.quoteUnit, "元 / 卡 / 小时");
  assert.equal(normalized.resource.priceMode, "未税");
  assert.equal(normalized.resource.taxRate, 13);
  assert.equal(normalized.resource.invoiceType, "普票");
  assert.equal(normalized.resource.contactPhone, "13912345678");
  assert.equal(normalized.resource.contactWechat, "xibu_ops");
});

test("每日全网算力行情引擎：鉴权拦截、配置保存与Key脱敏、未配AI拦截及清空待审核建议", async () => {
  const prevDeepSeekKey = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-market-test-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    // 1. 未登录拦截 401
    for (const [ep, method] of [
      ["/api/market/prices", "GET"],
      ["/api/market/config", "POST"],
      ["/api/market/sync", "POST"],
      ["/api/market/clear", "POST"]
    ]) {
      const r = await fetch(`${base}${ep}`, { method });
      assert.equal(r.status, 401);
    }

    // 2. 登录
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    // 3. 初始读取
    const initRes = await fetch(`${base}/api/market/prices`, { headers: { Cookie: cookie } });
    assert.equal(initRes.status, 200);
    const initData = await initRes.json();
    assert.equal(initData.autoSyncEnabled, true);
    assert.equal(initData.syncHour, 9);
    assert.equal(initData.searchProvider, "builtin");
    assert.equal(initData.searchConfigured, false);
    assert.equal(initData.searchApiKey, undefined);

    // 4. 保存配置并校验 Key 脱敏
    const cfgRes = await fetch(`${base}/api/market/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        autoSyncEnabled: false,
        syncHour: 10,
        searchProvider: "tavily",
        searchApiKey: "tvly-secret-1234567890"
      })
    });
    assert.equal(cfgRes.status, 200);
    const cfgData = await cfgRes.json();
    assert.equal(cfgData.autoSyncEnabled, false);
    assert.equal(cfgData.syncHour, 10);
    assert.equal(cfgData.searchProvider, "tavily");
    assert.equal(cfgData.searchConfigured, true);
    assert.equal(cfgData.maskedSearchKey, "tvly-***7890");
    assert.equal(cfgData.searchApiKey, undefined);

    // 5. 清除 Search Key
    const clrKeyRes = await fetch(`${base}/api/market/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ clearSearchKey: true })
    });
    assert.equal(clrKeyRes.status, 200);
    const clrKeyData = await clrKeyRes.json();
    assert.equal(clrKeyData.searchConfigured, false);
    assert.equal(clrKeyData.maskedSearchKey, "");

    // 6. 未配置 DeepSeek Key 时触发 sync 返回 502 及友好提示
    const syncRes = await fetch(`${base}/api/market/sync`, {
      method: "POST",
      headers: { Cookie: cookie }
    });
    assert.equal(syncRes.status, 502);
    const syncErr = await syncRes.json();
    assert.match(syncErr.error, /DeepSeek API Key/);

    // 7. 模拟写入 pendingSuggestions，测试按 keys 移除与全量清空
    const marketFile = path.join(tmpDir, "market-prices.json");
    const currentFile = JSON.parse(fs.readFileSync(marketFile, "utf8"));
    currentFile.pendingSuggestions = [
      { key: "h200_sxm_141g", model: "H200 SXM 141G", monthlyRef: 68000, low: 64000, high: 72000, trend: "持平", sourceNote: "公开报价参考" },
      { key: "atlas_800t_a2", model: "Atlas 800T A2 / 910B 64G", monthlyRef: 42000, low: 39000, high: 45000, trend: "微跌", sourceNote: "近期算力集群报价" }
    ];
    fs.writeFileSync(marketFile, JSON.stringify(currentFile), "utf8");

    const partClearRes = await fetch(`${base}/api/market/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ keys: ["h200_sxm_141g"] })
    });
    assert.equal(partClearRes.status, 200);
    const partClearData = await partClearRes.json();
    assert.equal(partClearData.pendingSuggestions.length, 1);
    assert.equal(partClearData.pendingSuggestions[0].key, "atlas_800t_a2");

    const fullClearRes = await fetch(`${base}/api/market/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({})
    });
    assert.equal(fullClearRes.status, 200);
    const fullClearData = await fullClearRes.json();
    assert.deepEqual(fullClearData.pendingSuggestions, []);
  } finally {
    if (prevDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevDeepSeekKey;
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("回归：改密响应下发新 Cookie 可直接使用且旧 Cookie 立即失效", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-pw-cookie-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    assert.equal(loginRes.status, 200);
    const oldCookie = loginRes.headers.get("set-cookie").split(";")[0];

    const chgRes = await fetch(`${base}/api/auth/password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: oldCookie },
      body: JSON.stringify({ oldPassword: "Suanli@2026", newPassword: "NewPass@2026" })
    });
    assert.equal(chgRes.status, 200);
    const newSetCookie = chgRes.headers.get("set-cookie");
    assert.ok(newSetCookie && newSetCookie.includes("suanli_session="));
    const newCookie = newSetCookie.split(";")[0];
    assert.notEqual(newCookie, oldCookie);

    const oldState = await fetch(`${base}/api/state`, { headers: { Cookie: oldCookie } });
    assert.equal(oldState.status, 401);

    const newState = await fetch(`${base}/api/state`, { headers: { Cookie: newCookie } });
    assert.equal(newState.status, 200);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("回归：uploads/cleanup 扫描 backups 快照引用，保护历史备份中的图片不被误删", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-backup-ref-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const server = createPlatformServer({ dataDir: tmpDir, distDir, uploadCleanupMinAgeMs: 5000 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];
    const png1px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const upBackup = await (await fetch(`${base}/api/uploads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ dataUrl: png1px, fileName: "backup-only.png" })
    })).json();

    // 仅在历史快照 backups/ 中保留引用，当前 state.json 已移除引用
    fs.mkdirSync(path.join(tmpDir, "backups"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "backups", "2026-11-29.json"),
      JSON.stringify({ state: { evidence: [{ id: "ev_old", url: upBackup.url }] } }),
      "utf8"
    );
    await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ state: { demands: [], resources: [], deals: [], evidence: [] } })
    });

    const oldTime = new Date(Date.now() - 3600 * 1000);
    fs.utimesSync(path.join(tmpDir, "uploads", upBackup.id), oldTime, oldTime);

    const cleanRes = await fetch(`${base}/api/uploads/cleanup`, { method: "POST", headers: { Cookie: cookie } });
    assert.equal(cleanRes.status, 200);
    const cleanData = await cleanRes.json();
    assert.equal(cleanData.removed, 0);
    assert.ok(fs.existsSync(path.join(tmpDir, "uploads", upBackup.id)));
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("回归：每日行情定时任务当日最多失败重试 3 次，达上限后锁定当日", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-market-retry-"));
  const distDir = path.join(tmpDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  fs.writeFileSync(path.join(tmpDir, "ai-config.json"), JSON.stringify({ apiKey: "sk-test-retry", model: "deepseek-chat", baseUrl: "https://api.deepseek.com" }), "utf8");
  fs.writeFileSync(
    path.join(tmpDir, "market-prices.json"),
    JSON.stringify({ autoSyncEnabled: true, syncHour: 9, lastRunDate: "", searchProvider: "tavily", searchApiKey: "tvly-mock-key" }),
    "utf8"
  );

  // 固定北京时间 2026-11-30 10:00:00 (UTC 02:00:00)
  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: new Date("2026-11-30T02:00:00.000Z").getTime() });
  let aiCallCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("api.tavily.com")) {
      return new Response(
        JSON.stringify({ results: [{ title: "H200 报价", content: "H200 8卡 13.8万/台/月", url: "https://example.com/q" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.includes("api.deepseek.com")) {
      aiCallCount += 1;
      return new Response(JSON.stringify({ error: { message: "mock upstream 500" } }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
    return origFetch(url, init);
  };

  const server = createPlatformServer({ dataDir: tmpDir, distDir });
  try {
    for (let i = 0; i < 5; i += 1) {
      t.mock.timers.tick(30 * 60 * 1000);
      for (let j = 0; j < 10; j += 1) {
        await new Promise((r) => setImmediate(r));
      }
    }
    assert.equal(aiCallCount, 3);
  } finally {
    globalThis.fetch = origFetch;
    t.mock.timers.reset();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("群聊 AI 批量精拆归一化：同时清洗需求、货源与同行名片并剔除高风险承诺词", () => {
  const res = normalizeAiBatchParseResult({
    items: [
      {
        kind: "resource",
        speaker: "张总",
        resource: {
          supplierName: "宁夏智算（保证现货）",
          modelText: "H200 8卡",
          rentableMachines: 4,
          quoteAmount: "13.2w",
          quoteUnit: "元/台/月",
          priceMode: "不含税",
          invoiceType: "增值税专用发票",
          contactWechat: "vx: zhang888",
          contactQq: "QQ: 28910023"
        }
      },
      {
        kind: "demand",
        speaker: "陈经理",
        demand: {
          customerName: "陈经理",
          modelText: "H200 8卡",
          machineCount: 2,
          budget: "28.4万",
          budgetTaxIncluded: "含税",
          contactPhone: "138-0013-6688"
        }
      },
      {
        kind: "intermediary",
        speaker: "老周",
        intermediary: {
          name: "老周算力渠道",
          channelRole: "一手上游机房",
          contactWechat: "wx: zhou_gpu",
          notes: "长期合作可锁量"
        }
      }
    ]
  });

  assert.equal(res.items.length, 3);
  assert.equal(res.items[0].kind, "resource");
  assert.equal(res.items[0].resource.quoteAmount, 132000);
  assert.equal(res.items[0].resource.priceMode, "未税");
  assert.equal(res.items[0].resource.invoiceType, "专票");
  assert.equal(res.items[0].resource.contactWechat, "zhang888");
  assert.equal(res.items[0].resource.contactQq, "28910023");
  assert.ok(!res.items[0].resource.supplierName.includes("保证现货"));

  assert.equal(res.items[1].kind, "demand");
  assert.equal(res.items[1].demand.budget, 284000);
  assert.equal(res.items[1].demand.budgetTaxIncluded, true);
  assert.equal(res.items[1].demand.contactPhone, "13800136688");

  assert.equal(res.items[2].kind, "intermediary");
  assert.equal(res.items[2].intermediary.channelRole, "上游找货同行");
  assert.equal(res.items[2].intermediary.wechat, "zhou_gpu");
  assert.ok(!res.items[2].intermediary.notes.includes("锁量"));
});

test("P0后端加固：原生Gzip+ETag304、未知API返回404、IPv6十六进制SSRF、上传魔数校验、CSRF拦截与滚动备份节流", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-p0-hardening-"));
  const distDir = path.join(tmpDir, "dist");
  const assetsDir = path.join(distDir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, "platform.html"), "<!doctype html><html><body>ok</body></html>", "utf8");
  const bigJs = `console.log("${"x".repeat(4000)}");`;
  fs.writeFileSync(path.join(assetsDir, "bundle-p0.js"), bigJs, "utf8");

  const server = createPlatformServer({ dataDir: tmpDir, distDir, rollingBackupMinIntervalMs: 600_000 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    // 1. /api/health 返回 uptimeSec 与安全头
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    const healthData = await healthRes.json();
    assert.equal(healthData.ok, true);
    assert.equal(typeof healthData.uptimeSec, "number");

    // 2. 未知 /api/* 返回 JSON 404，不再误吐 SPA HTML
    const notFoundApi = await fetch(`${base}/api/nonexistent/route`);
    assert.equal(notFoundApi.status, 404);
    assert.match(notFoundApi.headers.get("content-type") || "", /application\/json/);

    // 3. 静态大文件自动 Gzip 压缩 + ETag / 304 命中
    const assetRes = await fetch(`${base}/assets/bundle-p0.js`, { headers: { "Accept-Encoding": "gzip" } });
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get("content-encoding"), "gzip");
    const etag = assetRes.headers.get("etag");
    assert.ok(etag);
    assert.equal(await assetRes.text(), bigJs);

    const notModRes = await fetch(`${base}/assets/bundle-p0.js`, { headers: { "If-None-Match": etag } });
    assert.equal(notModRes.status, 304);

    // 登录拿到 Cookie
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Suanli@2026" })
    });
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    // 4. 跨站 Origin / Sec-Fetch-Site CSRF 拦截返回 403
    const csrfOrigin = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: "https://evil.example" },
      body: JSON.stringify({ state: { demands: [], resources: [], deals: [] } })
    });
    assert.equal(csrfOrigin.status, 403);

    const csrfFetchSite = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie, "Sec-Fetch-Site": "cross-site" },
      body: JSON.stringify({ state: { demands: [], resources: [], deals: [] } })
    });
    assert.equal(csrfFetchSite.status, 403);

    // 本机开发代理（Vite 5180 -> 127.0.0.1:3080）同源写请求应正常放行
    const devProxyPut = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: "http://localhost:5180", "Sec-Fetch-Site": "same-origin" },
      body: JSON.stringify({ state: { demands: [], resources: [], deals: [] } })
    });
    assert.equal(devProxyPut.status, 200);

    // 5. IPv6 映射十六进制内网 SSRF 拦截
    for (const badV6 of ["https://[::ffff:a9fe:a9fe]", "https://[::ffff:7f00:1]"]) {
      const ssrfRes = await fetch(`${base}/api/ai/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ baseUrl: badV6 })
      });
      assert.equal(ssrfRes.status, 400);
    }

    // 6. 上传文件魔数校验：伪装成 PNG 的文本必须被拒，真实 PNG 允许并带沙箱 CSP 头
    const fakePng = `data:image/png;base64,${Buffer.from("<html><script>alert(1)</script></html>").toString("base64")}`;
    const fakeUp = await fetch(`${base}/api/uploads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ dataUrl: fakePng, fileName: "fake.png" })
    });
    assert.equal(fakeUp.status, 400);

    const realPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const realUp = await fetch(`${base}/api/uploads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ dataUrl: realPng, fileName: "real.png" })
    });
    assert.equal(realUp.status, 201);
    const upData = await realUp.json();
    const getUp = await fetch(`${base}${upData.url}`, { headers: { Cookie: cookie } });
    assert.equal(getUp.status, 200);
    assert.match(getUp.headers.get("content-security-policy") || "", /sandbox/);
    assert.match(getUp.headers.get("content-disposition") || "", /inline/);

    // 7. 滚动备份节流：短时间连存 4 次仅生成 1 份 prev-* 滚动快照，避免冲刷掉所有历史槽位
    for (let i = 1; i <= 4; i++) {
      const r = await fetch(`${base}/api/state`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ state: { demands: [{ id: `d_${i}`, customerName: `客_${i}` }], resources: [], deals: [] } })
      });
      assert.equal(r.status, 200);
    }
    const prevFiles = fs.readdirSync(path.join(tmpDir, "backups")).filter((f) => f.startsWith("prev-"));
    assert.equal(prevFiles.length, 1);

    // 8. GET /api/state/rev 缓存版本号准确命中
    const revRes = await fetch(`${base}/api/state/rev`, { headers: { Cookie: cookie } });
    assert.equal(revRes.status, 200);
    assert.equal((await revRes.json()).rev, 5);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
