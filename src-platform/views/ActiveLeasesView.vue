<template>
  <section class="page">
    <PageHeader title="在租台账">
      <template #subtitle>
        <b>{{ activeLeases.length }}</b> 单在租 · <b>{{ totalMachines }}</b> 台服务器运行中<template v-if="expiring30Count"> · <b class="text-amber">{{ expiring30Count }}</b> 单 30 天内到期</template>
      </template>
      <template #actions>
        <button class="btn" type="button" @click="exportLeasesCsv">导出表格</button>
        <button class="btn btn-pri" type="button" @click="openBackfillModal">+ 补录在租老单</button>
      </template>
    </PageHeader>

    <!-- 顶部 4 张家底概览卡 -->
    <div class="lease-kpi-grid">
      <div class="card lease-kpi-card">
        <div class="lease-kpi-top">
          <span>在租订单 / 客户</span>
          <span class="tag blue">在租中</span>
        </div>
        <div class="lease-kpi-val num"><RollingNumber :value="activeLeases.length" /> <small>单</small></div>
        <div class="lease-kpi-sub">覆盖 {{ uniqueCustomerCount }} 家在租客户</div>
      </div>
      <div class="card lease-kpi-card">
        <div class="lease-kpi-top">
          <span>在租服务器规模</span>
          <span class="tag gray">运行中</span>
        </div>
        <div class="lease-kpi-val num"><RollingNumber :value="totalMachines" /> <small>台</small></div>
        <div class="lease-kpi-sub">共 {{ totalCards }} 张卡正在跑租期</div>
      </div>
      <button class="card lease-kpi-card clickable" type="button" @click="quickFilter = 'expiring'">
        <div class="lease-kpi-top">
          <span>30天内到期预警</span>
          <span class="tag" :class="expiring30Count ? 'amber' : 'teal'">{{ expiring30Count ? '需跟进' : '无临期' }}</span>
        </div>
        <div class="lease-kpi-val num" :class="expiring30Count ? 'text-amber' : ''"><RollingNumber :value="expiring30Count" /> <small>单</small></div>
        <div class="lease-kpi-sub">{{ urgent7Count ? `其中 ${urgent7Count} 单 7 天内/已到期` : '点击筛选临期订单' }}</div>
      </button>
      <div class="card lease-kpi-card profit-card">
        <div class="lease-kpi-top">
          <span>{{ state.role === 'boss' ? '在租预计税后净赚' : '在租履约状态' }}</span>
          <span class="tag teal">{{ state.role === 'boss' ? '实时测算' : '演示脱敏' }}</span>
        </div>
        <div class="lease-kpi-val num text-teal">
          <RollingNumber v-if="state.role === 'boss'" :value="totalNetIncome" format="money0" />
          <template v-else><RollingNumber :value="activeLeases.length - overdueLeaseCount" /> <small>单正常</small></template>
        </div>
        <div class="lease-kpi-sub">
          <template v-if="state.role === 'boss'">
            {{ totalPendingFee > 0 ? `另有待收分期服务费 ${money0(totalPendingFee)}` : '当前分期服务费已收齐' }} · 按单笔 25% 所得税预估
          </template>
          <template v-else>对外演示已自动隐藏底价、差价与服务费金额</template>
        </div>
      </div>
    </div>

    <!-- 主列表卡片 -->
    <section class="card" style="margin-top:14px">
      <!-- 第一层：快捷状态胶囊栏 -->
      <div class="quick-view-bar" role="tablist" aria-label="在租筛选">
        <button :class="['qv-pill', { active: quickFilter === 'all' }]" type="button" @click="quickFilter = 'all'">全部在租 <span class="qv-count">{{ activeLeases.length }}</span></button>
        <button :class="['qv-pill', { active: quickFilter === 'expiring' }]" type="button" @click="quickFilter = 'expiring'">30天内到期 <span class="qv-count">{{ expiring30Count }}</span></button>
        <button :class="['qv-pill', { active: quickFilter === 'unpaid' }]" type="button" @click="quickFilter = 'unpaid'">待收服务费 <span class="qv-count">{{ unpaidCount }}</span></button>
        <button :class="['qv-pill', { active: quickFilter === 'overdue' }]" type="button" @click="quickFilter = 'overdue'">已到期未退 <span class="qv-count">{{ overdueLeaseCount }}</span></button>
        <button :class="['qv-pill', { active: quickFilter === 'archived' }]" type="button" @click="quickFilter = 'archived'">已归档（续签/退租） <span class="qv-count">{{ archivedLeases.length }}</span></button>
      </div>

      <!-- 第二层：搜索 + 排序 + 实时规模汇总 -->
      <div class="toolbar">
        <input v-model="search" class="input" style="width:240px;max-width:100%" placeholder="搜客户、机房、型号或合同号" aria-label="搜索在租台账" />
        <select v-model="sortBy" class="select" aria-label="排序方式">
          <option value="expiry_asc">按到期最近优先</option>
          <option value="scale_desc">按台数规模优先</option>
          <option value="spread_desc">按月差价优先</option>
        </select>
        <span class="toolbar-spacer"></span>
        <span class="muted small">当前显示 {{ filteredRows.length }} 单 · 共 {{ shownMachines }} 台（{{ shownCards }} 卡）</span>
      </div>

      <!-- 主数据表 -->
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width:22%">客户与在租机器</th>
              <th style="width:20%">所在机房</th>
              <th style="width:22%">租期进度与倒计时</th>
              <th style="width:16%">{{ state.role === 'boss' ? '单价与月差价' : '对客单价' }}</th>
              <th style="width:11%">{{ state.role === 'boss' ? '服务费状态' : '履约状态' }}</th>
              <th style="width:144px;text-align:right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in filteredRows"
              :key="row.deal.id"
              :class="{ demo: row.deal.isDemo }"
              style="cursor:pointer"
              @click="$emit('navigate', 'deal-detail', row.deal.id)"
            >
              <!-- 1. 客户与在租机器 -->
              <td>
                <div class="cell-title-row">
                  <button class="row-title-btn" type="button" :title="row.customerName" @click.stop="$emit('navigate', 'deal-detail', row.deal.id)">{{ row.customerName }}</button>
                  <button v-if="row.customerName !== '客户待补'" class="mini-pill-link" type="button" @click.stop="$emit('open-profile', { company: row.customerName })">全貌</button>
                  <span v-if="row.deal.parentDealId" class="tag blue">续租</span>
                  <span v-if="row.deal.leaseState === 'renewed'" class="tag gray">已转二期</span>
                  <span v-else-if="row.deal.leaseState === 'retired'" class="tag gray">已退租</span>
                </div>
                <div class="row-sub" :title="`${row.specText} · ${row.machines} 台（${row.cards} 卡）`">{{ row.specText }} · {{ row.machines }} 台（{{ row.cards }} 卡）</div>
              </td>

              <!-- 2. 所在机房 -->
              <td>
                <div class="cell-title-row">
                  <strong class="row-title-text" :title="row.supplierName">{{ row.supplierName }}</strong>
                  <button v-if="row.supplierName !== '机房待补'" class="mini-pill-link" type="button" @click.stop="$emit('open-profile', { company: row.supplierName })">全貌</button>
                  <span v-if="row.highCredit" class="tag teal">高配合</span>
                </div>
                <div class="row-sub" :class="{ 'muted-light': !row.regionText }">{{ row.regionText || '地域未标' }}</div>
              </td>

              <!-- 3. 租期进度与倒计时 -->
              <td @click.stop="openAdjustModal(row)">
                <div v-if="row.leaseEndAt" class="lease-term-cell" title="点击原位调整起止租期">
                  <div class="lease-dates-row">
                    <span class="num small">{{ row.leaseStartAt || '起租待补' }} → {{ row.leaseEndAt }}</span>
                    <span class="edit-pencil" aria-hidden="true">✎</span>
                  </div>
                  <div class="lease-progress-line">
                    <div class="lease-progress-track">
                      <span class="lease-progress-fill" :class="row.progressTone" :style="{ width: row.progressPct + '%' }"></span>
                    </div>
                    <span class="tag compact-tag" :class="row.countdownTone">{{ row.countdownText }}</span>
                  </div>
                </div>
                <div v-else>
                  <button class="act-link" type="button" @click.stop="openAdjustModal(row)">+ 补齐起止租期</button>
                </div>
              </td>

              <!-- 4. 单价与月差价 -->
              <td class="num">
                <div class="price-main">{{ row.customerQuoteText }}</div>
                <div v-if="state.role === 'boss'" class="row-sub">
                  <span>底价 {{ row.upstreamShortText }}</span>
                  <span v-if="row.monthlySpread > 0" class="spread-pos"> · 月差 +{{ money0(row.monthlySpread) }}</span>
                </div>
                <div v-else class="row-sub muted-light">底价与差价已隐藏</div>
              </td>

              <!-- 5. 服务费状态 -->
              <td class="status-cell" @click.stop>
                <span v-if="row.fullySettled" class="tag teal">✓ 账目已清</span>
                <div v-else-if="state.role === 'boss'" style="display:grid;gap:4px;justify-items:start">
                  <span class="small">{{ row.feeProgressText }}</span>
                  <button
                    v-if="row.nextUnpaidNode"
                    class="act-pill"
                    type="button"
                    @click="collectNextNode(row)"
                  >收当期 {{ money0(row.nextUnpaidNode.amount) }}</button>
                  <span v-else-if="row.hasUnsettledIntermediary" class="tag amber">分佣待结</span>
                </div>
                <span v-else class="tag gray">履约进行中</span>
              </td>

              <!-- 6. 操作列（单行紧凑，无截断省略号残影） -->
              <td class="actions-cell" @click.stop>
                <div class="row-ops">
                  <template v-if="!row.isArchived">
                    <button
                      :class="row.isUrgentRenew ? 'act-pri' : 'act-pill'"
                      type="button"
                      @click="openRenewModal(row)"
                    >{{ row.isUrgentRenew ? '谈续租' : '续租' }}</button>
                    <button class="act-link" type="button" @click="copyRenewScript(row)">话术</button>
                    <button
                      class="act-more-btn more-trigger"
                      type="button"
                      aria-label="更多操作"
                      :aria-expanded="menuRow?.deal?.id === row.deal.id"
                      @click="toggleMoreMenu($event, row)"
                    >···</button>
                  </template>
                  <template v-else>
                    <button class="act-pill" type="button" @click="$emit('navigate', 'deal-detail', row.deal.id)">详情</button>
                    <button class="act-link" type="button" @click="expandLease(row)">加卡扩租</button>
                  </template>
                </div>
              </td>
            </tr>
            <tr v-if="!filteredRows.length">
              <td colspan="6" class="empty">
                <strong>{{ quickFilter === 'all' ? '暂无在租订单' : '当前筛选下没有在租记录' }}</strong>
                <div class="small muted" style="margin-top:4px">在谈单子标记「已验收」后会自动进入这里；手头已有在租老客户也可点右上角「＋ 补录在租老单」。</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Teleport 到 body 的行内「···」更多操作菜单（分组 + 红色危险项） -->
    <Teleport to="body">
      <div
        v-if="menuRow"
        ref="menuPopupRef"
        class="lease-more-menu"
        :style="{ top: menuPos.top + 'px', left: menuPos.left + 'px' }"
        @click.stop
      >
        <button class="menu-item" type="button" @click="$emit('navigate', 'fishpond', 'xhs:' + menuRow.deal.id); closeMoreMenu()">生成到期预售小红书图 →</button>
        <button class="menu-item" type="button" @click="$emit('navigate', 'fishpond', 'kw:' + (String(menuRow.specText || '').split(/\s+/)[0] || '')); closeMoreMenu()">去搜同机型接档买家 →</button>
        <div class="menu-divider"></div>
        <button class="menu-item" type="button" @click="openAdjustModal(menuRow); closeMoreMenu()">调整租期 / 台数</button>
        <button class="menu-item" type="button" @click="expandLease(menuRow); closeMoreMenu()">客户加卡扩租</button>
        <button v-if="menuRow.resource" class="menu-item" type="button" @click="openCreditModal(menuRow); closeMoreMenu()">评价机房履约</button>
        <button class="menu-item" type="button" @click="$emit('navigate', 'deal-detail', menuRow.deal.id); closeMoreMenu()">查看完整商机</button>
        <div class="menu-divider"></div>
        <button class="menu-item danger" type="button" @click="openRetireModal(menuRow); closeMoreMenu()">到期退租完结</button>
      </div>
    </Teleport>

    <!-- 弹窗 0：原位调整租期与单价 -->
    <div v-if="adjustRow" class="modal-backdrop" @click.self="adjustRow = null">
      <section class="modal-card" style="width:min(520px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="调整租期与单价">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <div>
            <b>调整租期与单价 · {{ adjustRow.customerName }}</b>
            <div class="small muted">{{ adjustRow.supplierName }} · {{ adjustRow.specText }}</div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="adjustRow = null">×</button>
        </div>
        <div style="display:grid;gap:12px">
          <div class="form-grid cols-3">
            <div class="field"><span>起租日期</span><DatePicker v-model="adj.leaseStartAt" preset="lease" aria-label="起租日期" /></div>
            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span>租期（月）</span>
                <div style="display:flex;gap:3px">
                  <button v-for="m in [3, 6, 12]" :key="m" type="button" class="chip-btn" @click="adj.leaseMonths = m">{{ m }}</button>
                </div>
              </div>
              <input v-model.number="adj.leaseMonths" type="number" min="1" class="input" />
            </div>
            <div class="field">
              <span>预计到期日</span>
              <div class="static-box num">{{ adjLeaseEnd || '—' }}</div>
            </div>
          </div>
          <div class="form-grid">
            <label class="field"><span>在租台数</span><input v-model.number="adj.machines" type="number" min="1" class="input" /></label>
            <label class="field"><span>对客单价（元/台/月）</span><input v-model.number="adj.customerPrice" type="number" min="0" class="input" placeholder="留空不改" /></label>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="adjustRow = null">取消</button>
          <button class="btn btn-pri" type="button" @click="saveAdjustModal">保存调整</button>
        </div>
      </section>
    </div>

    <!-- 弹窗 1：＋ 补录在租老单 -->
    <div v-if="showBackfill" class="modal-backdrop" @click.self="showBackfill = false">
      <section class="modal-card" style="width:min(640px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="补录在租老单">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <div>
            <b>补录在租老单（15 秒建档）</b>
            <div class="small muted">手头已经在跑租期的老客户，直接补录进来盯到期与分期收款</div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="showBackfill = false">×</button>
        </div>
        <div style="display:grid;gap:12px">
          <div class="form-grid">
            <label class="field required">
              <span>客户名称</span>
              <input v-model="bf.customerName" list="bf-customers" class="input" placeholder="如：杭州深算科技有限公司" />
              <datalist id="bf-customers">
                <option v-for="d in state.demands" :key="d.id" :value="d.customerName"></option>
              </datalist>
            </label>
            <label class="field required">
              <span>所在机房 / 供应方</span>
              <input v-model="bf.supplierName" list="bf-suppliers" class="input" placeholder="如：克拉玛依智算运营中心" />
              <datalist id="bf-suppliers">
                <option v-for="r in state.resources" :key="r.id" :value="r.supplierName"></option>
              </datalist>
            </label>
          </div>

          <div class="field">
            <span>显卡型号 / 规格</span>
            <ModelSpecPicker
              v-model="bf.modelText"
              :benchmarks="getMergedBenchmarks(state.settings?.specBenchmarks)"
              :cards-per-machine="bf.cardsPerMachine"
              placeholder="搜型号或直接输入，如：H200 / 5090 / 910B"
              @select="({ cardsPerMachine }) => { if (cardsPerMachine) bf.cardsPerMachine = cardsPerMachine }"
            />
          </div>

          <div class="form-grid cols-4">
            <label class="field"><span>在租台数</span><input v-model.number="bf.machines" type="number" min="1" class="input" /></label>
            <label class="field"><span>单机卡数</span><input v-model.number="bf.cardsPerMachine" type="number" min="1" class="input" /></label>
            <div class="field"><span>起租日期</span><DatePicker v-model="bf.leaseStartAt" preset="lease" aria-label="起租日期" /></div>
            <label class="field"><span>租期（月）</span><input v-model.number="bf.leaseMonths" type="number" min="1" class="input" /></label>
          </div>
          <div class="small muted" style="margin-top:-6px">
            预计到期日：<b>{{ bfLeaseEnd || '填起租日与租期后自动算' }}</b> · 共 {{ (Number(bf.machines) || 1) * (Number(bf.cardsPerMachine) || 8) }} 卡
          </div>

          <div class="form-grid cols-3">
            <label class="field"><span>上游底价（元/台/月）</span><input v-model.number="bf.upstreamPrice" type="number" min="0" class="input" placeholder="选填" /></label>
            <label class="field"><span>对客单价（元/台/月）</span><input v-model.number="bf.customerPrice" type="number" min="0" class="input" placeholder="选填" /></label>
            <label class="field"><span>服务费总额（元）</span><input v-model.number="bf.feeAmount" type="number" min="0" class="input" placeholder="本单居间费" /></label>
          </div>

          <div class="field">
            <span>服务费收款情况</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" :class="['qv-pill', { active: bf.feeMode === 'paid' }]" @click="bf.feeMode = 'paid'">已结清</button>
              <button type="button" :class="['qv-pill', { active: bf.feeMode === 'once' }]" @click="bf.feeMode = 'once'">一次待收</button>
              <button type="button" :class="['qv-pill', { active: bf.feeMode === 'monthly' }]" @click="bf.feeMode = 'monthly'">按月分期收</button>
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showBackfill = false">取消</button>
          <button class="btn btn-pri" type="button" @click="saveBackfillLease">放入在租台账</button>
        </div>
      </section>
    </div>

    <!-- 弹窗 2：一键续租（生成二期续租单） -->
    <div v-if="renewRow" class="modal-backdrop" @click.self="renewRow = null">
      <section class="modal-card" style="width:min(600px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="一键续租">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <div>
            <b>一键续租 · 生成二期续租单</b>
            <div class="small muted">{{ renewRow.customerName }} · {{ renewRow.supplierName }}（{{ renewRow.specText }} × {{ renewRow.machines }} 台）</div>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="renewRow = null">×</button>
        </div>
        <div style="display:grid;gap:12px">
          <div class="banner blue">
            老单会保留「一期已结清 / 已转二期」档案不动，同时自动新建一张关联的二期续租单接续跑租期、单独算二期服务费。
          </div>
          <div class="form-grid cols-3">
            <div class="field"><span>二期起租日</span><DatePicker v-model="rn.startAt" preset="lease" aria-label="二期起租日" /></div>
            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span>续租月数</span>
                <div style="display:flex;gap:4px">
                  <button v-for="m in [3, 6, 12]" :key="m" type="button" class="chip-btn" @click="rn.months = m">{{ m }}月</button>
                </div>
              </div>
              <input v-model.number="rn.months" type="number" min="1" class="input" />
            </div>
            <div class="field">
              <span>新到期日</span>
              <div class="static-box num">{{ rnLeaseEnd || '—' }}</div>
            </div>
          </div>

          <div class="form-grid cols-3">
            <label class="field"><span>上游底价（元）</span><input v-model.number="rn.upstreamPrice" type="number" min="0" class="input" /></label>
            <label class="field"><span>对客单价（元）</span><input v-model.number="rn.customerPrice" type="number" min="0" class="input" /></label>
            <label class="field"><span>二期服务费（元）</span><input v-model.number="rn.feeAmount" type="number" min="0" class="input" /></label>
          </div>

          <div class="field">
            <span>二期服务费收法</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" :class="['qv-pill', { active: rn.planType === 'once' }]" @click="rn.planType = 'once'">一次收齐</button>
              <button type="button" :class="['qv-pill', { active: rn.planType === 'half' }]" @click="rn.planType = 'half'">首付 50% + 尾款</button>
              <button type="button" :class="['qv-pill', { active: rn.planType === 'monthly' }]" @click="rn.planType = 'monthly'">按月收（{{ rn.months }} 期）</button>
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="renewRow = null">取消</button>
          <button class="btn btn-pri" type="button" @click="confirmRenew">确认生成二期续租单 →</button>
        </div>
      </section>
    </div>

    <!-- 弹窗 3：到期退租完结 -->
    <div v-if="retireRow" class="modal-backdrop" @click.self="retireRow = null">
      <section class="modal-card" style="width:min(500px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="到期退租完结">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>到期退租完结 · {{ retireRow.customerName }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" @click="retireRow = null">×</button>
        </div>
        <div style="display:grid;gap:12px">
          <label v-if="retireRow.resource" class="checkline" style="padding:10px 12px;border-radius:8px;background:#F2FBF6;border:1px solid #BCE3CE">
            <input v-model="retireReturnToPool" type="checkbox" />
            <span>这 <b>{{ retireRow.machines }}</b> 台机器已退租空出，同步加回「<b>{{ retireRow.supplierName }}</b>」可租台数并刷新 7 天有效期</span>
          </label>
          <label class="field">
            <span>退租备注（选填）</span>
            <input v-model="retireNote" class="input" placeholder="如：客户项目结束正常退租，无设备损毁" />
          </label>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="retireRow = null">取消</button>
          <button class="btn btn-pri" type="button" @click="confirmRetire">确认退租归档</button>
        </div>
      </section>
    </div>

    <!-- 弹窗 4：评价机房履约 -->
    <div v-if="creditRow" class="modal-backdrop" @click.self="creditRow = null">
      <section class="modal-card" style="width:min(480px,calc(100% - 32px))" role="dialog" aria-modal="true" aria-label="评价机房履约">
        <div class="card-h" style="padding:0 0 12px;margin-bottom:12px">
          <b>评价机房履约 · {{ creditRow.supplierName }}</b>
          <button class="drawer-close" type="button" aria-label="关闭" @click="creditRow = null">×</button>
        </div>
        <div style="display:grid;gap:12px">
          <div class="field">
            <span>交付准时度</span>
            <div style="display:flex;gap:8px">
              <button type="button" :class="['qv-pill', { active: creditForm.deliveryPunctuality === '准时交付' }]" @click="creditForm.deliveryPunctuality = '准时交付'">准时交付</button>
              <button type="button" :class="['qv-pill', { active: creditForm.deliveryPunctuality === '偶有延期' }]" @click="creditForm.deliveryPunctuality = '偶有延期'">偶有延期</button>
            </div>
          </div>
          <div class="field">
            <span>试机与运行稳定性</span>
            <div style="display:flex;gap:8px">
              <button type="button" :class="['qv-pill', { active: creditForm.pocPassRate === '高配合·稳定' }]" @click="creditForm.pocPassRate = '高配合·稳定'">高配合·稳定</button>
              <button type="button" :class="['qv-pill', { active: creditForm.pocPassRate === '曾有掉卡' }]" @click="creditForm.pocPassRate = '曾有掉卡'">曾有掉卡</button>
            </div>
          </div>
          <div class="field">
            <span>开票配合度</span>
            <div style="display:flex;gap:8px">
              <button type="button" :class="['qv-pill', { active: creditForm.invoiceCooperation === '开票配合高' }]" @click="creditForm.invoiceCooperation = '开票配合高'">开票配合高</button>
              <button type="button" :class="['qv-pill', { active: creditForm.invoiceCooperation === '开票较慢' }]" @click="creditForm.invoiceCooperation = '开票较慢'">开票较慢</button>
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="creditRow = null">取消</button>
          <button class="btn btn-pri" type="button" @click="saveCredit">保存评价回档案</button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { formatLocalDate, formatRegionDisplay, getMergedBenchmarks } from '../data.js'
import DatePicker from '../components/DatePicker.vue'
import ModelSpecPicker from '../components/ModelSpecPicker.vue'
import PageHeader from '../components/PageHeader.vue'
import RollingNumber from '../components/RollingNumber.vue'
import { buildLeasesCsv, triggerCsvDownload } from '../store/export-csv.js'

const MODEL_CHIPS = ['H200 8卡', 'H100 8卡', 'H800 8卡', 'A100 8卡', 'RTX 4090 8卡', '昇腾 910B']
const SETTLED_SET = new Set(['已付清', '已支付', '已收付', '已收款', '已结清'])

const props = defineProps({
  state: { type: Object, required: true },
  api: { type: Object, required: true },
  selectedId: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'notify', 'open-profile'])

const quickFilter = ref('all')
const search = ref('')
const sortBy = ref('expiry_asc')
const todayStr = formatLocalDate()

function addDays(dateStr, days) {
  const base = dateStr ? new Date(dateStr + 'T00:00:00') : new Date()
  if (Number.isNaN(base.getTime())) return todayStr
  base.setDate(base.getDate() + days)
  return formatLocalDate(base)
}
function addMonths(dateStr, n) {
  const base = dateStr ? new Date(dateStr + 'T00:00:00') : new Date()
  if (Number.isNaN(base.getTime())) return todayStr
  const d = new Date(base.getFullYear(), base.getMonth() + n, 1)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(base.getDate(), lastDay))
  return formatLocalDate(d)
}
function money0(v) {
  return '¥' + Math.round(Number(v) || 0).toLocaleString('zh-CN')
}
function isLeaseDeal(deal) {
  return deal.status !== '已关闭' && (deal.delivery?.status === '已验收' || Number(deal.stage) >= 7 || Boolean(deal.leaseState))
}
function isDealFullySettled(deal) {
  if (deal?.fee?.status !== '已结清') return false
  return (deal.intermediaryFees || []).every(e => SETTLED_SET.has(e.status || e.fee?.status))
}
function latestSideQuote(deal, side) {
  return [...(deal?.quotes || [])].filter(q => q.side === side && !q.supersededAt).sort((a, b) => b.version - a.version)[0] || null
}
function compactUnit(unit) {
  return String(unit || '元 / 台 / 月').replace(/\s+/g, '').replace(/^元/, '')
}

const hideDemo = computed(() => Boolean(props.state.settings?.hideDemo))

const allLeaseRows = computed(() => {
  const todayMs = new Date(todayStr + 'T00:00:00').getTime()
  return (props.state.deals || [])
    .filter(d => (!hideDemo.value || !d.isDemo) && isLeaseDeal(d))
    .map(deal => {
      const demand = props.state.demands.find(x => x.id === deal.demandId) || null
      const resId = deal.primaryResourceId || deal.candidateResourceIds?.[0] || ''
      const resource = props.state.resources.find(x => x.id === resId) || null
      const customerName = deal.contract?.customerEntity || demand?.customerName || '客户待补'
      const supplierName = deal.contract?.supplierEntity || resource?.supplierName || '机房待补'
      const specText = demand?.modelText || demand?.model || resource?.modelText || resource?.model || '规格待补'
      const machines = Math.max(1, Number(deal.contract?.quantity || demand?.machineCount) || 1)
      const cpm = Math.max(1, Number(resource?.cardsPerMachine || demand?.cardsPerMachine) || 8)
      const cards = Number(demand?.totalCards) || machines * cpm
      const leaseStartAt = deal.contract?.leaseStartAt || ''
      const leaseMonths = Number(deal.contract?.leaseMonths || deal.contract?.rentMonths || demand?.rentMonths) || 0
      const leaseEndAt = deal.contract?.leaseEndAt || (leaseStartAt && leaseMonths ? (props.api.computeLeaseEndDate?.(leaseStartAt, leaseMonths) || '') : '')
      const diffDays = leaseEndAt ? Math.floor((new Date(leaseEndAt + 'T00:00:00').getTime() - todayMs) / 86_400_000) : null

      let countdownTone = 'gray'
      let countdownText = '日期待补'
      let progressPct = 0
      let progressTone = 'ok'
      if (diffDays !== null) {
        if (diffDays < 0) { countdownTone = 'red'; countdownText = `已到期 ${Math.abs(diffDays)} 天`; progressTone = 'danger'; progressPct = 100 }
        else if (diffDays <= 7) { countdownTone = 'red'; countdownText = `剩 ${diffDays} 天 · 急谈续租`; progressTone = 'danger' }
        else if (diffDays <= 30) { countdownTone = 'amber'; countdownText = `剩 ${diffDays} 天 · 谈续租`; progressTone = 'warn' }
        else { countdownTone = 'teal'; countdownText = `剩 ${diffDays} 天`; progressTone = 'ok' }

        if (diffDays >= 0 && leaseStartAt) {
          const startMs = new Date(leaseStartAt + 'T00:00:00').getTime()
          const endMs = new Date(leaseEndAt + 'T00:00:00').getTime()
          const span = Math.max(86_400_000, endMs - startMs)
          progressPct = Math.max(4, Math.min(100, Math.round(((todayMs - startMs) / span) * 100)))
        } else if (diffDays >= 0) {
          progressPct = 20
        }
      }

      const upQ = latestSideQuote(deal, 'upstream')
      const cuQ = latestSideQuote(deal, 'customer')
      const custAmt = cuQ?.amount ? Number(cuQ.amount) : (Number(deal.contract?.unitPrice) || 0)
      const custUnit = cuQ?.unit || '元 / 台 / 月'
      const upAmt = upQ?.amount ? Number(upQ.amount) : 0
      const upUnit = upQ?.unit || custUnit
      const sameMonthlyMachineUnit = custAmt > 0 && upAmt > 0 && compactUnit(custUnit) === '/台/月' && compactUnit(upUnit) === '/台/月'
      const monthlySpread = sameMonthlyMachineUnit ? Math.round((custAmt - upAmt) * machines) : 0

      const nodes = deal.fee?.nodes || []
      const unpaidNodes = nodes.filter(n => n.status !== '已收付')
      const nextUnpaidNode = unpaidNodes[0] || null
      const pendingFee = deal.fee?.status === '已结清'
        ? 0
        : (unpaidNodes.length ? unpaidNodes.reduce((s, n) => s + (Number(n.amount) || 0), 0) : (Number(deal.fee?.amount) || 0))
      const hasUnsettledIntermediary = (deal.intermediaryFees || []).some(e => !SETTLED_SET.has(e.status || e.fee?.status))
      const fullySettled = isDealFullySettled(deal)
      const paidCount = nodes.filter(n => n.status === '已收付').length
      const feeProgressText = nodes.length
        ? `已收 ${paidCount}/${nodes.length} 期`
        : (deal.fee?.status === '已结清' ? '服务费已清' : (Number(deal.fee?.amount) > 0 ? `待收 ${money0(deal.fee.amount)}` : '服务费待定'))
      const netIncome = (() => {
        try {
          return Number(props.api.calculateProfit({ fee: deal.fee || {}, intermediaryFees: deal.intermediaryFees || [], taxConfig: deal.taxConfigSnapshot || props.state.taxConfig, role: props.state.role }).netIncome || 0)
        } catch { return Number(deal.profit?.netIncome || 0) }
      })()
      const highCredit = resource?.supplierCredit?.deliveryPunctuality === '准时交付' || String(resource?.supplierCredit?.pocPassRate || '').includes('高')
      const isArchived = deal.leaseState === 'retired' || deal.leaseState === 'renewed'
      const isUrgentRenew = diffDays !== null && diffDays <= 30

      return {
        deal, demand, resource, customerName, supplierName, specText, machines, cards,
        regionText: formatRegionDisplay(resource?.region || demand?.region, ' '),
        leaseStartAt, leaseMonths, leaseEndAt, diffDays, countdownTone, countdownText,
        progressPct, progressTone, isUrgentRenew,
        upQ, cuQ, custAmt, upAmt, monthlySpread,
        upstreamShortText: upAmt > 0 ? money0(upAmt) : '待补',
        customerQuoteText: custAmt > 0 ? `${money0(custAmt)} ${compactUnit(custUnit)}` : '待补',
        nextUnpaidNode, pendingFee, hasUnsettledIntermediary, fullySettled, feeProgressText, netIncome, highCredit, isArchived
      }
    })
})

const activeLeases = computed(() => allLeaseRows.value.filter(r => !r.isArchived))
const archivedLeases = computed(() => allLeaseRows.value.filter(r => r.isArchived))
const uniqueCustomerCount = computed(() => new Set(activeLeases.value.map(r => r.customerName)).size)
const totalMachines = computed(() => activeLeases.value.reduce((s, r) => s + r.machines, 0))
const totalCards = computed(() => activeLeases.value.reduce((s, r) => s + r.cards, 0))
const expiring30Count = computed(() => activeLeases.value.filter(r => r.diffDays !== null && r.diffDays <= 30).length)
const urgent7Count = computed(() => activeLeases.value.filter(r => r.diffDays !== null && r.diffDays <= 7).length)
const unpaidCount = computed(() => activeLeases.value.filter(r => !r.fullySettled).length)
const overdueLeaseCount = computed(() => activeLeases.value.filter(r => r.diffDays !== null && r.diffDays < 0).length)
const totalPendingFee = computed(() => activeLeases.value.reduce((s, r) => s + r.pendingFee, 0))
const totalNetIncome = computed(() => activeLeases.value.reduce((s, r) => s + r.netIncome, 0))

const filteredRows = computed(() => {
  const pool = quickFilter.value === 'archived' ? archivedLeases.value : activeLeases.value
  const kw = search.value.trim().toLowerCase()
  const list = pool.filter(r => {
    if (quickFilter.value === 'expiring' && !(r.diffDays !== null && r.diffDays <= 30)) return false
    if (quickFilter.value === 'unpaid' && r.fullySettled) return false
    if (quickFilter.value === 'overdue' && !(r.diffDays !== null && r.diffDays < 0)) return false
    if (!kw) return true
    return [r.customerName, r.supplierName, r.specText, r.deal.contract?.number, r.deal.title].join(' ').toLowerCase().includes(kw)
  })
  return list.slice().sort((a, b) => {
    if (sortBy.value === 'scale_desc') return b.machines - a.machines || (a.diffDays ?? 9999) - (b.diffDays ?? 9999)
    if (sortBy.value === 'spread_desc') return b.monthlySpread - a.monthlySpread || (a.diffDays ?? 9999) - (b.diffDays ?? 9999)
    return (a.diffDays ?? 9999) - (b.diffDays ?? 9999)
  })
})
const shownMachines = computed(() => filteredRows.value.reduce((s, r) => s + r.machines, 0))
const shownCards = computed(() => filteredRows.value.reduce((s, r) => s + r.cards, 0))

function exportLeasesCsv() {
  const deals = filteredRows.value.map(r => r.deal)
  const csv = buildLeasesCsv(deals, props.state, { role: props.state.role })
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  triggerCsvDownload(csv, `在租台账-${today}.csv`)
  emit('notify', props.state.role === 'boss' ? `已导出 ${deals.length} 笔在租台账 (.csv)` : `已导出脱敏在租台账 (.csv)`)
}

// 行内收当期服务费
function collectNextNode(row) {
  if (!row.nextUnpaidNode) return
  try {
    const fee = JSON.parse(JSON.stringify(row.deal.fee || {}))
    const target = (fee.nodes || []).find(n => (n.id && n.id === row.nextUnpaidNode.id) || n.name === row.nextUnpaidNode.name)
    if (!target) return
    target.status = '已收付'
    target.paidAt = todayStr
    const allPaid = (fee.nodes || []).every(n => n.status === '已收付')
    fee.status = allPaid ? '已结清' : '部分结算'
    props.api.saveFee(row.deal.id, fee)
    emit('notify', `已标记「${target.name || '当期'}」到账 ${money0(target.amount)}`)
  } catch (e) { emit('notify', e.message || '保存失败') }
}

// 一键复制续租话术（严格不含违禁词）
async function copyRenewScript(row) {
  const endTip = row.leaseEndAt ? `（当前租期到 ${row.leaseEndAt}）` : ''
  const text = `【续租排期沟通】${row.customerName} 您好，贵司在用的 ${row.specText} × ${row.machines} 台${endTip}即将进入续租确认窗口。如需继续使用原机房同批设备，麻烦这两天确认一下续租时长，我这边马上帮您和机房核实下一期最优惠的续签价格和排期。`
  try {
    await navigator.clipboard?.writeText(text)
    emit('notify', '已复制微信续租询问话术，可直接发给客户')
  } catch {
    emit('notify', text)
  }
}

function expandLease(row) {
  if (row.demand?.id) emit('navigate', 'new-deal', row.demand.id)
  else emit('navigate', 'new-deal')
}

// Teleport 更多菜单
const menuRow = ref(null)
const menuPos = reactive({ top: 0, left: 0 })
const menuPopupRef = ref(null)
function toggleMoreMenu(event, row) {
  if (menuRow.value?.deal?.id === row.deal.id) { menuRow.value = null; return }
  const rect = event.currentTarget.getBoundingClientRect()
  menuPos.top = Math.min(window.innerHeight - 210, rect.bottom + 6)
  menuPos.left = Math.max(12, Math.min(window.innerWidth - 172, rect.right - 160))
  menuRow.value = row
}
function closeMoreMenu() { menuRow.value = null }

// 0. 原位调整租期与单价
const adjustRow = ref(null)
const adj = reactive({ leaseStartAt: todayStr, leaseMonths: 6, machines: 1, customerPrice: null })
const adjLeaseEnd = computed(() => props.api.computeLeaseEndDate?.(adj.leaseStartAt, adj.leaseMonths) || '')
function openAdjustModal(row) {
  adjustRow.value = row
  Object.assign(adj, {
    leaseStartAt: row.leaseStartAt || todayStr,
    leaseMonths: row.leaseMonths || 6,
    machines: row.machines || 1,
    customerPrice: row.custAmt > 0 ? row.custAmt : null
  })
}
function saveAdjustModal() {
  if (!adjustRow.value) return
  const row = adjustRow.value
  try {
    const endAt = adjLeaseEnd.value || addMonths(adj.leaseStartAt, Number(adj.leaseMonths) || 6)
    props.api.saveDeal({
      ...row.deal,
      scale: `${Number(adj.machines) || 1} 台 × ${Number(adj.leaseMonths) || 6} 个月`,
      contract: {
        ...(row.deal.contract || {}),
        leaseStartAt: adj.leaseStartAt,
        leaseMonths: Number(adj.leaseMonths) || 6,
        rentMonths: Number(adj.leaseMonths) || 6,
        leaseEndAt: endAt,
        quantity: Number(adj.machines) || 1,
        ...(Number(adj.customerPrice) > 0 ? { unitPrice: Number(adj.customerPrice) } : {})
      }
    })
    if (Number(adj.customerPrice) > 0 && Number(adj.customerPrice) !== row.custAmt) {
      props.api.saveQuote(row.deal.id, 'customer', {
        amount: Number(adj.customerPrice),
        unit: row.cuQ?.unit || '元 / 台 / 月',
        priceMode: '含税',
        invoiceType: '专票',
        sourceType: '人工确认',
        changeReason: '在租台账原位调整单价'
      })
    }
    adjustRow.value = null
    emit('notify', `已更新「${row.customerName}」租期至 ${endAt}`)
  } catch (e) { emit('notify', e.message || '保存失败') }
}

// 1. 补录在租老单
const showBackfill = ref(false)
const bf = reactive({
  customerName: '', supplierName: '', modelText: 'H200 8卡', machines: 2, cardsPerMachine: 8,
  leaseStartAt: todayStr, leaseMonths: 6, upstreamPrice: null, customerPrice: null, feeAmount: null, feeMode: 'once'
})
const bfLeaseEnd = computed(() => props.api.computeLeaseEndDate?.(bf.leaseStartAt, bf.leaseMonths) || '')
function openBackfillModal() {
  Object.assign(bf, {
    customerName: '', supplierName: '', modelText: 'H200 8卡', machines: 2, cardsPerMachine: 8,
    leaseStartAt: todayStr, leaseMonths: 6, upstreamPrice: null, customerPrice: null, feeAmount: null, feeMode: 'once'
  })
  showBackfill.value = true
}
function saveBackfillLease() {
  if (!bf.customerName.trim() || !bf.supplierName.trim()) {
    return emit('notify', '请填写客户名称和所在机房名称')
  }
  try {
    let dem = props.state.demands.find(d => d.customerName === bf.customerName.trim())
    if (!dem) {
      dem = props.api.saveDemand({
        customerName: bf.customerName.trim(), modelText: bf.modelText || '算力整机',
        machineCount: Number(bf.machines) || 1, cardsPerMachine: Number(bf.cardsPerMachine) || 8,
        totalCards: (Number(bf.machines) || 1) * (Number(bf.cardsPerMachine) || 8),
        rentMonths: Number(bf.leaseMonths) || 6, status: '已转撮合单', isDemo: false
      })
    }
    let res = props.state.resources.find(r => r.supplierName === bf.supplierName.trim())
    if (!res) {
      res = props.api.saveResource({
        supplierName: bf.supplierName.trim(), modelText: bf.modelText || '算力整机',
        cardsPerMachine: Number(bf.cardsPerMachine) || 8, rentableMachines: Number(bf.machines) || 1,
        quotes: Number(bf.upstreamPrice) > 0 ? [{ id: props.api.makeId('quote_'), amount: Number(bf.upstreamPrice), unit: '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', version: 1, status: '有效', createdAt: new Date().toISOString() }] : [],
        isDemo: false
      })
    }
    const leaseEndAt = bfLeaseEnd.value || addMonths(bf.leaseStartAt, Number(bf.leaseMonths) || 6)
    const deal = props.api.saveDeal({
      title: `${bf.customerName.trim()} · ${bf.modelText || '在租老单'}`,
      demandId: dem.id, primaryResourceId: res.id, candidateResourceIds: [res.id],
      stage: bf.feeMode === 'paid' ? 8 : 7,
      scale: `${Number(bf.machines) || 1} 台 × ${Number(bf.leaseMonths) || 6} 个月`,
      nextStep: bf.feeMode === 'paid' ? '跟踪到期续租' : '跟进服务费收款',
      nextStepDue: leaseEndAt,
      contract: {
        customerEntity: bf.customerName.trim(), supplierEntity: bf.supplierName.trim(),
        leaseStartAt: bf.leaseStartAt, leaseMonths: Number(bf.leaseMonths) || 6, rentMonths: Number(bf.leaseMonths) || 6,
        leaseEndAt, quantity: Number(bf.machines) || 1, unitPrice: Number(bf.customerPrice) || 0
      },
      delivery: { status: '已验收', acceptedAt: bf.leaseStartAt, note: '补录存量在租老单' },
      isDemo: false
    })
    if (Number(bf.upstreamPrice) > 0) props.api.saveQuote(deal.id, 'upstream', { amount: Number(bf.upstreamPrice), unit: '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', sourceType: '人工确认' })
    if (Number(bf.customerPrice) > 0) props.api.saveQuote(deal.id, 'customer', { amount: Number(bf.customerPrice), unit: '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', sourceType: '人工确认' })
    if (Number(bf.feeAmount) > 0) {
      const total = Number(bf.feeAmount)
      let nodes = []
      if (bf.feeMode === 'paid') {
        nodes = [{ id: props.api.makeId('node'), name: '服务费（已结清）', plannedAt: bf.leaseStartAt, amount: total, status: '已收付', paidAt: bf.leaseStartAt, invoiceStatus: '已开' }]
      } else if (bf.feeMode === 'once') {
        nodes = [{ id: props.api.makeId('node'), name: '服务费（一次收齐）', plannedAt: bf.leaseStartAt, amount: total, status: '未到期', invoiceStatus: '未开' }]
      } else {
        const m = Math.min(36, Math.max(1, Number(bf.leaseMonths) || 1))
        const each = Math.floor((total / m) * 100) / 100
        nodes = Array.from({ length: m }, (_, i) => ({
          id: props.api.makeId('node'), name: `第 ${i + 1} 期`, plannedAt: addMonths(bf.leaseStartAt, i),
          amount: i === m - 1 ? Math.round((total - each * (m - 1)) * 100) / 100 : each,
          status: '未到期', invoiceStatus: '未开'
        }))
      }
      props.api.saveFee(deal.id, { amount: total, payer: '客户', priceMode: '含税', invoiceType: '专票', status: bf.feeMode === 'paid' ? '已结清' : '已约定·待结算', nodes })
    }
    showBackfill.value = false
    emit('notify', `已将「${bf.customerName.trim()}」放入在租台账`)
  } catch (e) { emit('notify', e.message || '补录失败') }
}

// 2. 一键续租
const renewRow = ref(null)
const rn = reactive({ startAt: todayStr, months: 6, upstreamPrice: null, customerPrice: null, feeAmount: null, planType: 'once' })
const rnLeaseEnd = computed(() => props.api.computeLeaseEndDate?.(rn.startAt, rn.months) || '')
function openRenewModal(row) {
  renewRow.value = row
  const startAt = row.leaseEndAt ? addDays(row.leaseEndAt, 1) : todayStr
  const months = row.leaseMonths || 6
  const up = row.upQ?.amount ? Number(row.upQ.amount) : null
  const cu = row.cuQ?.amount ? Number(row.cuQ.amount) : (Number(row.deal.contract?.unitPrice) || null)
  const autoFee = up && cu && cu > up ? Math.round((cu - up) * row.machines * months) : (Number(row.deal.fee?.amount) || null)
  Object.assign(rn, { startAt, months, upstreamPrice: up, customerPrice: cu, feeAmount: autoFee, planType: 'once' })
}
function confirmRenew() {
  if (!renewRow.value) return
  const old = renewRow.value
  try {
    const endAt = rnLeaseEnd.value || addMonths(rn.startAt, Number(rn.months) || 6)
    const baseTitle = String(old.deal.title || `${old.customerName} · ${old.specText}`).replace(/（续租）$/, '')
    const newDeal = props.api.saveDeal({
      title: `${baseTitle}（续租）`,
      parentDealId: old.deal.id,
      demandId: old.deal.demandId,
      primaryResourceId: old.deal.primaryResourceId || old.resource?.id || '',
      candidateResourceIds: (old.deal.candidateResourceIds || []).slice(),
      owner: old.deal.owner || '当前用户',
      stage: 7,
      scale: `${old.machines} 台 × ${Number(rn.months) || 6} 个月`,
      nextStep: '跟进二期续租合同与服务费收款',
      nextStepDue: rn.startAt,
      contract: {
        customerEntity: old.customerName, supplierEntity: old.supplierName,
        leaseStartAt: rn.startAt, leaseMonths: Number(rn.months) || 6, rentMonths: Number(rn.months) || 6,
        leaseEndAt: endAt, quantity: old.machines, unitPrice: Number(rn.customerPrice) || 0
      },
      delivery: { status: '已验收', acceptedAt: rn.startAt, note: `由「${old.deal.title}」一键续租延续` },
      isDemo: Boolean(old.deal.isDemo)
    })
    if (Number(rn.upstreamPrice) > 0) props.api.saveQuote(newDeal.id, 'upstream', { amount: Number(rn.upstreamPrice), unit: old.upQ?.unit || '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', sourceType: '人工确认' })
    if (Number(rn.customerPrice) > 0) props.api.saveQuote(newDeal.id, 'customer', { amount: Number(rn.customerPrice), unit: old.cuQ?.unit || '元 / 台 / 月', priceMode: '含税', invoiceType: '专票', sourceType: '人工确认' })
    if (Number(rn.feeAmount) > 0) {
      const total = Number(rn.feeAmount)
      let nodes = []
      if (rn.planType === 'once') {
        nodes = [{ id: props.api.makeId('node'), name: '二期服务费（一次收齐）', plannedAt: rn.startAt, amount: total, status: '未到期', invoiceStatus: '未开' }]
      } else if (rn.planType === 'half') {
        const first = Math.round((total / 2) * 100) / 100
        nodes = [
          { id: props.api.makeId('node'), name: '二期首付 50%', plannedAt: rn.startAt, amount: first, status: '未到期', invoiceStatus: '未开' },
          { id: props.api.makeId('node'), name: '二期尾款', plannedAt: addMonths(rn.startAt, 1), amount: Math.round((total - first) * 100) / 100, status: '未到期', invoiceStatus: '未开' }
        ]
      } else {
        const n = Math.min(36, Math.max(1, Number(rn.months) || 1))
        const each = Math.floor((total / n) * 100) / 100
        nodes = Array.from({ length: n }, (_, i) => ({
          id: props.api.makeId('node'), name: `二期第 ${i + 1} 期`, plannedAt: addMonths(rn.startAt, i),
          amount: i === n - 1 ? Math.round((total - each * (n - 1)) * 100) / 100 : each,
          status: '未到期', invoiceStatus: '未开'
        }))
      }
      props.api.saveFee(newDeal.id, { amount: total, payer: old.deal.fee?.payer || '客户', priceMode: '含税', invoiceType: '专票', status: '已约定·待结算', nodes })
    }
    props.api.saveDeal({ ...old.deal, leaseState: 'renewed', renewedAt: todayStr, renewedToDealId: newDeal.id })
    props.api.addFollowUp('deal', old.deal.id, { channel: '系统', content: `已生成二期续租单：${newDeal.title}`, origin: '续租归档' })
    renewRow.value = null
    emit('notify', `已生成二期续租单「${newDeal.title}」`)
  } catch (e) { emit('notify', e.message || '生成续租单失败') }
}

// 3. 到期退租完结（空出机器一键回流机房货源）
const retireRow = ref(null)
const retireReturnToPool = ref(true)
const retireNote = ref('')
function openRetireModal(row) {
  retireRow.value = row
  retireReturnToPool.value = Boolean(row.resource)
  retireNote.value = ''
}
function confirmRetire() {
  if (!retireRow.value) return
  const row = retireRow.value
  try {
    props.api.saveDeal({ ...row.deal, leaseState: 'retired', retiredAt: todayStr, retireNote: retireNote.value.trim() })
    props.api.addFollowUp('deal', row.deal.id, { channel: '系统', content: `到期退租完结${retireNote.value ? '：' + retireNote.value.trim() : ''}`, origin: '退租归档' })
    if (retireReturnToPool.value && row.resource) {
      const r = JSON.parse(JSON.stringify(row.resource))
      const cpm = Math.max(1, Number(r.cardsPerMachine) || 8)
      r.rentableMachines = (Number(r.rentableMachines) || 0) + row.machines
      r.rentableCards = r.rentableMachines * cpm
      r.listingStatus = '上架'
      r.stock = r.stock || {}
      r.stock.qty = (Number(r.stock.qty) || 0) + row.machines
      props.api.saveResource(r)
      props.api.renewResourceValidity(r.id, 7, { basis: '退租回流' })
    }
    const msg = retireReturnToPool.value && row.resource
      ? `已退租归档，并将 ${row.machines} 台空出机器加回「${row.supplierName}」货源池`
      : '已标记到期退租归档'
    retireRow.value = null
    emit('notify', msg)
  } catch (e) { emit('notify', e.message || '退租归档失败') }
}

// 4. 评价机房履约
const creditRow = ref(null)
const creditForm = reactive({ deliveryPunctuality: '准时交付', pocPassRate: '高配合·稳定', invoiceCooperation: '开票配合高' })
function openCreditModal(row) {
  creditRow.value = row
  Object.assign(creditForm, {
    deliveryPunctuality: row.resource?.supplierCredit?.deliveryPunctuality || '准时交付',
    pocPassRate: row.resource?.supplierCredit?.pocPassRate || '高配合·稳定',
    invoiceCooperation: row.resource?.supplierCredit?.invoiceCooperation || '开票配合高'
  })
}
function saveCredit() {
  if (!creditRow.value?.resource) return
  try {
    props.api.saveResourceCredit(creditRow.value.resource.id, { ...creditForm })
    emit('notify', `已将履约评价写入「${creditRow.value.supplierName}」档案`)
    creditRow.value = null
  } catch (e) { emit('notify', e.message || '保存评价失败') }
}

function onGlobalClick(e) {
  if (menuRow.value && !e.target.closest('.more-trigger')) {
    menuRow.value = null
  }
}
function onKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (menuRow.value) { e.preventDefault(); e.stopImmediatePropagation(); menuRow.value = null; return }
  if (adjustRow.value) { e.preventDefault(); e.stopImmediatePropagation(); adjustRow.value = null; return }
  if (showBackfill.value) { e.preventDefault(); e.stopImmediatePropagation(); showBackfill.value = false; return }
  if (renewRow.value) { e.preventDefault(); e.stopImmediatePropagation(); renewRow.value = null; return }
  if (retireRow.value) { e.preventDefault(); e.stopImmediatePropagation(); retireRow.value = null; return }
  if (creditRow.value) { e.preventDefault(); e.stopImmediatePropagation(); creditRow.value = null }
}
onMounted(() => {
  window.addEventListener('click', onGlobalClick)
  window.addEventListener('scroll', closeMoreMenu, true)
  window.addEventListener('resize', closeMoreMenu)
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  window.removeEventListener('click', onGlobalClick)
  window.removeEventListener('scroll', closeMoreMenu, true)
  window.removeEventListener('resize', closeMoreMenu)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.lease-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.lease-kpi-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 20px;
  text-align: left;
  transition: border-color 0.14s, transform 0.14s, box-shadow 0.14s;
}
.lease-kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.9rem;
  color: var(--ink-3);
  font-weight: 500;
}
.lease-kpi-val {
  font-size: 1.84rem;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.15;
  letter-spacing: -0.02em;
}
.lease-kpi-val small {
  font-size: 0.92rem;
  font-weight: 500;
  color: var(--ink-3);
  font-family: var(--font-sans);
}
.lease-kpi-sub {
  font-size: 0.85rem;
  color: var(--ink-3);
  margin-top: 2px;
}
.lease-kpi-card.profit-card {
  border-color: rgba(31, 122, 97, 0.22);
  background: linear-gradient(155deg, rgba(233, 247, 241, 0.85) 0%, rgba(255, 255, 255, 0.96) 58%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 2px 10px rgba(31, 122, 97, 0.06);
}
.lease-kpi-card.clickable { cursor: pointer; }
.lease-kpi-card.clickable:hover {
  border-color: var(--brand);
  transform: translateY(-1px);
  box-shadow: 0 4px 14px rgba(16, 38, 46, 0.06);
}

/* 表格单元格精致排版 */
.cell-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.row-title-btn {
  border: 0;
  background: transparent;
  padding: 0;
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.row-title-btn:hover { color: var(--brand); text-decoration: underline; }
.row-title-text {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mini-pill-link {
  border: 1px solid #DCE5EA;
  background: #F7FAFC;
  border-radius: 5px;
  padding: 1px 6px;
  font-size: 0.74rem;
  color: var(--brand);
  cursor: pointer;
  flex-shrink: 0;
}
.mini-pill-link:hover { background: #E8F3F7; border-color: var(--brand); }
.row-sub {
  margin-top: 3px;
  font-size: 0.82rem;
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-sub.muted-light { color: var(--ink-3); }

/* 租期进度条与倒计时 */
.lease-term-cell {
  display: grid;
  gap: 5px;
  padding: 3px 6px;
  margin: -3px -6px;
  border-radius: 7px;
  transition: background 0.14s;
}
.lease-term-cell:hover { background: #F1F6F9; }
.lease-dates-row { display: flex; align-items: center; gap: 6px; color: var(--ink); }
.edit-pencil { font-size: 0.76rem; color: var(--ink-3); opacity: 0; transition: opacity 0.14s; }
.lease-term-cell:hover .edit-pencil { opacity: 1; }
.lease-progress-line { display: flex; align-items: center; gap: 8px; }
.lease-progress-track {
  flex: 1;
  min-width: 48px;
  height: 5px;
  border-radius: 999px;
  background: #E6EDF2;
  overflow: hidden;
}
.lease-progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}
.lease-progress-fill.ok { background: #10B981; }
.lease-progress-fill.warn { background: #F59E0B; }
.lease-progress-fill.danger { background: #EF4444; }
.compact-tag { min-height: 20px; padding: 1px 7px; font-size: 0.75rem; flex-shrink: 0; }

/* 单价与月差价 */
.price-main { font-size: 0.94rem; font-weight: 700; color: var(--ink); }
.spread-pos { color: #15805B; font-weight: 600; }

/* 操作列：彻底清除 ... 截断残影与阴影裁切 */
.actions-cell {
  overflow: visible !important;
  text-overflow: clip !important;
  white-space: nowrap;
  text-align: right;
}
.row-ops {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: nowrap;
}
.act-pri {
  padding: 4px 11px; border-radius: 6px; border: 1px solid var(--brand);
  background: var(--brand); color: #FFFFFF; font-size: 0.8rem; font-weight: 600;
  white-space: nowrap; cursor: pointer;
}
.act-pri:hover { filter: brightness(1.06); }
.act-pill {
  padding: 4px 10px; border-radius: 6px; border: 1px solid #D3E0E5; background: #FFFFFF;
  color: var(--ink); font-size: 0.8rem; font-weight: 500; white-space: nowrap;
  cursor: pointer; transition: border-color 0.14s, background 0.14s, color 0.14s;
}
.act-pill:hover { border-color: var(--brand); color: var(--brand); background: #F2F8FA; }
.act-link {
  border: 0; background: transparent; padding: 4px 3px;
  color: var(--brand); font-size: 0.82rem; font-weight: 500; white-space: nowrap; cursor: pointer;
}
.act-link:hover { text-decoration: underline; }
.act-more-btn {
  width: 28px; height: 28px; border-radius: 6px; border: 1px solid transparent;
  background: transparent; color: var(--ink-3); font-weight: 700; letter-spacing: 0.5px;
  display: inline-grid; place-items: center; cursor: pointer; flex-shrink: 0;
}
.act-more-btn:hover, .act-more-btn[aria-expanded="true"] {
  background: var(--surface-soft); border-color: var(--line); color: var(--ink);
}

/* Teleport 更多菜单 */
.lease-more-menu {
  position: fixed;
  z-index: 120;
  min-width: 160px;
  padding: 6px;
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-float);
  display: grid;
  gap: 2px;
}
.menu-item {
  border: 0; background: transparent; padding: 8px 10px; border-radius: 7px;
  text-align: left; font-size: 0.84rem; color: var(--ink); cursor: pointer;
}
.menu-item:hover { background: var(--surface-soft); color: var(--brand); }
.menu-item.danger { color: #C43427; }
.menu-item.danger:hover { background: #FDECE9; color: #C43427; }
.menu-divider { height: 1px; background: var(--line-soft); margin: 4px; }

.quick-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.chip-btn {
  padding: 2px 8px; border-radius: 6px; border: 1px solid #DCE4E8;
  background: #EEF2F4; color: var(--ink-2); font-size: 0.76rem; cursor: pointer;
}
.chip-btn:hover { background: #E3EAEE; color: var(--ink); }
.static-box {
  min-height: 36px; display: flex; align-items: center; padding: 0 10px;
  border-radius: 8px; background: var(--surface-soft); border: 1px solid var(--line-soft); font-weight: 600;
}

@media (max-width: 960px) {
  .lease-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .lease-kpi-grid { grid-template-columns: 1fr; }
}
</style>
