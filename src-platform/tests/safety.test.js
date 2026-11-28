import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { createPlatformServer } from "../../server/index.mjs";

globalThis.localStorage = {
  _s: {},
  getItem(k) { return this._s[k] ?? null; },
  setItem(k, v) { this._s[k] = String(v); },
  removeItem(k) { delete this._s[k]; }
};

async function boot() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-safe-"));
  const server = createPlatformServer({ dataDir: tmpDir, distDir: path.resolve("dist-platform"), adminUser: "admin", adminPass: "Suanli@2026" });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, base, tmpDir };
}
async function login(base, password = "Suanli@2026") {
  const res = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "admin", password }) });
  return { res, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
const minimalState = { demands: [], resources: [], deals: [] };

test("畸形请求行不再击溃进程", async () => {
  const { server, base } = await boot();
  try {
    await new Promise((resolve) => {
      const sock = net.connect(server.address().port, "127.0.0.1", () => {
        sock.write("GET http://[ HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n");
      });
      sock.on("data", () => {});
      sock.on("close", resolve);
      sock.on("error", resolve);
      setTimeout(resolve, 3000);
    });
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
  } finally { server.close(); }
});

test("整份上传带版本号：过期版本被 409 拒绝，不再静默覆盖", async () => {
  const { server, base } = await boot();
  try {
    const { cookie } = await login(base);
    const h = { "Content-Type": "application/json", Cookie: cookie };
    const p1 = await fetch(`${base}/api/state`, { method: "PUT", headers: h, body: JSON.stringify({ state: minimalState }) });
    const d1 = await p1.json();
    assert.equal(d1.rev, 1);
    const stale = await fetch(`${base}/api/state`, { method: "PUT", headers: h, body: JSON.stringify({ state: minimalState, baseRev: 0 }) });
    assert.equal(stale.status, 409);
    const fresh = await fetch(`${base}/api/state`, { method: "PUT", headers: h, body: JSON.stringify({ state: minimalState, baseRev: 1 }) });
    assert.equal((await fresh.json()).rev, 2);
    const got = await (await fetch(`${base}/api/state`, { headers: h })).json();
    assert.equal(got.rev, 2);
  } finally { server.close(); }
});

test("改密码与退出登录后旧会话立即失效", async () => {
  const { server, base } = await boot();
  try {
    const a = await login(base);
    const chg = await fetch(`${base}/api/auth/password`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: a.cookie }, body: JSON.stringify({ oldPassword: "Suanli@2026", newPassword: "NewPass@2026" }) });
    assert.equal(chg.status, 200);
    const oldSession = await fetch(`${base}/api/state`, { headers: { Cookie: a.cookie } });
    assert.equal(oldSession.status, 401);
    const b = await login(base, "NewPass@2026");
    assert.equal(b.res.status, 200);
    await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { Cookie: b.cookie } });
    const afterLogout = await fetch(`${base}/api/state`, { headers: { Cookie: b.cookie } });
    assert.equal(afterLogout.status, 401);
  } finally { server.close(); }
});

test("登录限流：连续失败后返回 429", async () => {
  const { server, base } = await boot();
  try {
    let last;
    for (let i = 0; i < 11; i++) {
      last = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "admin", password: "wrong" }) });
    }
    assert.equal(last.status, 429);
  } finally { server.close(); }
});

test("清除演示记录只删演示，真实数据保留", async () => {
  const { state, saveDemand, resetDemo } = await import("../data.js");
  saveDemand({ customerName: "真实客户甲", serviceType: "服务器租赁", isDemo: false });
  const before = state.demands.length;
  assert.ok(before > 1);
  resetDemo();
  assert.ok(state.demands.some((d) => d.customerName === "真实客户甲"));
  assert.ok(state.demands.every((d) => !d.isDemo));
});

test("价格与交付维度真正参与比对", async () => {
  const { evaluateMatch } = await import("../data.js");
  const demand = { customerName: "测试", customerBrand: "技嘉", modelText: "4090 八卡整机", serviceType: "服务器租赁", budget: 100000, budgetPeriod: "月", startDate: "2026-12-10" };
  const resource = { supplierName: "测试供应", machineBrand: "技嘉", modelText: "4090 8卡整机", cardsPerMachine: 8, rentableMachines: 2, availableFrom: "2026-12-01", quotes: [{ amount: 90000, unit: "元 / 台 / 月", status: "有效", sourceType: "书面证明" }] };
  const r = evaluateMatch(demand, resource);
  assert.equal(r.dimensions.find((d) => d.dimension === "价格").conclusion, "符合");
  assert.equal(r.dimensions.find((d) => d.dimension === "交付").conclusion, "符合");
  const over = evaluateMatch(demand, { ...resource, quotes: [{ ...resource.quotes[0], amount: 120000 }] });
  assert.equal(over.dimensions.find((d) => d.dimension === "价格").conclusion, "部分符合");
  const late = evaluateMatch(demand, { ...resource, availableFrom: "2026-12-20" });
  assert.equal(late.dimensions.find((d) => d.dimension === "交付").conclusion, "部分符合");
});

test("P3-7: 静态路径边界校验拒绝越界与兄弟目录前缀", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-p37-"));
  const distDir = path.join(tmpRoot, "dist-platform");
  const evilDir = path.join(tmpRoot, "dist-platform-evil");
  fs.mkdirSync(distDir, { recursive: true });
  fs.mkdirSync(evilDir, { recursive: true });
  fs.writeFileSync(path.join(evilDir, "secret.txt"), "evil", "utf8");
  const server = createPlatformServer({ dataDir: path.join(tmpRoot, "data"), distDir, adminUser: "admin", adminPass: "Suanli@2026" });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const rawResp = await new Promise((resolve, reject) => {
      const req = net.connect(server.address().port, "127.0.0.1", () => {
        req.write("GET /a%5c..%5c..%5cdist-platform-evil%5csecret.txt HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
      });
      let raw = "";
      req.on("data", (c) => { raw += c.toString("utf8"); });
      req.on("end", () => resolve(raw));
      req.on("error", reject);
    });
    assert.match(rawResp, /403 Forbidden/);
  } finally { server.close(); }
});

test("P3-8: /api/uploads 鉴权、MIME 白名单、大小上限、路径穿越防护与仅存元数据URL", async () => {
  const { server, base } = await boot();
  try {
    const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const pngDataUrl = `data:image/png;base64,${pngBase64}`;

    const unauthPost = await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataUrl: pngDataUrl }) });
    assert.equal(unauthPost.status, 401);

    const { cookie } = await login(base);
    const badMime = await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: "data:text/html;base64,PGgxPkZha2U8L2gxPg==" }) });
    assert.equal(badMime.status, 400);

    const oversized = "data:image/png;base64," + Buffer.alloc(5 * 1024 * 1024 + 64, 1).toString("base64");
    const tooBig = await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: oversized }) });
    assert.equal(tooBig.status, 413);

    const okRes = await fetch(`${base}/api/uploads`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ dataUrl: pngDataUrl, fileName: "shot.png" }) });
    assert.equal(okRes.status, 201);
    const uploaded = await okRes.json();
    assert.ok(uploaded.url.startsWith("/api/uploads/"));

    const unauthGet = await fetch(`${base}${uploaded.url}`);
    assert.equal(unauthGet.status, 401);

    const getOk = await fetch(`${base}${uploaded.url}`, { headers: { Cookie: cookie } });
    assert.equal(getOk.status, 200);
    const buf = Buffer.from(await getOk.arrayBuffer());
    assert.deepEqual(buf, Buffer.from(pngBase64, "base64"));

    const traversal = await fetch(`${base}/api/uploads/..%2Fauth.json`, { headers: { Cookie: cookie } });
    assert.equal(traversal.status, 403);

    const { state, saveDemand, uploadScreenshotEvidence } = await import("../data.js");
    const demand = saveDemand({ customerName: "附件测试客户", serviceType: "服务器租赁" });
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("/api/uploads")) {
        return origFetch(`${base}${url}`, { ...init, headers: { ...(init?.headers || {}), Cookie: cookie } });
      }
      return origFetch(url, init);
    };
    try {
      const { attachment } = await uploadScreenshotEvidence("demand", demand.id, { dataUrl: pngDataUrl, note: "云端截图", cloudMode: true });
      assert.equal(attachment.url, uploaded.url.replace(uploaded.id, attachment.uploadId));
      assert.equal(attachment.contentDataUrl, "");
      const persisted = globalThis.localStorage.getItem("算力整合平台-v2.2") || "";
      assert.ok(!persisted.includes(pngBase64));
      assert.ok(state.attachments.some((a) => a.id === attachment.id && a.url.startsWith("/api/uploads/")));
    } finally {
      globalThis.fetch = origFetch;
    }
  } finally { server.close(); }
});

test("D1 & D2: /api/state/rev 版本探测与 /api/backups 快照列表及安全恢复", async () => {
  const { server, base } = await boot();
  try {
    const unauthRev = await fetch(`${base}/api/state/rev`);
    assert.equal(unauthRev.status, 401);
    const unauthBackups = await fetch(`${base}/api/backups`);
    assert.equal(unauthBackups.status, 401);

    const { cookie } = await login(base);
    const h = { "Content-Type": "application/json", Cookie: cookie };
    await fetch(`${base}/api/state`, { method: "PUT", headers: h, body: JSON.stringify({ state: { ...minimalState, demands: [{ id: "d1", customerName: "快照客户1" }] } }) });
    await fetch(`${base}/api/state`, { method: "PUT", headers: h, body: JSON.stringify({ state: { ...minimalState, demands: [{ id: "d2", customerName: "快照客户2" }] }, baseRev: 1 }) });

    const revRes = await fetch(`${base}/api/state/rev`, { headers: { Cookie: cookie } });
    assert.equal(revRes.status, 200);
    assert.equal((await revRes.json()).rev, 2);

    const listRes = await fetch(`${base}/api/backups`, { headers: { Cookie: cookie } });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    const prevSnap = listData.backups.find((b) => b.name.startsWith("prev-"));
    assert.ok(prevSnap);

    const badRestore = await fetch(`${base}/api/backups/restore`, { method: "POST", headers: h, body: JSON.stringify({ name: "../auth.json" }) });
    assert.equal(badRestore.status, 403);

    const okRestore = await fetch(`${base}/api/backups/restore`, { method: "POST", headers: h, body: JSON.stringify({ name: prevSnap.name }) });
    assert.equal(okRestore.status, 200);
    const restored = await okRestore.json();
    assert.equal(restored.rev, 3);
    assert.equal(restored.state.demands[0].customerName, "快照客户1");
  } finally { server.close(); }
});