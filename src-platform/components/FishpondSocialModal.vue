<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop fp-clean-backdrop" @click.self="$emit('close')">
      <section class="modal-card fp-intake-modal" role="dialog" aria-modal="true" aria-label="收入上游机房与下游客户">
        <!-- 顶部：标题 + 上下游角色切换 -->
        <div class="card-h fp-im-head">
          <div>
            <b>{{ activeRole === 'upstream' ? '收上游机房 / 算力中心资源' : '收下游找卡客户' }}</b>
            <div class="small muted" style="margin-top:2px">
              {{ activeRole === 'upstream'
                ? '粘贴放盘/评论/群聊直接提取，或切到「去平台找源」直达 30 个入口'
                : '粘贴社媒评论、招采公告或群聊洗客，也可用插件刷帖一键收' }}
            </div>
          </div>
          <div class="fp-im-head-right">
            <div class="fp-im-role-seg" role="tablist" aria-label="收录方向">
              <button
                type="button"
                role="tab"
                :aria-selected="activeRole === 'upstream'"
                :class="['fp-im-role-btn', { active: activeRole === 'upstream' }]"
                @click="setRole('upstream')"
              >收上游机房</button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeRole === 'downstream'"
                :class="['fp-im-role-btn', { active: activeRole === 'downstream' }]"
                @click="setRole('downstream')"
              >收下游客户</button>
            </div>
            <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
          </div>
        </div>

        <!-- 清晰 3 任务页签：默认直接落「粘贴/导入」，零滚动一屏全可见 -->
        <div class="fp-im-nav" role="tablist" aria-label="收录方式切换">
          <button
            type="button"
            role="tab"
            :aria-selected="modalTab === 'paste'"
            :class="['fp-im-nav-btn', { active: modalTab === 'paste' }]"
            @click="modalTab = 'paste'"
          >① 粘贴 / 导入直录</button>
          <button
            type="button"
            role="tab"
            :aria-selected="modalTab === 'platforms'"
            :class="['fp-im-nav-btn', { active: modalTab === 'platforms' }]"
            @click="modalTab = 'platforms'"
          >② 去平台找源（{{ activeRole === 'upstream' ? '30 入口' : '5 社媒' }}）</button>
          <button
            type="button"
            role="tab"
            :aria-selected="modalTab === 'extension'"
            :class="['fp-im-nav-btn', { active: modalTab === 'extension' }]"
            @click="modalTab = 'extension'"
          >③ 浏览器插件 v2.1</button>
        </div>

        <!-- ==================== 页签 ①：粘贴 / 拖入 .txt / 一键读剪贴板 ==================== -->
        <div v-if="modalTab === 'paste'" class="fp-im-panel">
          <div class="fp-im-quick-bar">
            <button type="button" class="btn btn-sm btn-pri-soft" @click="readClipboardAndParse">
              一键读剪贴板并提取
            </button>
            <label class="btn btn-sm fp-file-btn">
              选择群聊 .txt
              <input type="file" accept=".txt,text/plain" multiple hidden @change="onTxtFilesSelected" />
            </label>
            <span class="small muted fp-im-shortcut-tip">支持拖入 .txt 文件 · 按 Ctrl+Enter 快速提取</span>
            <div class="fp-im-quick-right">
              <button
                v-if="activeRole === 'upstream'"
                type="button"
                class="link-button small"
                @click="$emit('fill-sample', 'upstream')"
              >填入体验样例</button>
              <template v-else>
                <button type="button" class="link-button small" @click="$emit('fill-sample', 'comment')">评论样例</button>
                <button type="button" class="link-button small" @click="$emit('fill-sample', 'tender')">招采样例</button>
              </template>
              <button v-if="rawText" type="button" class="link-button small muted" @click="$emit('clear-paste')">清空</button>
            </div>
          </div>

          <div
            :class="['fp-drop-wrap', { dragging: isDragging }]"
            @dragover.prevent="isDragging = true"
            @dragleave.prevent="isDragging = false"
            @drop.prevent="onDropFiles"
          >
            <textarea
              ref="textareaRef"
              :value="rawText"
              class="textarea fp-sm-textarea"
              :placeholder="activeRole === 'upstream'
                ? '直接按 Ctrl+V 粘贴放盘帖、找卡帖评论区或微信群聊天记录（也可把 .txt 文件直接拖进来）……\n\n系统会自动：踢单卡二手/公有云/空壳广告 · 标出配置矛盾与红黄灯 · 自动折算未税 13% 专票价 · 三大运营商默认折叠'
                : '直接按 Ctrl+V 粘贴评论区、招标公告或微信群记录（也可拖入 .txt）……\n\n系统会自动剔除水贴与卖卡同行，提取卡型、台数、预算和联系方式送入下游客户列表'"
              @input="$emit('update:rawText', $event.target.value)"
              @keydown.ctrl.enter.prevent="triggerPrimaryParse"
              @keydown.meta.enter.prevent="triggerPrimaryParse"
            ></textarea>
          </div>

          <div v-if="lastParseSummary" class="fp-parse-res small">
            <span>{{ lastParseSummary }}</span>
            <button
              v-if="filteredNoise.length"
              type="button"
              class="link-button small"
              @click="showNoise = !showNoise"
            >{{ showNoise ? '收起剔除记录' : `查看已过滤 (${filteredNoise.length})` }}</button>
          </div>

          <div v-if="showNoise && filteredNoise.length" class="fp-noise-list small">
            <div v-for="(n, idx) in filteredNoise" :key="idx" class="fp-noise-item">
              <span class="tag gray">{{ n.reason }}</span>
              <b>{{ n.nickname }}</b>
              <span class="muted">{{ n.text }}</span>
            </div>
          </div>

          <!-- 底部固定操作栏：永不被滚动条藏起来 -->
          <div class="fp-im-foot">
            <span class="small muted">
              {{ activeRole === 'upstream' ? '提取后自动进入「找上游机房 · 待核验」' : '提取后自动进入「找下游客户 · 待联系」' }}
            </span>
            <div class="fp-im-foot-btns">
              <button type="button" class="btn" @click="$emit('close')">取消</button>
              <button
                v-if="activeRole === 'upstream'"
                type="button"
                class="btn btn-pri"
                :disabled="!rawText.trim()"
                @click="$emit('parse-upstream')"
              >立即提取上游机房</button>
              <template v-else>
                <button type="button" class="btn" :disabled="aiLoading || !rawText.trim()" @click="$emit('parse-ai')">
                  {{ aiLoading ? 'AI 识别中…' : '用 AI 深度识别' }}
                </button>
                <button type="button" class="btn btn-pri" :disabled="aiLoading || !rawText.trim()" @click="$emit('parse-local')">
                  立即筛出找卡买家
                </button>
              </template>
            </div>
          </div>
        </div>

        <!-- ==================== 页签 ②：去平台找源（按 4 分组切换，一屏清爽不滚动） ==================== -->
        <div v-else-if="modalTab === 'platforms'" class="fp-im-panel">
          <!-- 关键词与快捷卡型 1 行排布 -->
          <div class="fp-im-search-bar">
            <input
              v-model="searchKeyword"
              class="input fp-im-kw-input"
              placeholder="输入卡型或城市（选填），如 H200 / 庆阳 / 4090"
            />
            <div class="fp-im-chips">
              <button
                v-for="chip in quickModels"
                :key="chip"
                type="button"
                :class="['chip-btn', { 'chip-active': searchKeyword === chip }]"
                @click="searchKeyword = searchKeyword === chip ? '' : chip"
              >{{ chip }}</button>
            </div>
          </div>

          <!-- 需求库急缺自动提醒 -->
          <div v-if="activeRole === 'upstream' && demandGaps.length" class="fp-im-gap-strip">
            <span class="small"><b>当前急缺：</b></span>
            <button
              v-for="gap in demandGaps"
              :key="gap.id"
              type="button"
              :class="['chip-btn', 'fp-gap-chip', { 'chip-active': searchKeyword === gap.keyword }]"
              @click="searchKeyword = gap.keyword"
            >{{ gap.label }}</button>
          </div>

          <!-- 上游模式：4 分组胶囊切换，每屏只看当前组 4~6 张大气卡片 -->
          <template v-if="activeRole === 'upstream'">
            <div class="fp-grp-tabs" role="tablist" aria-label="平台渠道分类">
              <button
                v-for="grp in upstreamGroups"
                :key="grp.id"
                type="button"
                :class="['fp-grp-tab', { active: activeGroupId === grp.id }]"
                @click="activeGroupId = grp.id"
              >
                {{ shortGroupLabel(grp.id) }}
                <span class="fp-grp-count">{{ grp.links.length }}</span>
              </button>
            </div>

            <div v-if="currentUpstreamGroup" class="fp-grp-stage">
              <div class="small muted">{{ currentUpstreamGroup.hint }}</div>
              <div class="fp-platform-cards">
                <a
                  v-for="link in currentUpstreamGroup.links"
                  :key="link.id"
                  :href="link.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="fp-platform-card"
                >
                  <div class="fp-pc-top">
                    <strong>{{ link.label }}</strong>
                    <span class="fp-pc-arrow">↗</span>
                  </div>
                  <span class="small muted">{{ link.platform }} · 新标签页直达</span>
                </a>
              </div>
            </div>
          </template>

          <!-- 下游模式：5 社媒直达大卡片 -->
          <div v-else class="fp-grp-stage">
            <div class="small muted">点开对应社区热帖后，配合浏览器插件一键收客，或把评论区复制回「① 粘贴 / 导入直录」</div>
            <div class="fp-platform-cards">
              <a
                v-for="link in communityLinks"
                :key="link.id"
                :href="link.url"
                target="_blank"
                rel="noopener noreferrer"
                class="fp-platform-card"
              >
                <div class="fp-pc-top">
                  <strong>{{ link.label }}</strong>
                  <span class="fp-pc-arrow">↗</span>
                </div>
                <span class="small muted">新标签页打开</span>
              </a>
            </div>
          </div>

          <div class="fp-im-foot">
            <span class="small muted">逛完帖子复制内容后，切回「① 粘贴 / 导入直录」点「一键读剪贴板并提取」</span>
            <button type="button" class="btn btn-sm btn-pri-soft" @click="modalTab = 'paste'">返回粘贴提取 →</button>
          </div>
        </div>

        <!-- ==================== 页签 ③：浏览器插件 v2.1 一键配对 ==================== -->
        <div v-else class="fp-im-panel">
          <div class="fp-pair-card">
            <div class="fp-pair-top">
              <div>
                <strong>浏览器插件 v2.1（刷帖 1 键收上游 / 答疑下游）</strong>
                <div class="small muted" style="margin-top:3px">
                  逛小红书、知乎、贴吧、V2EX、NodeSeek、Hostloc、掘金、闲鱼、1688、脉脉时，评论旁自动挂「+ 收为上游」按钮，点一下直达鱼塘，零封号风险。
                </div>
              </div>
              <span :class="['tag', clipToken ? 'teal' : 'gray']">{{ clipToken ? '密钥已就绪' : '待连接' }}</span>
            </div>

            <div class="fp-pair-meta">
              <div>
                <div class="small muted">当前平台网址</div>
                <b class="num">{{ serverOrigin }}</b>
              </div>
              <div>
                <div class="small muted">专属收客密钥</div>
                <b class="num">{{ clipTokenMasked || '连接后台后自动生成' }}</b>
              </div>
            </div>

            <div class="fp-pair-actions">
              <button type="button" class="btn btn-pri" :disabled="!clipToken" @click="copyPairCode">
                一键复制插件连接码
              </button>
              <button type="button" class="btn" @click="$emit('rotate-token')">重置密钥</button>
            </div>
          </div>

          <div class="fp-ext-steps">
            <div class="fp-ext-step">
              <span class="fp-ext-num">1</span>
              <div class="small">
                <b>安装或刷新升级（30 秒）</b>：地址栏打开 <code>chrome://extensions</code> 开开发者模式，点「加载已解压的扩展程序」选中 <code>browser-extension</code>（已装旧版点刷新即升级 v2.1）。
              </div>
            </div>
            <div class="fp-ext-step">
              <span class="fp-ext-num">2</span>
              <div class="small">
                <b>粘贴连接码保存</b>：点浏览器右上角插件图标，把上方复制的连接码粘进设置保存即可永久生效。
              </div>
            </div>
            <div class="fp-ext-step">
              <span class="fp-ext-num">3</span>
              <div class="small">
                <b>双模式随心切</b>：插件顶部默认「找上游机房」，刷帖点「+ 收为上游」直达鱼塘；切「找下游客户」自动恢复原网页脱敏答疑浮标。
              </div>
            </div>
          </div>

          <div class="fp-im-foot">
            <span class="small muted">装好插件后无需再手动复制粘贴</span>
            <button type="button" class="btn" @click="$emit('close')">完成关闭</button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { buildCommunityDirectLinks, buildUpstreamPlatformLinks } from '../data.js'
import { decodeChatFileBuffer } from '../chatparse.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  role: { type: String, default: 'upstream' },
  clipToken: { type: String, default: '' },
  clipTokenMasked: { type: String, default: '' },
  rawText: { type: String, default: '' },
  aiLoading: { type: Boolean, default: false },
  lastParseSummary: { type: String, default: '' },
  filteredNoise: { type: Array, default: () => [] },
  demandGaps: { type: Array, default: () => [] },
  initialKeyword: { type: String, default: '' },
  initialTab: { type: String, default: 'paste' }
})

const emit = defineEmits([
  'close',
  'update:role',
  'copy-text',
  'rotate-token',
  'update:rawText',
  'fill-sample',
  'parse-upstream',
  'parse-local',
  'parse-ai',
  'clear-paste',
  'notify'
])

const activeRole = ref(props.role === 'downstream' ? 'downstream' : 'upstream')
const modalTab = ref('paste')
const activeGroupId = ref('hard_official')
const searchKeyword = ref('')
const showNoise = ref(false)
const isDragging = ref(false)
const textareaRef = ref(null)

const quickModels = ['H200', 'H100', 'H800', '4090', '昇腾 910B']
const serverOrigin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5180'))
const upstreamGroups = computed(() => buildUpstreamPlatformLinks(searchKeyword.value))
const communityLinks = computed(() => buildCommunityDirectLinks(searchKeyword.value))
const currentUpstreamGroup = computed(() =>
  upstreamGroups.value.find((g) => g.id === activeGroupId.value) || upstreamGroups.value[0] || null
)

function shortGroupLabel(id) {
  return {
    hard_official: '硬核牌照 / 政采',
    hub_gov: '10大枢纽政府名录',
    social: '小红书 / 知乎 / 社媒',
    idc_forum: 'V2EX / IDC 论坛',
    b2b_wx: '白名单 / 公众号 / B2B'
  }[id] || id
}

watch(() => props.open, (val) => {
  if (val) {
    activeRole.value = props.role === 'downstream' ? 'downstream' : 'upstream'
    modalTab.value = props.initialTab === 'platforms' ? 'platforms' : 'paste'
    if (props.initialKeyword) {
      searchKeyword.value = props.initialKeyword
    }
    showNoise.value = false
    if (modalTab.value === 'paste') {
      nextTick(() => textareaRef.value?.focus?.())
    }
  }
})

watch(() => props.role, (val) => {
  if (val === 'upstream' || val === 'downstream') activeRole.value = val
})

function setRole(next) {
  activeRole.value = next
  emit('update:role', next)
}

function triggerPrimaryParse() {
  if (!props.rawText.trim()) return
  if (activeRole.value === 'upstream') emit('parse-upstream')
  else emit('parse-local')
}

async function readClipboardAndParse() {
  try {
    const text = await navigator.clipboard.readText()
    const clean = String(text || '').trim()
    if (!clean) {
      emit('notify', '剪贴板里暂时没有文字，请先复制帖子、评论或群聊内容')
      return
    }
    emit('update:rawText', clean)
    await nextTick()
    if (activeRole.value === 'upstream') emit('parse-upstream')
    else emit('parse-local')
  } catch {
    emit('notify', '浏览器未开放自动读剪贴板权限，请直接在下方框内按 Ctrl+V 粘贴')
    textareaRef.value?.focus?.()
  }
}

async function ingestTxtFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => /\.txt$/i.test(f.name) || f.type === 'text/plain')
  if (!files.length) return
  const parts = []
  for (const f of files.slice(0, 6)) {
    try {
      const buf = await f.arrayBuffer()
      const decoded = decodeChatFileBuffer(new Uint8Array(buf))
      if (decoded?.text) parts.push(decoded.text)
    } catch {}
  }
  if (parts.length) {
    const merged = [props.rawText, ...parts].filter(Boolean).join('\n\n')
    emit('update:rawText', merged)
    emit('notify', `已防乱码读入 ${parts.length} 份聊天记录，按 Ctrl+Enter 或点右下角按钮即可提取`)
  }
}

async function onTxtFilesSelected(event) {
  await ingestTxtFiles(event?.target?.files)
  if (event?.target) event.target.value = ''
}

async function onDropFiles(event) {
  isDragging.value = false
  await ingestTxtFiles(event?.dataTransfer?.files)
}

function onKeydown(e) {
  if (props.open && e.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

function copyPairCode() {
  if (!props.clipToken) return
  const code = `${serverOrigin.value}|${props.clipToken}`
  emit('copy-text', code, '已复制插件连接码，打开浏览器右上角「算力寻源助手」粘贴保存即可')
}
</script>

<style scoped>
.fp-clean-backdrop {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.fp-intake-modal {
  width: min(740px, calc(100vw - 32px));
  max-height: min(680px, calc(100vh - 36px));
  box-sizing: border-box;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 11px;
}
.fp-im-head {
  padding: 0 0 10px;
  margin: 0;
  background: transparent;
  align-items: center;
  gap: 12px;
}
.fp-im-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.fp-im-role-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: #E8EFF4;
  gap: 3px;
}
.fp-im-role-btn {
  border: 0;
  background: transparent;
  padding: 5px 12px;
  border-radius: 6px;
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
}
.fp-im-role-btn.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(15, 36, 46, 0.12);
}
.fp-im-nav {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: #EDF3F7;
}
.fp-im-nav-btn {
  border: 0;
  background: transparent;
  padding: 8px 10px;
  border-radius: 7px;
  font-size: 0.88rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
}
.fp-im-nav-btn.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(15, 36, 46, 0.10);
}
.fp-im-panel {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}
.fp-im-quick-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-im-quick-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}
.fp-im-shortcut-tip {
  font-size: 0.78rem;
}
.fp-file-btn {
  cursor: pointer;
}
.fp-drop-wrap {
  flex: 1 1 220px;
  display: flex;
  border-radius: 10px;
  transition: box-shadow 0.15s ease;
}
.fp-drop-wrap.dragging {
  box-shadow: 0 0 0 2px var(--brand);
}
.fp-sm-textarea {
  width: 100%;
  min-height: 220px;
  resize: none;
  line-height: 1.65;
}
.fp-parse-res {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 11px;
  border-radius: 8px;
  background: #EFF8F5;
  border: 1px solid #C6E6DA;
  color: #135A46;
}
.fp-noise-list {
  display: grid;
  gap: 5px;
  max-height: 92px;
  overflow-y: auto;
  padding: 7px 9px;
  border-radius: 8px;
  background: #F8FAFC;
  border: 1px solid #E2E8F0;
}
.fp-noise-item {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-im-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-im-kw-input {
  flex: 1 1 220px;
  min-height: 36px;
}
.fp-im-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-im-gap-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 7px 10px;
  border-radius: 9px;
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
}
.fp-gap-chip {
  background: #FFFFFF;
  border-color: #F59E0B;
  color: #92400E;
  font-weight: 600;
}
.fp-grp-tabs {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.fp-grp-tab {
  border: 1px solid #D1DFE9;
  background: #F7FAFC;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 6px 13px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.fp-grp-tab.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #FFFFFF;
}
.fp-grp-count {
  font-size: 0.74rem;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(15, 36, 46, 0.08);
}
.fp-grp-tab.active .fp-grp-count {
  background: rgba(255, 255, 255, 0.22);
}
.fp-grp-stage {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  padding-right: 2px;
}
.fp-platform-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}
.fp-platform-card {
  display: grid;
  gap: 4px;
  padding: 11px 13px;
  border-radius: 10px;
  background: #F8FBFD;
  border: 1px solid #D4E3EC;
  text-decoration: none;
  color: var(--ink-1);
  transition: border-color 0.15s ease, background 0.15s ease;
}
.fp-platform-card:hover {
  border-color: var(--brand);
  background: #EAF5F9;
}
.fp-pc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.9rem;
  color: var(--brand-ink);
}
.fp-pc-arrow {
  color: var(--brand);
  font-weight: 700;
}
.fp-pair-card {
  padding: 11px 13px;
  border-radius: 11px;
  background: #F2F9FC;
  border: 1px solid #CCE0EC;
  display: grid;
  gap: 9px;
}
.fp-pair-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.fp-pair-meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 8px;
  background: #FFFFFF;
  border: 1px solid #DCE8F0;
}
.fp-pair-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.fp-ext-steps {
  display: grid;
  gap: 6px;
}
.fp-ext-step {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 7px 10px;
  border-radius: 9px;
  background: #FFFFFF;
  border: 1px solid #DCE6EE;
  line-height: 1.45;
}
.fp-ext-num {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--brand);
  color: #FFFFFF;
  font-size: 0.78rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.fp-im-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid #E5EEF4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-im-foot-btns {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (max-width: 680px) {
  .fp-im-nav {
    grid-template-columns: 1fr;
  }
  .fp-platform-cards, .fp-pair-meta {
    grid-template-columns: 1fr;
  }
}
</style>
