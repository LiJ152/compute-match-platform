<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop fp-clean-backdrop" @click.self="$emit('close')">
      <section class="modal-card fp-social-modal" role="dialog" aria-modal="true" aria-label="社媒收客与浏览器插件">
        <div class="card-h fp-sm-head">
          <div>
            <b>社媒收客（小红书 / 知乎 / 贴吧 / B站）</b>
            <div class="small muted" style="margin-top:2px">正常刷帖时用浏览器插件 1 秒收客，或把复制的评论区与公告贴进来自动挑买家</div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="$emit('close')">×</button>
        </div>

        <div class="fp-sm-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'extension'"
            :class="['fp-sm-tab', { active: mode === 'extension' }]"
            @click="mode = 'extension'"
          >浏览器 1 键收客插件（推荐）</button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'paste'"
            :class="['fp-sm-tab', { active: mode === 'paste' }]"
            @click="mode = 'paste'"
          >手工粘贴评论 / 公告筛人</button>
        </div>

        <!-- 模式 A：浏览器插件 3 步连接 -->
        <div v-if="mode === 'extension'" class="fp-sm-body fp-sm-body-ext">
          <div class="fp-ext-banner">
            <strong>为什么用浏览器插件收小红书 / 知乎 / 贴吧？</strong>
            <p class="small muted" style="margin:4px 0 0">
              这些社区都有登录墙和人机验证，后台硬爬会直接封号。装上咱们自带的「算力找客助手」后，你在自己浏览器里正常看帖，点一下右上角按钮就能把当前页所有问卡评论 1 秒送进工作台，安全、不封号、告别复制粘贴。
            </p>
          </div>

          <div class="fp-ext-steps">
            <div class="fp-ext-step">
              <span class="fp-ext-num">1</span>
              <div>
                <b>30 秒装入 Chrome / Edge</b>
                <p class="small muted">打开浏览器地址栏输入 <code>chrome://extensions</code>，开启右上角「开发者模式」，点「加载已解压的扩展程序」，选中项目里的 <code>browser-extension</code> 文件夹即可。</p>
              </div>
            </div>
            <div class="fp-ext-step">
              <span class="fp-ext-num">2</span>
              <div>
                <b>把专属连接码粘进插件</b>
                <p class="small muted">点下方「一键复制专属连接码」，点开浏览器右上角插件图标，贴进连接设置里保存，以后就再也不用填了。</p>
              </div>
            </div>
            <div class="fp-ext-step">
              <span class="fp-ext-num">3</span>
              <div>
                <b>刷到找卡热帖点一下，1 秒进工作台</b>
                <p class="small muted">打开小红书、知乎、贴吧、B站任意找卡热帖，点插件里的「一键抓取本页找卡买家」，自动洗掉水贴送进「待认领新客」。</p>
              </div>
            </div>
          </div>

          <div class="fp-pair-box">
            <div class="fp-pair-row">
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
                一键复制专属连接码
              </button>
              <button type="button" class="btn btn-sm" :disabled="!clipToken" @click="$emit('copy-text', clipToken, '已复制专属收客密钥')">
                仅复制密钥
              </button>
              <button type="button" class="btn btn-sm" @click="$emit('rotate-token')">
                重置密钥
              </button>
            </div>
          </div>

          <div class="fp-direct-row">
            <span class="small muted">顺手去刷找卡热帖：</span>
            <a
              v-for="link in communityLinks"
              :key="link.id"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="fp-comm-pill"
            >{{ link.label }} ↗</a>
          </div>
        </div>

        <!-- 模式 B：手工粘贴评论/招采文本 -->
        <div v-else class="fp-sm-body fp-sm-body-paste">
          <div class="fp-sample-strip">
            <span class="small muted">想先试试效果？填入演示文本（不计入真实周战绩）：</span>
            <button type="button" class="chip-btn" @click="$emit('fill-sample', 'comment')">小红书评论样例</button>
            <button type="button" class="chip-btn" @click="$emit('fill-sample', 'tender')">高校招采公告样例</button>
          </div>

          <textarea
            :value="rawText"
            class="textarea fp-sm-textarea"
            rows="9"
            placeholder="把网页上复制的整段评论区或招标公告直接粘贴到这里……&#10;&#10;系统会自动帮你：&#10;1. 剔除“蹲一个 / 666 / 博主自回”等水贴&#10;2. 同人二次用 AI 识别自动合并补全，绝不生重卡&#10;3. 提取机型、台数、预算和联系电话，直接进入左侧跟进台"
            @input="$emit('update:rawText', $event.target.value)"
          ></textarea>

          <div class="fp-sm-actions">
            <button type="button" class="btn btn-pri" :disabled="aiLoading" @click="$emit('parse-local')">
              立即筛出找卡买家
            </button>
            <button type="button" class="btn" :disabled="aiLoading" @click="$emit('parse-ai')">
              {{ aiLoading ? '正在用 AI 深度识别…' : '用 AI 深度识别' }}
            </button>
            <button v-if="rawText" type="button" class="link-button small" @click="$emit('clear-paste')">清空</button>
          </div>

          <div v-if="lastParseSummary" class="fp-parse-res small">
            <span>{{ lastParseSummary }}</span>
            <button
              v-if="filteredNoise.length"
              type="button"
              class="link-button small"
              @click="showNoise = !showNoise"
            >{{ showNoise ? '收起剔除记录' : `查看被剔除的水贴 (${filteredNoise.length})` }}</button>
          </div>

          <div v-if="showNoise && filteredNoise.length" class="fp-noise-list small">
            <div v-for="(n, idx) in filteredNoise" :key="idx" class="fp-noise-item">
              <span class="tag gray">{{ n.reason }}</span>
              <b>{{ n.nickname }}</b>
              <span class="muted">{{ n.text }}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { buildCommunityDirectLinks } from '../data.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialMode: { type: String, default: 'extension' },
  clipToken: { type: String, default: '' },
  clipTokenMasked: { type: String, default: '' },
  rawText: { type: String, default: '' },
  aiLoading: { type: Boolean, default: false },
  lastParseSummary: { type: String, default: '' },
  filteredNoise: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'close',
  'copy-text',
  'rotate-token',
  'update:rawText',
  'fill-sample',
  'parse-local',
  'parse-ai',
  'clear-paste'
])

const mode = ref(props.initialMode || 'extension')
const showNoise = ref(false)
const serverOrigin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5180'))
const communityLinks = computed(() => buildCommunityDirectLinks(''))

watch(() => props.open, (val) => {
  if (val) {
    mode.value = props.initialMode || 'extension'
    showNoise.value = false
  }
})

function onKeydown(e) {
  if (props.open && e.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

function copyPairCode() {
  if (!props.clipToken) return
  const code = `${serverOrigin.value}|${props.clipToken}`
  emit('copy-text', code, '已复制专属连接码，打开浏览器右上角「算力找客助手」粘贴保存即可')
}
</script>

<style scoped>
.fp-clean-backdrop {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.fp-social-modal {
  width: min(680px, calc(100vw - 32px));
  height: min(560px, calc(100vh - 48px));
  min-height: min(560px, calc(100vh - 48px));
  max-height: min(560px, calc(100vh - 48px));
  box-sizing: border-box;
  overflow: hidden;
  transform: none;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 12px;
}
.fp-sm-head {
  padding: 0 0 10px;
  margin: 0;
  background: transparent;
}
.fp-sm-tabs {
  display: inline-flex;
  padding: 4px;
  border-radius: 10px;
  background: #E8EFF4;
  gap: 4px;
  width: fit-content;
}
.fp-sm-tab {
  border: 0;
  background: transparent;
  padding: 7px 14px;
  border-radius: 7px;
  font-size: 0.88rem;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
}
.fp-sm-tab.active {
  background: #FFFFFF;
  color: var(--brand-ink);
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(15, 36, 46, 0.10);
}
.fp-sm-body {
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  padding-right: 2px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.fp-ext-banner {
  padding: 12px 14px;
  border-radius: 10px;
  background: #F1F8FB;
  border: 1px solid #CCE0EC;
}
.fp-ext-steps {
  display: grid;
  gap: 8px;
}
.fp-ext-step {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid #DCE6EE;
}
.fp-ext-step p {
  margin: 3px 0 0;
  line-height: 1.5;
}
.fp-ext-num {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: var(--brand);
  color: #FFFFFF;
  font-size: 0.82rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.fp-pair-box {
  padding: 12px 14px;
  border-radius: 11px;
  background: #F8FAFC;
  border: 1px solid #D5E2EC;
  display: grid;
  gap: 10px;
}
.fp-pair-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.fp-pair-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-direct-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px dashed #DCE6EF;
}
.fp-comm-pill {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--brand-ink);
  background: #EEF6FA;
  border: 1px solid #CFE0EA;
  padding: 4px 10px;
  border-radius: 999px;
  text-decoration: none;
}
.fp-comm-pill:hover {
  border-color: var(--brand);
  background: #E2F1F7;
}
.fp-sample-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 9px;
  background: #F4F8FB;
  border: 1px solid #E1EAF1;
}
.fp-sm-textarea {
  flex: 1 1 180px;
  min-height: 150px;
  resize: none;
  line-height: 1.65;
}
.fp-sm-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fp-parse-res {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  background: #EFF7FA;
  border: 1px solid #D2E6EE;
  color: var(--brand-ink);
}
.fp-noise-list {
  max-height: 130px;
  overflow-y: auto;
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #FAFBFB;
  border: 1px dashed #D8E1E6;
}
.fp-noise-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.chip-btn {
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid #D4E0EA;
  background: #FFFFFF;
  color: var(--ink-2);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
}
.chip-btn:hover {
  border-color: var(--brand);
  color: var(--brand-ink);
}
</style>
