<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <section class="modal-card settings-modal" role="dialog" aria-modal="true" aria-label="系统设置">
      <div class="card-h">
        <div>
          <b>系统设置</b>
          <span class="small muted" style="margin-left:10px">按大类归口管理界面习惯、AI 助手、业务税率与备份安全</span>
        </div>
        <button class="drawer-close" type="button" aria-label="关闭" title="关闭 (Esc)" @click="$emit('close')">×</button>
      </div>

      <div class="settings-shell">
        <!-- 左侧 5 大类导航 -->
        <nav class="settings-nav" role="tablist" aria-label="设置分类">
          <button :class="['snav-item', { active: activeTab === 'appearance' }]" type="button" @click="activeTab = 'appearance'">外观与习惯</button>
          <button :class="['snav-item', { active: activeTab === 'ai' }]" type="button" @click="activeTab = 'ai'">AI 与联网搜索</button>
          <button :class="['snav-item', { active: activeTab === 'mail' }]" type="button" @click="activeTab = 'mail'">拓客邮箱与口吻</button>
          <button :class="['snav-item', { active: activeTab === 'business' }]" type="button" @click="activeTab = 'business'">业务与税率</button>
          <button :class="['snav-item', { active: activeTab === 'data' }]" type="button" @click="activeTab = 'data'">数据与备份</button>
          <button v-if="cloudMode" :class="['snav-item', { active: activeTab === 'security' }]" type="button" @click="activeTab = 'security'">账号与安全</button>
        </nav>

        <!-- 右侧内容区 -->
        <div class="settings-content">
          <!-- 1. 外观与习惯 -->
          <div v-show="activeTab === 'appearance'" class="settings-pane">
            <div class="settings-group-title">界面与分屏</div>
            <div class="setting-row">
              <div class="setting-copy">
                <strong>界面基准字号</strong>
                <small>实时缩放全平台文字与控件尺寸（12px ~ 18px）</small>
              </div>
              <div class="setting-ctrl">
                <div class="font-control" role="group" aria-label="字体大小调节">
                  <button type="button" title="缩小字号" @click="stepFont(-1)">A-</button>
                  <span class="num">{{ fontSize }}px</span>
                  <button type="button" title="放大字号" @click="stepFont(1)">A+</button>
                </div>
                <select v-model.number="fontSize" class="select select-compact" @change="applyFontSize(fontSize)">
                  <option :value="12">12px（紧凑）</option>
                  <option :value="13">13px（偏小）</option>
                  <option :value="14">14px（标准）</option>
                  <option :value="15">15px（舒适 · 默认）</option>
                  <option :value="16">16px（大号）</option>
                  <option :value="18">18px（超大）</option>
                </select>
              </div>
            </div>

            <div class="setting-row">
              <div class="setting-copy">
                <strong>对外演示隐私模式</strong>
                <small>投屏给客户或外人看时，可切为「隐藏底价与利润」全站自动隐藏上游底价、差价、服务费、同行返佣与净收入</small>
              </div>
              <div class="setting-ctrl">
                <div class="role-pills">
                  <button type="button" :class="{ selected: state.role === 'boss' }" @click="setRole('boss')">全权限（默认）</button>
                  <button type="button" :class="{ selected: state.role !== 'boss' }" @click="setRole('me')">隐藏底价与利润</button>
                </div>
              </div>
            </div>

            <div class="setting-row">
              <div class="setting-copy">
                <strong>微信 / QQ 分屏与快捷协作</strong>
                <small>把窗口拖窄放在微信/QQ 旁即可自动切换分屏排版，无需手动开关</small>
              </div>
              <div class="setting-ctrl" style="gap:6px;flex-wrap:wrap">
                <span class="tag gray num">Ctrl+Shift+V 剪贴板秒录</span>
                <span class="tag gray num">Ctrl+K 全局快搜</span>
                <span class="tag gray num">Esc 关弹层</span>
              </div>
            </div>

            <div class="settings-group-title" style="margin-top:8px">录单默认值</div>
            <div class="setting-row" style="flex-wrap:wrap">
              <div class="setting-copy">
                <strong>默认供应方所在地</strong>
                <small>新建货源时自动继承该地区，可逐条覆盖</small>
              </div>
              <div class="setting-ctrl" style="flex:1;min-width:280px;max-width:460px">
                <RegionPicker v-model="defaultRegion" @update:modelValue="saveRegion" />
              </div>
            </div>
          </div>

          <!-- 2. AI 与联网搜索 -->
          <div v-show="activeTab === 'ai'" class="settings-pane">
            <div class="settings-group-title">
              <span>DeepSeek 接口配置</span>
              <span class="tag" :class="aiState.configured ? 'teal' : 'amber'">{{ aiState.configured ? `已配置 (${aiState.maskedKey})` : '未配置 Key' }}</span>
            </div>
            <p class="small muted" style="margin:0">
              API Key 仅保存在本机/服务器私有目录中（绝不随 Git 提交或暴露到前端）。配置后即可在「粘贴录单」里用 AI 拆单，在「找客鱼塘」对全网抓回的线索做真伪验真，并在「工作台」生成今日策略与回话。
            </p>
            <div v-if="!cloudMode" class="banner amber" style="margin:4px 0">
              <span>当前处于纯浏览器离线模式，需通过平台服务端（如 `http://127.0.0.1:3080`）登录运行才可调用 AI 与联网搜索接口。</span>
            </div>
            <div class="form-grid">
              <label class="field span-2">
                <span>DeepSeek API Key</span>
                <input v-model="aiForm.apiKey" class="input" type="password" :placeholder="aiState.configured ? `已保存（${aiState.maskedKey}），留空表示不修改` : 'sk-...'" />
              </label>
              <label class="field">
                <span>模型选择</span>
                <select v-model="aiForm.model" class="select">
                  <option value="deepseek-chat">deepseek-chat（日常快速 · 推荐）</option>
                  <option value="deepseek-reasoner">deepseek-reasoner（深度推理）</option>
                </select>
              </label>
              <label class="field">
                <span>API 地址</span>
                <input v-model="aiForm.baseUrl" class="input" placeholder="https://api.deepseek.com" />
              </label>
            </div>
            <div class="tax-config-actions">
              <div class="actions">
                <button class="btn btn-sm" type="button" :disabled="aiTesting || !cloudMode" @click="testAiConnection">{{ aiTesting ? '测试中…' : '测试 AI 连通' }}</button>
                <button v-if="aiState.configured" class="btn btn-sm btn-danger" type="button" :disabled="aiSaving" @click="clearAiKey">清除 Key</button>
              </div>
              <button class="btn btn-pri" type="button" :disabled="aiSaving || !cloudMode" @click="saveAiConfig">{{ aiSaving ? '保存中…' : '保存 AI 配置' }}</button>
            </div>
            <div v-if="aiTestResult" class="callout" style="margin-top:4px">{{ aiTestResult }}</div>

            <div class="settings-group-title" style="margin-top:12px">
              <span>全网搜索源（找客鱼塘搜真客 + 算力装机库查行情共用）</span>
              <span class="tag" :class="searchState.provider === 'builtin' || searchState.hasSearchKey ? 'teal' : 'amber'">
                {{ searchState.provider === 'builtin' ? '免密钥直连已就绪' : (searchState.hasSearchKey ? `已配置 ${searchState.provider.toUpperCase()} (${searchState.maskedSearchKey})` : '待填搜索 Key') }}
              </span>
            </div>
            <p class="small muted" style="margin:0">
              默认自带「中国政府采购网直连 + 国内公开网页检索」，无需任何密钥开箱即用；如需进一步加强中文全网社区与企业动态召回，可选配国产「博查 AI 搜索」或 Tavily。
            </p>
            <div class="form-grid">
              <label class="field" :class="{ 'span-2': searchForm.searchProvider === 'builtin' }">
                <span>联网搜索引擎</span>
                <select v-model="searchForm.searchProvider" class="select">
                  <option value="builtin">开箱免密钥直连（官招网 + 国内网页 · 默认推荐）</option>
                  <option value="bocha">博查 AI 中文全网搜索（Bocha · 中文招采增强）</option>
                  <option value="tavily">Tavily 搜索接口</option>
                </select>
              </label>
              <label v-if="searchForm.searchProvider !== 'builtin'" class="field">
                <span>{{ searchForm.searchProvider === 'bocha' ? '博查 API Key (sk-...)' : 'Tavily API Key (tvly-...)' }}</span>
                <input
                  v-model="searchForm.searchApiKey"
                  class="input"
                  type="password"
                  :placeholder="searchState.hasSearchKey ? `已保存（${searchState.maskedSearchKey}），留空表示不修改` : '粘贴搜索 API Key'"
                />
              </label>
            </div>
            <div class="tax-config-actions">
              <div class="actions">
                <button class="btn btn-sm" type="button" :disabled="searchTesting || !cloudMode" @click="testSearchConnection">
                  {{ searchTesting ? '联网实测中…' : '实测联网搜索' }}
                </button>
                <button v-if="searchState.hasSearchKey" class="btn btn-sm btn-danger" type="button" :disabled="searchSaving" @click="clearSearchKey">清除搜索 Key</button>
              </div>
              <button class="btn btn-pri" type="button" :disabled="searchSaving || !cloudMode" @click="saveSearchConfig">
                {{ searchSaving ? '保存中…' : '保存联网搜索配置' }}
              </button>
            </div>
            <div v-if="searchTestResult" class="callout" style="margin-top:4px">{{ searchTestResult }}</div>
          </div>

          <!-- 2.5 AI 拓客发件箱与老板口吻克隆 -->
          <div v-show="activeTab === 'mail'" class="settings-pane">
            <div class="settings-group-title">
              <span>AI 拓客发件箱（支持多邮箱轮换防封 · 密码私有加密隔离）</span>
              <span class="tag" :class="mailConfig.mailboxes.length ? 'teal' : 'amber'">
                {{ mailConfig.mailboxes.length ? `已配 ${mailConfig.mailboxes.length} 个发件箱` : '待添加发件箱' }}
              </span>
            </div>
            <p class="small muted" style="margin:0">
              直连企业邮或授权码邮箱（腾讯/阿里/飞书/网易/QQ/163），默认工作日白天限流发信（单箱每日上限 25 封、随机间隔 3~8 分钟）并每 10 分钟自动盯收件箱。
            </p>
            <div v-if="!cloudMode" class="banner amber" style="margin:4px 0">
              <span>当前处于纯浏览器离线模式，需通过平台服务端登录才可使用发件箱连通测试与自动盯回信。</span>
            </div>

            <div class="form-grid cols-3">
              <label class="field">
                <span>邮箱厂商预设</span>
                <select v-model="newBox.providerId" class="select" @change="applyMailboxPreset(newBox.providerId)">
                  <option v-for="p in mailPresets" :key="p.id" :value="p.id">{{ p.label }}</option>
                  <option value="custom">其他自定义 SMTP / IMAP</option>
                </select>
              </label>
              <label class="field">
                <span>发件人称呼（客户看到的发件名）</span>
                <input v-model="newBox.senderName" class="input" placeholder="如：李总 · 算力直连" />
              </label>
              <label class="field">
                <span>发件邮箱账号 *</span>
                <input v-model="newBox.email" class="input" placeholder="如：bd@yourcompany.com" />
              </label>
              <label class="field">
                <span>客户端授权码 / 密码 *</span>
                <input v-model="newBox.password" class="input" type="password" placeholder="填写邮箱客户端授权码" />
              </label>
              <label class="field">
                <span>SMTP 发信地址 / 端口</span>
                <div style="display:flex;gap:6px">
                  <input v-model="newBox.smtpHost" class="input" placeholder="smtp.exmail.qq.com" style="flex:1;min-width:0" />
                  <input v-model.number="newBox.smtpPort" class="input" type="number" style="width:74px" />
                </div>
              </label>
              <label class="field">
                <span>IMAP 收信地址 / 端口（自动盯回信）</span>
                <div style="display:flex;gap:6px">
                  <input v-model="newBox.imapHost" class="input" placeholder="imap.exmail.qq.com" style="flex:1;min-width:0" />
                  <input v-model.number="newBox.imapPort" class="input" type="number" style="width:74px" />
                </div>
              </label>
            </div>
            <div class="tax-config-actions">
              <div class="actions">
                <button class="btn btn-sm" type="button" :disabled="mailTesting || !newBox.email || !cloudMode" @click="testDraftMailbox">
                  {{ mailTesting ? '实测连接中…' : '一键测连通' }}
                </button>
              </div>
              <button class="btn btn-pri btn-sm" type="button" :disabled="mailSaving || !newBox.email || !newBox.password || !cloudMode" @click="addMailbox">
                + 添加到发件箱池
              </button>
            </div>
            <div v-if="mailTestResult" class="callout" style="margin-top:2px">{{ mailTestResult }}</div>

            <div v-if="mailConfig.mailboxes.length" style="display:grid;gap:6px">
              <div
                v-for="mb in mailConfig.mailboxes"
                :key="mb.id"
                style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card)"
              >
                <div style="min-width:0">
                  <b>{{ mb.email }}</b>
                  <span v-if="mb.senderName" class="small muted" style="margin-left:6px">（{{ mb.senderName }}）</span>
                  <span class="tag teal" style="margin-left:6px">{{ mb.enabled !== false ? '轮换启用中' : '已暂停' }}</span>
                  <div class="small muted">SMTP: {{ mb.smtpHost }}:{{ mb.smtpPort }} · IMAP: {{ mb.imapHost || '未配' }}</div>
                </div>
                <div class="actions">
                  <button class="btn btn-sm" type="button" :disabled="mailTesting" @click="testSavedMailbox(mb.id)">测连通</button>
                  <button class="btn btn-sm btn-danger" type="button" @click="removeMailbox(mb.id)">移除</button>
                </div>
              </div>
            </div>

            <div class="settings-group-title" style="margin-top:8px">
              <span>发信安全阀 & 老板说话风格克隆</span>
              <span class="tag blue">{{ mailConfig.defaultMode === 'full_auto' ? '全自动托管' : '半自动审批（推荐）' }}</span>
            </div>
            <div class="form-grid" style="grid-template-columns:minmax(0,1.55fr) minmax(0,0.9fr)">
              <label class="field">
                <span>默认发信安全模式</span>
                <select v-model="mailConfig.defaultMode" class="select">
                  <option value="semi_auto">半自动审批（AI写好信，勾选放行）</option>
                  <option value="full_auto">全自动托管（审核后直接排期发）</option>
                </select>
              </label>
              <label class="field">
                <span>单箱每日发信上限</span>
                <span class="input-suffix"><input v-model.number="mailConfig.dailyCapPerMailbox" class="input" type="number" min="1" max="50" /><i style="white-space:nowrap">封/天</i></span>
              </label>
            </div>
            <label class="checkline" style="margin-top:-2px">
              <input v-model="mailConfig.autoPollEnabled" type="checkbox" />
              每 10 分钟自动盯收件箱回信（自动识别高意向热复与退订免打扰）
            </label>
            <label class="field">
              <span>老板平时说话原话（粘贴 5~8 句你真实发过的微信/邮件，每行 1 句，AI 写开发信与追客直接学你的语气）</span>
              <textarea
                v-model="bossStyleText"
                class="textarea"
                rows="5"
                placeholder="例如：&#10;王总您好，刚看到你们在看 H200 整机，手头华东刚好有合规专票排期，可以先远程跑脚本测吞吐再定。&#10;价格按含税包电实报，不搞虚的，方便加个微信发你配置单对比下。"
              ></textarea>
            </label>
            <div class="tax-config-actions">
              <span class="small muted">所有外联邮件强制 ≤120 字纯文本，严禁泄露机房真名与拿货底价。</span>
              <button class="btn btn-pri" type="button" :disabled="mailSaving || !cloudMode" @click="saveMailPolicyAndStyle">
                {{ mailSaving ? '保存中…' : '保存发信规则与老板口吻' }}
              </button>
            </div>
          </div>

          <!-- 3. 业务与税率 -->
          <div v-show="activeTab === 'business'" class="settings-pane">
            <div class="settings-group-title">工作台督办规则</div>
            <div class="tax-config-grid">
              <label class="field">低预算线上触达阈值 <span class="input-suffix"><input v-model.number="lowBudgetThreshold" class="input" type="number" min="0" step="1000"><i>元</i></span></label>
              <label class="field">低预算判定口径
                <select v-model="lowBudgetBasis" class="select">
                  <option value="monthly">按月折算预算</option>
                  <option value="total">按合同总预算</option>
                </select>
              </label>
            </div>

            <div class="settings-group-title" style="margin-top:8px">
              <span>业务线默认税率（仅作用于新商机）</span>
              <span class="tag amber">示例值 · 待财务确认</span>
            </div>
            <div class="tax-config-grid">
              <label class="field">服务器租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.serverRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">卡时 / 卡月服务 <span class="input-suffix"><input v-model.number="taxForm.defaults.computeService" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">算力机柜租赁 <span class="input-suffix"><input v-model.number="taxForm.defaults.cabinetRental" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">居间服务费 <span class="input-suffix"><input v-model.number="taxForm.defaults.brokerage" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">公司中介 <span class="input-suffix"><input v-model.number="taxForm.defaults.companyIntermediary" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">个人代开下限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMin" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">个人代开上限 <span class="input-suffix"><input v-model.number="taxForm.defaults.individualWithInvoiceMax" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
            </div>

            <div class="settings-group-title" style="margin-top:8px">企业税负与费用预警</div>
            <div class="tax-config-grid">
              <label class="field">附加税率 <span class="input-suffix"><input v-model.number="taxForm.additionalRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">所得税率 <span class="input-suffix"><input v-model.number="taxForm.incomeTaxRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">印花税率 <span class="input-suffix"><input v-model.number="taxForm.stampRate" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
              <label class="field">纳税人身份
                <select v-model="taxForm.taxpayerType" class="select"><option>一般纳税人</option><option>小规模纳税人</option></select>
              </label>
              <label class="field">中介费用预警阈值 <span class="input-suffix"><input v-model.number="taxForm.intermediaryLimitRatio" class="input" type="number" min="0" step="0.01"><i>%</i></span></label>
            </div>

            <div class="tax-config-actions">
              <span class="small muted">低预算阈值以下线索仅进线上触达队列，不生成电话任务。</span>
              <button class="btn btn-pri" type="button" @click="saveBusiness">保存业务与税率设置</button>
            </div>
          </div>

          <!-- 4. 数据与备份 -->
          <div v-show="activeTab === 'data'" class="settings-pane">
            <div class="settings-group-title">演示数据过滤</div>
            <div class="setting-row">
              <div class="setting-copy">
                <strong>仅看真实业务数据（隐藏演示种子）</strong>
                <small>开启后工作台、需求全表、货源全表、撮合单仅展示你录入的真实数据</small>
              </div>
              <div class="setting-ctrl">
                <button type="button" class="demo-pill" :class="{ 'real-only': state.settings.hideDemo }" @click="toggleHideDemo">
                  <span></span>{{ state.settings.hideDemo ? '已隐藏演示数据' : '当前含演示数据' }}
                </button>
              </div>
            </div>

            <div class="settings-group-title" style="margin-top:8px">本地导出与恢复</div>
            <div class="backup-grid">
              <button class="btn btn-pri" type="button" @click="downloadBackup(false)">导出真实业务备份 (.json)</button>
              <button class="btn" type="button" @click="downloadBackup(true)">导出全量备份（含演示）(.json)</button>
              <button v-if="state.role === 'boss'" class="btn" type="button" @click="downloadCsv">导出财务对账单 (.csv)</button>
              <label class="btn backup-upload">
                从 JSON 备份文件恢复
                <input type="file" accept=".json,application/json" hidden @change="onImportBackup" />
              </label>
              <button v-if="!confirmReset" class="btn btn-danger" type="button" @click="confirmReset = true">清除演示记录</button>
              <div v-else class="confirm-inline">
                <span class="small text-red">确认清除全部演示记录？真实数据不受影响。</span>
                <button class="btn btn-sm" type="button" @click="confirmReset = false">取消</button>
                <button class="btn btn-sm btn-danger" type="button" @click="confirmResetDemo">确认清除</button>
              </div>
            </div>

            <template v-if="cloudMode">
              <div class="settings-group-title" style="margin-top:8px">
                <span>服务器历史快照与空间维护</span>
                <div class="actions">
                  <button class="btn btn-sm" type="button" :disabled="cleaningUploads" @click="cleanupOrphanUploads">{{ cleaningUploads ? '清理中…' : '清理无用旧图' }}</button>
                  <button class="btn btn-sm" type="button" @click="loadBackups">刷新快照列表</button>
                </div>
              </div>
              <div v-if="backupsLoading" class="small muted">正在读取服务器快照…</div>
              <div v-else-if="serverBackups.length" class="backup-list" style="display:grid;gap:6px;max-height:190px;overflow-y:auto">
                <div v-for="b in serverBackups" :key="b.name" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--surface-soft)">
                  <div style="min-width:0">
                    <b style="font-size:.82rem">{{ b.name }}</b>
                    <span class="tag" :class="b.type === 'daily' ? 'teal' : 'gray'" style="margin-left:6px">{{ b.type === 'daily' ? '每日快照' : '滚动快照' }}</span>
                    <div class="small muted">{{ formatBackupTime(b.mtime) }} · {{ Math.max(1, Math.round(b.size / 1024)) }} KB</div>
                  </div>
                  <div v-if="confirmRestoreName === b.name" class="confirm-inline-row">
                    <span class="small text-red">确认恢复？将先备份当前数据</span>
                    <button class="btn btn-sm" type="button" :disabled="restoringBackup" @click="confirmRestoreName = ''">取消</button>
                    <button class="btn btn-sm btn-danger" type="button" :disabled="restoringBackup" @click="restoreBackup(b.name)">{{ restoringBackup ? '恢复中…' : '确认恢复' }}</button>
                  </div>
                  <button v-else class="btn btn-sm btn-danger" type="button" @click="confirmRestoreName = b.name">恢复</button>
                </div>
              </div>
              <div v-else class="small muted">暂无服务器快照（每次云端保存会自动生成）。</div>
            </template>
          </div>

          <!-- 5. 账号与安全（云端模式） -->
          <div v-if="cloudMode" v-show="activeTab === 'security'" class="settings-pane">
            <div class="settings-group-title">修改私有工作台登录密码</div>
            <div class="form-grid cols-3">
              <label class="field">原密码<input v-model="pwForm.oldPassword" class="input" type="password" placeholder="当前密码" /></label>
              <label class="field">新密码<input v-model="pwForm.newPassword" class="input" type="password" placeholder="至少 6 位" /></label>
              <label class="field">确认新密码<input v-model="pwForm.confirmPassword" class="input" type="password" placeholder="再次输入新密码" /></label>
            </div>
            <div class="tax-config-actions">
              <button class="btn btn-danger" type="button" @click="$emit('logout')">退出登录</button>
              <button class="btn btn-pri" type="button" @click="changePassword">更新登录密码</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import RegionPicker from './RegionPicker.vue'

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  initialTab: { type: String, default: 'appearance' },
  cloudMode: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'saved', 'notify', 'reset-demo', 'backup-restored', 'logout'])

const pwForm = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
const serverBackups = ref([])
const backupsLoading = ref(false)
const cleaningUploads = ref(false)
const confirmRestoreName = ref('')
const restoringBackup = ref(false)
async function cleanupOrphanUploads() {
  cleaningUploads.value = true
  try {
    const res = await fetch('/api/uploads/cleanup', { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { emit('notify', data.error || '清理失败'); return }
    const kb = Math.max(0, Math.round(Number(data.freedBytes || 0) / 1024))
    emit('notify', data.removed ? `已清理 ${data.removed} 个无用旧图，释放 ${kb} KB` : '暂无可清理的无用旧图（24 小时内新传图片自动保留）')
  } catch {
    emit('notify', '网络错误，清理失败')
  } finally {
    cleaningUploads.value = false
  }
}
async function loadBackups() {
  if (!props.cloudMode) return
  backupsLoading.value = true
  try {
    const res = await fetch('/api/backups')
    if (res.ok) {
      const data = await res.json()
      serverBackups.value = data.backups || []
    }
  } catch {} finally {
    backupsLoading.value = false
  }
}
async function restoreBackup(name) {
  restoringBackup.value = true
  try {
    const res = await fetch('/api/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { emit('notify', data.error || '快照恢复失败'); return }
    if (data.state && props.api.hydrateFromCloud) {
      props.api.hydrateFromCloud(data.state, data.rev)
    }
    emit('backup-restored', `已从服务器快照「${name}」恢复`)
  } catch {
    emit('notify', '网络错误，快照恢复失败')
  } finally {
    restoringBackup.value = false
    confirmRestoreName.value = ''
  }
}
function formatBackupTime(iso) {
  return iso ? String(iso).replace('T', ' ').slice(0, 19) : ''
}
async function changePassword() {
  if (!pwForm.oldPassword || pwForm.newPassword.length < 6) {
    emit('notify', '请填写原密码且新密码至少 6 位')
    return
  }
  if (pwForm.newPassword !== pwForm.confirmPassword) {
    emit('notify', '两次输入的新密码不一致')
    return
  }
  try {
    const res = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPassword: pwForm.oldPassword, newPassword: pwForm.newPassword })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { emit('notify', data.error || '密码修改失败'); return }
    Object.assign(pwForm, { oldPassword: '', newPassword: '', confirmPassword: '' })
    emit('notify', '登录密码已更新')
  } catch {
    emit('notify', '网络错误，密码修改失败')
  }
}

const normalizeTab = (t) => (t === 'phrases' ? 'ai' : (t || 'appearance'))
const activeTab = ref(normalizeTab(props.initialTab))
const confirmReset = ref(false)
watch(() => props.initialTab, (val) => {
  if (val) activeTab.value = normalizeTab(val)
})
watch(() => [activeTab.value, props.cloudMode], ([tab, cloud]) => {
  if (tab === 'data' && cloud) loadBackups()
  if (tab === 'ai' && cloud) {
    loadAiConfig()
    loadSearchConfig()
  }
  if (tab === 'mail' && cloud) {
    loadMailConfig()
  }
}, { immediate: true })

const mailPresets = ref([
  { id: 'qq_exmail', label: '腾讯企业邮', smtpHost: 'smtp.exmail.qq.com', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imap.exmail.qq.com', imapPort: 993, imapSecure: 'ssl' },
  { id: 'aliyun_exmail', label: '阿里企业邮', smtpHost: 'smtp.qiye.aliyun.com', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imap.qiye.aliyun.com', imapPort: 993, imapSecure: 'ssl' },
  { id: 'feishu_mail', label: '飞书企业邮箱', smtpHost: 'smtp.feishu.cn', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imap.feishu.cn', imapPort: 993, imapSecure: 'ssl' },
  { id: 'netease_exmail', label: '网易企业邮', smtpHost: 'smtphz.qiye.163.com', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imaphz.qiye.163.com', imapPort: 993, imapSecure: 'ssl' },
  { id: 'qq_mail', label: 'QQ 邮箱（授权码）', smtpHost: 'smtp.qq.com', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imap.qq.com', imapPort: 993, imapSecure: 'ssl' },
  { id: '163_mail', label: '163 邮箱（授权码）', smtpHost: 'smtp.163.com', smtpPort: 465, smtpSecure: 'ssl', imapHost: 'imap.163.com', imapPort: 993, imapSecure: 'ssl' }
])
const mailConfig = reactive({
  mailboxes: [],
  defaultMode: 'semi_auto',
  dailyCapPerMailbox: 25,
  autoPollEnabled: true
})
const bossStyleText = ref('')
const newBox = reactive({
  providerId: 'qq_exmail',
  senderName: '',
  email: '',
  password: '',
  smtpHost: 'smtp.exmail.qq.com',
  smtpPort: 465,
  smtpSecure: 'ssl',
  imapHost: 'imap.exmail.qq.com',
  imapPort: 993,
  imapSecure: 'ssl'
})
const mailSaving = ref(false)
const mailTesting = ref(false)
const mailTestResult = ref('')

function applyMailboxPreset(pid) {
  const hit = mailPresets.value.find((p) => p.id === pid)
  if (!hit) return
  newBox.smtpHost = hit.smtpHost
  newBox.smtpPort = hit.smtpPort
  newBox.smtpSecure = hit.smtpSecure
  newBox.imapHost = hit.imapHost
  newBox.imapPort = hit.imapPort
  newBox.imapSecure = hit.imapSecure
}

async function loadMailConfig() {
  if (!props.cloudMode) return
  try {
    const res = await fetch('/api/mail/config')
    if (!res.ok) return
    const data = await res.json().catch(() => ({}))
    if (!data.ok) return
    if (Array.isArray(data.presets) && data.presets.length) mailPresets.value = data.presets
    mailConfig.mailboxes = Array.isArray(data.mailboxes) ? data.mailboxes : []
    mailConfig.defaultMode = data.defaultMode === 'full_auto' ? 'full_auto' : 'semi_auto'
    mailConfig.dailyCapPerMailbox = Number(data.dailyCapPerMailbox) || 25
    mailConfig.autoPollEnabled = data.autoPollEnabled !== undefined ? Boolean(data.autoPollEnabled) : true
    bossStyleText.value = Array.isArray(data.bossStyleSamples) ? data.bossStyleSamples.join('\n') : ''
  } catch {}
}

async function testDraftMailbox() {
  mailTesting.value = true
  mailTestResult.value = ''
  try {
    const res = await fetch('/api/mail/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mailbox: { ...newBox } })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) {
      mailTestResult.value = '连接失败：' + (data.error || '请检查账号、授权码及 SMTP/IMAP 地址')
      return
    }
    mailTestResult.value = `连通测试成功！SMTP 已通${data.imapOk ? ' · IMAP 收件箱已通' : ''} · 耗时 ${data.latencyMs}ms`
  } catch {
    mailTestResult.value = '网络异常，无法连接测通接口'
  } finally {
    mailTesting.value = false
  }
}

async function testSavedMailbox(mailboxId) {
  mailTesting.value = true
  mailTestResult.value = ''
  try {
    const res = await fetch('/api/mail/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mailboxId })
    })
    const data = await res.json().catch(() => ({}))
    mailTestResult.value = res.ok && data.ok
      ? `已保存发件箱连通正常！SMTP 已通${data.imapOk ? ' · IMAP 已通' : ''}（${data.latencyMs}ms）`
      : `连通失败：${data.error || '请检查授权码是否过期'}`
  } catch {
    mailTestResult.value = '网络异常，测试失败'
  } finally {
    mailTesting.value = false
  }
}

async function addMailbox() {
  if (!newBox.email.trim() || !newBox.password.trim()) return
  mailSaving.value = true
  try {
    const nextBoxes = [...mailConfig.mailboxes, { ...newBox, email: newBox.email.trim(), enabled: true }]
    const res = await fetch('/api/mail/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mailboxes: nextBoxes })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) { emit('notify', data.error || '保存发件箱失败'); return }
    mailConfig.mailboxes = data.mailboxes || []
    newBox.email = ''
    newBox.password = ''
    emit('notify', '发件箱已安全保存并加入轮换池')
  } finally {
    mailSaving.value = false
  }
}

async function removeMailbox(id) {
  mailSaving.value = true
  try {
    const nextBoxes = mailConfig.mailboxes.filter((m) => m.id !== id)
    const res = await fetch('/api/mail/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mailboxes: nextBoxes })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      mailConfig.mailboxes = data.mailboxes || []
      emit('notify', '已从发件箱池移除')
    }
  } finally {
    mailSaving.value = false
  }
}

async function saveMailPolicyAndStyle() {
  mailSaving.value = true
  try {
    const samples = bossStyleText.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 10)
    const res = await fetch('/api/mail/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        defaultMode: mailConfig.defaultMode,
        dailyCapPerMailbox: mailConfig.dailyCapPerMailbox,
        autoPollEnabled: mailConfig.autoPollEnabled,
        bossStyleSamples: samples
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) { emit('notify', data.error || '保存发信规则失败'); return }
    emit('notify', `发信规则与老板口吻（${samples.length} 句原话）已保存`)
  } finally {
    mailSaving.value = false
  }
}

const aiState = reactive({ configured: false, maskedKey: '', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' })
const aiForm = reactive({ apiKey: '', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' })
const aiSaving = ref(false)
const aiTesting = ref(false)
const aiTestResult = ref('')

const searchState = reactive({ provider: 'builtin', hasSearchKey: false, maskedSearchKey: '' })
const searchForm = reactive({ searchProvider: 'builtin', searchApiKey: '' })
const searchSaving = ref(false)
const searchTesting = ref(false)
const searchTestResult = ref('')

async function loadSearchConfig() {
  if (!props.cloudMode) return
  try {
    const res = await fetch('/api/market/prices')
    if (!res.ok) return
    const data = await res.json()
    searchState.provider = data.searchProvider || 'builtin'
    searchState.hasSearchKey = Boolean(data.hasSearchKey)
    searchState.maskedSearchKey = data.maskedSearchKey || ''
    searchForm.searchProvider = searchState.provider
  } catch {}
}

async function saveSearchConfig() {
  searchSaving.value = true
  searchTestResult.value = ''
  try {
    const payload = { searchProvider: searchForm.searchProvider }
    if (searchForm.searchApiKey.trim()) payload.searchApiKey = searchForm.searchApiKey.trim()
    const res = await fetch('/api/market/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { emit('notify', data.error || '联网搜索配置保存失败'); return }
    searchState.provider = data.searchProvider || 'builtin'
    searchState.hasSearchKey = Boolean(data.hasSearchKey)
    searchState.maskedSearchKey = data.maskedSearchKey || ''
    searchForm.searchApiKey = ''
    emit('notify', '全网搜索源配置已保存')
  } catch {
    emit('notify', '网络错误，联网搜索配置保存失败')
  } finally {
    searchSaving.value = false
  }
}

async function clearSearchKey() {
  searchSaving.value = true
  searchTestResult.value = ''
  try {
    const res = await fetch('/api/market/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearSearchKey: true })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      searchState.hasSearchKey = false
      searchState.maskedSearchKey = ''
      searchForm.searchApiKey = ''
      if (data.searchProvider) searchState.provider = data.searchProvider
      emit('notify', '已清除搜索 API Key')
    }
  } finally {
    searchSaving.value = false
  }
}

async function testSearchConnection() {
  if (searchForm.searchApiKey.trim() || searchForm.searchProvider !== searchState.provider) {
    await saveSearchConfig()
  }
  searchTesting.value = true
  searchTestResult.value = ''
  try {
    const res = await fetch('/api/market/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '算力服务器 采购公告' })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.ok === false) {
      searchTestResult.value = '联网搜索测试失败：' + (data.error || '暂无返回')
      return
    }
    const chLabel = data.providerLabel || data.providerUsed || data.provider || '免密钥直连'
    const sample = data.sampleTitle || data.items?.[0]?.title || ''
    const firstTitle = sample ? ` · 示例：「${sample.slice(0, 28)}」` : ''
    searchTestResult.value = `联网实测成功！通道：${chLabel} · 耗时 ${data.latencyMs}ms · 抓回有效结果 ${data.count} 条${firstTitle}`
  } catch {
    searchTestResult.value = '网络错误，无法连接本地搜索接口'
  } finally {
    searchTesting.value = false
  }
}

async function loadAiConfig() {
  if (!props.cloudMode) return
  try {
    const res = await fetch('/api/ai/config')
    if (!res.ok) return
    const data = await res.json()
    aiState.configured = Boolean(data.configured)
    aiState.maskedKey = data.maskedKey || ''
    aiState.baseUrl = data.baseUrl || 'https://api.deepseek.com'
    aiState.model = data.model || 'deepseek-chat'
    aiForm.baseUrl = aiState.baseUrl
    aiForm.model = aiState.model
  } catch {}
}
async function saveAiConfig() {
  aiSaving.value = true
  aiTestResult.value = ''
  try {
    const res = await fetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: aiForm.apiKey, baseUrl: aiForm.baseUrl, model: aiForm.model })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { emit('notify', data.error || 'AI 配置保存失败'); return }
    aiState.configured = Boolean(data.configured)
    aiState.maskedKey = data.maskedKey || ''
    aiForm.apiKey = ''
    emit('notify', data.configured ? 'DeepSeek AI 配置已保存' : '配置已保存（尚未填写 Key）')
  } catch {
    emit('notify', '网络错误，保存失败')
  } finally {
    aiSaving.value = false
  }
}
async function clearAiKey() {
  aiSaving.value = true
  aiTestResult.value = ''
  try {
    const res = await fetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearKey: true })
    })
    if (res.ok) {
      aiState.configured = false
      aiState.maskedKey = ''
      aiForm.apiKey = ''
      emit('notify', '已清除 DeepSeek API Key')
    }
  } finally {
    aiSaving.value = false
  }
}
async function testAiConnection() {
  if (aiForm.apiKey.trim()) await saveAiConfig()
  aiTesting.value = true
  aiTestResult.value = ''
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'ping' })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      aiTestResult.value = '测试失败：' + (data.error || '未知错误')
      return
    }
    aiTestResult.value = `连接成功！模型 ${data.model} · 耗时 ${data.latencyMs}ms · 返回：${data.reply}`
  } catch {
    aiTestResult.value = '网络错误，无法连接服务端'
  } finally {
    aiTesting.value = false
  }
}

const taxForm = reactive({ ...props.state.taxConfig, defaults: { ...props.state.taxConfig.defaults } })
const defaultRegion = ref(props.state.settings?.defaultRegion || '')
const netIncomeTarget = ref(Number(props.state.settings?.netIncomeTarget) || 1000000)
const lowBudgetThreshold = ref(Number(props.state.settings?.lowBudgetThreshold ?? 100000))
const lowBudgetBasis = ref(props.state.settings?.lowBudgetBasis || 'monthly')
const fontSize = ref(Number(props.state.settings?.fontSize) || 14)
const quickPhrasesForm = ref(JSON.parse(JSON.stringify(props.state.settings?.quickPhrases?.length ? props.state.settings.quickPhrases : (props.api.DEFAULT_QUICK_PHRASES || []))))

function saveQuickPhrases() {
  const clean = quickPhrasesForm.value
    .map((x, idx) => ({ id: x.id || `qp_${idx}_${Date.now()}`, title: String(x.title || '').trim() || `话术 ${idx + 1}`, content: String(x.content || '').trim() }))
    .filter(x => x.content)
  props.api.saveSettings({ quickPhrases: clean })
  emit('notify', '快捷话术模板已保存')
}
function addQuickPhrase() {
  if (quickPhrasesForm.value.length >= 8) return
  quickPhrasesForm.value.push({ id: `qp_${Date.now()}`, title: '自定义话术', content: '' })
}
function removeQuickPhrase(idx) {
  quickPhrasesForm.value.splice(idx, 1)
  saveQuickPhrases()
}
function resetQuickPhrases() {
  quickPhrasesForm.value = JSON.parse(JSON.stringify(props.api.DEFAULT_QUICK_PHRASES || []))
  saveQuickPhrases()
}

watch(() => props.state.taxConfig, (value) => {
  Object.assign(taxForm, value, { defaults: { ...value.defaults } })
}, { deep: true })

function applyFontSize(size) {
  const clamped = Math.min(18, Math.max(12, Number(size) || 14))
  fontSize.value = clamped
  props.api.saveSettings({ fontSize: clamped })
  emit('notify', `界面字号已调整为 ${clamped}px`)
}
function stepFont(delta) {
  applyFontSize(fontSize.value + delta)
}
function saveRegion(val) {
  props.api.saveSettings({ defaultRegion: val || '' })
  emit('notify', '默认供应方地区已更新')
}
function setRole(role) {
  props.state.role = role
  emit('notify', role === 'boss' ? '已切换为全权限模式' : '已切换为隐私演示模式（隐藏净收入）')
}
function toggleHideDemo() {
  const next = !props.state.settings.hideDemo
  props.api.saveSettings({ hideDemo: next })
  emit('notify', next ? '已切换为仅看真实业务数据' : '已显示含演示数据')
}

function downloadCsv() {
  const csv = props.api.buildFinancialCsv({ includeDemo: !props.state.settings.hideDemo })
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `算力经纪财务对账单-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  emit('notify', '财务对账单 (.csv) 已导出')
}

function downloadBackup(includeDemo) {
  const payload = props.api.exportBackupData({ includeDemo })
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `算力撮合备份-${includeDemo ? '全量' : '真实业务'}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  emit('notify', includeDemo ? '全量备份已导出' : '真实业务备份已导出')
}

async function onImportBackup(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const summary = props.api.importBackupData(text)
    emit('backup-restored', `已恢复：需求 ${summary.demands}、资源 ${summary.resources}、撮合单 ${summary.deals}、中介 ${summary.intermediaries}`)
    emit('close')
  } catch (error) {
    emit('notify', error.message || '备份恢复失败')
  } finally {
    event.target.value = ''
  }
}

function confirmResetDemo() {
  confirmReset.value = false
  emit('reset-demo')
  emit('close')
}

function saveBusiness() {
  try {
    props.api.changeTaxConfig({
      ...taxForm,
      defaults: { ...taxForm.defaults },
      confirmationStatus: '待财务确认'
    }, { allowInPrivacyMode: true })
    props.api.saveSettings({
      netIncomeTarget: Number(netIncomeTarget.value) || 1000000,
      lowBudgetThreshold: Number(lowBudgetThreshold.value) >= 0 ? Number(lowBudgetThreshold.value) : 100000,
      lowBudgetBasis: lowBudgetBasis.value
    })
    emit('saved', '业务规则与税率设置已保存')
    emit('close')
  } catch (error) {
    emit('notify', error.message || '设置保存失败')
  }
}
</script>

<style scoped>
.settings-modal { width: min(880px, calc(100% - 32px)); height: min(640px, 84vh); display: flex; flex-direction: column; overflow: hidden; padding: 0; }
.settings-modal .card-h { padding: 14px 20px; height: auto; min-height: 52px; flex-wrap: wrap; flex-shrink: 0; }
.settings-shell { display: grid; grid-template-columns: 176px minmax(0, 1fr); flex: 1; min-height: 0; overflow: hidden; }
.settings-nav {
  display: flex; flex-direction: column; gap: 4px; padding: 14px 10px;
  background: #ECF1F6; border-right: 1px solid var(--line); overflow-y: auto;
}
.snav-item {
  width: 100%; text-align: left; padding: 9px 12px; border: 0; border-radius: var(--r-sm);
  background: transparent; color: var(--ink-2); font-size: .88rem; font-weight: 500;
  transition: background 0.12s, color 0.12s;
}
.snav-item:hover { background: rgba(255, 255, 255, 0.6); color: var(--ink); }
.snav-item.active { background: var(--card); color: var(--brand-ink); font-weight: 600; box-shadow: 0 1px 4px rgba(16, 38, 46, 0.10), inset 3px 0 0 var(--brand); }
.settings-content { padding: 18px 22px 24px; background: #F7F9FB; overflow-y: auto; height: 100%; }
.settings-group-title {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: .84rem; font-weight: 600; color: var(--ink-2); padding-bottom: 6px; border-bottom: 1px solid var(--line);
}
.settings-pane { display: grid; gap: 12px; align-content: start; }
@media (max-width: 720px) {
  .settings-modal { height: min(680px, 88vh); }
  .settings-shell { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .settings-nav { flex-direction: row; flex-wrap: wrap; border-right: 0; border-bottom: 1px solid var(--line-soft); }
  .snav-item { width: auto; }
}
.setting-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--card); flex-wrap: wrap; }
.setting-copy { display: grid; gap: 3px; }
.setting-copy strong { font-size: .9rem; font-weight: 600; color: var(--ink); }
.setting-copy small { font-size: .86rem; color: var(--ink-3); }
.setting-ctrl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.font-control { display: inline-flex; align-items: center; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--card); overflow: hidden; }
.font-control button { border: 0; background: transparent; padding: 5px 9px; color: var(--ink-2); font-size: .8rem; font-weight: 600; }
.font-control button:hover { background: var(--surface-tint); color: var(--ink); }
.font-control span { padding: 0 8px; border-left: 1px solid var(--line-soft); border-right: 1px solid var(--line-soft); font-size: .86rem; color: var(--ink-2); }
.select-compact { width: auto; min-width: 132px; }
.role-pills { display: inline-flex; padding: 3px; border-radius: var(--r-sm); background: #E2EAF1; border: 1px solid #CDD9E5; }
.role-pills button { border: 0; border-radius: 6px; background: transparent; color: var(--ink-2); padding: 5px 10px; font-size: .8rem; }
.role-pills button.selected { background: var(--card); color: var(--brand-ink); font-weight: 600; box-shadow: 0 1px 3px rgba(20, 38, 48, .08); }
.demo-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border: 1px solid #FDE68A; border-radius: 6px; background: var(--amber-soft); color: var(--amber); font-size: .82rem; font-weight: 500; }
.demo-pill span { width: 6px; height: 6px; border-radius: 50%; background: var(--amber); }
.demo-pill.real-only { border-color: #CCFBF1; background: var(--teal-soft); color: var(--teal); }
.demo-pill.real-only span { background: var(--teal); }
.backup-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.backup-upload { cursor: pointer; }
.confirm-inline { grid-column: span 2; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 8px 12px; border: 1px solid #FECACA; border-radius: 7px; background: var(--red-soft); }
.confirm-inline-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; padding: 4px 8px; border: 1px solid #FECACA; border-radius: 7px; background: var(--red-soft); flex-shrink: 0; }
.tax-config-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px 12px; }
.tax-config-grid .field { font-size: .86rem; }
.input-suffix { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.input-suffix .input { min-width: 0; }
.input-suffix i { color: var(--ink-3); font-size: .86rem; font-style: normal; }
.tax-config-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; padding-top: 12px; border-top: 1px solid var(--line-soft); }
@media (max-width: 900px) { .tax-config-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .backup-grid { grid-template-columns: 1fr; } .confirm-inline { grid-column: span 1; } }
@media (max-width: 600px) { .tax-config-actions { align-items: flex-start; flex-direction: column; } }
</style>
