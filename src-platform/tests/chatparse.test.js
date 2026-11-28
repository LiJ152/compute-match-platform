import test from "node:test";
import assert from "node:assert/strict";
import { DEMO, analyzeChat } from "../chatparse.js";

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
  assert.equal(r.demandDraft.totalCards, 8);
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