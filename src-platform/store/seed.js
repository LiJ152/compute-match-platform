import { calculateProfit, calculateQuoteGross, calculateQuoteNetAndTax } from "../calculations.js";

const clone = (value) => JSON.parse(JSON.stringify(value));

export function createBuiltinDemoState({
  emptyState,
  dateToday,
  dateOffset,
  now,
  stockStatus,
  stockConfirmationStatus,
  quoteStatus,
  resourceVerifyStatus
}) {
  const result = emptyState();
  const todayStr = dateToday();
  const createdAt = now();

  const resXj = {
    id: "res_demo_xj",
    supplierName: "克拉玛依智算运营中心",
    sourceTier: "一手直签",
    intermediaryId: "",
    ownership: "园区运营",
    serviceType: "服务器租赁",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Hopper",
    model: "H200 SXM 141G",
    customModel: "",
    machineBrand: "技嘉",
    machineBrandCustom: "",
    modelText: "H200 8卡整机",
    vram: "141G",
    cardsPerMachine: 8,
    rentableMachines: 4,
    rentableCards: 32,
    minRentalUnit: "1 台",
    rentTerm: "6 个月起",
    availableFrom: todayStr,
    region: { province: "新疆维吾尔自治区", city: "克拉玛依市", customTag: "云计算产业园" },
    listingStatus: "上架",
    contacts: [{ name: "陈工", title: "资源总监", phone: "13909901001", wechat: "klmy_chen", preferredChannel: "微信" }],
    contractEntity: "克拉玛依智算科技有限公司",
    invoiceType: "专票",
    taxRate: 13,
    trialSupported: true,
    siteVisitAllowed: true,
    paymentMethod: "押一付三",
    deliveryMode: "现货即时开机",
    clusterNetwork: "IB 组网（多机互联）",
    feeInclusions: { electricityIncluded: true, bandwidthIncluded: true, idleNoCharge: false, note: "含基础 100M 共享公网带宽，独立存储另计" },
    machineSpec: { cpu: "双路 Intel 8468", memory: "2TB DDR5", storage: "30.72TB NVMe", interconnect: "NVLink", bandwidth: "8×400G IB" },
    stockConfirmMethod: "书面材料",
    stock: { qty: 4, confirmedAt: todayStr, validUntil: dateOffset(30), sourceType: "书面证明", note: "园区书面排期确认", status: "" },
    quotes: [{
      id: "quote_demo_res_xj",
      amount: 138000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(20),
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resXj.stock.status = stockStatus(resXj.stock);
  resXj.stockStatus = resXj.stock.status;
  resXj.stockConfirmationStatus = stockConfirmationStatus(resXj.stock);
  resXj.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resXj.quoteStatus = resXj.quotes[0].status;
  resXj.verifiedStatus = resourceVerifyStatus(resXj);

  const resSz = {
    id: "res_demo_sz",
    supplierName: "苏州东吴算力科技",
    ownership: "自营",
    serviceType: "裸金属整机",
    category: "NPU",
    brand: "华为昇腾",
    productLine: "Atlas A2（910B）",
    model: "Atlas 800T A2 训练服务器",
    customModel: "",
    machineBrand: "华为",
    machineBrandCustom: "",
    modelText: "Atlas 800T A2 910B 64G 八卡",
    vram: "64G",
    cardsPerMachine: 8,
    rentableMachines: 2,
    rentableCards: 16,
    minRentalUnit: "1 台",
    rentTerm: "3 个月起",
    availableFrom: todayStr,
    region: { province: "江苏省", city: "苏州市", customTag: "" },
    listingStatus: "上架",
    contacts: [{ name: "孙经理", title: "渠道经理", phone: "13812602002", wechat: "sz_sun", preferredChannel: "电话" }],
    contractEntity: "苏州东吴算力科技有限公司",
    invoiceType: "专票",
    taxRate: 13,
    trialSupported: true,
    siteVisitAllowed: true,
    machineSpec: { cpu: "鲲鹏 920", memory: "1.5TB", storage: "15.36TB NVMe", interconnect: "HCCS", bandwidth: "4×200G RoCE" },
    stockConfirmMethod: "口头确认",
    stock: { qty: 2, confirmedAt: todayStr, validUntil: dateOffset(14), sourceType: "人工确认", note: "电话口头确认下周腾空", status: "" },
    quotes: [{
      id: "quote_demo_res_sz",
      amount: 92000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(5),
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resSz.stock.status = stockStatus(resSz.stock);
  resSz.stockStatus = resSz.stock.status;
  resSz.stockConfirmationStatus = stockConfirmationStatus(resSz.stock);
  resSz.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resSz.quoteStatus = resSz.quotes[0].status;
  resSz.verifiedStatus = resourceVerifyStatus(resSz);

  const resNm = {
    id: "res_demo_nm",
    supplierName: "乌兰察布云谷算力",
    ownership: "代理",
    serviceType: "卡时服务",
    category: "GPU",
    brand: "NVIDIA",
    productLine: "Ada",
    model: "RTX 4090 24G",
    customModel: "",
    machineBrand: "浪潮",
    machineBrandCustom: "",
    modelText: "4090 24G 八卡卡时池",
    vram: "24G",
    cardsPerMachine: 8,
    rentableMachines: 8,
    rentableCards: 64,
    minRentalUnit: "8 卡",
    rentTerm: "1 个月起",
    availableFrom: todayStr,
    region: { province: "内蒙古自治区", city: "乌兰察布市", customTag: "察哈尔园区" },
    listingStatus: "上架",
    contacts: [{ name: "马工", title: "商务", phone: "13704743003", wechat: "wlcb_ma", preferredChannel: "微信" }],
    contractEntity: "乌兰察布云谷科技有限公司",
    invoiceType: "普票",
    taxRate: 6,
    trialSupported: false,
    siteVisitAllowed: false,
    machineSpec: {},
    stockConfirmMethod: "待确认",
    sourceTier: "同行转介",
    intermediaryId: "int_demo_person",
    stock: { qty: 64, confirmedAt: "", validUntil: "", sourceType: "", note: "群消息报盘，待书面核验", status: "" },
    quotes: [{
      id: "quote_demo_res_nm",
      amount: 2.2,
      unit: "元 / 卡 / 小时",
      priceMode: "含税",
      taxRate: 6,
      invoiceType: "普票",
      sourceType: "人工确认",
      validUntil: "",
      version: 1,
      createdAt
    }],
    evidenceIds: [],
    changeLog: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  resNm.stock.status = stockStatus(resNm.stock);
  resNm.stockStatus = resNm.stock.status;
  resNm.stockConfirmationStatus = stockConfirmationStatus(resNm.stock);
  resNm.quotes.forEach((q) => { q.status = quoteStatus(q); });
  resNm.quoteStatus = resNm.quotes[0].status;
  resNm.verifiedStatus = resourceVerifyStatus(resNm);

  result.resources.push(resXj, resSz, resNm);

  result.intermediaries.push(
    {
      id: "int_demo_co",
      name: "云桥算力渠道有限公司",
      type: "公司",
      channelRole: "下游带客同行",
      specialtyTags: "华南大模型客户, H200/H100 整机需求",
      reliability: "核心铁杆",
      contact: "周经理 13800138111",
      invoiceCapability: "专票",
      defaultTaxRate: result.taxConfig.defaults.companyIntermediary,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      settlementAccount: "对公账户已核备",
      notes: "华南政企及大模型客户渠道合作",
      missingFields: [],
      fieldChanges: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "int_demo_person",
      name: "赵工（独立居间人）",
      type: "个人",
      channelRole: "上游找货同行",
      specialtyTags: "内蒙古 4090 现货, 华东昇腾 910B",
      reliability: "合作良好",
      contact: "13700137222",
      invoiceCapability: "无票",
      defaultTaxRate: null,
      defaultTaxRateRange: {
        min: result.taxConfig.defaults.individualWithInvoiceMin,
        max: result.taxConfig.defaults.individualWithInvoiceMax,
        confirmationStatus: result.taxConfig.confirmationStatus
      },
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      settlementAccount: "待补个人收款资料",
      notes: "介绍算力中心资源与项目线索",
      missingFields: ["结算资料"],
      fieldChanges: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  result.demands.push(
    {
      id: "dem_demo_sz",
      customerName: "深圳智语大模型科技",
      region: { province: "广东省", city: "深圳市", customTag: "" },
      source: "转介绍",
      intermediaryId: "int_demo_co",
      owner: "王磊",
      contacts: [{ name: "刘总", title: "技术VP", phone: "13600136001", wechat: "sz_liuvp", preferredChannel: "微信" }],
      serviceType: "服务器租赁",
      purpose: "多模态预训练",
      networkNeed: "需多机高速互联（IB / RoCE）",
      paymentPreference: "接受预付 / 押金",
      category: "GPU",
      brand: "NVIDIA",
      productLine: "Hopper",
      model: "H200 SXM 141G",
      customerBrand: "NVIDIA",
      customerBrandCustom: "",
      modelText: "H200 8卡整机",
      modelSubstitutable: [],
      totalCards: 16,
      machineCount: 2,
      cardsPerMachine: 8,
      rentMonths: 12,
      startDate: dateOffset(7),
      budget: 290000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: dateOffset(5),
      invoiceRequirement: "专票",
      regionAcceptance: {
        mode: "rules",
        rules: [{ region: "新疆维吾尔自治区", attitude: "有条件", reason: "需先远程试机确认训练吞吐" }]
      },
      checklist: { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true },
      intentEvents: [
        { id: "intent_dem_1", type: "要报价", status: "已完成", proposedAt: dateOffset(-3), note: "客户确认需含税专票报价", by: "演示种子", origin: "手动" }
      ],
      status: "已转撮合单",
      invalidReason: "",
      logs: [{ id: "log_dem_1", at: createdAt, by: "王磊", origin: "手动", content: "客户已确认 2 台 H200 12个月租赁需求", isDemo: true }],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "dem_demo_hz",
      customerName: "杭州轻绘视觉工作室",
      region: { province: "浙江省", city: "杭州市", customTag: "" },
      source: "聊天文本",
      intermediaryId: "",
      owner: "王磊",
      contacts: [{ name: "林总监", title: "制作总监", phone: "13500135002", wechat: "hz_lin", preferredChannel: "微信" }],
      serviceType: "卡时服务",
      purpose: "AIGC 推理渲染",
      category: "GPU",
      brand: "NVIDIA",
      productLine: "Ada",
      model: "RTX 4090 24G",
      customerBrand: "NVIDIA",
      customerBrandCustom: "",
      modelText: "RTX 4090 八卡",
      modelSubstitutable: [],
      totalCards: 8,
      machineCount: 1,
      cardsPerMachine: 8,
      rentMonths: 2,
      startDate: "",
      budget: 45000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: "",
      invoiceRequirement: "普票",
      regionAcceptance: { mode: "接受全国", rules: [] },
      checklist: { 0: true, 1: true },
      intentEvents: [],
      status: "需求确认中",
      invalidReason: "",
      logs: [],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "dem_demo_bj",
      customerName: "北京政企智算实验室",
      region: { province: "北京市", city: "北京市", customTag: "" },
      source: "公开采购",
      intermediaryId: "",
      owner: "王磊",
      contacts: [{ name: "张老师", title: "采购负责人", phone: "13900139003", wechat: "", preferredChannel: "电话" }],
      serviceType: "裸金属整机",
      purpose: "国产化模型微调",
      category: "NPU",
      brand: "华为昇腾",
      productLine: "Atlas A2（910B）",
      model: "Atlas 800T A2 训练服务器",
      customerBrand: "华为昇腾",
      customerBrandCustom: "",
      modelText: "Atlas 800T A2 910B 八卡",
      modelSubstitutable: [],
      totalCards: 16,
      machineCount: 2,
      cardsPerMachine: 8,
      rentMonths: 6,
      startDate: "",
      budget: 200000,
      budgetPeriod: "月",
      budgetTaxIncluded: true,
      bidDeadline: dateOffset(-1),
      invoiceRequirement: "专票",
      regionAcceptance: {
        mode: "rules",
        rules: [{ region: "内蒙古自治区", attitude: "拒绝", reason: "要求华东或本地机房便于驻场验收" }]
      },
      checklist: { 0: true, 1: true },
      intentEvents: [],
      status: "待核验",
      invalidReason: "",
      logs: [],
      fieldChanges: [],
      missingFields: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  const dealQuotes = [
    {
      id: "quote_demo_up_1",
      side: "upstream",
      amount: 138000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      taxRateSnapshot: 13,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(20),
      version: 1,
      changeReason: "克拉玛依园区书面报价单",
      createdAt,
      isDemo: true
    },
    {
      id: "quote_demo_cu_1",
      side: "customer",
      amount: 145000,
      unit: "元 / 台 / 月",
      priceMode: "含税",
      taxRate: 13,
      taxRateSnapshot: 13,
      taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
      invoiceType: "专票",
      sourceType: "书面证明",
      validUntil: dateOffset(15),
      version: 1,
      changeReason: "含远程试机支持对客报价",
      createdAt,
      isDemo: true
    }
  ];
  dealQuotes.forEach((q) => {
    q.grossAmountCents = calculateQuoteGross(q);
    q.tax = calculateQuoteNetAndTax(q);
    q.status = quoteStatus(q);
  });

  const fee = {
    id: "fee_demo_1",
    amount: 10600,
    unit: "元 / 单",
    payer: "上游",
    priceMode: "含税",
    taxRate: 6,
    taxRateSnapshot: 6,
    taxConfirmationSnapshot: result.taxConfig.confirmationStatus,
    invoiceType: "专票",
    status: "已约定·待结算",
    protectionDays: 90,
    trigger: "供需双方主合同签约且首付款到账后 5 个工作日",
    nodes: [
      { id: "node_demo_1", name: "首期居间服务费", plannedAt: dateOffset(-2), amount: 5300, status: "已收付", invoiceStatus: "已开" },
      { id: "node_demo_2", name: "验收尾款服务费", plannedAt: dateOffset(14), amount: 5300, status: "未到期", invoiceStatus: "未开" }
    ]
  };
  const intermediaryFees = [
    {
      id: "intfee_demo_1",
      intermediaryId: "int_demo_co",
      role: "渠道",
      payer: "平台",
      reportAt: dateOffset(-5),
      protectionDays: 90,
      status: "已约定·待支付",
      fee: { amount: 3180, method: "固定", priceMode: "含税", taxRate: 6, taxRateSnapshot: 6, invoiceType: "专票", taxBearer: "中介", pointRate: 0, unit: "元 / 单" },
      nodes: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "intfee_demo_2",
      intermediaryId: "int_demo_person",
      role: "介绍",
      payer: "平台",
      reportAt: dateOffset(-4),
      protectionDays: 60,
      status: "已约定·待支付",
      fee: { amount: 1000, method: "固定", priceMode: "含税", taxRate: 0, taxRateSnapshot: 0, invoiceType: "无票", taxBearer: "平台", pointRate: 3, unit: "元 / 单" },
      nodes: [],
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  ];

  const deal = {
    id: "deal_demo_1",
    title: "深圳智语大模型科技 · H200 8卡整机",
    demandId: "dem_demo_sz",
    candidateResourceIds: ["res_demo_xj"],
    primaryResourceId: "res_demo_xj",
    owner: "王磊",
    stage: 4,
    nextStep: "跟进远程试机验收报告并确认居间协议盖章",
    nextStepDue: dateOffset(2),
    nextFollowUpAt: dateOffset(2),
    closedReason: "",
    closedAt: "",
    quotes: dealQuotes,
    intentEvents: [
      { id: "intent_demo_1", type: "要报价", status: "已完成", proposedAt: dateOffset(-3), scheduledAt: "", note: "客户确认 14.5 万/台/月含税预算内", by: "王磊", origin: "手动" },
      { id: "intent_demo_2", type: "试机", status: "预约", proposedAt: dateOffset(-1), scheduledAt: dateOffset(1), note: "开通 2 小时 SSH 压测窗口", by: "王磊", origin: "手动" }
    ],
    contract: { customerEntity: "深圳智语大模型科技有限公司", supplierEntity: "克拉玛依智算科技有限公司", unitPrice: 145000, quantity: 2, rentMonths: 12 },
    delivery: { status: "待交付", note: "等待试机验收结论" },
    poc: { status: "试机中", startAt: todayStr, endAt: dateOffset(1), opsContact: "陈工（克拉玛依运维）", accountNote: "2小时 SSH 压测窗口", resultNote: "等待 NCCL 带宽回传" },
    fee,
    intermediaryFees,
    taxConfigSnapshot: clone(result.taxConfig),
    profit: calculateProfit({ serviceFee: fee, fee, intermediaries: intermediaryFees, intermediaryFees, taxConfig: result.taxConfig }),
    logs: [{ id: "log_deal_1", at: createdAt, by: "王磊", origin: "手动", content: "已约好克拉玛依 H200 远程试机窗口", isDemo: true }],
    fieldChanges: [],
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  };
  result.deals.push(deal);

  result.quoteDispatchLogs.push({
    id: "qlog_demo_1",
    customerName: "深圳智语大模型科技",
    resourceName: "克拉玛依智算运营中心",
    spec: "H200 8卡整机",
    price: 145000,
    unit: "元 / 台 / 月",
    priceMode: "含税",
    invoiceType: "专票",
    channel: "微信报价图",
    sentAt: dateOffset(-2) + "T10:30:00.000Z",
    isDemo: true
  });

  result.contacts.push({
    id: "contact_demo_ops",
    name: "周敏（财务专票）",
    company: "克拉玛依智算科技有限公司",
    channelType: "财务开票",
    roleTitle: "高级财务经理",
    wechat: "klmy_finance",
    qq: "",
    phone: "13909908899",
    tags: "专票对账, 居间结算",
    notes: "负责克拉玛依智算开具 6% 居间专票与对公打款",
    isDemo: true,
    createdAt,
    updatedAt: createdAt
  });

  result.fishpondPosts.push(
    {
      id: "fpost_demo_xhs_h200",
      title: "大模型微调租 H200 / H100 避坑实录（评论区持续有人问价）",
      platform: "小红书",
      url: "https://www.xiaohongshu.com/explore",
      model: "H200 8卡整机",
      note: "常青热帖，每周二五巡塘一次，帖主基本不回评论",
      lastCheckedAt: dateOffset(-1),
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "fpost_demo_edu_npu",
      title: "高校智算实验室 GPU / 昇腾算力租赁询价公示专栏",
      platform: "招采公示",
      url: "https://www.ccgp.gov.cn",
      model: "Atlas 800T A2 910B 八卡",
      note: "重点盯高校实验室半年期专票租赁询价",
      lastCheckedAt: todayStr,
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  result.fishpondLeads.push(
    {
      id: "flead_demo_1",
      sourceKind: "comment",
      postId: "fpost_demo_xhs_h200",
      postTitle: "大模型微调租 H200 / H100 避坑实录（评论区持续有人问价）",
      platform: "小红书",
      nickname: "深圳算法阿凯",
      contactName: "深圳算法阿凯",
      phone: "",
      wechat: "",
      email: "",
      modelText: "H200 8卡整机",
      inheritedFromPost: true,
      machineCount: 2,
      totalCards: 16,
      rentMonths: 6,
      budget: null,
      deadline: "",
      daysLeft: null,
      isExpired: false,
      hostReplied: false,
      daysAgo: 0,
      metaTime: "3小时前 广东",
      needLevel: "high",
      status: "fresh",
      rawText: "请问现在两台八卡整机包电含税大概什么价位？我们团队下月要跑多模态微调，至少租半年，最好支持先远程测一下 IB 带宽。",
      summary: "两台八卡整机包电含税问价，下月跑多模态微调租半年，希望先远程测 IB 带宽",
      sourceGroup: "",
      convertedDemandId: "",
      capturedDate: todayStr,
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "flead_demo_2",
      sourceKind: "tender",
      postId: "fpost_demo_edu_npu",
      postTitle: "高校智算实验室 GPU / 昇腾算力租赁询价公示专栏",
      platform: "招采公示",
      nickname: "华东某理工大学人工智能学院",
      contactName: "陈老师",
      phone: "021-65880123",
      email: "ai-lab@demo-edu.cn",
      modelText: "Atlas 800T A2 910B 八卡",
      inheritedFromPost: false,
      machineCount: 2,
      totalCards: 16,
      rentMonths: 6,
      budget: 185000,
      deadline: dateOffset(6),
      daysLeft: 6,
      isExpired: false,
      hostReplied: false,
      daysAgo: 1,
      metaTime: "昨天",
      needLevel: "high",
      status: "fresh",
      rawText: "采购需求：昇腾 910B 八卡训练服务器 2 台，租期 6 个月，要求开具 13% 增值税专用发票并支持远程验收，单月预算 18.5 万元以内。",
      summary: "华东某理工大学人工智能学院 · Atlas 800T A2 910B 八卡 · 2台 · 6个月 · 预算 ¥185,000",
      sourceGroup: "",
      convertedDemandId: "",
      capturedDate: todayStr,
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: "flead_demo_3",
      sourceKind: "comment",
      postId: "fpost_demo_xhs_h200",
      postTitle: "大模型微调租 H200 / H100 避坑实录（评论区持续有人问价）",
      platform: "知乎",
      nickname: "杭州推理架构师Lin",
      contactName: "杭州推理架构师Lin",
      phone: "",
      wechat: "",
      email: "",
      modelText: "RTX 4090 8卡",
      inheritedFromPost: false,
      machineCount: 2,
      totalCards: 16,
      rentMonths: 3,
      budget: 85000,
      deadline: "",
      daysLeft: null,
      isExpired: false,
      hostReplied: true,
      daysAgo: 2,
      metaTime: "2天前 浙江",
      needLevel: "normal",
      status: "contacted",
      contactedAt: dateOffset(-2),
      nextFollowAt: todayStr,
      note: "已在知乎私信发过华东 4090 参考区间，约今天回访确认是否安排远程测机",
      followLogs: [
        {
          id: "flog_demo_1",
          text: "已在知乎私信发过华东 4090 参考区间，约今天回访确认是否安排远程测机",
          date: dateOffset(-2),
          createdAt
        }
      ],
      rawText: "云上按小时跑视频推理太烧钱了，想找 2 台 4090 八卡整机包月 3 个月，华东附近有稳定机房推荐吗？",
      summary: "想找 2 台 4090 八卡整机包月 3 个月，华东附近求稳定机房推荐",
      sourceGroup: "",
      convertedDemandId: "",
      capturedDate: todayStr,
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    }
  );

  return result;
}
