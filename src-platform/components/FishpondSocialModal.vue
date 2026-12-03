<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop fp-clean-backdrop" @click.self="$emit('close')">
      <section class="modal-card fp-intake-modal" role="dialog" aria-modal="true" aria-label="收入上游机房与下游客户">
        <div class="card-h fp-im-head">
          <div>
            <b>{{ activeRole === 'upstream' ? '收上游机房 / 算力中心资源' : '收下游找卡客户' }}</b>
            <div class="small muted" style="margin-top:2px">
              {{ activeRole === 'upstream'
                ? '左侧 1 键直达 12 个平台找机房放盘或评论区源头报价，右侧直接粘贴文字/微信群自动分级'
                : '左侧用浏览器插件或直达社区找卡热帖，右侧粘贴评论区、招采公告或微信群自动洗客' }}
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

        <div class="fp-im-grid">
          <!-- 左栏：1 键直达 12 个找源平台 + 浏览器插件 v2.1 配对 -->
          <div class="fp-im-left">
            <div class="fp-im-sec-title">
              <span>① 选卡型 · 1 键直达平台找源</span>
              <span class="small muted">{{ activeRole === 'upstream' ? '覆盖牌照/政采/社媒/论坛 20 个入口' : '社媒寻租直达' }}</span>
            </div>

            <div v-if="activeRole === 'upstream' && demandGaps.length" class="fp-im-gap-strip">
              <span class="small"><b>当前急缺：</b></span>
              <button
                v-for="gap in demandGaps"
                :key="gap.id"
                type="button"
                :class="['chip-btn', 'fp-gap-chip', { 'chip-active': searchKeyword === gap.keyword }]"
                :title="`需求池有 ${gap.demandCount} 家客户在找，点一下自动填入搜索词`"
                @click="searchKeyword = gap.keyword"
              >{{ gap.label }}</button>
            </div>

            <div class="fp-im-kw-row">
              <input
                v-model="searchKeyword"
                class="input fp-im-kw-input"
                placeholder="输入卡型或城市，如 H200 / 庆阳 / 4090"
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

            <div v-if="activeRole === 'upstream'" class="fp-im-groups">
              <div v-for="grp in upstreamGroups" :key="grp.id" class="fp-im-group">
                <div class="fp-im-group-label">{{ grp.label }}</div>
                <div class="fp-im-links">
                  <a
                    v-for="link in grp.links"
                    :key="link.id"
                    :href="link.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="fp-comm-pill"
                  >{{ link.label }} ↗</a>
                </div>
              </div>
            </div>
            <div v-else class="fp-im-groups">
              <div class="fp-im-group">
                <div class="fp-im-group-label">社媒找卡热帖直达</div>
                <div class="fp-im-links">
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
            </div>

            <!-- 浏览器插件 v2.1 紧凑配对卡 -->
            <div class="fp-pair-box">
              <div class="fp-pair-top">
                <div>
                  <strong>浏览器插件 v2.1（刷帖 1 键收）</strong>
                  <div class="small muted">刷小红书 / 知乎 / V2EX / NodeSeek / 贴吧时点「+ 收为上游」直达鱼塘</div>
                </div>
                <span :class="['tag', clipToken ? 'teal' : 'gray']">{{ clipToken ? '密钥已就绪' : '待连接' }}</span>
              </div>
              <div class="fp-pair-actions">
                <button type="button" class="btn btn-sm btn-pri" :disabled="!clipToken" @click="copyPairCode">
                  复制插件连接码
                </button>
                <button type="button" class="btn btn-sm" @click="$emit('rotate-token')">重置密钥</button>
              </div>
              <details class="fp-ext-help">
                <summary class="small muted">首次安装 / 升级插件指引（30 秒）</summary>
                <div class="small muted fp-ext-help-body">
                  1. 浏览器地址栏打开 <code>chrome://extensions</code> 并开启「开发者模式」；<br />
                  2. 点「加载已解压的扩展程序」选中项目里的 <code>browser-extension</code> 文件夹（已装旧版点刷新即升级 v2.1）；<br />
                  3. 点开插件右上角图标，把上方复制的「连接码」粘进连接设置即可。
                </div>
              </details>
            </div>
          </div>

          <!-- 右栏：粘贴帖子/评论/微信群聊 .txt 直接解析分级 -->
          <div class="fp-im-right">
            <div class="fp-im-sec-title">
              <span>② 粘贴放盘帖 / 评论区 / 微信群聊天</span>
              <label class="btn btn-sm fp-file-btn">
                导入群聊 .txt
                <input type="file" accept=".txt,text/plain" multiple hidden @change="onTxtFilesSelected" />
              </label>
            </div>

            <div class="fp-sample-strip">
              <span class="small muted">快捷体验样例：</span>
              <template v-if="activeRole === 'upstream'">
                <button type="button" class="chip-btn" @click="$emit('fill-sample', 'upstream')">填入上游放盘 + 评论区样例</button>
              </template>
              <template v-else>
                <button type="button" class="chip-btn" @click="$emit('fill-sample', 'comment')">小红书评论样例</button>
                <button type="button" class="chip-btn" @click="$emit('fill-sample', 'tender')">高校招采样例</button>
              </template>
            </div>

            <textarea
              :value="rawText"
              class="textarea fp-sm-textarea"
              rows="11"
              :placeholder="activeRole === 'upstream'
                ? '把小红书/知乎/V2EX/NodeSeek 放盘帖、找卡帖评论区，或微信算力群聊天记录直接粘贴到这里……\n\n系统会自动帮你：\n1. 踢掉单卡二手游戏卡、大厂公有云与无参数空壳广告\n2. 自动区分 🟢疑似一手实盘 / 🔵核心渠道 / ⚪三大运营商（默认折叠）\n3. 遇到「未税价」自动折算 13% 专票含税底价提醒'
                : '把网页上复制的整段评论区、招标公告或微信算力群记录粘贴到这里……\n\n系统会自动剔除水贴与卖卡同行，提取卡型、台数、预算和联系方式送入下游客户列表'"
              @input="$emit('update:rawText', $event.target.value)"
            ></textarea>

            <div class="fp-sm-actions">
              <button
                v-if="activeRole === 'upstream'"
                type="button"
                class="btn btn-pri"
                :disabled="!rawText.trim()"
                @click="$emit('parse-upstream')"
              >立即提取上游机房</button>
              <template v-else>
                <button type="button" class="btn btn-pri" :disabled="aiLoading || !rawText.trim()" @click="$emit('parse-local')">
                  立即筛出找卡买家
                </button>
                <button type="button" class="btn" :disabled="aiLoading || !rawText.trim()" @click="$emit('parse-ai')">
                  {{ aiLoading ? 'AI 识别中…' : '用 AI 深度识别' }}
                </button>
              </template>
              <button v-if="rawText" type="button" class="link-button small" @click="$emit('clear-paste')">清空</button>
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
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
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
  demandGaps: { type: Array, default: () => [] }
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
const searchKeyword = ref('')
const showNoise = ref(false)
const quickModels = ['H200', 'H100', 'H800', '4090', '昇腾 910B']
const serverOrigin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5180'))
const upstreamGroups = computed(() => buildUpstreamPlatformLinks(searchKeyword.value))
const communityLinks = computed(() => buildCommunityDirectLinks(searchKeyword.value))

watch(() => props.open, (val) => {
  if (val) {
    activeRole.value = props.role === 'downstream' ? 'downstream' : 'upstream'
    showNoise.value = false
  }
})

watch(() => props.role, (val) => {
  if (val === 'upstream' || val === 'downstream') activeRole.value = val
})

function setRole(next) {
  activeRole.value = next
  emit('update:role', next)
}

async function onTxtFilesSelected(event) {
  const files = Array.from(event?.target?.files || [])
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
    emit('notify', `已防乱码读入 ${parts.length} 份聊天记录，点下方按钮即可提取`)
  }
  if (event?.target) event.target.value = ''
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
  width: min(920px, calc(100vw - 32px));
  max-height: min(680px, calc(100vh - 40px));
  box-sizing: border-box;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 14px;
}
.fp-im-head {
  padding: 0 0 12px;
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
.fp-im-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 18px;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}
.fp-im-left, .fp-im-right {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.fp-im-sec-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--brand-ink);
}
.fp-im-kw-row {
  display: grid;
  gap: 7px;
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
.fp-im-kw-input {
  min-height: 36px;
}
.fp-im-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fp-im-groups {
  display: grid;
  gap: 9px;
}
.fp-im-group {
  padding: 9px 11px;
  border-radius: 10px;
  background: #F8FBFD;
  border: 1px solid #DFEAF0;
  display: grid;
  gap: 6px;
}
.fp-im-group-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-2);
}
.fp-im-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.fp-comm-pill {
  font-size: 0.81rem;
  font-weight: 600;
  color: var(--brand-ink);
  background: #FFFFFF;
  border: 1px solid #CFE0EA;
  padding: 4px 10px;
  border-radius: 999px;
  text-decoration: none;
  white-space: nowrap;
}
.fp-comm-pill:hover {
  border-color: var(--brand);
  background: #E7F4F8;
}
.fp-pair-box {
  margin-top: auto;
  padding: 10px 12px;
  border-radius: 10px;
  background: #F1F8FB;
  border: 1px solid #CCE0EC;
  display: grid;
  gap: 8px;
}
.fp-pair-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.85rem;
}
.fp-pair-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fp-ext-help summary {
  cursor: pointer;
  user-select: none;
}
.fp-ext-help-body {
  margin-top: 6px;
  line-height: 1.55;
}
.fp-file-btn {
  cursor: pointer;
}
.fp-sample-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  padding: 7px 10px;
  border-radius: 8px;
  background: #F4F8FB;
  border: 1px solid #E1EAF1;
}
.fp-sm-textarea {
  flex: 1 1 200px;
  min-height: 210px;
  resize: vertical;
  line-height: 1.6;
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
  max-height: 110px;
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
@media (max-width: 820px) {
  .fp-im-grid {
    grid-template-columns: 1fr;
  }
}
</style>
