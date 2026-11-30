<template>
  <section class="page spec-builder-page">
    <!-- 顶部工具提示条 -->
    <div class="page-toolbar-head">
      <span class="page-toolbar-hint">按谈单场景一键配单，自动核算整机配置、显存池、大模型适配度与含税/电费参考报价。</span>
      <div class="page-head-actions">
        <button class="btn btn-sm" type="button" @click="$emit('navigate', 'match')">撮合大厅</button>
        <button class="btn btn-sm" type="button" @click="$emit('navigate', 'resources')">货源全表</button>
      </div>
    </div>

    <!-- 1. 顶部「谈单场景一键配单」预设条 -->
    <div class="preset-strip card">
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

    <!-- 主体双栏：左选配台 + 右粘性结算卡 -->
    <div class="builder-grid">
      <!-- ==================== 左栏：自助选配台 ==================== -->
      <div class="builder-left stack">
        <!-- 卡片一：算力卡型选择 -->
        <section class="card">
          <div class="card-h">
            <div class="head-inline">
              <b>1. 选择主卡型号</b>
              <span class="muted">共 {{ filteredModels.length }} 款标准基准机型</span>
            </div>
            <div class="category-tabs" role="tablist" aria-label="算力卡分类">
              <button
                v-for="cat in ['全部', 'GPU', 'NPU']"
                :key="cat"
                :class="['qv-pill', { active: categoryFilter === cat }]"
                type="button"
                @click="categoryFilter = cat"
              >
                {{ cat }}
              </button>
            </div>
          </div>
          <div class="card-body">
            <div class="model-grid">
              <button
                v-for="m in filteredModels"
                :key="m.key"
                type="button"
                :class="['model-card', { active: form.modelKey === m.key }]"
                @click="selectModel(m.key)"
              >
                <div class="model-card-top">
                  <strong class="model-name">{{ m.model }}</strong>
                  <span v-if="m.isCustomBenchmark" class="tag amber custom-badge">自定义行情</span>
                  <span v-else class="tag gray">{{ m.category || 'GPU' }}</span>
                </div>
                <div class="model-specs num">
                  <span>{{ m.vramGb }}GB 显存/卡</span>
                  <span class="muted">·</span>
                  <span>{{ m.interconnect || 'PCIe' }}</span>
                </div>
                <div class="model-scene">{{ m.sceneHint || '通用 AI 训练与推理' }}</div>
              </button>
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
                  <option value="">不限 / 主流一线整机</option>
                  <option v-for="b in SERVER_BRANDS" :key="b" :value="b">{{ b }}</option>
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
                  v-for="cnt in [1, 2, 4, 8]"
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

            <!-- 整机硬件配置清单 -->
            <div class="spec-box">
              <div class="sub-label">整机硬件配置清单</div>
              <div class="spec-list">
                <div v-for="(item, idx) in result.specItems" :key="idx" class="spec-row">
                  <span class="spec-k">{{ item.label }}</span>
                  <span class="spec-v">{{ item.value }}</span>
                </div>
              </div>
            </div>

            <!-- 暗墨 LCD 核心价格区 -->
            <div class="lcd-screen price-lcd">
              <div class="lcd-top">
                <span class="lcd-caption">市场参考月租（{{ result.taxLabel }} · {{ form.hostingMode === 'bare_metal' ? '裸机托管' : '机房全包' }}）</span>
                <span class="lcd-range num">参考区间 {{ money(result.unitMonthlyRange?.[0]) }} ~ {{ money(result.unitMonthlyRange?.[1]) }}/台</span>
              </div>
              <div class="lcd-main num">
                <strong>{{ money(result.unitMonthly) }}</strong>
                <small>/ 台 / 月</small>
              </div>
              <div class="lcd-sub-grid num">
                <div>
                  <span>{{ form.machineCount }} 台月租合计</span>
                  <b>{{ money(result.totalMonthly) }}/月</b>
                </div>
                <div>
                  <span>折单卡月租 / 卡时</span>
                  <b>{{ money(result.perCardMonthly) }} · ¥{{ Number(result.perCardHourly || 0).toFixed(2) }}/h</b>
                </div>
                <div>
                  <span>{{ form.rentMonths }} 个月合同预算</span>
                  <b>{{ money(result.contractTotal) }}</b>
                </div>
              </div>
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
              <div v-if="matchingSpotStats.count > 0" class="spot-compare-body">
                <span>
                  库内同型有效货源 <b class="num">{{ matchingSpotStats.count }}</b> 批（共 <b class="num">{{ matchingSpotStats.totalMachines }}</b> 台）
                </span>
                <span class="num">
                  市场参考 <b>{{ money(result.unitMonthly) }}</b> vs 库内最低 <b class="text-teal">{{ matchingSpotStats.minPrice ? money(matchingSpotStats.minPrice) : '待报价' }}</b>
                </span>
              </div>
              <div v-else class="small muted">
                当前货源库暂无同型号有效上架机房，可直接点击下方「一键建机房货源」录入。
              </div>
            </div>

            <!-- 底部 5 个动作按钮 -->
            <div class="action-grid">
              <button class="btn" type="button" @click="copyShareText">复制配置单发微信</button>
              <button class="btn btn-orange" type="button" @click="openQuoteModal">生成高清报价图</button>
              <button class="btn" type="button" @click="addToCompareBasket">加入对比篮 ({{ compareBasket.length }}/3)</button>
              <button class="btn btn-pri" type="button" @click="createDemandFromSpec">一键建客户需求</button>
              <button class="btn" type="button" @click="createResourceFromSpec">一键建机房货源</button>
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
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import {
  RIG_SCENARIO_PRESETS,
  getMergedBenchmarks,
  estimateRigPrice,
  buildRigShareText,
  buildRigCompareText
} from '../store/spec-kb.js'
import { SERVER_BRANDS } from '../store/catalog.js'
import CustomerQuoteModal from '../components/CustomerQuoteModal.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify'])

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

const categoryFilter = ref('全部')
const activePresetId = ref('')
const showQuoteModal = ref(false)
const compareBasket = ref([])

// 合并内置基准 + 老板在线维护行情
const customBenchmarksMap = computed(() => props.state?.settings?.specBenchmarks || props.state?.specBenchmarks || {})
const benchmarkList = computed(() => getMergedBenchmarks(customBenchmarksMap.value))

const filteredModels = computed(() => {
  if (categoryFilter.value === '全部') return benchmarkList.value
  return benchmarkList.value.filter(m => (m.category || 'GPU') === categoryFilter.value)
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

// 本库真实现货对照（严格遵循 hideDemo）
const matchingSpotStats = computed(() => {
  const hideDemo = Boolean(props.state?.settings?.hideDemo)
  const targetModel = (selectedBenchmark.value?.model || '').toLowerCase()
  const keyword = targetModel.split(/\s+/)[0] || ''

  const matched = (props.state?.resources || []).filter((r) => {
    if (hideDemo && r.isDemo) return false
    if (r.listingStatus === '下架' || r.stockStatus === '已过期' || r.stockStatus === '暂不可用') return false
    const modelText = `${r.modelText || ''} ${r.model || ''} ${r.customModel || ''}`.toLowerCase()
    return keyword && modelText.includes(keyword)
  })

  let minPrice = 0
  let totalMachines = 0
  matched.forEach((r) => {
    totalMachines += Number(r.rentableMachines || 0)
    const quotes = [...(r.quotes || [])].reverse()
    const validQ = quotes.find(q => !q.supersededAt && q.status !== '已被新版本取代' && q.status !== '已过期' && Number(q.amount) > 0)
    if (validQ) {
      const amt = Number(validQ.amount)
      if (!minPrice || amt < minPrice) minPrice = amt
    }
  })
  return { count: matched.length, totalMachines, minPrice }
})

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
  deliveryMode: '3天内交付',
  paymentMethod: '押一付一',
  minRentalUnit: '1 台',
  rentTerm: `${form.rentMonths} 个月`,
  trialSupported: true,
  siteVisitAllowed: true,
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

function createDemandFromSpec() {
  if (!props.api?.saveDemand) return emit('notify', '缺少保存需求接口')
  try {
    const modelName = selectedBenchmark.value?.model || form.modelKey
    const saved = props.api.saveDemand({
      customerName: `选配客户 · ${modelName}`,
      source: '手动',
      serviceType: form.hostingMode === 'bare_metal' ? '裸金属整机' : '服务器租赁',
      category: selectedBenchmark.value?.category || 'GPU',
      modelText: modelName,
      vram: `${selectedBenchmark.value?.vramGb || ''}G`,
      machineCount: form.machineCount,
      cardsPerMachine: result.value.effectiveCardsPerMachine,
      totalCards: result.value.totalCards,
      rentMonths: form.rentMonths,
      budget: effectiveCustomerPrice.value * form.machineCount,
      budgetPeriod: '月',
      budgetTaxIncluded: form.taxMode === 'untaxed' ? '未税' : '含税',
      invoiceRequirement: form.taxMode === 'untaxed' ? '无需发票' : '专票',
      networkNeed: form.networkMode === 'eth' ? '单机独立即可' : '需多机高速互联（IB / RoCE）',
      purpose: selectedBenchmark.value?.sceneHint || '由装机选配台一键生成',
      status: '需求确认中',
      isDemo: false
    })
    emit('notify', '已一键创建客户需求，正在跳转详情')
    emit('navigate', 'demand-detail', saved.id)
  } catch (e) {
    emit('notify', e?.message || '创建需求失败')
  }
}

function createResourceFromSpec() {
  if (!props.api?.saveResource) return emit('notify', '缺少保存货源接口')
  try {
    const modelName = selectedBenchmark.value?.model || form.modelKey
    const today = new Date().toISOString().slice(0, 10)
    const validUntil = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
    props.api.saveResource({
      supplierName: `${form.serverBrand || '合作'}机房 · ${modelName}`,
      sourceTier: '一手直签',
      serviceType: form.hostingMode === 'bare_metal' ? '裸金属整机' : '服务器租赁',
      category: selectedBenchmark.value?.category || 'GPU',
      machineBrand: form.serverBrand || '其他',
      modelText: modelName,
      vram: `${selectedBenchmark.value?.vramGb || ''}G`,
      cardsPerMachine: result.value.effectiveCardsPerMachine,
      rentableMachines: form.machineCount,
      rentableCards: result.value.totalCards,
      minRentalUnit: '1 台',
      rentTerm: `${form.rentMonths} 个月起`,
      clusterNetwork: NETWORK_OPTIONS.find(n => n.value === form.networkMode)?.label || '待确认',
      machineSpec: specMapByLabel.value,
      listingStatus: '上架',
      stock: { qty: form.machineCount, confirmedAt: today, validUntil, note: '由装机选配台一键建档' },
      quotes: [{
        id: props.api.makeId ? props.api.makeId('quote_') : `quote_${Date.now()}`,
        version: 1,
        amount: Math.round(result.value.unitMonthly || 0),
        unit: '元 / 台 / 月',
        priceMode: form.taxMode === 'untaxed' ? '未税' : '含税',
        invoiceType: form.taxMode === 'untaxed' ? '待补' : '专票',
        validUntil,
        createdAt: new Date().toISOString()
      }],
      isDemo: false
    })
    emit('notify', '已一键创建机房货源，正在跳转货源全表')
    emit('navigate', 'resources')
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
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  margin-bottom: 16px;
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

.builder-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(360px, 0.95fr);
  gap: 16px;
  align-items: start;
}
.builder-right {
  position: sticky;
  top: 78px;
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
.category-tabs {
  display: flex;
  gap: 6px;
}

.model-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}
.model-card {
  display: grid;
  gap: 5px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--card);
  text-align: left;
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
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.model-name {
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--ink);
}
.custom-badge {
  font-size: 0.72rem;
  min-height: 20px;
  padding: 1px 7px;
}
.model-specs {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.82rem;
  color: var(--brand-ink);
  font-weight: 500;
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
.lcd-sub-grid span {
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

@media (max-width: 1120px) {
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
