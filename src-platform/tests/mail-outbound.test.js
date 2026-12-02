import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createPlatformServer,
  MAILBOX_PROVIDER_PRESETS,
  isWithinWorkdayWindow,
  decodeMimeHeader,
  classifyReplyLocally,
  buildBossToneOutreachEmail
} from "../../server/index.mjs";

function startMockSmtpServer() {
  const received = [];
  const server = net.createServer((socket) => {
    socket.write("220 mock-smtp.local ESMTP Ready\r\n");
    let buf = "";
    let state = "CMD";
    let cur = { from: "", to: "", data: "" };

    socket.on("data", (chunk) => {
      buf += chunk.toString("latin1");
      while (true) {
        if (state === "DATA") {
          const endIdx = buf.indexOf("\r\n.\r\n");
          if (endIdx < 0) break;
          cur.data = buf.slice(0, endIdx);
          buf = buf.slice(endIdx + 5);
          received.push({ ...cur });
          cur = { from: "", to: "", data: "" };
          state = "CMD";
          socket.write("250 2.0.0 OK queued\r\n");
          continue;
        }
        const nl = buf.indexOf("\r\n");
        if (nl < 0) break;
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);

        if (state === "AUTH_USER") {
          state = "AUTH_PASS";
          socket.write("334 UGFzc3dvcmQ6\r\n");
        } else if (state === "AUTH_PASS") {
          state = "CMD";
          socket.write("235 2.7.0 Authentication successful\r\n");
        } else if (/^EHLO|^HELO/i.test(line)) {
          socket.write("250-mock-smtp.local\r\n250 AUTH LOGIN PLAIN\r\n");
        } else if (/^AUTH LOGIN/i.test(line)) {
          state = "AUTH_USER";
          socket.write("334 VXNlcm5hbWU6\r\n");
        } else if (/^MAIL FROM:/i.test(line)) {
          cur.from = line;
          socket.write("250 OK\r\n");
        } else if (/^RCPT TO:/i.test(line)) {
          cur.to = line;
          socket.write("250 OK\r\n");
        } else if (/^DATA$/i.test(line)) {
          state = "DATA";
          socket.write("354 Start mail input\r\n");
        } else if (/^QUIT$/i.test(line)) {
          socket.write("221 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port, received }));
  });
}

function startMockImapServer(inboxMessages = []) {
  const server = net.createServer((socket) => {
    socket.write("* OK Mock IMAP Ready\r\n");
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString("latin1");
      let idx;
      while ((idx = buf.indexOf("\r\n")) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const m = line.match(/^(\S+)\s+(.+)$/);
        if (!m) continue;
        const [, tag, cmd] = m;
        if (/^LOGIN\b/i.test(cmd)) {
          socket.write(`${tag} OK LOGIN completed\r\n`);
        } else if (/^SELECT\b/i.test(cmd)) {
          socket.write(`* ${inboxMessages.length} EXISTS\r\n${tag} OK [READ-WRITE] SELECT completed\r\n`);
        } else if (/^UID SEARCH\b/i.test(cmd)) {
          const uids = inboxMessages.map((x) => x.uid).join(" ");
          socket.write(`* SEARCH${uids ? " " + uids : ""}\r\n${tag} OK SEARCH completed\r\n`);
        } else if (/^UID FETCH\s+(\d+)/i.test(cmd)) {
          const uid = Number(cmd.match(/^UID FETCH\s+(\d+)/i)[1]);
          const found = inboxMessages.find((x) => x.uid === uid);
          if (found) {
            const raw = found.raw;
            socket.write(`* 1 FETCH (UID ${uid} BODY[] {${Buffer.byteLength(raw, "latin1")}}\r\n${raw}\r\n)\r\n${tag} OK FETCH completed\r\n`);
          } else {
            socket.write(`${tag} OK FETCH empty\r\n`);
          }
        } else if (/^LOGOUT\b/i.test(cmd)) {
          socket.write(`* BYE Logging out\r\n${tag} OK LOGOUT completed\r\n`);
          socket.end();
        } else {
          socket.write(`${tag} OK\r\n`);
        }
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

test("1. 邮件引擎基础纯函数：主流厂商预设、工作日发信窗、MIME 中文头解码、4 类回信分拣与老板口吻短开发信", () => {
  assert.ok(MAILBOX_PROVIDER_PRESETS.length >= 6);
  // 周三北京时间 10:30 应在窗口内；周日 10:30 或周三 21:00 不在窗口内
  assert.equal(isWithinWorkdayWindow(new Date("2026-12-02T02:30:00Z")), true);
  assert.equal(isWithinWorkdayWindow(new Date("2026-12-02T13:00:00Z")), false);
  assert.equal(isWithinWorkdayWindow(new Date("2026-12-06T02:30:00Z")), false);

  const encodedSubj = `=?UTF-8?B?${Buffer.from("Re: H200 算力整机含税报价", "utf8").toString("base64")}?=`;
  assert.equal(decodeMimeHeader(encodedSubj), "Re: H200 算力整机含税报价");

  assert.equal(classifyReplyLocally({ text: "方便发一份含税包电配置单和报价吗？我微信 zhao_ai" }).category, "hot_reply");
  assert.equal(classifyReplyLocally({ text: "目前不缺卡，下季度扩容再联系" }).category, "deferred");
  assert.equal(classifyReplyLocally({ subject: "自动回复：外出休假中", text: "Out of Office" }).category, "auto_reply");
  assert.equal(classifyReplyLocally({ text: "不需要，请退订不要再发邮件了" }).category, "opt_out");

  const draft1 = buildBossToneOutreachEmail({
    lead: { nickname: "杭州星云智算科技有限公司", contactRole: "CTO / 技术负责人", modelText: "H200 八卡整机", whyNowHook: "刚入选高新区算力券拟申领名单" },
    resource: { supplierName: "秘密上游机房A", modelText: "H200 八卡整机", quotes: [{ amount: 138000 }] },
    bossStyleSamples: ["不搞虚的，价格按含税包电实报，方便加微发你配置单。"],
    round: 1
  });
  assert.ok(draft1.text.length <= 120, "首封纯文本开发信必须 ≤120 字");
  assert.ok(!draft1.text.includes("秘密上游机房A") && !draft1.text.includes("138000"), "严禁泄露机房真名与底价");
  assert.ok(!/(锁货|锁库存|锁量|锁定|保证现货)/.test(`${draft1.subject}\n${draft1.text}`));
});

test("2. 本地 Mock SMTP + Mock IMAP 全链路闭环：配置测通 -> 生成审批 -> 限流发出 -> 盯回信分4类 -> 热复停追回邮 & 退订永久免打扰", async () => {
  const smtp = await startMockSmtpServer();
  const mockInbox = [];
  const imap = await startMockImapServer(mockInbox);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "suanli-2b-mail-"));
  const server = createPlatformServer({ dataDir: tmpDir, adminUser: "admin", adminPass: "Mail@2026" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1) 登录
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Mail@2026" })
    });
    const cookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];

    // 2) 配置本地 Mock SMTP/IMAP 发件箱并测通
    const cfgRes = await fetch(`${baseUrl}/api/mail/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        defaultMode: "semi_auto",
        dailyCapPerMailbox: 25,
        bossStyleSamples: ["不搞虚的，价格按含税包电实报，支持先远程跑自己脚本实测。"],
        mailboxes: [{
          label: "主拓客邮箱",
          senderName: "李总",
          email: "bd@suanli-test.cn",
          password: "secret-auth-code-9988",
          smtpHost: "127.0.0.1",
          smtpPort: smtp.port,
          smtpSecure: "plain",
          imapHost: "127.0.0.1",
          imapPort: imap.port,
          imapSecure: "plain",
          enabled: true
        }]
      })
    });
    const cfgData = await cfgRes.json();
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgData.mailboxes.length, 1);
    assert.equal(cfgData.mailboxes[0].password, undefined, "密码绝不可明文回显前端");
    assert.equal(cfgData.mailboxes[0].passwordConfigured, true);

    const testRes = await fetch(`${baseUrl}/api/mail/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ mailboxId: cfgData.mailboxes[0].id })
    });
    const testData = await testRes.json();
    assert.equal(testRes.status, 200);
    assert.equal(testData.smtpOk, true);
    assert.equal(testData.imapOk, true);

    // 3) 为 2 位有邮箱民营买家生成半自动审批草稿
    const genRes = await fetch(`${baseUrl}/api/mail/drafts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        mode: "semi_auto",
        leads: [
          { id: "lead_a", nickname: "杭州星云智算科技有限公司", email: "cto@xingyun-ai.cn", contactRole: "CTO / 技术负责人", modelText: "H200 八卡整机", whyNowHook: "刚入选算力券拟申领名单" },
          { id: "lead_b", nickname: "某不感兴趣公司", email: "ops@no-need.cn", modelText: "4090 整机" }
        ]
      })
    });
    const genData = await genRes.json();
    assert.equal(genRes.status, 200);
    assert.equal(genData.createdCount, 2);
    assert.equal(genData.created[0].status, "pending_approval", "默认半自动模式必须进入待审批队列");

    // 4) 老板勾选全部放行并触发发送
    const ids = genData.created.map((x) => x.id);
    const appRes = await fetch(`${baseUrl}/api/mail/queue/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ action: "approve", ids })
    });
    assert.equal(appRes.status, 200);

    const sendRes = await fetch(`${baseUrl}/api/mail/queue/send-due`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ bypassWindow: true, bypassInterval: true, maxToSend: 5 })
    });
    const sendData = await sendRes.json();
    assert.equal(sendRes.status, 200);
    assert.equal(sendData.sentCount, 2);
    assert.equal(smtp.received.length, 2, "Mock SMTP 必须实收 2 封邮件");
    const sentA = sendData.sent.find((s) => s.toEmail === "cto@xingyun-ai.cn");
    const sentB = sendData.sent.find((s) => s.toEmail === "ops@no-need.cn");
    assert.ok(sentA?.messageId && sentB?.messageId);

    // 5) 往 Mock IMAP 收件箱注入 2 封客户回信（A 高意向热复问价留微信；B 回复退订）
    mockInbox.push({
      uid: 101,
      raw: [
        `From: "张CTO" <cto@xingyun-ai.cn>`,
        `To: <bd@suanli-test.cn>`,
        `Subject: =?UTF-8?B?${Buffer.from("Re: H200 排期参考", "utf8").toString("base64")}?=`,
        `Message-ID: <reply-a@xingyun-ai.cn>`,
        `In-Reply-To: ${sentA.messageId}`,
        `Content-Type: text/plain; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        Buffer.from("我们正好下周要测 2 台 H200 整机，含税包电怎么报价？加我微信 xy_cto88 细聊", "utf8").toString("base64")
      ].join("\r\n")
    });
    mockInbox.push({
      uid: 102,
      raw: [
        `From: <ops@no-need.cn>`,
        `To: <bd@suanli-test.cn>`,
        `Subject: Re: 4090`,
        `Message-ID: <reply-b@no-need.cn>`,
        `In-Reply-To: ${sentB.messageId}`,
        `Content-Type: text/plain; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        Buffer.from("不需要，请退订，以后不要再发邮件了。", "utf8").toString("base64")
      ].join("\r\n")
    });

    // 6) 调用 IMAP 盯回信接口分拣
    const pollRes = await fetch(`${baseUrl}/api/mail/inbox/poll`, {
      method: "POST",
      headers: { Cookie: cookie }
    });
    const pollData = await pollRes.json();
    assert.equal(pollRes.status, 200);
    assert.equal(pollData.newRepliesCount, 2);
    assert.equal(pollData.hotCount, 1);

    const rowA = pollData.queue.find((q) => q.toEmail === "cto@xingyun-ai.cn");
    const rowB = pollData.queue.find((q) => q.toEmail === "ops@no-need.cn");
    assert.equal(rowA.status, "replied_hot", "高意向热复必须秒停追信");
    assert.equal(rowA.nextSendAt, "");
    assert.equal(rowB.status, "replied_optout");
    assert.ok(pollData.optOutEmails.some((o) => o.email === "ops@no-need.cn"), "退订邮箱必须秒入全局永久免打扰黑名单");

    // 7) 再次尝试给已退订的 ops@no-need.cn 生成开发信，必须被永久免打扰拦截
    const genAgain = await fetch(`${baseUrl}/api/mail/drafts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        leads: [{ nickname: "某不感兴趣公司", email: "ops@no-need.cn", modelText: "4090" }],
        allowDuplicate: true
      })
    });
    const genAgainData = await genAgain.json();
    assert.equal(genAgainData.createdCount, 0);
    assert.equal(genAgainData.skippedOptOut, 1);

    // 8) 老板一键同线程回邮给热复买家 A
    const repA = pollData.replies.find((r) => r.fromEmail === "cto@xingyun-ai.cn");
    assert.ok(repA?.suggestedReply);
    const replyBackRes = await fetch(`${baseUrl}/api/mail/replies/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ replyId: repA.id, text: "收到张总，刚加您微信了，脱敏配置表马上发过去。" })
    });
    assert.equal(replyBackRes.status, 200);
    assert.equal(smtp.received.length, 3, "同线程回邮必须实达 Mock SMTP");
    assert.ok(smtp.received[2].data.includes("In-Reply-To: <reply-a@xingyun-ai.cn>"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => smtp.server.close(resolve));
    await new Promise((resolve) => imap.server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
