# HANDOFF · 算力整合平台交接与协作状态

> 本文件随 Git 同步，用于对齐「Gemini 出方案 + 反重力实施」双端上下文。**严禁在此文件写入任何真实公网 IP、密码、私钥路径或敏感凭据。**

## 1. 当前基线
- **最近代码基线**：`90fd9ce`（基于 `f188f21` 完成 15 项打包优化 `3fdf1bc` + 货源/需求操作列单行悬浮菜单与旧分包无缝自动刷新兜底 `90fd9ce`）：
  - **词法解析、报价图与装机库（fix-core-parser）**：`chatparse.js` 按行/语境严格隔离需求侧与机房供应侧说话人、联系人及地域并新增回归单测；`CustomerQuoteModal.vue` 统一「生成高清对客报价图」文案与 Canvas 主工作台双斜切 `//` 几何徽标；`SpecBuilderView.vue` 新增偏差超 25% 一键按自家现货价重算、960px 响应式断点、机型列表滚动限高及右侧明细默认折叠。
  - **商机看板与同行人脉（fix-deals-people）**：`DealDetailView.vue` 修复编辑字段实时同步、`IntermediaryView` 返回定位与居间保护期展示精简；`DealBoardView.vue` 合并周期筛选、卡片换行与空筛选一键重置；`NewDealView.vue` 单行 6 步向导对齐与防折行；`IntermediaryView.vue` 搜索占位词精简、通讯录姓名与手机号拆分及空筛选重置；`EntityProfileDrawer.vue` 清晰分组「同行对接人」与「关联客户/机房联系人」。
  - **外壳导航、供需列表与发版兜底（fix-shell-lists）**：`App.vue` 全局搜索改为居中 Command Palette 模态框（支持 `↑↓/Enter/Esc`）、明确「AI 粘贴录单」与「+ 手动录单」区分、更新默认密码提示路径，并封装异步分包加载失败自动无缝刷新兜底；`LoginView.vue` 消除嵌套 `<main>` 并新增密码显隐切换；`PriceUnitConverter.vue` 支持 `flat` 平铺模式；`DashboardView.vue` 窄分屏新增「AI 微信回话」快捷锚点；`DemandListView.vue` / `ResourceListView.vue` / `MatchHallView.vue` 精简省市短名、操作列重构为单行紧凑 + 顶层 `<Teleport to="body">` 悬浮 `···` 菜单并统一补齐「一键重置筛选」。
- **线上同步基线**：云服务器当前已同步运行 `90fd9ce`（`suanli-platform` 状态 `active`）
- **自动化测试基线**：11 个测试文件（`src-platform/tests/*.test.js`），**113/113** 全部通过（含本批新增 1 项供需混合文本主客/地域隔离回归单测）
- **真实构建命令**：`npx vite build --config vite.platform.config.js`（已验证 `✓ built in 1.67s`；勿用 `package.json` 的 `npm run build`）

## 2. 长期工程红线与重点保护路径
1. **产品定位**：纯算力中介日常工作台（供需直签、单列居间服务费、不垫资不锁量），追求轻快顺手，不做重型 ERP、云调度或复杂金融模块。
2. **重点保护路径**：
   - 严禁触碰：`src/**`、`index.html`、`vite.config.js`（验收必查 `git diff 550d0e6 -- src/` 为空）。
   - 核心业务保护（未经明确需求不随意改动，改动必跑全量单测）：`src-platform/calculations.js`、`src-platform/data.js`、`src-platform/chatparse.js`、`src-platform/store/*`、`server/index.mjs`。
3. **架构与安全红线**：保持后端零外部 npm 依赖（Node 原生模块）；不在代码、脚本或文档中硬编码真实公网 IP、管理员密码、私钥路径或密钥；`server-data/` 与 `.env.deploy` 严禁入库。
4. **核心不变量**：保留黄金算例 `4439.70 元 / 41.88396226415095%`；文案与 AI 提示词不得出现「锁货/锁库存/锁量/锁定/保证现货」等违禁表述。
5. **防错与审美基线**：任务按轻重分流；同一报错连续修复 2 次未解决立刻熔断汇报；UI 坚持商业级克制与主次分明，忌廉价 AI 套娃框与晦涩黑话。

## 3. 默认协作与上线约定
- **分工与编排器自主执行**：当用户直接向反重力或编排器提需求时，无需等待 Gemini 出方案或验收，按指令直接去重核对、开发、跑通全量测试并推送；每次推完顺手更新本文件 `HANDOFF.md` 的最新 Commit 和一句话摘要，方便后续需要时随时找 Gemini 接手复查。
- **Google Drive 仅作备用通道**：平时小修改和常规交付回执直接在聊天里收发，不走 Google Drive；仅在「仓库改私有后需要 Gemini 审代码/查 diff」或「长方案、大段报错日志、业务报价表/数据备份不方便复制」时，通过 Google Drive 的「算力撮合台-协作中转」文件夹中转。严禁将服务器密码、SSH 私钥、`.env` 或 `.env.deploy` 放进 Google Drive。
- **默认上线策略**：**每批默认仅提交并推送 Git，暂不自动同步云服务器**；待用户明确确认上线时再执行 `.\deploy\deploy.ps1`。
- **交付回执固定字段**：`最新 Commit` / `本次落地`（须使用大白话对比表：`改动项 / 改之前 / 改之后`） / `跳过/合并项` / `测试结果` / `线上同步` / `待确认/遗留点`。

## 4. 进行中 / 待规划事项
- 暂未新增新功能；等待下一批经确认的方案进入「接单先去重」流程。
- 仍处于冻结/待业务拍板的边界事项（未经明确批准不得动工）：删卡时/卡月/机柜、只读子账号、手机端适配、锁卡期管理等大口径变更。
