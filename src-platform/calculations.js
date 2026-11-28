export const DEFAULT_TAX_CONFIG = Object.freeze({
  taxpayerType: "一般纳税人",
  confirmationStatus: "待财务确认",
  additionalRate: 12,
  stampRate: 0,
  incomeTaxRate: 25,
  intermediaryLimitRatio: 60,
  defaults: Object.freeze({
    serverRental: 13,
    computeService: 6,
    cabinetRental: 9,
    brokerage: 6,
    companyIntermediary: 6,
    individualWithInvoiceMin: 1,
    individualWithInvoiceMax: 3
  })
});

const RATE_SCALE = 10_000n;

export function decimalToScaledInteger(value, scaleDigits) {
  if (typeof value === "bigint") return Number(value);
  if (typeof value !== "number" && typeof value !== "string") {
    throw new TypeError("数值类型无效。");
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new RangeError("数值不能为 NaN 或 Infinity。");
  }

  let source = String(value).trim().replace(/,/g, "");
  if (!source) throw new RangeError("数值不能为空。");

  if (/[eE]/.test(source)) {
    const num = Number(source);
    if (!Number.isFinite(num)) throw new RangeError("非法科学计数法数值：" + source);
    source = num.toFixed(Math.min(20, scaleDigits + 8));
  }

  const match = source.match(/^([+-]?)(\d*)(?:\.(\d*))?$/);
  if (!match || (!match[2] && !match[3])) {
    throw new RangeError("非法数值：" + source);
  }

  const sign = match[1] === "-" ? -1 : 1;
  const whole = BigInt(match[2] || "0");
  const fraction = (match[3] || "").padEnd(scaleDigits + 1, "0");
  const kept = fraction.slice(0, scaleDigits) || "0";
  const nextDigit = Number(fraction[scaleDigits] || "0");
  const scale = 10n ** BigInt(scaleDigits);
  let result = whole * scale + BigInt(kept);
  if (nextDigit >= 5) result += 1n;
  return result === 0n ? 0 : Number(result) * sign;
}

function amountToCents(amount, amountCents) {
  if (Number.isSafeInteger(amountCents)) return amountCents;
  if (amount === undefined || amount === null || amount === "") return 0;
  return decimalToScaledInteger(amount, 2);
}

function rateToBasisPoints(rate) {
  if (rate === undefined || rate === null || rate === "") return 0;
  const cleaned = typeof rate === "string" ? rate.trim().replace(/,/g, "") : rate;
  if (cleaned === "") return 0;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError("税率/比例不能为负数或非法数值。");
  }
  // 口径约定：税率/税点入参统一为百分数数值（6=6%、1=1%、0.5=0.5%）。
  // 禁止「>1 当百分数、≤1 乘 100」的启发式——它会把 1% 误判为 100%。
  return decimalToScaledInteger(cleaned, 2);
}

function roundDivide(numerator, denominator) {
  if (denominator <= 0n) return 0n;
  if (numerator >= 0n) return (numerator + denominator / 2n) / denominator;
  return (numerator - denominator / 2n) / denominator;
}

function multiplyByRate(cents, rate) {
  const basisPoints = BigInt(rateToBasisPoints(rate));
  return Number(roundDivide(BigInt(cents) * basisPoints, RATE_SCALE));
}

function amountForPrice(price) {
  const amountCents = amountToCents(price?.amount, price?.amountCents ?? price?.grossAmountCents);
  const mode = price?.priceMode || "含税";
  const taxRate = price?.taxRate ?? 0;

  if (mode === "未税") {
    const rate = BigInt(rateToBasisPoints(taxRate));
    return Number(roundDivide(BigInt(amountCents) * (RATE_SCALE + rate), RATE_SCALE));
  }
  if (mode === "未税+加点") {
    const pointRate = BigInt(rateToBasisPoints(price?.pointRate ?? taxRate));
    return Number(roundDivide(BigInt(amountCents) * (RATE_SCALE + pointRate), RATE_SCALE));
  }
  return amountCents;
}

function netAndTax(grossCents, taxRate) {
  const rate = BigInt(rateToBasisPoints(taxRate));
  const netCents = Number(roundDivide(BigInt(grossCents) * RATE_SCALE, RATE_SCALE + rate));
  return { netCents, taxCents: grossCents - netCents };
}

function resolveAmount(price) {
  if (!price || typeof price !== "object") return 0;
  if (price.amountCents !== undefined || price.amount !== undefined || price.grossAmountCents !== undefined) {
    return amountForPrice(price);
  }

  const baseCents = amountToCents(price.base, price.baseCents);
  if (price.method === "比例" || price.method === "比例计费" || price.method === "阶梯") {
    const proportion = price.value === undefined || price.value === null || price.value === "" ? 0 : price.value;
    return Number(roundDivide(BigInt(baseCents) * BigInt(rateToBasisPoints(proportion)), RATE_SCALE));
  }

  return amountForPrice({ ...price, amount: price.value ?? 0 });
}

function isSmallScale(taxConfig) {
  const identity = String(taxConfig?.taxpayerType || "");
  return identity.includes("小规模") || identity === "small";
}

function isPlatformPayer(payer) {
  return payer === "平台" || payer === "platform";
}

function isPlatformTaxBearer(taxBearer) {
  return taxBearer === "平台" || taxBearer === "platform";
}

function normalizeIntermediary(entry) {
  const fee = entry?.fee && typeof entry.fee === "object" ? entry.fee : entry;
  return {
    entry,
    fee,
    payer: entry?.payer ?? fee?.payer ?? "平台",
    taxBearer: entry?.taxBearer ?? fee?.taxBearer,
    invoiceType: fee?.invoiceType ?? entry?.invoiceType ?? "无票",
    taxRate: fee?.taxRate ?? entry?.taxRate ?? 0,
    pointRate: fee?.pointRate ?? entry?.pointRate ?? 0,
    grossCents: resolveAmount(fee)
  };
}

function money(cents) {
  return Number((cents / 100).toFixed(2));
}

function contractGross(input) {
  if (Number.isSafeInteger(input.contractGrossCents)) return input.contractGrossCents;
  if (input.contractGrossAmount !== undefined) return amountToCents(input.contractGrossAmount);

  const contract = input.contract;
  if (!contract || typeof contract !== "object") return 0;
  if (Number.isSafeInteger(contract.grossAmountCents)) return contract.grossAmountCents;
  if (contract.grossAmount !== undefined) return amountToCents(contract.grossAmount);

  const unitPriceCents = amountToCents(contract.unitPrice, contract.unitPriceCents);
  const quantity = Number(contract.quantity) || 0;
  const months = Number(contract.rentMonths) || 1;
  return Math.round(unitPriceCents * quantity * months);
}

/**
 * Estimate platform service-fee income using integer cents throughout.
 *
 * Input amounts are yuan unless the matching amountCents property is supplied.
 * serviceFee accepts amount, grossAmountCents or base/value with method.
 * intermediaries accepts an array of fee objects or records with nested fee.
 */
export function calculateProfit(input = {}) {
  const taxConfig = input.taxConfig || DEFAULT_TAX_CONFIG;
  const serviceFee = input.serviceFee || input.fee || {};
  const serviceFeeGrossCents = resolveAmount(serviceFee);
  const serviceFeeTax = netAndTax(serviceFeeGrossCents, serviceFee.taxRate ?? 0);
  const smallScale = isSmallScale(taxConfig);

  const intermediaryResults = (input.intermediaries || input.intermediaryFees || []).map((item) => {
    const normalized = normalizeIntermediary(item);
    const { fee, invoiceType, taxRate, grossCents, payer, taxBearer, pointRate } = normalized;
    const tax = netAndTax(grossCents, taxRate);
    const platformPays = isPlatformPayer(payer);
    const deductible = platformPays && invoiceType === "专票" && !smallScale;

    let netCostCents = grossCents;
    if (deductible) netCostCents = tax.netCents;
    if (invoiceType === "无票" && platformPays && isPlatformTaxBearer(taxBearer)) {
      const taxableBase = fee.netTakeHome === true ? tax.netCents : grossCents;
      netCostCents = taxableBase + multiplyByRate(taxableBase, pointRate);
    }

    return {
      id: normalized.entry?.id,
      payer,
      invoiceType,
      grossAmountCents: grossCents,
      deductibleInputVatCents: deductible ? tax.taxCents : 0,
      netCostCents: platformPays ? netCostCents : 0,
      platformPays,
      deductible
    };
  });

  const deductibleInputVatCents = intermediaryResults.reduce((sum, item) => sum + item.deductibleInputVatCents, 0);
  const intermediaryCostsCents = intermediaryResults.reduce((sum, item) => sum + item.netCostCents, 0);
  const outputVatCents = serviceFeeTax.taxCents;
  // 留抵处理待财务确认：进项大于销项时暂钳制为 0，不结转留抵（口径未定，勿当成已确认事实）
  const vatPayableCents = smallScale
    ? outputVatCents
    : Math.max(0, outputVatCents - deductibleInputVatCents);
  const surchargeCents = multiplyByRate(vatPayableCents, taxConfig.additionalRate ?? 12);
  const stampCents = multiplyByRate(serviceFeeTax.netCents, taxConfig.stampRate ?? 0);
  const otherDirectCostsCents = amountToCents(input.otherDirectCosts, input.otherDirectCostsCents);
  const grossProfitCents = serviceFeeTax.netCents
    - surchargeCents
    - stampCents
    - intermediaryCostsCents
    - otherDirectCostsCents;
  const incomeTaxCents = multiplyByRate(Math.max(0, grossProfitCents), taxConfig.incomeTaxRate ?? 25);
  const netIncomeCents = grossProfitCents - incomeTaxCents;
  const serviceFeeDenominator = serviceFeeGrossCents === 0 ? null : serviceFeeGrossCents;
  const netMargin = serviceFeeDenominator === null ? null : netIncomeCents / serviceFeeDenominator;
  const rawMonths = input.rentMonths ?? input.contract?.rentMonths ?? 1;
  const parsedMonths = Number(rawMonths);
  const months = Number.isFinite(parsedMonths) && parsedMonths > 0 ? parsedMonths : 1;
  const monthsScaled = BigInt(Math.max(1, decimalToScaledInteger(months, 2)));
  const monthlyNetIncomeCents = Number(roundDivide(BigInt(netIncomeCents) * 100n, monthsScaled));

  return {
    contractGrossCents: contractGross(input),
    serviceFeeGrossCents,
    serviceFeeNetCents: serviceFeeTax.netCents,
    outputVatCents,
    deductibleInputVatCents,
    vatPayableCents,
    surchargeCents,
    stampCents,
    intermediaryCostsCents,
    otherDirectCostsCents,
    grossProfitCents,
    incomeTaxCents,
    netIncomeCents,
    netMargin,
    netMarginPercent: netMargin === null ? null : netMargin * 100,
    monthlyNetIncomeCents,
    intermediaryResults,
    contractGrossAmount: money(contractGross(input)),
    serviceFeeGrossAmount: money(serviceFeeGrossCents),
    serviceFeeNetAmount: money(serviceFeeTax.netCents),
    outputVatAmount: money(outputVatCents),
    deductibleInputVatAmount: money(deductibleInputVatCents),
    vatPayableAmount: money(vatPayableCents),
    surchargeAmount: money(surchargeCents),
    stampAmount: money(stampCents),
    intermediaryCostsAmount: money(intermediaryCostsCents),
    otherDirectCostsAmount: money(otherDirectCostsCents),
    grossProfitAmount: money(grossProfitCents),
    incomeTaxAmount: money(incomeTaxCents),
    netIncomeAmount: money(netIncomeCents),
    netIncome: money(netIncomeCents),
    netProfitMargin: netMargin,
    monthlyNetIncomeAmount: money(monthlyNetIncomeCents)
  };
}

export function calculateQuoteGross(quote) {
  return amountForPrice(quote);
}

export function calculateQuoteNetAndTax(quote) {
  const grossCents = amountForPrice(quote);
  return { grossCents, ...netAndTax(grossCents, quote?.taxRate ?? 0) };
}

export function getRateBps(rate) {
  return rateToBasisPoints(rate);
}

/**
 * 反推谈单利润空间：根据目标对客含税单价与最低保底税后净利，
 * 通过定点二分精确反推所需最低服务费及上游最高可接受报价。
 */
export function reverseCalculateDeal({
  targetCustomerPrice = 0,
  minNetIncome = 0,
  unitCount = 1,
  rentMonths = 1,
  serviceFeeTaxRate = 6,
  intermediaries = [],
  taxConfig = DEFAULT_TAX_CONFIG
} = {}) {
  const targetPriceCents = amountToCents(targetCustomerPrice);
  const minNetCents = amountToCents(minNetIncome);
  if (targetPriceCents < 0 || minNetCents < 0) {
    throw new RangeError("目标报价与保底净利不能为负数。");
  }
  const units = Math.max(1, Number(unitCount) || 1);
  const parsedMonths = Number(rentMonths);
  const months = Number.isFinite(parsedMonths) && parsedMonths > 0 ? parsedMonths : 1;
  const scale = units * months;

  let low = 0;
  let high = Math.max(10_000_000, minNetCents * 4 + 10_000_000);
  while (
    calculateProfit({
      serviceFee: { amountCents: high, priceMode: "含税", taxRate: serviceFeeTaxRate },
      intermediaries,
      taxConfig,
      rentMonths: months
    }).netIncomeCents < minNetCents
  ) {
    high *= 2;
    if (high > 1e13) break;
  }

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const res = calculateProfit({
      serviceFee: { amountCents: mid, priceMode: "含税", taxRate: serviceFeeTaxRate },
      intermediaries,
      taxConfig,
      rentMonths: months
    });
    if (res.netIncomeCents >= minNetCents) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }

  const requiredServiceFeeGrossCents = low;
  const profitAtRequired = calculateProfit({
    serviceFee: { amountCents: requiredServiceFeeGrossCents, priceMode: "含税", taxRate: serviceFeeTaxRate },
    intermediaries,
    taxConfig,
    rentMonths: months
  });
  const requiredPerUnitCents = Math.ceil(requiredServiceFeeGrossCents / scale);
  const maxUpstreamCents = Math.max(0, targetPriceCents - requiredPerUnitCents);

  return {
    requiredServiceFeeGrossCents,
    requiredServiceFeeGrossAmount: money(requiredServiceFeeGrossCents),
    maxAcceptableUpstreamPrice: money(maxUpstreamCents),
    achievedNetIncome: profitAtRequired.netIncome,
    intermediaryCostsAmount: profitAtRequired.intermediaryCostsAmount
  };
}
