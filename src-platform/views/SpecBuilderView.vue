<template>
  <section class="page spec-builder-page">
    <PageHeader title="算力装机库" subtitle="38 款主流算力标配 · 大模型显存推演与租金测算">
      <template #actions>
        <button class="btn" type="button" @click="$emit('navigate', 'match')">撮合大厅</button>
        <button class="btn" type="button" @click="$emit('navigate', 'resources')">货源全表</button>
      </template>
    </PageHeader>

    <!-- 1. 顶部「谈单场景一键配单」预设条 + 行情更新中心入口 -->
    <div class="preset-strip card">
      <div class="preset-strip-main">
        <div class="preset-strip-label">谈单场景一键配单</div>
        <div class="preset-pills">
          <button
            v-for="preset in RIG_SCENARIO_PRESETS"
            :key="preset.id"
            :class="['qv-pill', { active: activePresetId === preset.id }]"
            type="button"
            :title="preset.description"
            @click="applyPreset(preset)"
          >
            <span>{{ preset.label }}</span>
          </button>
        </div>
      </div>
      <button
        type="button"
        :class="['btn', 'btn-sm', marketCenterOpen ? 'btn-pri' : '']"
        @click="toggleMarketCenter"
      >
        <span>全网行情更新 / 自家货源校准</span>
        <span v-if="marketPending.length" class="tag amber market-badge num">{{ marketPending.length }}</span>
        <span class="market-chevron">{{ marketCenterOpen ? '▲' : '▼' }}</span>
      </button>
    </div>

    <!-- 1.5 折叠式「行情更新中心」面板（默认收起，不占首屏） -->
    <section v-if="marketCenterOpen" class="card market-center-panel">
      <div class="card-h">
        <div class="head-inline">
          <b>行情更新中心</b>
          <div class="pill-row">
            <button
              :class="['qv-pill', { active: marketTab === 'web' }]"
              type="button"
              @click="marketTab = 'web'"
            >
              全网 AI 每日行情
            </button>
            <button
              :class="['qv-pill', { active: marketTab === 'inventory' }]"
              type="button"
              @click="marketTab = 'inventory'"
            >
              自家货源库底价一键校准
              <span v-if="internalBenchmarks.length" class="tag teal num" style="margin-left:4px">{{ internalBenchmarks.length }}</span>
            </button>
          </div>
        </div>
        <button class="link-button" type="button" @click="marketCenterOpen = false">收起 ▲</button>
      </div>

      <!-- 标签一：全网 AI 每日行情 -->
      <div v-if="marketTab === 'web'" class="card-body stack-sm">
        <div class="market-status-bar">
          <div class="market-status-info">
            <span class="small">
              上次同步：<b>{{ marketSyncMeta.lastSyncAt || '暂未同步' }}</b>
              <span v-if="marketSyncMeta.status" class="tag gray" style="margin-left:6px">{{ marketSyncMeta.status }}</span>
            </span>
            <span v-if="marketSyncMeta.message" class="small muted">{{ marketSyncMeta.message }}</span>
          </div>
          <div class="actions">
            <button
              class="btn btn-pri btn-sm"
              type="button"
              :disabled="marketSyncLoading"
              @click="runMarketSync"
            >
              {{ marketSyncLoading ? '联网检索中...' : '立即联网查今日全网行情' }}
            </button>
          </div>
        </div>

        <div class="market-config-grid">
          <div class="field">
            <span>每日自动更新</span>
            <div class="pill-row">
              <label class="checkline">
                <input v-model="marketConfig.autoEnabled" type="checkbox" @change="saveMarketConfig" />
                <span>开启每日定时检索</span>
              </label>
              <select
                v-model="marketConfig.autoTime"
                class="select num"
                style="width:112px"
                @change="saveMarketConfig"
              >
                <option v-for="h in HOUR_OPTIONS" :key="h" :value="h">{{ h }}</option>
              </select>
            </div>
          </div>

          <div class="field">
            <span>高级搜索源</span>
            <div class="pill-row">
              <button
                v-for="src in MARKET_SEARCH_PROVIDERS"
                :key="src.value"
                type="button"
                :class="['qv-pill', { active: marketConfig.provider === src.value }]"
                @click="selectMarketProvider(src.value)"
              >
                {{ src.label }}
              </button>
            </div>
          </div>

          <div v-if="marketConfig.provider !== 'builtin'" class="field">
            <span>
              {{ marketConfig.provider === 'tavily' ? 'Tavily API Key（可选）' : '博查 Bocha API Key（可选）' }}
              <small v-if="marketSearchConfigured" class="text-teal" style="margin-left:6px">已保存：{{ marketMaskedKey }}</small>
            </span>
            <div class="market-key-row">
              <input
                v-model="marketConfig.apiKey"
                class="input"
                type="password"
                autocomplete="off"
                :placeholder="marketSearchConfigured ? '留空保持已保存 Key，填新值可覆盖' : '填入对应服务商 Key，留空则回退内置检索'"
              />
              <button class="btn btn-sm" type="button" :disabled="marketConfigSaving" @click="saveMarketKey">
                {{ marketConfigSaving ? '保存中…' : '保存 Key' }}
              </button>
              <button v-if="marketSearchConfigured" class="btn btn-sm" type="button" :disabled="marketConfigSaving" @click="clearMarketKey">
                清除
              </button>
            </div>
          </div>
        </div>

        <div v-if="marketPending.length" class="stack-sm">
          <div class="market-pending-head">
            <span class="small"><b>待审核行情建议（{{ marketPending.length }} 条）</b> · 采纳后将实时更新装机库基准价</span>
            <div class="actions">
              <button class="btn btn-sm" type="button" @click="clearMarketSuggestions">清空待审核</button>
              <button class="btn btn-pri btn-sm" type="button" @click="adoptAllMarketSuggestions">一键采纳全部</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="table market-table">
              <thead>
                <tr>
                  <th>机型</th>
                  <th>当前基准</th>
                  <th>全网今日建议</th>
                  <th>涨跌</th>
                  <th>来源依据</th>
                  <th style="width:92px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in marketPending" :key="item.modelKey">
                  <td><strong>{{ item.model }}</strong></td>
                  <td class="num">{{ money(item.currentPrice) }}</td>
                  <td class="num"><b>{{ money(item.suggestedPrice) }}</b></td>
                  <td class="num">
                    <span :class="['tag', item.delta > 0 ? 'amber' : item.delta < 0 ? 'teal' : 'gray']">
                      {{ item.delta > 0 ? '+' : '' }}{{ money(item.delta) }}
                      <template v-if="item.deltaPct !== null">（{{ item.delta > 0 ? '+' : '' }}{{ item.deltaPct }}%）</template>
                    </span>
                  </td>
                  <td class="small">{{ item.source }}</td>
                  <td>
                    <button class="btn btn-sm btn-pri" type="button" @click="adoptMarketSuggestion(item)">采纳</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div v-else class="small muted">
          当前暂无待审核的全网行情建议，点击右上角「立即联网查今日全网行情」即可获取最新市场参考报价。
        </div>
      </div>

      <!-- 标签二：自家货源库底价一键校准 -->
      <div v-else class="card-body stack-sm">
        <div class="small muted">
          自动汇总当前货源库内有效上架机房报价，按真实底价或均价一键校准装机库参考基准（演示数据受全局隐藏开关控制）。
        </div>
        <div v-if="internalBenchmarks.length" class="table-wrap">
          <table class="table market-table">
            <thead>
              <tr>
                <th>机型</th>
                <th>有效报价批数</th>
                <th>库内最低价</th>
                <th>库内均价</th>
                <th>当前装机基准</th>
                <th style="width:160px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in internalBenchmarks" :key="row.modelKey">
                <td><strong>{{ row.model }}</strong></td>
                <td class="num">{{ row.sampleCount }} 批</td>
                <td class="num text-teal"><b>{{ money(row.minPrice) }}</b></td>
                <td class="num">{{ money(row.avgPrice) }}</td>
                <td class="num">{{ money(row.currentBasePrice) }}</td>
                <td>
                  <button
                    class="btn btn-sm btn-pri"
                    type="button"
                    @click="syncInventoryBenchmark(row)"
                  >
                    同步为装机库基准
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="small muted">
          货源库暂无可匹配装机库机型的有效机房月租报价，录入带报价的整机货源后即可在此一键校准。
        </div>
      </div>
    </section>

    <!-- 主体双栏：左选配台 + 右粘性结算卡 -->
    <div class="builder-grid">
      <!-- ==================== 左栏：自助选配台 ==================== -->
      <div class="builder-left stack">
        <!-- 卡片一：算力卡型选择 -->
        <section class="card">
          <div class="card-h card-h-wrap">
            <div class="head-inline">
              <b>1. 选择主卡型号</b>
              <span class="muted">共 {{ filteredModels.length }} 款标准基准机型</span>
            </div>
            <div class="model-search-wrap">
              <input
                v-model.trim="modelSearchQuery"
                class="input model-search-input"
                type="search"
                placeholder="搜型号 / 整机 / 场景（如 H200、910B）"
              />
              <button
                v-if="modelSearchQuery"
                class="btn btn-sm"
                type="button"
                @click="modelSearchQuery = ''"
              >
                清空
              </button>
            </div>
          </div>
          <div class="card-body stack-sm">
            <div class="brand-filter-tabs" role="tablist" aria-label="芯片品牌筛选">
              <button
                v-for="brandTab in BRAND_FILTER_TABS"
                :key="brandTab"
                :class="['qv-pill', { active: brandFilter === brandTab }]"
                type="button"
                @click="brandFilter = brandTab"
              >
                {{ brandTab }}
              </button>
            </div>

            <div v-if="filteredModels.length" class="model-grid">
              <button
                v-for="m in filteredModels"
                :key="m.key"
                type="button"
                :class="['model-card', { active: form.modelKey === m.key }]"
                @click="selectModel(m.key)"
              >
                <div class="model-card-top">
                  <strong class="model-name">{{ m.brand || m.category || 'GPU' }} · {{ m.model }}</strong>
                  <div class="model-card-badges">
                    <span v-if="m.isCustomBenchmark" class="tag amber custom-badge">自定义行情</span>
                    <span
                      v-if="m.coolingType"
                      :class="['tag', String(m.coolingType).includes('液') ? 'blue' : 'gray', 'custom-badge']"
                    >
                      {{ m.coolingType }}
                    </span>
                    <span v-else-if="!m.isCustomBenchmark" class="tag gray custom-badge">{{ m.category || 'GPU' }}</span>
                  </div>
                </div>
                <div class="model-specs num">
                  <span>{{ m.vramGb }}GB {{ m.vramType || '显存' }}/卡</span>
                  <span class="muted">·</span>
                  <span>{{ m.interconnect || 'PCIe' }}</span>
                </div>
                <div v-if="formatOemModels(m.oemModels)" class="model-oem">
                  常见整机：{{ formatOemModels(m.oemModels) }}
                </div>
                <div class="model-scene">{{ m.sceneHint || '通用 AI 训练与推理' }}</div>
              </button>
            </div>
            <div v-else class="banner">
              <span>未找到匹配的基准机型，请切换芯片品牌或清空搜索关键词。</span>
            </div>
          </div>
        </section>

        <!-- 卡片二：整机规格与规模 -->
        <section class="card">
          <div class="card-h">
            <b>2. 整机规格、规模与扩展</b>
            <span v-if="selectedBenchmark" class="muted">{{ selectedBenchmark.model }}</span>
          </div>
          <div class="card-body stack-sm">
            <div class="form-grid">
              <label class="field">
                <span>整机品牌</span>
                <select v-model="form.serverBrand" class="select">
                  <option value="NVIDIA 原厂 (DGX / HGX)">NVIDIA 原厂 (DGX / HGX)</option>
                  <option value="">不限 / 主流一线整机</option>
                  <option v-for="b in serverBrandOptions" :key="b" :value="b">{{ b }}</option>
                </select>
              </label>

              <label class="field">
                <span>采购台数（整机）</span>
                <div class="stepper">
                  <button class="btn btn-sm" type="button" :disabled="form.machineCount <= 1" @click="form.machineCount = Math.max(1, form.machineCount - 1)">-</button>
                  <input v-model.number="form.machineCount" class="input num stepper-input" type="number" min="1" max="500" @change="clampMachineCount" />
                  <button class="btn btn-sm" type="button" @click="form.machineCount = Math.min(500, (Number(form.machineCount) || 1) + 1)">+</button>
                </div>
              </label>
            </div>

            <div class="field">
              <span>单台卡数</span>
              <div class="pill-row">
                <button
                  v-for="cnt in cardCountOptions"
                  :key="cnt"
                  type="button"
                  :class="['qv-pill', { active: form.cardsPerMachine === cnt }]"
                  @click="form.cardsPerMachine = cnt"
                >
                  {{ cnt }} 卡
                </button>
                <label class="checkline" style="margin-left:8px">
                  <input v-model="form.allowSliceMode" type="checkbox" />
                  <span>允许切卡月 / 卡时模式</span>
                </label>
              </div>
              <div v-if="selectedBenchmark?.strictEightCard && form.cardsPerMachine < 8 && !form.allowSliceMode" class="banner" style="margin-top:6px">
                <span>提示：{{ selectedBenchmark.model }} 为 {{ selectedBenchmark.interconnect }} 整机架构，默认按 8 卡整机起租；如需 1/2/4 卡交付，请勾选「允许切卡月 / 卡时模式」。</span>
              </div>
            </div>

            <div class="field">
              <span>组网方式</span>
              <div class="pill-row">
                <button
                  v-for="net in NETWORK_OPTIONS"
                  :key="net.value"
                  type="button"
                  :class="['qv-pill', { active: form.networkMode === net.value }]"
                  @click="form.networkMode = net.value"
                >
                  {{ net.label }}
                </button>
              </div>
              <div v-if="form.machineCount === 1 && form.networkMode !== 'eth'" class="banner blue" style="margin-top:6px">
                <span>单台采购建议：1 台整机内部已含卡间高速互联，通常仅需普通以太网接入业务；仅在后续预留多机扩展时才需选配 IB / RoCE 组网。</span>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <span>内存升级</span>
                <div class="pill-row">
                  <button
                    v-for="mem in MEMORY_TIERS"
                    :key="mem.value"
                    type="button"
                    :class="['qv-pill', { active: form.ramDeltaGb === mem.value }]"
                    @click="form.ramDeltaGb = mem.value"
                  >
                    {{ mem.label }}
                  </button>
                </div>
              </div>

              <div class="field">
                <span>额外 NVMe 扩容</span>
                <div class="pill-row">
                  <button
                    v-for="nvme in NVME_TIERS"
                    :key="nvme.value"
                    type="button"
                    :class="['qv-pill', { active: form.extraNvmeTb === nvme.value }]"
                    @click="form.extraNvmeTb = nvme.value"
                  >
                    {{ nvme.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 卡片三：租期、托管模式与税票口径 -->
        <section class="card">
          <div class="card-h">
            <b>3. 签约租期、托管与税票口径</b>
          </div>
          <div class="card-body stack-sm">
            <div class="field">
              <span>签约租期（月）</span>
              <div class="pill-row">
                <button
                  v-for="m in [1, 3, 6, 12]"
                  :key="m"
                  type="button"
                  :class="['qv-pill', { active: form.rentMonths === m }]"
                  @click="form.rentMonths = m"
                >
                  {{ m }} 个月
                </button>
                <input v-model.number="form.rentMonths" class="input num mini-months" type="number" min="1" max="36" @change="clampMonths" />
                <label class="checkline" style="margin-left:6px">
                  <input v-model="form.enableTermDiscount" type="checkbox" />
                  <span>启用长租阶梯折扣</span>
                </label>
              </div>
            </div>

            <div class="form-grid">
              <div class="field">
                <span>托管与供电方式</span>
                <div class="pill-row">
                  <button
                    v-for="h in HOSTING_OPTIONS"
                    :key="h.value"
                    type="button"
                    :class="['qv-pill', { active: form.hostingMode === h.value }]"
                    @click="form.hostingMode = h.value"
                  >
                    {{ h.label }}
                  </button>
                </div>
              </div>

              <div v-if="form.hostingMode === 'bare_metal'" class="field">
                <span>机房电价区域口径</span>
                <div class="pill-row">
                  <button type="button" :class="['qv-pill', { active: form.powerRegion === 'west' }]" @click="form.powerRegion = 'west'">西部 ¥0.38/度</button>
                  <button type="button" :class="['qv-pill', { active: form.powerRegion === 'east' }]" @click="form.powerRegion = 'east'">东部 ¥0.78/度</button>
                </div>
              </div>
            </div>

            <div class="field">
              <span>税票口径</span>
              <div class="pill-row">
                <button
                  v-for="t in TAX_OPTIONS"
                  :key="t.value"
                  type="button"
                  :class="['qv-pill', { active: form.taxMode === t.value }]"
                  @click="form.taxMode = t.value"
                >
                  {{ t.label }}
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- 老板在线维护行情面板（仅 boss 可见） -->
        <section v-if="state.role === 'boss'" class="card boss-panel">
          <div class="card-h boss-panel-head" @click="bossOpen = !bossOpen">
            <div class="head-inline">
              <span class="tag amber">老板专属</span>
              <b>在线维护机型行情基准与标配</b>
            </div>
            <button class="link-button" type="button">{{ bossOpen ? '收起面板 ▲' : '展开维护 ▼' }}</button>
          </div>

          <div v-if="bossOpen" class="card-body stack-sm">
            <div class="pill-row">
              <button :class="['qv-pill', { active: bossTab === 'edit' }]" type="button" @click="bossTab = 'edit'">
                修改当前机型（{{ selectedBenchmark?.model || form.modelKey }}）
              </button>
              <button :class="['qv-pill', { active: bossTab === 'add' }]" type="button" @click="bossTab = 'add'">
                + 新增自定义机型基准
              </button>
            </div>

            <!-- 修改当前机型 -->
            <div v-if="bossTab === 'edit'" class="stack-sm">
              <div class="form-grid cols-3">
                <label class="field">
                  <span>8 卡整机月租基准（元）</span>
                  <input v-model.number="bossEdit.baseMonthly8Card" class="input num" type="number" min="0" step="100" />
                </label>
                <label class="field">
                  <span>整机满载功耗（kW）</span>
                  <input v-model.number="bossEdit.powerKw" class="input num" type="number" min="0.5" step="0.5" />
                </label>
                <label class="field">
                  <span>标配内存（GB）</span>
                  <input v-model.number="bossEdit.ramGb" class="input num" type="number" min="64" step="64" />
                </label>
                <label class="field">
                  <span>标配数据盘（TB）</span>
                  <input v-model.number="bossEdit.dataNvmeTb" class="input num" type="number" min="1" step="0.5" />
                </label>
                <label class="field span-2">
                  <span>标配 CPU</span>
                  <input v-model="bossEdit.cpuSpec" class="input" placeholder="如：双路 Intel Xeon 8468 (96核192线程)" />
                </label>
              </div>
              <div class="form-actions">
                <button
                  v-if="selectedBenchmark?.isCustomBenchmark"
                  class="btn btn-danger btn-sm"
                  type="button"
                  @click="resetCurrentBenchmark"
                >
                  恢复默认基准
                </button>
                <button class="btn btn-pri btn-sm" type="button" @click="saveCurrentBenchmark">保存当前机型行情</button>
              </div>
            </div>

            <!-- 新增自定义机型 -->
            <div v-else class="stack-sm">
              <div class="form-grid cols-3">
                <label class="field required">
                  <span>机型名称</span>
                  <input v-model="bossNew.model" class="input" placeholder="如：H200 NVL 141G" />
                </label>
                <label class="field">
                  <span>算力类别</span>
                  <select v-model="bossNew.category" class="select">
                    <option value="GPU">GPU</option>
                    <option value="NPU">NPU</option>
                  </select>
                </label>
                <label class="field">
                  <span>单卡显存（GB）</span>
                  <input v-model.number="bossNew.vramGb" class="input num" type="number" min="8" step="1" />
                </label>
                <label class="field">
                  <span>互联规格</span>
                  <input v-model="bossNew.interconnect" class="input" placeholder="如：NVLink / PCIe 5.0" />
                </label>
                <label class="field required">
                  <span>8 卡整机月租基准（元）</span>
                  <input v-model.number="bossNew.baseMonthly8Card" class="input num" type="number" min="1000" step="500" />
                </label>
                <label class="field">
                  <span>整机功耗（kW）</span>
                  <input v-model.number="bossNew.powerKw" class="input num" type="number" min="0.5" step="0.5" />
                </label>
                <label class="field">
                  <span>标配内存（GB）</span>
                  <input v-model.number="bossNew.ramGb" class="input num" type="number" min="64" step="64" />
                </label>
                <label class="field">
                  <span>标配 NVMe（TB）</span>
                  <input v-model.number="bossNew.dataNvmeTb" class="input num" type="number" min="1" step="0.5" />
                </label>
                <label class="field">
                  <span>标配 CPU</span>
                  <input v-model="bossNew.cpuSpec" class="input" placeholder="如：双路 Xeon 8468" />
                </label>
              </div>
              <label class="field">
                <span>一句话适用场景</span>
                <input v-model="bossNew.sceneHint" class="input" placeholder="如：千亿参数大模型微调与高吞吐推理" />
              </label>
              <div class="form-actions">
                <button class="btn btn-pri btn-sm" type="button" @click="addCustomBenchmark">新增并选中该机型</button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- ==================== 右栏：粘性配置单与租金结算卡 ==================== -->
      <aside class="builder-right">
        <section class="card summary-card">
          <div class="card-h">
            <div class="head-inline">
              <b>装机配置单与租金结算</b>
              <span class="tag blue num">{{ form.machineCount }} 台 × {{ result.effectiveCardsPerMachine }} 卡</span>
            </div>
            <span class="tag teal num">总显存 {{ result.totalVramGb.toLocaleString('zh-CN') }} GB</span>
          </div>

          <div class="card-body stack-sm">
            <!-- 大模型能力徽章 -->
            <div v-if="result.llmCapabilities?.length" class="cap-block">
              <div class="sub-label">大模型适配能力</div>
              <div class="pill-row">
                <span v-for="cap in result.llmCapabilities" :key="cap" class="tag teal">
                  {{ cap }}
                </span>
              </div>
            </div>

            <!-- 防呆提示条 -->
            <div v-for="(notice, idx) in result.guardrailNotices" :key="idx" class="banner">
              <span>{{ notice }}</span>
            </div>

            <!-- 暗墨 LCD 核心价格区（一屏直达） -->
            <div class="lcd-screen price-lcd">
              <div class="lcd-top">
                <span class="lcd-caption">市场参考月租（{{ result.taxLabel }} · {{ form.hostingMode === 'bare_metal' ? '裸机托管' : '机房全包' }}）</span>
                <span class="lcd-range num">参考区间 {{ money(result.unitMonthlyRange?.[0]) }} ~ {{ money(result.unitMonthlyRange?.[1]) }}/台</span>
              </div>
              <div class="lcd-main num">
                <strong><RollingNumber :value="result.unitMonthly" format="money0" /></strong>
                <small>/ 台 / 月</small>
              </div>
              <div class="lcd-sub-grid num">
                <div>
                  <span>{{ form.machineCount }} 台月租合计</span>
                  <b><RollingNumber :value="result.totalMonthly" format="money0" />/月</b>
                </div>
                <div>
                  <span>折单卡月租 / 卡时</span>
                  <b>{{ money(result.perCardMonthly) }} · ¥{{ Number(result.perCardHourly || 0).toFixed(2) }}/h</b>
                </div>
                <div>
                  <span>{{ form.rentMonths }} 个月合同预算</span>
                  <b><RollingNumber :value="result.contractTotal" format="money0" /></b>
                </div>
              </div>
            </div>

            <!-- 5 个核心动作按钮（一屏直达） -->
            <div class="action-grid">
              <button class="btn btn-orange" type="button" @click="openQuoteModal">生成高清报价图</button>
              <button class="btn" type="button" @click="copyShareText">复制配置单发微信</button>
              <button class="btn" type="button" @click="addToCompareBasket">加入对比篮 ({{ compareBasket.length }}/3)</button>
              <button class="btn btn-pri" type="button" @click="openDemandModal">一键建客户需求</button>
              <button class="btn" type="button" @click="openResourceModal">一键建机房货源</button>
            </div>

            <!-- 裸机模式下醒目电费块 -->
            <div v-if="form.hostingMode === 'bare_metal'" class="banner blue power-banner">
              <div class="power-banner-body">
                <div class="power-banner-head">
                  <b>预估月电费（另计 · {{ form.powerRegion === 'east' ? '东部' : '西部' }} ¥{{ result.powerRatePerKwh }}/度）</b>
                  <strong class="num">{{ money(result.estimatedPowerCostTotal) }}/月</strong>
                </div>
                <div class="small">{{ result.powerNote }}（单台约 {{ money(result.estimatedPowerCostPerMachine) }}/月）</div>
              </div>
            </div>

            <!-- 可折叠：整机硬件配置清单 -->
            <div class="spec-box">
              <button type="button" class="collapse-head" @click="hwSpecOpen = !hwSpecOpen">
                <span class="sub-label" style="margin:0">整机硬件配置清单</span>
                <span class="collapse-toggle">{{ hwSpecOpen ? '收起 ▲' : '展开 ▼' }}</span>
              </button>
              <div v-if="hwSpecOpen" class="spec-list" style="margin-top:8px">
                <div v-for="(item, idx) in result.specItems" :key="idx" class="spec-row">
                  <span class="spec-k">{{ item.label }}</span>
                  <span class="spec-v">{{ item.value }}</span>
                </div>
              </div>
            </div>

            <!-- 可折叠：行家级硬核参数与同档竞品平替 -->
            <div v-if="expertSpecRows.length || alternativeItems.length" class="expert-spec-box">
              <button type="button" class="collapse-head" @click="expertSpecOpen = !expertSpecOpen">
                <span class="sub-label" style="margin:0">行家硬核参数与同档平替</span>
                <span class="collapse-toggle">{{ expertSpecOpen ? '收起 ▲' : '展开 ▼' }}</span>
              </button>
              <template v-if="expertSpecOpen">
                <div v-if="expertSpecRows.length" class="expert-grid">
                  <div v-for="row in expertSpecRows" :key="row.label" class="expert-cell">
                    <span class="expert-k">{{ row.label }}</span>
                    <strong class="expert-v">{{ row.value }}</strong>
                  </div>
                </div>
                <div v-if="alternativeItems.length" class="alt-block">
                  <span class="expert-k">同档竞品 / 缺货平替</span>
                  <div class="pill-row">
                    <button
                      v-for="alt in alternativeItems"
                      :key="alt.key"
                      type="button"
                      class="qv-pill alt-pill"
                      :title="alt.reason || `点击切换对比 ${alt.label}`"
                      @click="switchToAlternative(alt)"
                    >
                      平替 → {{ alt.label }}
                    </button>
                  </div>
                </div>
              </template>
            </div>

            <!-- 可折叠：透明租金核算明细 -->
            <div v-if="priceBreakdownRows.length" class="breakdown-box">
              <button type="button" class="collapse-head" @click="breakdownOpen = !breakdownOpen">
                <span class="sub-label" style="margin:0">租金核算明细（每一块钱怎么来的）</span>
                <span class="collapse-toggle">{{ breakdownOpen ? '收起 ▲' : '展开 ▼' }}</span>
              </button>
              <div v-if="breakdownOpen" class="breakdown-list">
                <div v-for="(row, idx) in priceBreakdownRows" :key="idx" class="breakdown-row">
                  <div class="breakdown-main">
                    <span class="breakdown-name">{{ row.label }}</span>
                    <span v-if="row.note" class="breakdown-note">{{ row.note }}</span>
                  </div>
                  <strong :class="['breakdown-amt', 'num', row.toneClass]">{{ row.amountText }}</strong>
                </div>
              </div>
            </div>

            <!-- 内部对客报价微调 -->
            <div class="quote-adjust-box">
              <div class="quote-adjust-head">
                <span>内部对客报价微调 <small class="muted">（仅本台测算，对外文本/报价图不露底价）</small></span>
                <span v-if="quoteSpreadPerMachine !== 0" :class="['tag', quoteSpreadPerMachine > 0 ? 'teal' : 'amber', 'num']">
                  每台价差 {{ quoteSpreadPerMachine > 0 ? '+' : '' }}{{ money(quoteSpreadPerMachine) }}
                </span>
              </div>
              <div class="pill-row">
                <button class="qv-pill" type="button" @click="adjustCustomerPrice('percent', 5)">+5%</button>
                <button class="qv-pill" type="button" @click="adjustCustomerPrice('percent', 10)">+10%</button>
                <button class="qv-pill" type="button" @click="adjustCustomerPrice('amount', 2000)">+2000</button>
                <button class="qv-pill" type="button" @click="customerUnitPrice = Math.round(result.unitMonthly)">恢复参考价</button>
              </div>
              <label class="field" style="margin-top:6px">
                <span>对客单台月租（元 / 台 / 月）</span>
                <input v-model.number="customerUnitPrice" class="input num" type="number" min="0" step="100" />
              </label>
            </div>

            <!-- 本库真实现货对照 -->
            <div class="spot-compare-box">
              <div class="spot-compare-head">
                <b>本库真实现货对照</b>
                <div class="actions">
                  <button class="link-button" type="button" @click="$emit('navigate', 'resources')">去货源库</button>
                  <span class="muted">·</span>
                  <button class="link-button" type="button" @click="$emit('navigate', 'match')">去撮合</button>
                </div>
              </div>
              <div v-if="matchingSpotStats.count > 0" class="spot-compare-stack">
                <div class="spot-compare-body">
                  <span>
                    库内同型有效货源 <b class="num">{{ matchingSpotStats.count }}</b> 批（共 <b class="num">{{ matchingSpotStats.totalMachines }}</b> 台）
                  </span>
                  <span class="num">
                    市场参考 <b>{{ money(result.unitMonthly) }}</b> vs 库内最低 <b class="text-teal">{{ matchingSpotStats.minPrice ? money(matchingSpotStats.minPrice) : '待报价' }}</b>
                  </span>
                </div>
                <div v-if="matchingSpotStats.topResources.length" class="spot-mini-list">
                  <button
                    v-for="res in matchingSpotStats.topResources"
                    :key="res.id"
                    type="button"
                    class="spot-mini-item"
                    @click="$emit('navigate', 'match', res.id)"
                  >
                    <span class="spot-mini-name">{{ res.supplierName }}<small v-if="res.regionText" class="muted"> · {{ res.regionText }}</small></span>
                    <span class="spot-mini-meta num">{{ res.price ? money(res.price) + '/台' : '待报价' }} · {{ res.machines || 0 }}台 →</span>
                  </button>
                </div>
                <div v-if="spotPriceDeviation.hasAlert" class="banner amber spot-deviation-alert">
                  <div class="spot-deviation-body">
                    <span>
                      <b>价格偏差提醒</b>：库内现货最低价（<b class="num">{{ money(spotPriceDeviation.minPrice) }}</b>）{{ spotPriceDeviation.direction }}当前测算参考价
                      <b class="num">{{ spotPriceDeviation.diffPct }}%</b>，建议核对或按现货价报价。
                    </span>
                    <button class="btn btn-sm btn-pri" type="button" @click="applySpotMinPrice">
                      一键按自家现货价重算
                    </button>
                  </div>
                </div>
              </div>
              <div v-else class="small muted">
                当前货源库暂无同型号有效上架机房，可直接点击上方「一键建机房货源」录入。
              </div>
            </div>
          </div>
        </section>
      </aside>
    </div>

    <!-- 4. 底部「多方案对比篮（最多 3 套）」：为空时完全隐藏 -->
    <section v-if="compareBasket.length" class="card compare-basket">
      <div class="card-h">
        <div class="head-inline">
          <b>多方案对比篮（{{ compareBasket.length }} / 3）</b>
          <span class="muted">横向对比显存、功耗与月租预算，一键发给客户选型</span>
        </div>
        <div class="actions">
          <button class="btn btn-sm btn-orange" type="button" @click="openRigComparePoster">生成微信对比长图</button>
          <button class="btn btn-sm btn-pri" type="button" @click="copyCompareText">一键复制多方案对比建议</button>
          <button class="btn btn-sm" type="button" @click="compareBasket = []">清空对比篮</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table compare-table">
          <thead>
            <tr>
              <th>方案配置</th>
              <th>总显存</th>
              <th>总功耗</th>
              <th>单台月租</th>
              <th>合计月租</th>
              <th>大模型适配</th>
              <th style="width:72px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in compareBasket" :key="item.id">
              <td>
                <strong class="row-title">{{ item.title }}</strong>
                <span class="row-sub">{{ item.subtitle }}</span>
              </td>
              <td class="num">{{ item.result.totalVramGb.toLocaleString('zh-CN') }} GB</td>
              <td class="num">{{ item.result.totalPowerKw }} kW</td>
              <td class="num"><b>{{ money(item.result.unitMonthly) }}</b></td>
              <td class="num"><b>{{ money(item.result.totalMonthly) }}</b></td>
              <td>{{ item.llmSummary }}</td>
              <td>
                <button class="link-button danger" type="button" @click="removeCompareItem(item.id)">移除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 复用的脱敏对客报价图弹窗 -->
    <CustomerQuoteModal
      v-if="showQuoteModal"
      :resource="assembledResource"
      :demand="assembledDemand"
      :initial-price="effectiveCustomerPrice"
      initial-unit="元 / 台 / 月"
      :initial-invoice="form.taxMode === 'untaxed' ? '待补' : '专票'"
      :initial-price-mode="form.taxMode === 'untaxed' ? '未税' : '含税'"
      @close="showQuoteModal = false"
      @notify="(msg) => $emit('notify', msg)"
    />

    <ComparePosterModal
      :open="showComparePoster"
      :spec="comparePosterSpec"
      filename-prefix="算力装机多方案对比"
      @close="showComparePoster = false"
      @notify="(msg) => $emit('notify', msg)"
    />

    <!-- 轻量弹窗：由当前选配一键建客户需求并直达撮合 -->
    <div v-if="showDemandModal" class="spec-modal-backdrop" @click.self="showDemandModal = false">
      <div class="spec-modal" role="dialog" aria-modal="true" aria-labelledby="spec-demand-title">
        <div class="spec-modal-head">
          <div>
            <h3 id="spec-demand-title">一键建客户需求</h3>
            <span class="small muted">自动带入当前配置与预算，保存后可直接进入撮合大厅配货</span>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="showDemandModal = false">×</button>
        </div>
        <div class="spec-modal-body">
          <div class="spec-summary-strip">
            <b>{{ selectedBenchmark?.model || form.modelKey }}</b>
            <span>{{ form.machineCount }} 台 × {{ result.effectiveCardsPerMachine }} 卡（共 {{ result.totalCards }} 卡） · {{ form.rentMonths }} 个月 · {{ result.taxLabel }}</span>
          </div>
          <div class="form-grid">
            <label class="field">
              <span>客户名称（必填）</span>
              <input v-model="demandDraft.customerName" class="input" placeholder="如：深圳智语大模型科技" />
            </label>
            <label class="field">
              <span>月预算（元 / 月）</span>
              <input v-model.number="demandDraft.budget" class="input num" type="number" min="0" step="1000" />
            </label>
            <label class="field">
              <span>联系人 / 电话或微信（可选）</span>
              <input v-model="demandDraft.contactText" class="input" placeholder="如：刘总 13600136001 / 微信 sz_liuvp" />
            </label>
            <label class="field">
              <span>业务用途 / 备注</span>
              <input v-model="demandDraft.purpose" class="input" placeholder="如：大模型微调与推理" />
            </label>
          </div>
          <div class="field">
            <span>期望地域（可选）</span>
            <RegionPicker v-model="demandDraft.region" />
          </div>
          <label v-if="compareBasket.length" class="checkline">
            <input v-model="demandDraft.includeBasket" type="checkbox" />
            <span>将对比篮里的 {{ compareBasket.length }} 套备选方案一并附在需求说明中</span>
          </label>
        </div>
        <div class="spec-modal-foot">
          <button class="btn" type="button" @click="showDemandModal = false">取消</button>
          <button class="btn" type="button" @click="submitDemandFromSpec(false)">仅保存留在本页</button>
          <button class="btn btn-pri" type="button" @click="submitDemandFromSpec(true)">保存并立即去撮合配货</button>
        </div>
      </div>
    </div>

    <!-- 轻量弹窗：由当前选配一键建机房货源 -->
    <div v-if="showResourceModal" class="spec-modal-backdrop" @click.self="showResourceModal = false">
      <div class="spec-modal" role="dialog" aria-modal="true" aria-labelledby="spec-res-title">
        <div class="spec-modal-head">
          <div>
            <h3 id="spec-res-title">一键建机房货源</h3>
            <span class="small muted">自动带入整机硬件配置与规格，库存默认按「待确认」入库</span>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="showResourceModal = false">×</button>
        </div>
        <div class="spec-modal-body">
          <div class="spec-summary-strip green">
            <b>{{ form.serverBrand || '一线整机' }} · {{ selectedBenchmark?.model || form.modelKey }}</b>
            <span>{{ result.effectiveCardsPerMachine }} 卡/台 · {{ result.taxLabel }} · {{ form.hostingMode === 'bare_metal' ? '裸机托管' : '机房全包' }}</span>
          </div>
          <div class="form-grid">
            <label class="field">
              <span>供应方 / 机房名称（必填）</span>
              <input v-model="resourceDraft.supplierName" class="input" placeholder="如：克拉玛依智算运营中心" />
            </label>
            <label class="field">
              <span>单台月租底价（元 / 台 / 月）</span>
              <input v-model.number="resourceDraft.unitPrice" class="input num" type="number" min="0" step="500" />
            </label>
            <label class="field">
              <span>可租台数</span>
              <input v-model.number="resourceDraft.machines" class="input num" type="number" min="1" />
            </label>
            <label class="field">
              <span>联系人 / 电话或微信（可选）</span>
              <input v-model="resourceDraft.contactText" class="input" placeholder="如：陈工 13909901001" />
            </label>
          </div>
          <div class="field">
            <span>机房所在地域（可选）</span>
            <RegionPicker v-model="resourceDraft.region" />
          </div>
        </div>
        <div class="spec-modal-foot">
          <button class="btn" type="button" @click="showResourceModal = false">取消</button>
          <button class="btn" type="button" @click="submitResourceFromSpec(false)">仅保存留在本页</button>
          <button class="btn btn-pri" type="button" @click="submitResourceFromSpec(true)">保存并查看货源库</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import * as specKb from '../store/spec-kb.js'
import {
  RIG_SCENARIO_PRESETS,
  getMergedBenchmarks,
  estimateRigPrice,
  buildRigShareText,
  buildRigCompareText
} from '../store/spec-kb.js'
import { SERVER_BRANDS } from '../store/catalog.js'
import { formatRegionDisplay } from '../data.js'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'
import ComparePosterModal from '../components/ComparePosterModal.vue'
import { buildRigBasketCompareSpec } from '../store/compare-canvas.js'
import RegionPicker from '../components/RegionPicker.vue'
import RollingNumber from '../components/RollingNumber.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify'])

const BRAND_FILTER_TABS = [
  '全部',
  '英伟达 NVIDIA',
  '华为昇腾',
  'AMD / Intel',
  '寒武纪',
  '海光',
  '沐曦',
  '昆仑芯',
  '摩尔线程',
  '其他国产'
]

const MARKET_SEARCH_PROVIDERS = [
  { value: 'builtin', label: '免 Key 内置全网搜索' },
  { value: 'tavily', label: 'Tavily' },
  { value: 'bocha', label: '博查 Bocha' }
]
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)

const NETWORK_OPTIONS = [
  { value: 'ib', label: 'IB 高速组网（多机互联）' },
  { value: 'roce', label: 'RoCE 高速组网' },
  { value: 'eth', label: '普通以太网（单机独立）' }
]
const MEMORY_TIERS = [
  { value: 0, label: '标配' },
  { value: 512, label: '+512G' },
  { value: 1024, label: '+1TB' }
]
const NVME_TIERS = [
  { value: 0, label: '标配' },
  { value: 15.36, label: '+15.36TB' },
  { value: 30.72, label: '+30.72TB' },
  { value: 61.44, label: '+61.44TB' }
]
const HOSTING_OPTIONS = [
  { value: 'all_in', label: '机房全包（含电含带宽）' },
  { value: 'bare_metal', label: '裸机托管（电费另计）' }
]
const TAX_OPTIONS = [
  { value: 'vat6', label: '6% 算力专票' },
  { value: 'vat13', label: '13% 设备专票' },
  { value: 'untaxed', label: '未税口径' }
]

const serverBrandOptions = computed(() => SERVER_BRANDS.filter(b => b !== 'NVIDIA 原厂 (DGX / HGX)'))

const brandFilter = ref('全部')
const modelSearchQuery = ref('')
const activePresetId = ref('')
const showQuoteModal = ref(false)
const compareBasket = ref([])
const hwSpecOpen = ref(false)
const expertSpecOpen = ref(false)
const breakdownOpen = ref(false)

// 合并内置基准 + 老板在线维护行情
const customBenchmarksMap = computed(() => props.state?.settings?.specBenchmarks || props.state?.specBenchmarks || {})
const benchmarkList = computed(() => getMergedBenchmarks(customBenchmarksMap.value))

function formatOemModels(oem) {
  if (Array.isArray(oem)) return oem.filter(Boolean).join(' / ')
  return String(oem || '').trim()
}

function matchBrandTab(item, tab) {
  if (tab === '全部') return true
  const b = String(item?.brand || '').trim()
  if (tab === '英伟达 NVIDIA') return /nvidia|英伟达/i.test(b)
  if (tab === '华为昇腾') return /昇腾|华为|ascend/i.test(b)
  if (tab === 'AMD / Intel') return /amd|intel/i.test(b)
  if (tab === '寒武纪') return /寒武纪|cambricon/i.test(b)
  if (tab === '海光') return /海光|hygon/i.test(b)
  if (tab === '沐曦') return /沐曦|metax/i.test(b)
  if (tab === '昆仑芯') return /昆仑/i.test(b)
  if (tab === '摩尔线程') return /摩尔/i.test(b)
  // 其他国产：排除上述明确品牌，保留其余国产 NPU/GPU
  return !/nvidia|英伟达|昇腾|华为|ascend|amd|intel|寒武纪|cambricon|海光|hygon|沐曦|metax|昆仑|摩尔/i.test(b)
}

const filteredModels = computed(() => {
  const kw = modelSearchQuery.value.toLowerCase()
  return benchmarkList.value.filter((m) => {
    if (!matchBrandTab(m, brandFilter.value)) return false
    if (!kw) return true
    const haystack = [
      m.model,
      m.brand,
      m.productLine,
      formatOemModels(m.oemModels),
      m.sceneHint,
      m.vramType,
      m.coolingType,
      m.softwareStack,
      m.key
    ].filter(Boolean).join(' ').toLowerCase()
    return haystack.includes(kw)
  })
})

const firstModelKey = computed(() => benchmarkList.value[0]?.key || 'h200_sxm_141g')

const form = reactive({
  modelKey: props.selectedId && benchmarkList.value.some(b => b.key === props.selectedId)
    ? props.selectedId
    : firstModelKey.value,
  serverBrand: '浪潮',
  cardsPerMachine: 8,
  allowSliceMode: false,
  machineCount: 1,
  networkMode: 'ib',
  ramDeltaGb: 0,
  extraNvmeTb: 0,
  rentMonths: 3,
  enableTermDiscount: true,
  hostingMode: 'all_in',
  powerRegion: 'west',
  taxMode: 'vat6'
})

const cardCountOptions = computed(() => {
  const def = Number(selectedBenchmark.value?.defaultCards) || 8
  const base = [1, 2, 4, 8]
  if (def > 8) {
    const extras = def === 72 ? [18, 36, 72] : [def]
    return Array.from(new Set([...base, ...extras])).sort((a, b) => a - b)
  }
  return base
})

watch(() => props.selectedId, (id) => {
  if (id && benchmarkList.value.some(b => b.key === id)) form.modelKey = id
})

watch(benchmarkList, (list) => {
  if (list.length && !list.some(b => b.key === form.modelKey)) {
    form.modelKey = list[0].key
  }
}, { immediate: true })

const selectedBenchmark = computed(() => {
  return benchmarkList.value.find(b => b.key === form.modelKey) || benchmarkList.value[0] || null
})

// 切换芯片机型时自动联动合理的整机品牌，绝不出现“浪潮 · Atlas 800T A2”这类外行搭配
watch(selectedBenchmark, (b) => {
  if (!b) return
  const isHuaweiNpu = b.brand === '华为昇腾' || /Atlas|910B/i.test(String(b.model || ''))
  if (isHuaweiNpu) {
    if (!['华为', '超聚变', '宝德', '湘江鲲鹏', '华鲲振宇', '神州鲲泰'].includes(form.serverBrand)) {
      form.serverBrand = '华为'
    }
    return
  }
  if (b.brand === 'NVIDIA' || b.brand === 'AMD') {
    if (form.serverBrand === '华为') {
      form.serverBrand = '浪潮'
    }
  }
}, { immediate: true })

function selectModel(key) {
  activePresetId.value = ''
  form.modelKey = key
}

function applyPreset(preset) {
  activePresetId.value = preset.id
  const cfg = preset.config || {}
  if (cfg.modelKey) form.modelKey = cfg.modelKey
  if (cfg.serverBrand !== undefined) form.serverBrand = cfg.serverBrand
  if (cfg.cardsPerMachine) form.cardsPerMachine = Number(cfg.cardsPerMachine)
  if (cfg.allowSliceMode !== undefined) form.allowSliceMode = Boolean(cfg.allowSliceMode)
  if (cfg.machineCount) form.machineCount = Math.max(1, Number(cfg.machineCount))
  if (cfg.networkMode) form.networkMode = cfg.networkMode
  if (cfg.ramDeltaGb !== undefined) form.ramDeltaGb = Number(cfg.ramDeltaGb)
  if (cfg.extraNvmeTb !== undefined) form.extraNvmeTb = Number(cfg.extraNvmeTb)
  if (cfg.rentMonths) form.rentMonths = Math.max(1, Number(cfg.rentMonths))
  if (cfg.enableTermDiscount !== undefined) form.enableTermDiscount = Boolean(cfg.enableTermDiscount)
  if (cfg.hostingMode) form.hostingMode = cfg.hostingMode
  if (cfg.powerRegion) form.powerRegion = cfg.powerRegion
  if (cfg.taxMode) form.taxMode = cfg.taxMode
  emit('notify', `已套用场景「${preset.label}」配置`)
}

function clampMachineCount() {
  const n = Math.round(Number(form.machineCount) || 1)
  form.machineCount = Math.max(1, Math.min(500, n))
}
function clampMonths() {
  const n = Math.round(Number(form.rentMonths) || 1)
  form.rentMonths = Math.max(1, Math.min(36, n))
}

// 调用 spec-kb 核心估算引擎
const result = computed(() => estimateRigPrice({ ...form }, customBenchmarksMap.value))

// 行家硬核参数与同档竞品平替
const expertSpecRows = computed(() => {
  const b = selectedBenchmark.value
  if (!b) return []
  const rows = [
    { label: '常见整机代号', value: formatOemModels(b.oemModels) },
    { label: '峰值算力', value: b.peakCompute },
    { label: '显存带宽', value: b.memBandwidth },
    { label: '互联带宽', value: b.interconnectBw },
    { label: '散热与机柜门槛', value: [b.coolingType, b.rackDensity].filter(Boolean).join(' · ') },
    { label: '软件栈生态', value: b.softwareStack }
  ]
  return rows.filter(r => String(r.value || '').trim().length > 0)
})

const alternativeItems = computed(() => {
  const list = selectedBenchmark.value?.alternatives
  if (!Array.isArray(list) || !list.length) return []
  return list.map((entry) => {
    const rawKey = typeof entry === 'string' ? entry : (entry?.key || entry?.model || '')
    const matched = benchmarkList.value.find(b => b.key === rawKey || b.model === rawKey)
    if (!matched) return null
    return {
      key: matched.key,
      label: matched.model,
      reason: typeof entry === 'object' ? (entry?.reason || '') : ''
    }
  }).filter(Boolean)
})

function switchToAlternative(alt) {
  if (!alt?.key) return
  selectModel(alt.key)
  emit('notify', `已切换至同档平替机型「${alt.label}」`)
}

// 透明租金核算明细
const priceBreakdownRows = computed(() => {
  const raw = result.value?.priceBreakdown
  if (!Array.isArray(raw) || !raw.length) return []
  return raw.map((row, idx) => {
    const label = row.label || row.name || row.title || `核算项 ${idx + 1}`
    const note = row.note || row.description || row.desc || ''
    const val = row.amount ?? row.delta ?? row.value
    if (typeof val === 'string') {
      return { label, note, amountText: val, toneClass: '' }
    }
    const num = Number(val)
    if (!Number.isFinite(num)) {
      return { label, note, amountText: '—', toneClass: '' }
    }
    const isBase = Boolean(row.isBase) || (idx === 0 && num > 0 && !row.signed)
    const sign = !isBase && num > 0 ? '+' : !isBase && num < 0 ? '-' : ''
    const amountText = `${sign}${money(Math.abs(num))}`
    const toneClass = !isBase && num > 0 ? 'is-plus' : !isBase && num < 0 ? 'is-minus' : ''
    return { label, note, amountText, toneClass }
  })
})

// 行情更新中心（全网 AI 每日行情 + 自家货源库底价校准）
const marketCenterOpen = ref(false)
const marketTab = ref('web')
const marketSyncLoading = ref(false)
const marketConfigSaving = ref(false)
const marketSearchConfigured = ref(false)
const marketMaskedKey = ref('')
const marketPending = ref([])
const marketSyncMeta = reactive({
  lastSyncAt: '',
  status: '',
  message: ''
})
const marketConfig = reactive({
  autoEnabled: true,
  autoTime: '09:00',
  provider: 'builtin',
  apiKey: ''
})

function formatSyncTime(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return String(iso)
    return d.toLocaleString('zh-CN', { hour12: false })
  } catch {
    return String(iso)
  }
}

function normalizeSuggestions(items = []) {
  if (!Array.isArray(items)) return []
  return items.map((item) => {
    const rawKey = item.key || item.modelKey || ''
    const matched = benchmarkList.value.find(b => b.key === rawKey || b.model === item.model)
    const modelKey = rawKey || matched?.key || item.model
    const model = item.model || matched?.model || modelKey
    const currentPrice = Number(item.currentPrice ?? matched?.baseMonthly8Card ?? 0)
    const suggestedPrice = Math.round(Number(item.monthlyRef ?? item.suggestedPrice ?? item.price ?? 0))
    const delta = suggestedPrice - currentPrice
    const deltaPct = currentPrice > 0 ? Math.round((delta / currentPrice) * 1000) / 10 : null
    const rangeHint = (item.low && item.high) ? `区间 ¥${Math.round(item.low).toLocaleString('zh-CN')}~¥${Math.round(item.high).toLocaleString('zh-CN')}` : ''
    const sourceText = [item.trend, item.sourceNote || item.source || item.basis || item.note, rangeHint].filter(Boolean).join(' · ')
    return {
      modelKey,
      model,
      currentPrice,
      suggestedPrice,
      delta,
      deltaPct,
      source: sourceText || '全网公开报价综合'
    }
  }).filter(item => item.modelKey && item.suggestedPrice > 0)
}

function applyMarketPayload(data = {}) {
  if (data.autoSyncEnabled !== undefined) marketConfig.autoEnabled = Boolean(data.autoSyncEnabled)
  if (data.syncHour !== undefined && data.syncHour !== null && data.syncHour !== '') {
    const rawH = Number(data.syncHour)
    const h = Number.isFinite(rawH) ? Math.max(0, Math.min(23, Math.floor(rawH))) : 9
    marketConfig.autoTime = `${String(h).padStart(2, '0')}:00`
  }
  if (data.searchProvider) marketConfig.provider = data.searchProvider
  if (data.searchConfigured !== undefined) marketSearchConfigured.value = Boolean(data.searchConfigured)
  if (data.maskedSearchKey !== undefined) marketMaskedKey.value = data.maskedSearchKey || ''
  if (data.lastRunAt || data.syncedAt || data.lastSyncAt) {
    marketSyncMeta.lastSyncAt = formatSyncTime(data.lastRunAt || data.syncedAt || data.lastSyncAt)
  }
  if (data.lastStatus === 'ok') marketSyncMeta.status = '同步成功'
  else if (data.lastStatus === 'error') marketSyncMeta.status = '同步异常'
  else if (data.status) marketSyncMeta.status = data.status
  const snippetsCount = data.lastSnippetsCount ?? data.fetchedSnippets
  marketSyncMeta.message = data.lastError || data.message || (snippetsCount ? `已检索 ${snippetsCount} 条全网素材` : '')
  const rawList = data.pendingSuggestions ?? data.suggestions ?? data.items
  if (Array.isArray(rawList)) marketPending.value = normalizeSuggestions(rawList)
}

async function loadMarketState() {
  try {
    const res = await fetch('/api/market/prices')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    applyMarketPayload(data)
  } catch {
    // 本地离线模式忽略
  }
}

function toggleMarketCenter() {
  marketCenterOpen.value = !marketCenterOpen.value
  if (marketCenterOpen.value) loadMarketState()
}

onMounted(() => {
  loadMarketState()
})

async function saveMarketConfig(extraPayload = {}, silent = true) {
  marketConfigSaving.value = true
  try {
    const parsedH = parseInt(String(marketConfig.autoTime || '09:00').split(':')[0], 10)
    const syncHour = Number.isFinite(parsedH) ? Math.max(0, Math.min(23, parsedH)) : 9
    const res = await fetch('/api/market/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        autoSyncEnabled: marketConfig.autoEnabled,
        syncHour,
        searchProvider: marketConfig.provider,
        ...extraPayload
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (!silent) emit('notify', data?.error || '保存行情配置失败')
      return false
    }
    applyMarketPayload(data)
    if (extraPayload.searchApiKey || extraPayload.clearSearchKey) marketConfig.apiKey = ''
    if (!silent) emit('notify', extraPayload.clearSearchKey ? '已清除搜索 API Key' : '已保存行情定时与搜索源配置')
    return true
  } catch {
    if (!silent) emit('notify', '网络异常，保存行情配置失败')
    return false
  } finally {
    marketConfigSaving.value = false
  }
}

function selectMarketProvider(provider) {
  marketConfig.provider = provider
  saveMarketConfig({}, true)
}

async function saveMarketKey() {
  const key = marketConfig.apiKey.trim()
  if (!key) return emit('notify', '请先填入搜索 API Key')
  await saveMarketConfig({ searchApiKey: key }, false)
}

async function clearMarketKey() {
  await saveMarketConfig({ clearSearchKey: true }, false)
}

async function runMarketSync() {
  if (marketSyncLoading.value) return
  marketSyncLoading.value = true
  try {
    if (marketConfig.provider !== 'builtin' && marketConfig.apiKey.trim()) {
      await saveMarketConfig({ searchApiKey: marketConfig.apiKey.trim() }, true)
    }
    const res = await fetch('/api/market/sync', { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data?.error || data?.message || `行情同步请求失败（${res.status}）`)
    }
    applyMarketPayload(data)
    emit('notify', marketPending.value.length
      ? `已获取 ${marketPending.value.length} 条全网行情建议，请核对后采纳`
      : '全网行情已检查，当前装机库基准均处于合理区间')
  } catch (e) {
    marketSyncMeta.status = '同步异常'
    marketSyncMeta.message = e?.message || '请稍后重试'
    emit('notify', e?.message || '全网行情检索失败')
  } finally {
    marketSyncLoading.value = false
  }
}

function applyBenchmarkPrice(modelKey, price, label) {
  if (!props.api?.saveSpecBenchmark) {
    emit('notify', '当前版本暂不支持在线保存行情')
    return false
  }
  props.api.saveSpecBenchmark(modelKey, { baseMonthly8Card: Math.round(Number(price)) })
  return true
}

async function adoptMarketSuggestion(item) {
  try {
    if (!applyBenchmarkPrice(item.modelKey, item.suggestedPrice, item.model)) return
    marketPending.value = marketPending.value.filter(entry => entry.modelKey !== item.modelKey)
    await fetch('/api/market/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: [item.modelKey] })
    }).catch(() => {})
    emit('notify', `已采纳「${item.model}」新基准 ${money(item.suggestedPrice)}`)
  } catch (e) {
    emit('notify', e?.message || '采纳行情失败')
  }
}

async function adoptAllMarketSuggestions() {
  if (!marketPending.value.length) return
  try {
    const keys = marketPending.value.map(i => i.modelKey)
    let count = 0
    for (const item of marketPending.value) {
      if (applyBenchmarkPrice(item.modelKey, item.suggestedPrice, item.model)) count += 1
    }
    await fetch('/api/market/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys })
    }).catch(() => {})
    marketPending.value = []
    emit('notify', `已一键采纳全部 ${count} 条全网行情基准`)
  } catch (e) {
    emit('notify', e?.message || '批量采纳失败')
  }
}

async function clearMarketSuggestions() {
  try {
    await fetch('/api/market/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }).catch(() => {})
    marketPending.value = []
    emit('notify', '已清空待审核行情建议')
  } catch (e) {
    emit('notify', e?.message || '清空失败')
  }
}

const internalBenchmarks = computed(() => {
  if (typeof specKb.computeInternalInventoryBenchmarks !== 'function') return []
  const hideDemo = Boolean(props.state?.settings?.hideDemo)
  const resources = (props.state?.resources || []).filter(r => !(hideDemo && r.isDemo))
  const raw = specKb.computeInternalInventoryBenchmarks(resources, benchmarkList.value) || {}
  const list = Array.isArray(raw) ? raw : Object.values(raw)
  return list.map(item => ({
    modelKey: item.modelKey,
    model: item.model,
    sampleCount: item.sampleCount ?? item.count ?? 0,
    minPrice: item.minPrice ?? item.minMonthly8Card ?? 0,
    avgPrice: item.avgPrice ?? item.avgMonthly8Card ?? 0,
    currentBasePrice: item.currentBasePrice ?? (benchmarkList.value.find(b => b.key === item.modelKey)?.baseMonthly8Card || 0)
  }))
})

function syncInventoryBenchmark(row) {
  const targetPrice = Math.round(Number(row.minPrice || row.avgPrice || 0))
  if (!(targetPrice > 0)) return emit('notify', '该机型暂无有效的库内参考价格')
  try {
    if (!applyBenchmarkPrice(row.modelKey, targetPrice, row.model)) return
    emit('notify', `已用自家货源底价（${money(targetPrice)}）校准「${row.model}」基准`)
  } catch (e) {
    emit('notify', e?.message || '校准基准失败')
  }
}

// 内部对客报价微调
const customerUnitPrice = ref(Math.round(result.value.unitMonthly || 0))
watch(() => result.value.unitMonthly, (val) => {
  customerUnitPrice.value = Math.round(Number(val) || 0)
})
const effectiveCustomerPrice = computed(() => {
  const n = Number(customerUnitPrice.value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : Math.round(result.value.unitMonthly || 0)
})
const quoteSpreadPerMachine = computed(() => effectiveCustomerPrice.value - Math.round(result.value.unitMonthly || 0))

function adjustCustomerPrice(mode, val) {
  const base = Number(result.value.unitMonthly) || 0
  if (mode === 'percent') customerUnitPrice.value = Math.round(base * (1 + val / 100))
  else customerUnitPrice.value = Math.round(base + val)
}

// 本库真实现货对照（严格遵循 hideDemo，复用 spec-kb.js 精确匹配防串台）
const matchingSpotStats = computed(() => {
  const hideDemo = Boolean(props.state?.settings?.hideDemo)
  const targetKey = form.modelKey
  const list = benchmarkList.value

  const matched = (props.state?.resources || []).filter((r) => {
    if (hideDemo && r.isDemo) return false
    if (r.listingStatus === '下架' || r.listingStatus === '已下架' || r.listingStatus === '停用' || r.stockStatus === '已过期' || r.stockStatus === '暂不可用') return false
    if (typeof specKb.computeInternalInventoryBenchmarks === 'function') {
      const probe = { ...r, quotes: [{ amount: 1, unit: '元 / 台 / 月' }] }
      const resMap = specKb.computeInternalInventoryBenchmarks([probe], list)
      return Boolean(resMap && resMap[targetKey])
    }
    const targetModel = (selectedBenchmark.value?.model || '').toLowerCase()
    const modelText = `${r.modelText || ''} ${r.model || ''} ${r.customModel || ''}`.toLowerCase()
    return Boolean(targetModel && modelText === targetModel)
  })

  let minPrice = 0
  let totalMachines = 0
  const topResources = []
  matched.forEach((r) => {
    totalMachines += Number(r.rentableMachines || 0)
    const quotes = [...(r.quotes || [])].reverse()
    const validQ = quotes.find(q => !q.supersededAt && q.status !== '已被新版本取代' && q.status !== '已过期' && Number(q.amount) > 0)
    const amt = validQ ? Number(validQ.amount) : 0
    if (amt > 0 && (!minPrice || amt < minPrice)) minPrice = amt
    topResources.push({
      id: r.id,
      supplierName: r.supplierName || '未命名机房',
      regionText: formatRegionDisplay(r.region),
      price: amt,
      machines: Number(r.rentableMachines || 0)
    })
  })
  topResources.sort((a, b) => (a.price || Infinity) - (b.price || Infinity))
  return { count: matched.length, totalMachines, minPrice, topResources: topResources.slice(0, 3) }
})

const spotPriceDeviation = computed(() => {
  const minPrice = Number(matchingSpotStats.value.minPrice || 0)
  const refPrice = Number(result.value.unitMonthly || 0)
  if (!(minPrice > 0 && refPrice > 0)) {
    return { hasAlert: false, diffPct: 0, direction: '', minPrice: 0 }
  }
  const ratio = Math.abs(minPrice - refPrice) / refPrice
  const diffPct = Math.round(ratio * 100)
  return {
    hasAlert: ratio > 0.25,
    diffPct,
    direction: minPrice < refPrice ? '低于' : '高于',
    minPrice
  }
})

function applySpotMinPrice() {
  const minPrice = Math.round(Number(matchingSpotStats.value.minPrice || 0))
  if (!(minPrice > 0)) return
  customerUnitPrice.value = minPrice
  emit('notify', `已按库内现货最低价（${money(minPrice)}/台/月）更新对客测算单价`)
}

// 老板在线维护行情
const bossOpen = ref(false)
const bossTab = ref('edit')
const bossEdit = reactive({
  baseMonthly8Card: 0,
  powerKw: 10,
  ramGb: 1024,
  dataNvmeTb: 15.36,
  cpuSpec: ''
})

watch(selectedBenchmark, (m) => {
  if (!m) return
  bossEdit.baseMonthly8Card = Number(m.baseMonthly8Card || 0)
  bossEdit.powerKw = Number(m.powerKw || 10)
  bossEdit.ramGb = Number(m.ramGb || 1024)
  bossEdit.dataNvmeTb = Number(m.dataNvmeTb || 15.36)
  bossEdit.cpuSpec = m.cpuSpec || ''
}, { immediate: true })

function saveCurrentBenchmark() {
  if (!props.api?.saveSpecBenchmark) return emit('notify', '当前版本暂不支持在线保存行情')
  try {
    props.api.saveSpecBenchmark(form.modelKey, {
      baseMonthly8Card: Number(bossEdit.baseMonthly8Card) || 0,
      powerKw: Number(bossEdit.powerKw) || 10,
      ramGb: Number(bossEdit.ramGb) || 1024,
      dataNvmeTb: Number(bossEdit.dataNvmeTb) || 15.36,
      cpuSpec: bossEdit.cpuSpec.trim()
    })
    emit('notify', `已更新「${selectedBenchmark.value?.model || form.modelKey}」行情基准`)
  } catch (e) {
    emit('notify', e?.message || '保存行情失败')
  }
}

function resetCurrentBenchmark() {
  if (!props.api?.resetSpecBenchmark) return
  try {
    props.api.resetSpecBenchmark(form.modelKey)
    emit('notify', `已恢复「${selectedBenchmark.value?.model || form.modelKey}」默认基准`)
  } catch (e) {
    emit('notify', e?.message || '恢复默认失败')
  }
}

const bossNew = reactive({
  model: '',
  category: 'GPU',
  vramGb: 80,
  interconnect: 'NVLink / PCIe 5.0',
  baseMonthly8Card: 45000,
  powerKw: 10,
  ramGb: 2048,
  dataNvmeTb: 30.72,
  cpuSpec: '双路 Xeon 8468',
  sceneHint: ''
})

function addCustomBenchmark() {
  if (!bossNew.model.trim()) return emit('notify', '请填写机型名称')
  if (!(Number(bossNew.baseMonthly8Card) > 0)) return emit('notify', '请填写有效的 8 卡月租基准')
  if (!props.api?.saveSpecBenchmark) return emit('notify', '当前版本暂不支持新增自定义机型')
  const key = 'custom_' + Date.now()
  try {
    props.api.saveSpecBenchmark(key, {
      model: bossNew.model.trim(),
      category: bossNew.category,
      brand: bossNew.category === 'NPU' ? '国产算力' : 'NVIDIA',
      productLine: '自定义',
      vramGb: Number(bossNew.vramGb) || 80,
      defaultCards: 8,
      interconnect: bossNew.interconnect.trim() || 'PCIe 5.0',
      strictEightCard: bossNew.interconnect.toUpperCase().includes('SXM'),
      baseMonthly8Card: Number(bossNew.baseMonthly8Card),
      powerKw: Number(bossNew.powerKw) || 10,
      ramGb: Number(bossNew.ramGb) || 1024,
      dataNvmeTb: Number(bossNew.dataNvmeTb) || 15.36,
      sysDisk: '2×960GB NVMe RAID1',
      nicSpec: '双口25G业务网 + IB/RoCE 可选',
      chassisSpec: '4U/8U 机架式冗余电源',
      cpuSpec: bossNew.cpuSpec.trim() || '双路服务器 CPU',
      sceneHint: bossNew.sceneHint.trim() || '老板自定义基准机型',
      networkDelta: { ib: 4000, roce: 2000, eth: 0 }
    })
    form.modelKey = key
    bossTab.value = 'edit'
    bossNew.model = ''
    bossNew.sceneHint = ''
    emit('notify', '已新增自定义机型基准并自动选中')
  } catch (e) {
    emit('notify', e?.message || '新增机型失败')
  }
}

// 组装用于复用 CustomerQuoteModal 的脱敏对象
const specMapByLabel = computed(() => {
  const out = {}
  ;(result.value.specItems || []).forEach((item) => {
    const k = String(item.label || '')
    if (k.includes('处理器')) out.cpu = item.value
    else if (k.includes('内存')) out.memory = item.value
    else if (k.includes('存储') || k.includes('盘')) out.storage = item.value
    else if (k.includes('网络')) out.bandwidth = item.value
  })
  return out
})

const assembledResource = computed(() => ({
  machineBrand: form.serverBrand || '一线整机',
  modelText: selectedBenchmark.value?.model || form.modelKey,
  vram: `${selectedBenchmark.value?.vramGb || 0}GB/卡（共 ${result.value.totalVramGb}GB）`,
  cardsPerMachine: result.value.effectiveCardsPerMachine,
  rentableMachines: form.machineCount,
  region: { province: '待匹配', city: '按需就近' },
  deliveryMode: '待确认',
  paymentMethod: '待确认',
  minRentalUnit: '1 台',
  rentTerm: `${form.rentMonths} 个月`,
  trialSupported: false,
  siteVisitAllowed: false,
  clusterNetwork: NETWORK_OPTIONS.find(n => n.value === form.networkMode)?.label || '待确认',
  machineSpec: specMapByLabel.value,
  quotes: []
}))

const assembledDemand = computed(() => ({
  customerName: '',
  modelText: selectedBenchmark.value?.model || form.modelKey
}))

function openQuoteModal() {
  showQuoteModal.value = true
}

function buildResultWithCustomerPrice() {
  const unit = effectiveCustomerPrice.value
  const total = unit * form.machineCount
  const perCard = Math.round(unit / Math.max(1, result.value.effectiveCardsPerMachine))
  return {
    ...result.value,
    unitMonthly: unit,
    unitMonthlyRange: [Math.round(unit * 0.95), Math.round(unit * 1.05)],
    totalMonthly: total,
    contractTotal: total * form.rentMonths,
    perCardMonthly: perCard,
    perCardHourly: Math.round((perCard / 720) * 100) / 100
  }
}

async function copyShareText() {
  const text = buildRigShareText(buildResultWithCustomerPrice(), { ...form })
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '脱敏配置与报价清单已复制，可直接发微信')
  } catch {
    emit('notify', '复制失败，请检查浏览器剪贴板权限')
  }
}

function addToCompareBasket() {
  if (compareBasket.value.length >= 3) {
    return emit('notify', '对比篮最多支持 3 套方案，请先移除一套')
  }
  const modelName = selectedBenchmark.value?.model || form.modelKey
  const brandPrefix = form.serverBrand ? `${form.serverBrand} · ` : ''
  const adjustedResult = buildResultWithCustomerPrice()
  compareBasket.value.push({
    id: `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `${brandPrefix}${modelName}`,
    subtitle: `${form.machineCount} 台 × ${adjustedResult.effectiveCardsPerMachine} 卡 · ${form.rentMonths} 个月 · ${adjustedResult.taxLabel}`,
    llmSummary: (adjustedResult.llmCapabilities || []).slice(0, 2).join(' / ') || '通用推理与微调',
    config: JSON.parse(JSON.stringify(form)),
    result: JSON.parse(JSON.stringify(adjustedResult))
  })
  emit('notify', `已加入对比篮（${compareBasket.value.length}/3）`)
}

function removeCompareItem(id) {
  compareBasket.value = compareBasket.value.filter(item => item.id !== id)
}

async function copyCompareText() {
  const text = buildRigCompareText(compareBasket.value)
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '多方案对比建议已复制到剪贴板')
  } catch {
    emit('notify', '复制失败，请检查浏览器剪贴板权限')
  }
}

const showComparePoster = ref(false)
const comparePosterSpec = ref(null)
function openRigComparePoster() {
  if (!compareBasket.value.length) return
  const normalized = compareBasket.value.map((item) => ({
    modelLabel: item.title,
    sceneName: `${item.config?.machineCount || 1}台 · ${item.config?.rentMonths || 3}个月`,
    scaleText: `${item.config?.machineCount || 1} 台 × ${item.result?.effectiveCardsPerMachine || 8} 卡`,
    vramText: `${Number(item.result?.totalVramGb || 0).toLocaleString('zh-CN')} GB 总显存`,
    networkText: item.config?.interconnect || item.config?.clusterNetwork || '高速互联',
    powerText: `约 ${item.result?.totalPowerKw || 0} kW`,
    fitText: item.llmSummary || '支持大模型微调与推理',
    monthlyBudgetText: `约 ${money(item.result?.totalMonthly || 0)}/月（${item.result?.taxLabel || '含税'}）`
  }))
  comparePosterSpec.value = buildRigBasketCompareSpec(normalized)
  showComparePoster.value = true
}

function parseSimpleContact(rawText, fallbackName) {
  const s = String(rawText || '').trim()
  if (!s) return []
  const phoneMatch = s.match(/1[3-9]\d{9}/)
  const phone = phoneMatch ? phoneMatch[0] : ''
  const wxMatch = s.match(/(?:微信|vx|wx)[:：\s]*([A-Za-z0-9_-]{4,32})/i)
  const wechat = wxMatch ? wxMatch[1] : ''
  const nameClean = s
    .replace(/1[3-9]\d{9}/g, '')
    .replace(/(?:微信|vx|wx)[:：\s]*[A-Za-z0-9_-]{4,32}/ig, '')
    .replace(/[/|，,·]+/g, ' ')
    .trim()
  return [{ name: nameClean || fallbackName, phone, wechat, preferredChannel: wechat ? '微信' : '电话' }]
}

const showDemandModal = ref(false)
const demandDraft = reactive({
  customerName: '',
  region: '',
  contactText: '',
  budget: 0,
  purpose: '',
  includeBasket: false
})

function openDemandModal() {
  demandDraft.customerName = ''
  demandDraft.region = ''
  demandDraft.contactText = ''
  demandDraft.budget = effectiveCustomerPrice.value * form.machineCount
  demandDraft.purpose = selectedBenchmark.value?.sceneHint || ''
  demandDraft.includeBasket = compareBasket.value.length > 0
  showDemandModal.value = true
}

function submitDemandFromSpec(goMatch = true) {
  if (!props.api?.saveDemand) return emit('notify', '缺少保存需求接口')
  if (!demandDraft.customerName.trim()) return emit('notify', '请填写客户名称')
  try {
    const modelName = selectedBenchmark.value?.model || form.modelKey
    const specSummary = (result.value.specItems || []).map(i => `${i.label}:${i.value}`).join('；')
    const basketNote = demandDraft.includeBasket && compareBasket.value.length
      ? `\n【备选对比方案】\n${compareBasket.value.map((p, idx) => `${idx + 1}. ${p.title}（${p.subtitle}）参考合计 ${money(p.result.totalMonthly)}/月`).join('\n')}`
      : ''
    const saved = props.api.saveDemand({
      customerName: demandDraft.customerName.trim(),
      source: '装机选配台',
      serviceType: form.hostingMode === 'bare_metal' ? '裸金属整机' : '服务器租赁',
      category: selectedBenchmark.value?.category || 'GPU',
      model: modelName,
      modelText: modelName,
      vram: `${selectedBenchmark.value?.vramGb || ''}G`,
      machineCount: form.machineCount,
      cardsPerMachine: result.value.effectiveCardsPerMachine,
      totalCards: result.value.totalCards,
      rentMonths: form.rentMonths,
      budget: Number(demandDraft.budget) > 0 ? Math.round(Number(demandDraft.budget)) : effectiveCustomerPrice.value * form.machineCount,
      budgetPeriod: '月',
      budgetTaxIncluded: form.taxMode !== 'untaxed',
      invoiceRequirement: form.taxMode === 'untaxed' ? '不限' : '专票',
      networkNeed: form.networkMode === 'eth' ? '单机独立即可' : '需多机高速互联（IB / RoCE）',
      region: demandDraft.region || '',
      contacts: parseSimpleContact(demandDraft.contactText, '客户联系人'),
      purpose: [demandDraft.purpose.trim() || '由装机选配台生成', specSummary ? `【选配规格】${specSummary}` : '', basketNote].filter(Boolean).join('\n'),
      status: '需求确认中',
      isDemo: false
    })
    showDemandModal.value = false
    if (goMatch) {
      emit('notify', `已保存需求「${saved.customerName}」，正在进入撮合大厅匹配机房`)
      emit('navigate', 'match', saved.id)
    } else {
      emit('notify', `已保存客户需求「${saved.customerName}」`)
    }
  } catch (e) {
    emit('notify', e?.message || '创建需求失败')
  }
}

const showResourceModal = ref(false)
const resourceDraft = reactive({
  supplierName: '',
  region: '',
  contactText: '',
  unitPrice: 0,
  machines: 1
})

function openResourceModal() {
  resourceDraft.supplierName = ''
  resourceDraft.region = ''
  resourceDraft.contactText = ''
  resourceDraft.unitPrice = Math.round(result.value.unitMonthly || 0)
  resourceDraft.machines = form.machineCount
  showResourceModal.value = true
}

function submitResourceFromSpec(goResources = true) {
  if (!props.api?.saveResource) return emit('notify', '缺少保存货源接口')
  if (!resourceDraft.supplierName.trim()) return emit('notify', '请填写供应方 / 机房名称')
  try {
    const modelName = selectedBenchmark.value?.model || form.modelKey
    const validUntil = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
    const machines = Math.max(1, Math.round(Number(resourceDraft.machines) || form.machineCount || 1))
    const unitPrice = Math.round(Number(resourceDraft.unitPrice) || 0)
    const saved = props.api.saveResource({
      supplierName: resourceDraft.supplierName.trim(),
      sourceTier: '一手直签',
      serviceType: form.hostingMode === 'bare_metal' ? '裸金属整机' : '服务器租赁',
      category: selectedBenchmark.value?.category || 'GPU',
      machineBrand: form.serverBrand || '其他',
      model: modelName,
      modelText: modelName,
      vram: `${selectedBenchmark.value?.vramGb || ''}G`,
      cardsPerMachine: result.value.effectiveCardsPerMachine,
      rentableMachines: machines,
      rentableCards: machines * result.value.effectiveCardsPerMachine,
      minRentalUnit: '1 台',
      rentTerm: `${form.rentMonths} 个月起`,
      region: resourceDraft.region || '',
      contacts: parseSimpleContact(resourceDraft.contactText, '机房联系人'),
      clusterNetwork: NETWORK_OPTIONS.find(n => n.value === form.networkMode)?.label || '待确认',
      machineSpec: specMapByLabel.value,
      listingStatus: '上架',
      stockConfirmMethod: '待确认',
      stock: { qty: machines, confirmedAt: '', validUntil, note: '由装机选配台建档，待书面确认' },
      quotes: unitPrice > 0 ? [{
        id: props.api.makeId ? props.api.makeId('quote_') : `quote_${Date.now()}`,
        version: 1,
        amount: unitPrice,
        unit: '元 / 台 / 月',
        priceMode: form.taxMode === 'untaxed' ? '未税' : '含税',
        invoiceType: form.taxMode === 'untaxed' ? '待补' : '专票',
        sourceType: '人工确认',
        validUntil,
        createdAt: new Date().toISOString()
      }] : [],
      isDemo: false
    })
    showResourceModal.value = false
    if (goResources) {
      emit('notify', `已建档机房货源「${saved.supplierName}」，正在跳转货源库`)
      emit('navigate', 'resources')
    } else {
      emit('notify', `已建档机房货源「${saved.supplierName}」`)
    }
  } catch (e) {
    emit('notify', e?.message || '创建货源失败')
  }
}

function money(n) {
  return '¥' + Math.round(Number(n) || 0).toLocaleString('zh-CN')
}
</script>

<style scoped>
.preset-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  margin-bottom: 16px;
}
.preset-strip-main {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.preset-strip-label {
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--brand-ink);
  white-space: nowrap;
}
.preset-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.market-badge {
  margin-left: 4px;
  min-height: 18px;
  padding: 0 6px;
  font-size: 0.72rem;
}
.market-chevron {
  margin-left: 4px;
  font-size: 0.72rem;
  opacity: 0.75;
}

.market-center-panel {
  margin-bottom: 16px;
  border-top: 3px solid var(--brand);
}
.market-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
}
.market-status-info {
  display: grid;
  gap: 3px;
}
.market-config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
  align-items: end;
}
.market-pending-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.market-table th,
.market-table td {
  white-space: normal;
  font-size: 0.84rem;
}

.builder-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.96fr);
  gap: 16px;
  align-items: start;
}
.builder-left,
.builder-right,
.summary-card,
.summary-card :deep(.card-body),
.summary-card .card-body,
.summary-card .card-body > * {
  min-width: 0;
}
.builder-right {
  position: sticky;
  top: 74px;
}
.stack-sm {
  display: grid;
  gap: 14px;
}
.head-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.card-h-wrap {
  flex-wrap: wrap;
  gap: 10px;
}
.model-search-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 280px;
  max-width: 390px;
}
.model-search-input {
  height: 32px;
  font-size: 0.84rem;
}
.brand-filter-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.model-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
  max-height: 416px;
  overflow-y: auto;
  padding-right: 4px;
  padding-bottom: 6px;
}
.collapse-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: transparent;
  border: 0;
  padding: 0;
  cursor: pointer;
  text-align: left;
}
.collapse-toggle {
  font-size: 0.78rem;
  color: var(--brand);
  font-weight: 600;
}
.model-card {
  display: grid;
  gap: 5px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--card);
  text-align: left;
  align-content: start;
  transition: border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
}
.model-card:hover {
  border-color: var(--brand);
  background: var(--surface-soft);
}
.model-card.active {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: 0 0 0 2px rgba(27, 77, 92, 0.14);
}
.model-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}
.model-card-badges {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.model-name {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.3;
}
.custom-badge {
  font-size: 0.72rem;
  min-height: 20px;
  padding: 1px 7px;
  white-space: nowrap;
}
.model-specs {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.82rem;
  color: var(--brand-ink);
  font-weight: 500;
}
.model-oem {
  font-size: 0.78rem;
  color: var(--ink-2);
  background: var(--surface-soft);
  border-radius: 4px;
  padding: 2px 6px;
  line-height: 1.35;
}
.model-scene {
  font-size: 0.8rem;
  color: var(--ink-3);
  line-height: 1.4;
}

.pill-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.stepper {
  display: flex;
  align-items: center;
  gap: 6px;
}
.stepper-input {
  width: 82px;
  text-align: center;
}
.mini-months {
  width: 78px;
}

.boss-panel {
  border-top: 3px solid var(--amber);
}
.boss-panel-head {
  cursor: pointer;
}

.sub-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--ink-3);
  margin-bottom: 6px;
}
.spec-box {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
}
.spec-list {
  display: grid;
  gap: 6px;
}
.spec-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.84rem;
  border-bottom: 1px dashed var(--line);
  padding-bottom: 5px;
}
.spec-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}
.spec-k {
  color: var(--ink-3);
  flex-shrink: 0;
}
.spec-v {
  color: var(--ink);
  font-weight: 500;
  text-align: right;
}

.expert-spec-box {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
  display: grid;
  gap: 8px;
}
.expert-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}
.expert-cell {
  display: grid;
  gap: 2px;
}
.expert-k {
  font-size: 0.76rem;
  color: var(--ink-3);
}
.expert-v {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.35;
}
.alt-block {
  display: grid;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--line);
}
.alt-pill {
  font-size: 0.8rem;
  min-height: 28px;
}

.breakdown-box {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
  display: grid;
  gap: 6px;
}
.breakdown-list {
  display: grid;
  gap: 6px;
}
.breakdown-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.84rem;
  padding-bottom: 5px;
  border-bottom: 1px dashed var(--line);
}
.breakdown-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}
.breakdown-main {
  display: grid;
  gap: 2px;
}
.breakdown-name {
  color: var(--ink);
  font-weight: 500;
}
.breakdown-note {
  font-size: 0.76rem;
  color: var(--ink-3);
}
.breakdown-amt {
  white-space: nowrap;
  color: var(--ink);
}
.breakdown-amt.is-plus {
  color: var(--amber);
}
.breakdown-amt.is-minus {
  color: var(--teal);
}

.price-lcd {
  display: grid;
  gap: 8px;
}
.lcd-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.lcd-caption {
  font-size: 0.78rem;
  color: #8CD6A8;
}
.lcd-range {
  font-size: 0.78rem;
  color: #B4E6C7;
}
.lcd-main {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.lcd-main strong {
  font-size: 1.85rem;
  line-height: 1.1;
  color: #74E3A0;
}
.lcd-main small {
  font-size: 0.86rem;
  color: #B4E6C7;
}
.lcd-sub-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}
.lcd-sub-grid > div > span {
  display: block;
  font-size: 0.74rem;
  color: rgba(226, 245, 233, 0.72);
}
.lcd-sub-grid b {
  display: block;
  margin-top: 2px;
  font-size: 0.86rem;
  color: #FFFFFF;
}

.power-banner-body {
  width: 100%;
  display: grid;
  gap: 4px;
}
.power-banner-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.quote-adjust-box,
.spot-compare-box {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  border: 1px solid var(--line-soft);
  background: var(--surface-soft);
  display: grid;
  gap: 7px;
}
.quote-adjust-head,
.spot-compare-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 0.84rem;
}
.spot-compare-body {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 0.85rem;
  color: var(--ink-2);
}

.action-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.action-grid .btn-orange {
  grid-column: span 2;
}

.compare-basket {
  margin-top: 16px;
}
.compare-table th,
.compare-table td {
  white-space: normal;
}

.market-key-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.market-key-row .input {
  flex: 1;
}
.spot-compare-stack {
  display: grid;
  gap: 8px;
}
.spot-mini-list {
  display: grid;
  gap: 5px;
}
.spot-mini-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--line-soft);
  background: #FFFFFF;
  font-size: 0.8rem;
  color: var(--ink);
  text-align: left;
  transition: border-color 0.14s, background 0.14s;
}
.spot-mini-item:hover {
  border-color: var(--brand);
  background: #F4F9FA;
}
.spot-mini-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.spot-mini-meta {
  flex-shrink: 0;
  color: var(--brand);
  font-weight: 600;
}
.spot-deviation-alert {
  margin-top: 2px;
  padding: 9px 11px;
}
.spot-deviation-body {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 0.82rem;
  line-height: 1.45;
}

.spec-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 28, 36, 0.48);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.spec-modal {
  width: min(620px, 95vw);
  max-height: 88vh;
  background: #FFFFFF;
  border-radius: 14px;
  border: 1px solid #DCE4E8;
  box-shadow: 0 22px 56px rgba(10, 28, 36, 0.24);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.spec-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 20px;
  border-bottom: 1px solid var(--line);
}
.spec-modal-head h3 {
  margin: 0 0 2px;
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--ink);
}
.spec-modal-body {
  padding: 16px 20px;
  overflow-y: auto;
  display: grid;
  gap: 12px;
}
.spec-summary-strip {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 9px;
  background: #F4F8FF;
  border: 1px solid #D5E4FA;
  border-left: 3px solid #2563EB;
  font-size: 0.82rem;
  color: var(--ink-2);
}
.spec-summary-strip.green {
  background: #F2FBF6;
  border-color: #C7EBD6;
  border-left-color: #059669;
}
.spec-summary-strip b {
  font-size: 0.9rem;
  color: var(--ink);
}
.spec-modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--line);
  background: #FAFBFB;
}

@media (max-width: 960px) {
  .builder-grid {
    grid-template-columns: 1fr;
  }
  .builder-right {
    position: static;
  }
}
@media (max-width: 640px) {
  .lcd-sub-grid {
    grid-template-columns: 1fr;
  }
  .action-grid {
    grid-template-columns: 1fr;
  }
  .action-grid .btn-orange {
    grid-column: span 1;
  }
}
</style>
