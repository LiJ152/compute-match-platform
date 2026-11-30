import test from "node:test";
import assert from "node:assert/strict";
import { DEMO, SPEC_DEMO, analyzeChat } from "../chatparse.js";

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