import test from "node:test";
import assert from "node:assert/strict";
import { calculateProfit, decimalToScaledInteger, DEFAULT_TAX_CONFIG, getRateBps, reverseCalculateDeal } from "../calculations.js";

test("rate inputs are percentage numbers: 1 means 1%, never 100%", () => {
  assert.equal(getRateBps(1), 100);
  assert.equal(getRateBps(0.5), 50);
  assert.equal(getRateBps(6), 600);
  assert.equal(getRateBps(13), 1300);
  const base = {
    serviceFee: { amount: 10600, taxRate: 6 },
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0, stampRate: 0 }
  };
  const onePercent = calculateProfit({
    ...base,
    intermediaries: [{ amount: 1000, taxRate: 0, invoiceType: "无票", payer: "平台", taxBearer: "平台", pointRate: 1 }]
  });
  assert.equal(onePercent.intermediaryCostsCents, 101_000); // 1000 × 1.01 = 1010 元
  const halfPercent = calculateProfit({
    ...base,
    intermediaries: [{ amount: 1000, taxRate: 0, invoiceType: "无票", payer: "平台", taxBearer: "平台", pointRate: 0.5 }]
  });
  assert.equal(halfPercent.intermediaryCostsCents, 100_500); // 1000 × 1.005 = 1005 元
});

test("calculates the v2.1 §5.4 example exactly in cents", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, priceMode: "含税", taxRate: 6 },
    intermediaries: [
      { amount: 3180, priceMode: "含税", taxRate: 6, invoiceType: "专票", payer: "平台" },
      { amount: 1000, priceMode: "含税", taxRate: 0, invoiceType: "无票", payer: "平台", taxBearer: "平台", pointRate: 3 }
    ],
    taxConfig: {
      ...DEFAULT_TAX_CONFIG,
      additionalRate: 12,
      stampRate: 0,
      incomeTaxRate: 25,
      taxpayerType: "一般纳税人"
    }
  });

  assert.equal(result.serviceFeeNetCents, 1_000_000);
  assert.equal(result.outputVatCents, 60_000);
  assert.equal(result.deductibleInputVatCents, 18_000);
  assert.equal(result.vatPayableCents, 42_000);
  assert.equal(result.surchargeCents, 5_040);
  assert.equal(result.intermediaryCostsCents, 403_000);
  assert.equal(result.grossProfitCents, 591_960);
  assert.equal(result.incomeTaxCents, 147_990);
  assert.equal(result.netIncomeCents, 443_970);
  assert.equal(result.netIncomeAmount, 4439.7);
  assert.ok(Math.abs(result.netMarginPercent - 41.88396226415095) < 1e-10);
  assert.equal(result.netIncome, 4439.7);
  assert.ok(Math.abs(result.netProfitMargin - 0.4188396226415095) < 1e-10);
});

test("treats input VAT as non-deductible for small-scale taxpayers", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [
      { amount: 3180, taxRate: 6, invoiceType: "专票", payer: "平台" }
    ],
    taxConfig: { ...DEFAULT_TAX_CONFIG, taxpayerType: "小规模纳税人", incomeTaxRate: 0, additionalRate: 0 }
  });

  assert.equal(result.deductibleInputVatCents, 0);
  assert.equal(result.vatPayableCents, 60_000);
  assert.equal(result.intermediaryCostsCents, 318_000);
});

test("supports zero intermediaries and excludes fees paid by another party", () => {
  const withoutIntermediaries = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [],
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0 }
  });
  const paidByCustomer = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [
      { amount: 1000, taxRate: 6, invoiceType: "专票", payer: "客户" }
    ],
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0 }
  });

  assert.equal(withoutIntermediaries.intermediaryCostsCents, 0);
  assert.equal(paidByCustomer.intermediaryCostsCents, 0);
  assert.equal(paidByCustomer.deductibleInputVatCents, 0);
});

test("does not mutate the example tax parameters when calculating historical records", () => {
  const result = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    intermediaries: [],
    taxConfig: { ...DEFAULT_TAX_CONFIG, incomeTaxRate: 0 }
  });

  assert.equal(result.netIncomeCents, 992_800);
  assert.equal(DEFAULT_TAX_CONFIG.incomeTaxRate, 25);
  assert.equal(DEFAULT_TAX_CONFIG.confirmationStatus, "待财务确认");
});

test("P1-5: decimalToScaledInteger parses leading dot, commas, scientific notation, and throws on invalid input", () => {
  assert.equal(decimalToScaledInteger(".5", 2), 50);
  assert.equal(decimalToScaledInteger("1,000", 2), 100_000);
  assert.equal(decimalToScaledInteger("1.5e2", 2), 15_000);
  assert.equal(decimalToScaledInteger("1e-7", 2), 0);
  assert.equal(decimalToScaledInteger("1e-7", 7), 1);
  assert.throws(() => decimalToScaledInteger("abc", 2), RangeError);
  assert.throws(() => decimalToScaledInteger("", 2), RangeError);
});

test("P1-6: resolveAmount treats proportion method value directly as percentage (5 = 5%, 0.5 = 0.5%)", () => {
  const fivePercent = calculateProfit({
    serviceFee: { method: "比例", base: 100000, value: 5, taxRate: 6 },
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0, stampRate: 0 }
  });
  assert.equal(fivePercent.serviceFeeGrossCents, 500_000);

  const halfPercent = calculateProfit({
    serviceFee: { method: "比例", base: 100000, value: 0.5, taxRate: 6 },
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0, stampRate: 0 }
  });
  assert.equal(halfPercent.serviceFeeGrossCents, 50_000);
});

test("P1-7: calculateProfit supports fractional rentMonths without BigInt RangeError", () => {
  const res = calculateProfit({
    serviceFee: { amount: 10600, taxRate: 6 },
    rentMonths: 1.5,
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 0, incomeTaxRate: 0, stampRate: 0 }
  });
  assert.equal(res.netIncomeCents, 1_000_000);
  assert.equal(res.monthlyNetIncomeAmount, Number((res.netIncomeAmount / 1.5).toFixed(2)));
});

test("D5: reverseCalculateDeal 反推最低服务费与上游最高可接价并精确满足保底净利", () => {
  const rev = reverseCalculateDeal({
    targetCustomerPrice: 145000,
    minNetIncome: 4439.7,
    unitCount: 1,
    rentMonths: 1,
    serviceFeeTaxRate: 6,
    intermediaries: [
      { amount: 3180, priceMode: "含税", taxRate: 6, invoiceType: "专票", payer: "平台" },
      { amount: 1000, priceMode: "含税", taxRate: 0, invoiceType: "无票", payer: "平台", taxBearer: "平台", pointRate: 3 }
    ],
    taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 12, stampRate: 0, incomeTaxRate: 25, taxpayerType: "一般纳税人" }
  });
  assert.equal(rev.requiredServiceFeeGrossAmount, 10600);
  assert.equal(rev.achievedNetIncome, 4439.7);
  assert.equal(rev.maxAcceptableUpstreamPrice, 134400);
});

test("reverseCalculateDeal 支持小于1个月的短租小数租期并与 calculateProfit 正反算一致", () => {
  for (const rentMonths of [0.5, 1.5]) {
    const rev = reverseCalculateDeal({
      targetCustomerPrice: 80000,
      minNetIncome: 5000,
      unitCount: 2,
      rentMonths,
      serviceFeeTaxRate: 6,
      taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 12, stampRate: 0, incomeTaxRate: 25, taxpayerType: "一般纳税人" }
    });
    const atReq = calculateProfit({
      serviceFee: { amountCents: rev.requiredServiceFeeGrossCents, priceMode: "含税", taxRate: 6 },
      rentMonths,
      taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 12, stampRate: 0, incomeTaxRate: 25, taxpayerType: "一般纳税人" }
    });
    const belowReq = calculateProfit({
      serviceFee: { amountCents: Math.max(0, rev.requiredServiceFeeGrossCents - 1), priceMode: "含税", taxRate: 6 },
      rentMonths,
      taxConfig: { ...DEFAULT_TAX_CONFIG, additionalRate: 12, stampRate: 0, incomeTaxRate: 25, taxpayerType: "一般纳税人" }
    });
    assert.ok(atReq.netIncomeCents >= 500_000);
    assert.ok(belowReq.netIncomeCents < 500_000);
    assert.equal(rev.achievedNetIncome, atReq.netIncome);
  }

  const zeroFallback = reverseCalculateDeal({
    targetCustomerPrice: 100000,
    minNetIncome: 2000,
    unitCount: 1,
    rentMonths: 0
  });
  const nanFallback = reverseCalculateDeal({
    targetCustomerPrice: 100000,
    minNetIncome: 2000,
    unitCount: 1,
    rentMonths: Number.NaN
  });
  assert.equal(zeroFallback.requiredServiceFeeGrossCents, nanFallback.requiredServiceFeeGrossCents);
});
