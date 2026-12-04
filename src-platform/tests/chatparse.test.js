import test from "node:test";
import assert from "node:assert/strict";
import { DEMO, SPEC_DEMO, GROUP_DEMO, analyzeChat, detectGroupChatPaste, analyzeGroupChat } from "../chatparse.js";

test("演示聊天：同时提取资源草稿与需求草稿，品牌/数量/价格/地域正确", () => {
  const r = analyzeChat(DEMO);
  assert.ok(r.resourceDraft);
  assert.equal(r.resourceDraft.machineBrand, "技嘉");
  assert.match(r.resourceDraft.modelText, /H200/);
  assert.match(r.resourceDraft.modelText, /8卡/);
  assert.equal(r.resourceDraft.stockQty, 2);
  assert.equal(r.resourceDraft.rentableMachines, 2);
  assert.equal(r.resourceDraft.quoteAmount, 138000);
  assert.equal(r.resourceDraft.quoteUnit, "元 / 台 / 月");
  assert.ok(r.demandDraft);
  assert.equal(r.demandDraft.machineCount, 2);
  assert.equal(r.demandDraft.rentMonths, 12);
  assert.equal(r.demandDraft.budget, 150000);
  assert.equal(r.demandDraft.region.city, "深圳市");
  assert.equal(r.demandDraft.source, "聊天文本");
});

test("纯需求聊天：只生成需求草稿，裸型号与中文数字可识别", () => {
  const r = analyzeChat("客户要 4 台 4090 八卡整机，租 6 个月，人在杭州");
  assert.ok(r.demandDraft);
  assert.equal(r.resourceDraft, null);
  assert.equal(r.demandDraft.machineCount, 4);
  assert.equal(r.demandDraft.totalCards, 32);
  assert.equal(r.demandDraft.cardsPerMachine, 8);
  assert.equal(r.demandDraft.rentMonths, 6);
  assert.match(r.demandDraft.modelText, /4090/);
  assert.equal(r.demandDraft.region.city, "杭州市");
});

test("品牌别名归一：英伟达→NVIDIA，昇腾→华为昇腾", () => {
  const r = analyzeChat("英伟达 H100 有 3 台现货，昇腾 910B 也可以");
  assert.ok(r.resourceDraft);
  assert.equal(r.resourceDraft.machineBrand, "NVIDIA");
  const d = analyzeChat("客户需要昇腾 910B 两台");
  assert.equal(d.demandDraft.customerBrand, "华为昇腾");
});

test("无业务信号的文本不生成登记草稿", () => {
  const r = analyzeChat("今天天气不错，改天再聊");
  assert.equal(r.demandDraft, null);
  assert.equal(r.resourceDraft, null);
});

test("详细设备参数表一键转换：提取精确型号、CPU/内存/存储、IB组网与商务条件", () => {
  const r = analyzeChat(SPEC_DEMO);
  assert.ok(r.resourceDraft);
  assert.equal(r.resourceDraft.machineBrand, "超聚变");
  assert.equal(r.resourceDraft.model, "H200 SXM 141G");
  assert.equal(r.resourceDraft.vram, "141G");
  assert.equal(r.resourceDraft.rentableMachines, 4);
  assert.equal(r.resourceDraft.quoteAmount, 135000);
  assert.equal(r.resourceDraft.quoteUnit, "元 / 台 / 月");
  assert.equal(r.resourceDraft.taxRate, 13);
  assert.equal(r.resourceDraft.invoiceType, "专票");
  assert.equal(r.resourceDraft.paymentMethod, "押一付三");
  assert.equal(r.resourceDraft.deliveryMode, "现货即时开机");
  assert.equal(r.resourceDraft.clusterNetwork, "IB 组网（多机互联）");
  assert.equal(r.resourceDraft.feeInclusions.electricityIncluded, true);
  assert.equal(r.resourceDraft.feeInclusions.bandwidthIncluded, true);
  assert.equal(r.resourceDraft.trialSupported, true);
  assert.equal(r.resourceDraft.siteVisitAllowed, true);
  assert.equal(r.resourceDraft.validUntil, "2026-12-31");
  assert.match(r.resourceDraft.machineSpec.cpu, /8468/);
  assert.match(r.resourceDraft.machineSpec.memory, /2TB DDR5/);
  assert.match(r.resourceDraft.machineSpec.storage, /3\.84TB NVMe/);
  assert.equal(r.resourceDraft.machineSpec.interconnect, "NVLink");
  assert.match(r.resourceDraft.machineSpec.bandwidth, /400G IB/);
});

test("P2-9: 否定前缀过滤、可用率不误判税率、品牌大小写不敏感、本地日期与有效日期补零", () => {
  const r = analyzeChat(
    "nvidia h100 2台现货，99%可用率，不含电费、不包带宽、不支持试机、不让看机房，报价有效至：2026-1-5，今天沟通",
    { now: new Date(2026, 10, 28, 0, 30, 0) }
  );
  assert.ok(r.resourceDraft);
  assert.equal(r.resourceDraft.machineBrand, "NVIDIA");
  assert.equal(r.resourceDraft.feeInclusions.electricityIncluded, false);
  assert.equal(r.resourceDraft.feeInclusions.bandwidthIncluded, false);
  assert.equal(r.resourceDraft.trialSupported, false);
  assert.equal(r.resourceDraft.siteVisitAllowed, false);
  assert.equal(r.resourceDraft.taxRate, null);
  assert.equal(r.resourceDraft.validUntil, "2026-01-05");
  assert.equal(r.due, "2026-11-28");
});

test("本地规则兜底：提取行首说话人客户名、不含税口径、微信号与带空格手机号", () => {
  const r = analyzeChat("张总：急找上海或周边 A100 8卡 2台，预算8万/月不含税，租3个月，加我 vx: zhang_a100，电话 138 0013 9988");
  assert.ok(r.demandDraft);
  assert.equal(r.demandDraft.customerName, "张总");
  assert.equal(r.demandDraft.budget, 80000);
  assert.equal(r.demandDraft.budgetTaxIncluded, false);
  assert.equal(r.demandDraft.contacts.length, 1);
  assert.equal(r.demandDraft.contacts[0].wechat, "zhang_a100");
  assert.equal(r.demandDraft.contacts[0].phone, "13800139988");
});

test("回归：H20 与 L4 精确词边界匹配，不串台到 H200 / L40", () => {
  const h20 = analyzeChat("客户需要 H20 8卡 2台，预算6万/月");
  assert.ok(h20.demandDraft);
  assert.match(h20.demandDraft.modelText, /\bH20\b/);
  assert.doesNotMatch(h20.demandDraft.modelText, /H200/);
  assert.ok(!String(h20.demandDraft.model || "").includes("H200"));

  const l4 = analyzeChat("机房有 L4 单卡 10台现货，月租 4500 元/台/月");
  assert.ok(l4.resourceDraft);
  assert.match(l4.resourceDraft.modelText, /\bL4\b/);
  assert.doesNotMatch(l4.resourceDraft.modelText, /L40/);
  assert.ok(!String(l4.resourceDraft.model || "").includes("L40"));
});

test("回归：供需混合文本主客说话人与地域严格隔离，不串台", () => {
  // 1) 内置 DEMO：王经理是机房供应方，刘总是客户，深圳是客户地域
  const demo = analyzeChat(DEMO);
  assert.ok(demo.demandDraft);
  assert.ok(demo.resourceDraft);
  assert.equal(demo.demandDraft.customerName, "刘总");
  assert.notEqual(demo.demandDraft.customerName, "王经理");
  assert.equal(demo.demandDraft.region.city, "深圳市");
  assert.equal(demo.resourceDraft.supplierName, "王经理");
  assert.equal(demo.resourceDraft.region, "");

  // 2) 双方均有地域与联系人时各归其位
  const mixed = analyzeChat(
    "陈工：宁夏中卫机房有 H100 8卡 4台现货，报价 11.5 万/台/月\n赵总：找我要租 2台 H100，预算 12.5 万以内，人在深圳"
  );
  assert.ok(mixed.demandDraft);
  assert.ok(mixed.resourceDraft);
  assert.equal(mixed.demandDraft.customerName, "赵总");
  assert.equal(mixed.demandDraft.region.city, "深圳市");
  assert.equal(mixed.resourceDraft.supplierName, "陈工");
  assert.equal(mixed.resourceDraft.region.city, "中卫市");
});

test("群聊自动识别：单条配置与单人对话不误触发，多人群聊与多编号货盘准确触发", () => {
  assert.equal(detectGroupChatPaste(DEMO), false);
  assert.equal(detectGroupChatPaste(SPEC_DEMO), false);
  assert.equal(detectGroupChatPaste(GROUP_DEMO), true);
  assert.equal(detectGroupChatPaste("1. 宁夏 H200 8卡 4台 13.5w\n2. 内蒙 A800 8卡 8台 5.8w\n需要的私"), true);
});

test("群聊批量筛线索：过滤表情水贴、同人连发合并、一贴多卖拆卡、单台预算折算与同行名片归档", () => {
  const res = analyzeGroupChat(GROUP_DEMO, { sourceGroup: "华南算力3群" });
  assert.equal(res.stats.noiseCount, 4);
  assert.equal(res.stats.resourceCount, 2);
  assert.equal(res.stats.demandCount, 1);
  assert.equal(res.stats.intermediaryCount, 1);
  assert.equal(res.items.length, 4);

  const resources = res.items.filter((i) => i.kind === "resource");
  assert.equal(resources[0].resource.supplierName, "张总-西北智算");
  assert.match(resources[0].resource.modelText, /H200/);
  assert.equal(resources[0].resource.rentableMachines, 4);
  assert.equal(resources[0].resource.quoteAmount, 132000);
  assert.equal(resources[0].resource.region.city, "中卫市");
  // 连发补充的第二条「押一付一 + vx: zhang_idc88」与QQ头同时继承到两张拆卡上
  assert.equal(resources[0].resource.paymentMethod, "押一付一");
  assert.equal(resources[0].resource.contacts[0].wechat, "zhang_idc88");
  assert.equal(resources[0].resource.contacts[0].qq, "28910023");
  assert.equal(resources[0].resource.sourceGroup, "华南算力3群");

  assert.match(resources[1].resource.modelText, /A800/);
  assert.equal(resources[1].resource.rentableMachines, 8);
  assert.equal(resources[1].resource.quoteAmount, 56000);
  assert.equal(resources[1].resource.region.city, "乌兰察布市");
  assert.equal(resources[1].resource.paymentMethod, "押一付一");
  assert.equal(resources[1].resource.contacts[0].wechat, "zhang_idc88");

  const demandItem = res.items.find((i) => i.kind === "demand");
  assert.ok(demandItem);
  assert.equal(demandItem.demand.customerName, "陈经理-深圳AI");
  assert.equal(demandItem.demand.machineCount, 2);
  assert.equal(demandItem.demand.rentMonths, 6);
  // 14.2 万/台/月 × 2 台 = 整单月总预算 284000
  assert.equal(demandItem.demand.budget, 284000);
  assert.equal(demandItem.demand.invoiceRequirement, "专票");
  assert.equal(demandItem.demand.contacts[0].phone, "13800136688");
  assert.equal(demandItem.demand.sourceGroup, "华南算力3群");

  const peerItem = res.items.find((i) => i.kind === "intermediary");
  assert.ok(peerItem);
  assert.equal(peerItem.intermediary.name, "算力居间老周");
  assert.equal(peerItem.intermediary.channelRole, "双向合作同行");
  assert.equal(peerItem.intermediary.wechat, "zhou_gpu");
  assert.equal(peerItem.intermediary.sourceGroup, "华南算力3群");
});

test("群聊去重与上限保护：同批刷屏自动合并计数、违禁词脱敏且超长群聊按上限截断", () => {
  const spamText = [
    "老王 10:01\n出宁夏 H200 8卡 4台，13.2w/月，可锁货",
    "群友甲 10:02\n[表情]",
    "老王 10:05\n出宁夏 H200 8卡 4台，13.2w/月，可锁货"
  ].join("\n\n");
  const r = analyzeGroupChat(spamText);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].repeatCount, 2);
  assert.equal(r.stats.inBatchDupCount, 1);
  assert.equal(r.items[0].hasForbiddenWords, true);
  assert.doesNotMatch(r.items[0].rawText, /锁货/);

  const many = Array.from({ length: 15 }, (_, i) => `群友${i} 10:${String(i).padStart(2, "0")}\n收到`).join("\n");
  const capped = analyzeGroupChat(many, { maxMessages: 10 });
  assert.equal(capped.truncated, true);
  assert.equal(capped.stats.totalRawMessages, 15);
  assert.equal(capped.stats.processedMessages, 10);
});

test("群聊细节修复：屏蔽合作市误判、识别内蒙简称、保留台数与配置名、单台预算乘台数、不误杀H20看机消息", () => {
  // 1) 欢迎合作互通不能误判成甘南合作市；内蒙简称识别为内蒙古自治区；纯无税票字眼时 taxMentioned 为 false
  const text1 = [
    "算力居间老周 10:00\n大家好，我是华东老周，长期主营江浙沪与西北算力资源，欢迎同行加微信 zhou_gpu 合作互通！",
    "老王 10:01\n宁夏 H200 8卡 4台 13.2w/台/月",
    "老王 10:02\n另外内蒙 A800 8卡 6台 5.5w/台/月"
  ].join("\n\n");
  const r1 = analyzeGroupChat(text1);
  const peer = r1.items.find((i) => i.kind === "intermediary");
  assert.ok(peer);
  assert.doesNotMatch(peer.intermediary.specialtyTags, /甘南|合作/);
  assert.match(peer.intermediary.specialtyTags, /华东/);

  const resList1 = r1.items.filter((i) => i.kind === "resource");
  assert.equal(resList1.length, 2);
  assert.equal(resList1[0].resource.rentableMachines, 4);
  assert.equal(resList1[0].resource.taxMentioned, false);
  assert.equal(resList1[1].resource.rentableMachines, 6);
  assert.equal(resList1[1].resource.region?.province, "内蒙古自治区");

  // 2) 一贴多卖带「单台配置：」时供应方名称保持发言人张总
  const text2 = "张总 10:05\n出几批：\n1、H100 80G SXM 8卡 3台 9.8w\n2、昇腾 910B 64G 8卡 10台 4.2w/台/月\n单台配置：2×8468 / 2TB 内存 / 4×3.84T NVMe\n联系 vx: zz_gpu";
  const r2 = analyzeGroupChat(text2);
  assert.equal(r2.items.length, 2);
  assert.equal(r2.items[0].resource.supplierName, "张总");
  assert.equal(r2.items[1].resource.supplierName, "张总");

  // 3) 租一年 -> 12个月；7.5w 一台一个月以内 × 20台 = 1500000
  const text3 = "小李 09:00\n客户要 20 台 H20，租一年\n\n小李 09:01\n预算 7.5w 一台一个月以内";
  const r3 = analyzeGroupChat(text3);
  assert.equal(r3.items.length, 1);
  assert.equal(r3.items[0].demand.rentMonths, 12);
  assert.equal(r3.items[0].demand.machineCount, 20);
  assert.equal(r3.items[0].demand.budget, 1500000);

  // 4) 含明确机型与台数的看机消息不被当闲聊误杀，并标记 needsRoleConfirm
  const text4 = "王总 10:11\n明天 10:00 来机房看机，H20 8卡 2台还在\n\n李工 10:12\n收到";
  const r4 = analyzeGroupChat(text4);
  assert.equal(r4.items.length, 1);
  assert.equal(r4.items[0].resource.rentableMachines, 2);
  assert.equal(r4.items[0].needsRoleConfirm, true);
});

test("回归：微信群聊里出现 nvidia-smi / NVLink / VRAM 绝不误提取为微信号", () => {
  const txt = `老王 14:20
庆阳自有机房出 4 台 H100 80G 八卡整机，含 NVLink 和 1.5T 内存，支持远程看 nvidia-smi，月租 7.2 万含税包电
老李 14:22
求租 2 台 4090 24G VRAM 整机，预算 3 万/月，请联系 vx: li_buyer_2026`;
  const res = analyzeGroupChat(txt);
  const wang = res.items.find((it) => it.speaker === "老王");
  const li = res.items.find((it) => it.speaker === "老李");
  assert.ok(wang, "应识别老王的放盘");
  assert.equal(wang.resource?.contacts?.[0]?.wechat || "", "", "nvidia-smi / NVLink 绝不能被误提取为微信号");
  assert.ok(li, "应识别老李的需求");
  assert.equal(li.demand?.contacts?.[0]?.wechat, "li_buyer_2026", "真实 vx 微信号应正常提取");
});