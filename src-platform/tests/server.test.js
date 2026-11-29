import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPlatformServer } from "../../server/index.mjs";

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
