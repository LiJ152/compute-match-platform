import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createPlatformServer } from "../../server/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const EXT_DIR = path.join(ROOT, "browser-extension");
const FORBIDDEN_RE = /(?:锁货|锁库存|锁量|锁定|保证现货)/;

async function startTempServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-ext2c-"));
  const server = createPlatformServer({
    dataDir,
    adminUser: "admin",
    adminPass: "TestPass#2C",
    clipRateLimitPerMinute: 200
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "TestPass#2C" })
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers.get("set-cookie").split(";")[0];

  const patrolRes = await fetch(`${baseUrl}/api/fishpond/autopatrol`, {
    headers: { Cookie: cookie }
  });
  const patrolData = await patrolRes.json();
  const clipToken = patrolData.clipToken;
  assert.ok(clipToken && clipToken.length >= 16);

  return {
    baseUrl,
    cookie,
    clipToken,
    dataDir,
    close: async () => {
      await server.drainWrites?.();
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  };
}

test("2C-1: 插件接口鉴权、CORS 预检、脱敏答疑短评（0底价/0机房真名/0违禁词）与避雷同防折叠", async () => {
  const ctx = await startTempServer();
  try {
    // 1. CORS 预检
    const optRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/quick-reply`, {
      method: "OPTIONS",
      headers: { Origin: "chrome-extension://abcdefghijklmnop" }
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("access-control-allow-origin"), "chrome-extension://abcdefghijklmnop");
    assert.match(optRes.headers.get("access-control-allow-methods") || "", /GET/);

    // 2. 无鉴权/错 token 拦截
    const unauth = await fetch(`${ctx.baseUrl}/api/fishpond/ext/quick-reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer wrong-token" },
      body: JSON.stringify({ platform: "小红书", commentText: "求租H200八卡整机" })
    });
    assert.equal(unauth.status, 401);

    // 3. 写入敏感机房货源与老板原话
    const putState = await fetch(`${ctx.baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: ctx.cookie },
      body: JSON.stringify({
        state: {
          demands: [],
          deals: [],
          resources: [
            {
              id: "res_secret_1",
              isDemo: false,
              status: "可租",
              supplierName: "保密渠道商A",
              idcName: "绝密测试机房IDC",
              gpuModel: "H200 8卡整机",
              region: "上海嘉定机房",
              unitPrice: 38000,
              priceUnit: "台/月",
              rentableMachines: 4,
              network: "IB 400G"
            }
          ],
          fishpondLeads: [],
          fishpondPosts: []
        }
      })
    });
    assert.equal(putState.status, 200);

    await fetch(`${ctx.baseUrl}/api/mail/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ctx.cookie },
      body: JSON.stringify({
        bossStyleSamples: ["哥们咱这边不走虚的，实报实价，先测脚本再定。"]
      })
    });

    // 4. 连续生成 4 次并记已发，验证严格脱敏 + 句式不雷同
    const generatedTexts = [];
    for (let i = 0; i < 4; i++) {
      const qrRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/quick-reply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ctx.clipToken}`,
          Origin: "chrome-extension://abcdefghijklmnop"
        },
        body: JSON.stringify({
          platform: "小红书",
          postTitle: "2026年H200算力租赁实测",
          nickname: `买家_${i}`,
          commentText: "问下H200八卡包月怎么报价，跑大模型训练要开专票"
        })
      });
      assert.equal(qrRes.status, 200);
      const qrJsonText = await qrRes.text();
      assert.doesNotMatch(qrJsonText, /保密渠道商A/, "绝不能泄露供应商名称");
      assert.doesNotMatch(qrJsonText, /绝密测试机房IDC/, "绝不能泄露机房真名");
      assert.doesNotMatch(qrJsonText, /38000|3\.8万/, "绝不能直接泄露原始拿货底价");
      assert.doesNotMatch(qrJsonText, FORBIDDEN_RE, "绝不能含 5 个违禁词");

      const qr = JSON.parse(qrJsonText);
      assert.equal(qr.ok, true);
      assert.equal(qr.hasInventory, true);
      assert.equal(qr.regionHint, "华东节点");
      assert.equal(qr.styleApplied, true);
      assert.ok(qr.priceHint.includes("4.1~4.4万"), `期望脱敏区间价约 4.1~4.4万，实际: ${qr.priceHint}`);
      assert.ok(qr.replyText.length >= 20 && qr.replyText.length <= 110);
      assert.ok(!generatedTexts.includes(qr.replyText), "连续生成的短评不得与近期历史雷同");
      generatedTexts.push(qr.replyText);

      // 模拟点击「复制回复并记已联系」写入最近 20 条历史与鱼塘名单
      const markRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/mark-contacted`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ctx.clipToken}`
        },
        body: JSON.stringify({
          platform: "小红书",
          postTitle: "2026年H200算力租赁实测",
          url: "https://www.xiaohongshu.com/explore/demo1",
          nickname: `买家_${i}`,
          commentText: "问下H200八卡包月怎么报价",
          modelText: "H200",
          replyText: qr.replyText
        })
      });
      assert.equal(markRes.status, 200);
      const mark = await markRes.json();
      assert.equal(mark.ok, true);
      assert.equal(mark.created, true);
      assert.equal(mark.replyCountRecorded, i + 1);
      const expectedFollow = new Date(Date.now() + 8 * 3600 * 1000 + 2 * 86_400_000).toISOString().slice(0, 10);
      assert.equal(mark.nextFollowUpDate, expectedFollow);
    }

    // 5. 同昵称再次记已联系应原地合并零重卡
    const dupMarkRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/mark-contacted`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.clipToken}` },
      body: JSON.stringify({
        platform: "小红书",
        nickname: "买家_0",
        url: "https://www.xiaohongshu.com/explore/demo1",
        replyText: "补充发你一份节点延迟对比"
      })
    });
    const dupMark = await dupMarkRes.json();
    assert.equal(dupMark.ok, true);
    assert.equal(dupMark.created, false);

    const stateCheck = await (await fetch(`${ctx.baseUrl}/api/state`, { headers: { Cookie: ctx.cookie } })).json();
    assert.equal(stateCheck.state.fishpondLeads.length, 4);
    assert.equal(stateCheck.state.fishpondLeads.find((l) => l.nickname === "买家_0")?.status, "contacted");
  } finally {
    await ctx.close();
  }
});

test("2C-2: 插件一键「标为同行」直通拉黑库 + 常看热帖夹严格上限8篇拉取与慢巡写回", async () => {
  const ctx = await startTempServer();
  try {
    // 准备 10 篇真实热帖 + 1 篇演示帖 + 1 篇无链接帖
    const posts = Array.from({ length: 10 }, (_, idx) => ({
      id: `post_${idx + 1}`,
      title: `H200热帖_${idx + 1}`,
      platform: idx % 2 === 0 ? "小红书" : "知乎",
      model: "H200",
      url: `https://www.xiaohongshu.com/explore/post_${idx + 1}`,
      lastCheckedAt: idx === 9 ? "" : `2026-11-${String(10 + idx).padStart(2, "0")} 10:00`,
      isDemo: false
    }));
    posts.push({ id: "post_demo", title: "演示帖", platform: "小红书", url: "https://www.xiaohongshu.com/explore/demo", isDemo: true });
    posts.push({ id: "post_nourl", title: "无链接帖", platform: "小红书", url: "", isDemo: false });

    await fetch(`${ctx.baseUrl}/api/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: ctx.cookie },
      body: JSON.stringify({
        state: { demands: [], resources: [], deals: [], fishpondLeads: [], fishpondPosts: posts }
      })
    });

    // 1. 角落点「标为同行」直通拉黑学习库
    const peerRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/mark-peer`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.clipToken}` },
      body: JSON.stringify({
        nickname: "华东算力源头老张",
        platform: "小红书",
        commentText: "私我，自家机房一手现货"
      })
    });
    assert.equal(peerRes.status, 200);
    const peer = await peerRes.json();
    assert.equal(peer.blocked, true);

    // 2. 拉取常看热帖清单：上限 8 篇、过滤演示与空链接、最久未巡（空 lastCheckedAt）排第 1，且附带拉黑同行名单
    const wlRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/watchlist`, {
      headers: { Authorization: `Bearer ${ctx.clipToken}` }
    });
    assert.equal(wlRes.status, 200);
    const wl = await wlRes.json();
    assert.equal(wl.ok, true);
    assert.equal(wl.posts.length, 8);
    assert.equal(wl.totalCount, 10);
    assert.equal(wl.maxPerRun, 8);
    assert.equal(wl.posts[0].id, "post_10", "从未巡检过的热帖应优先排第 1");
    assert.ok(wl.recentBlockedNicknames.includes("华东算力源头老张"));

    // 3. 写回单篇与整轮巡检记录
    const repRes = await fetch(`${ctx.baseUrl}/api/fishpond/ext/watchlist/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.clipToken}` },
      body: JSON.stringify({
        postId: "post_10",
        addedCount: 2,
        totalExtracted: 3,
        filteredNoiseCount: 6,
        status: "ok",
        summary: { checkedCount: 1, totalAdded: 2, totalNoise: 6, stoppedEarly: false }
      })
    });
    assert.equal(repRes.status, 200);
    const rep = await repRes.json();
    assert.equal(rep.updatedPost, true);
    assert.match(rep.lastPatrolNote, /新收 2 位买家/);

    const stateAfter = await (await fetch(`${ctx.baseUrl}/api/state`, { headers: { Cookie: ctx.cookie } })).json();
    const updated = stateAfter.state.fishpondPosts.find((p) => p.id === "post_10");
    assert.ok(updated.lastCheckedAt);
    assert.match(updated.lastPatrolNote, /新收 2 位买家/);
  } finally {
    await ctx.close();
  }
});

test("2C-3: 浏览器插件 MV3 清单、JS 语法校验与零违禁词红线", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background?.service_worker, "background.js");
  assert.ok(Array.isArray(manifest.content_scripts) && manifest.content_scripts.length === 1);
  const matches = manifest.content_scripts[0].matches || [];
  assert.ok(matches.some((m) => m.includes("xiaohongshu.com")));
  assert.ok(matches.some((m) => m.includes("zhihu.com")));
  assert.ok(matches.some((m) => m.includes("tieba.baidu.com")));
  assert.ok(matches.some((m) => m.includes("v2ex.com")));
  assert.ok(matches.some((m) => m.includes("nodeseek.com")));
  assert.ok(matches.some((m) => m.includes("hostloc.com")));
  assert.ok(matches.some((m) => m.includes("juejin.cn")));
  assert.ok(matches.some((m) => m.includes("goofish.com")));
  assert.ok(matches.some((m) => m.includes("1688.com")));
  assert.ok(matches.some((m) => m.includes("maimai.cn")));

  // 全部扩展 JS 语法零错误
  for (const jsFile of ["background.js", "content.js", "popup.js"]) {
    execFileSync(process.execPath, ["--check", path.join(EXT_DIR, jsFile)], { stdio: "pipe" });
  }

  // 全扩展文件 0 违禁词、background.js 含 8 篇上限与 6~10 秒拟人等待
  const bgSource = fs.readFileSync(path.join(EXT_DIR, "background.js"), "utf8");
  assert.match(bgSource, /MAX_WATCHLIST_PER_RUN\s*=\s*8/);
  assert.match(bgSource, /6000\s*\+/);
  assert.match(bgSource, /safeCloseTab/);

  for (const name of ["manifest.json", "background.js", "content.js", "content.css", "popup.html", "popup.css", "popup.js", "README.md"]) {
    const raw = fs.readFileSync(path.join(EXT_DIR, name), "utf8");
    assert.doesNotMatch(raw, FORBIDDEN_RE, `插件文件 ${name} 不得包含违禁词`);
  }
});

test("2C-4: 浏览器插件 v2.1 上游双模式采集接口（mode=upstream）过滤单卡空壳并直达上游池", async () => {
  const ctx = await startTempServer();
  try {
    const clipRes = await fetch(`${ctx.baseUrl}/api/fishpond/clip`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ctx.clipToken}`
      },
      body: JSON.stringify({
        mode: "upstream",
        platform: "V2EX",
        title: "庆阳自持机房 H200 整机出租",
        url: "https://www.v2ex.com/t/1099999",
        comments: [
          {
            nickname: "庆阳智算中心直营",
            text: "自持庆阳机房 8 台 H200 八卡整机可随时实地看机房，含13%专票 6.8万/台/月",
            isAuthor: true
          },
          {
            nickname: "闲置游戏卡卖家",
            text: "个人单卡 4090 二手显卡出一张"
          }
        ]
      })
    });
    assert.equal(clipRes.status, 200);
    const data = await clipRes.json();
    assert.equal(data.ok, true);
    assert.equal(data.mode, "upstream");
    assert.equal(data.totalExtracted, 1);
    assert.equal(data.leads[0].leadRole, "upstream");
    assert.equal(data.leads[0].upstreamTier, "tier_a");
  } finally {
    await ctx.close();
  }
});
