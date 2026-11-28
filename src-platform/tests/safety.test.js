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