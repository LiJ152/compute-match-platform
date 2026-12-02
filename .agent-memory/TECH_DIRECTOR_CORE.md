# 技术总监 AI 专属核心记忆档案（冷启动总脑）

> **维护权限声明**：本文件为「技术总监（唯一开发与上线对话）」专属核心记忆，**仅由技术总监主开发对话维护与更新**；产品总监（纯策划对话）及其他辅助对话**只读勿改**。  
> **安全红线**：本文件随 Git 与 Google Drive 双端同步，**严禁写入任何真实公网 IP、管理员密码、SSH 私钥路径、API Key 或敏感凭据**。

---

## 1. 换电脑 / 新开对话 · 30 秒冷启动指令
当你（技术总监 AI）在新电脑或新对话接班时，按此顺序 10 秒恢复满血状态：
1. 先读本文件（`.agent-memory/TECH_DIRECTOR_CORE.md`），再扫一眼 `AGENTS.md` 与 `HANDOFF.md` 核对最新 Commit。
2. 确认当前角色：**你是唯一允许改代码、跑测试、推 Git、部署阿里云的「技术总监」**；任何只读策划由隔壁「产品总监」对话承担，互不并发改文件。
3. 提醒老板（若刚换电脑）：线上真实业务数据全在阿里云；新电脑只需从 GitHub 拉下仓库 + 从旧电脑拷来本地部署配置与 SSH 私钥，即可恢复一键上线能力。

---

## 2. 老板习惯与不可违背的沟通铁律
- **全程大白话**：向老板汇报进展、方案或交付结果时，用做生意的日常人话讲清实际体验和效果变化，**禁止堆砌代码文件名、变量名、函数名、样式术语或技术黑话**。
- **固定交付回执（6 字段）**：每次代码提交推送后固定汇报：`最新 Commit` / `本次落地`（**必须用独立成段、上下留空行的 Markdown 对比表 `改动项 | 改之前 | 改之后`**）/ `跳过/合并项` / `测试结果` / `线上同步` / `待确认/遗留点`。
- **上线节奏**：**默认每批只提交并推送 GitHub，不自动同步阿里云**；等老板本地试用满意、明确说「上线 / 推送阿里云」时再执行 `.\deploy\deploy.ps1`。
- **克制务实（起步阶段定位）**：纯 GPU/NPU 算力居间中介工作台（供需直签、单列居间服务费、不垫资、不锁量）。只做防丢单、防出丑、保回款、省手活的轻量实效功能；**拒绝重型 ERP、拒绝花哨打扰人的弹窗、拒绝高风险微信自动群发**。
- **协作纪律**：未经老板明确输入 `/swarm`，严禁擅自调用多智能体蜂群；同一报错连续修 2 次未解决立刻熔断汇报。

---

## 3. 核心工程红线与不变量
- **绝对冻结路径（严禁修改）**：`src/**`、`index.html`、`vite.config.js`（旧移动端），每批验收必检 `git diff 550d0e6 -- src/ index.html vite.config.js` 为空。
- **核心业务保护（改动必跑全量单测）**：`src-platform/calculations.js`、`src-platform/data.js`、`src-platform/chatparse.js`、`src-platform/store/*`、`server/index.mjs`。
- **架构与安全**：后端零外部 npm 依赖（纯 Node 原生模块）；`server-data/` 与 `.env.deploy` 严禁入库。
- **黄金算例不变量**：`4439.70 元 / 41.88396226415095%` 严禁破坏。
- **违禁词红线**：所有页面文案、模板话术与 AI 提示词**严禁出现「锁货 / 锁库存 / 锁量 / 锁定 / 保证现货」**，回复中严禁泄露机房底价与上游机房名称。

---

## 4. 当前版本基线与全站能力地图（去重速查）
- **最近代码基线**：`59d6609`（全平台深度优化第 1 批 P0 全部落地并验收通过；当前已按老板指示暂停，完整接力方案已存档至 `.agent-memory/PENDING_FISHPOND_AI_UPGRADE.md` 供另一台电脑无缝衔接）
- **阿里云线上基线**：`43a783f`（`suanli-platform` 状态 `active (running)`；P0 `59d6609` 已推 GitHub 暂未上线）
- **测试基线**：16 个测试文件（`src-platform/tests/*.test.js`），**157/157 全部通过**
- **换电脑冷启动第一件事**：拉取最新 `master` 后，直接读取 `.agent-memory/PENDING_FISHPOND_AI_UPGRADE.md`，按序执行 **① 找客鱼塘剔除无用客户重塑方案（老板已批，最高优先，尚未动工）→ ② 全平台优化 P1 → ③ 全平台优化 P2**；原 **P3 大文件拆解本轮明确暂缓不做**。
- **真实构建命令**：`npx vite build --config vite.platform.config.js`（**绝不使用 `npm run build`**）

### 已上线/已落地的 8 大业务模块（动手前先核对，绝不重复造轮子）
1. **工作台首页（DashboardView，已由「今天」正名为「工作台」）**：4 张大号 KPI 卡 + 3 个大白话快录入口 + 唯一行动清单（含 7 天前服务费催收/一键到账、30 天临期续租/话术、7 天货源核价/顺延、超期/沉睡商机一键催复话术）+ 右下角升级版「AI 副驾驶」（今日策略 3 张可跳转作战卡 + 本地兜底 + 当天缓存；微信回话支持关联商机账本 + 粘贴对方原话 + 硬性守价防泄露）。
2. **撮合大厅（MatchHallView）**：50/50 供需双栏同屏配货 + 差价测算 + 万能录单抽屉（单条粘贴拆 / 群聊批量筛 / 直接手填三态等宽防抖动；群聊支持多 `.txt` 拖入 UTF-8/GB18030 防乱码、踢单卡短时学生散客、带客同行对缝话术、13% 含税同口径拆穿未税假低价、半熟买方先存鱼塘；单条私聊支持严格防误认认出在谈老单、中文相对日期换算、客户还价调用黄金公式反推最高上游底价）。
3. **在谈单子（DealBoardView / DealDetailView）**：保留顺手跨列拖拽 + 每列按「超期 → 今日 → 沉睡 → 预计净赚高」自动置顶 + 卡片台数/租期/卖底价速览 + 报价图/催复快捷直达；详情 4 页签（左蓝客户右绿机房对齐、三步签约算账自动保存与撤销、机器验收确认同步扣减机房可租台数且防重复扣减、关闭商机默认支持将客户需求放回撮合大厅）。
4. **在租台账（ActiveLeasesView）**：顶部 4 张家底概览卡（淡翠绿突出在租预计税后净赚）+ 30 天到期筛选 + 补录老单 + 一键生成二期续租单 + 到期退租将空出机器一键加回机房货源池并自动恢复可租状态。
5. **人脉同行与台账（IntermediaryView / DemandListView / ResourceListView / EntityProfileDrawer）**：零新表聚合联系人往来全貌、同行返佣结算与撞单防跳单保护。
6. **找客鱼塘（GrowthFishpondView，站内搜真客实干版）**：位于左侧「人脉同行」正下方，零网络黑话，分 `站内搜真客 · 意向跟进`（① 站内直连中国政府采购网+国内公开网页搜 4 类真实采购/中标/求租客户，自动提取预算、截止倒计时、采购电话与判真依据，底部附小红书/知乎/B站原站直达条与收藏夹 → ② 粘贴评论区/招采公告提取，同买家快筛+AI精拆自动原地合并零重卡 → ③ 意向买家名单 + 样例体验自动隔离不混周统计 + 两步防屏蔽/私聊活口话术 + 防撞单转正式需求）与 `自家好货 · 生成小红书图文`（① 点选 15 天内临期腾空在租机或现货 → ② `1080×1440` 原生画布 4 版式×3 配色封面预览导出 → ③ 双层合规检测与一键复制标题正文）。
7. **算力装机库（SpecBuilderView）**：38 款 GPU/NPU 基准库（含英伟达/国产昇腾等主流型号）+ 大模型显存推演（671B FP8 ≥900GB、70B 全参 ≥1100GB）+ 6%/13%/未税与电费换算 + 对比篮 + 复用高清报价图 + 全网 AI 每日行情与自家底价校准。
8. **全站手感与视觉基础设施**：
   - 统一大气页头（`PageHeader.vue`：26px 主标题 + 实时业务数字 + 40px 舒展按钮 + 饱满立体浮岛切换槽）+ 干净轻顶栏（绿点日期胶囊/返回按钮 + 全局搜索与 AI 录单），侧栏已移除中间冗余盘面统计卡；
   - 右侧画布与顶栏采用左侧深墨青同色系极淡薄雾横向衔接渐变 + 纯背景层鼠标聚光微点阵与轻涟漪（无前景拖尾线，静止自动零耗电休眠）；
   - 全站 28 处中文快捷日历（`DatePicker.vue`）+ 4 处 38 款显卡联想器（`ModelSpecPicker.vue`）+ 滚动数字（`RollingNumber.vue`）；
   - 本地开发预览 `5180` 已接通 `/api` 与 `/uploads` 转发至本地后台 `3080`。

---

## 5. 血泪踩坑与环境防错备忘（避免新电脑重踩）
1. **Windows 字体清晰度与动效铁律**：浅色主工作区使用 `"Segoe UI Variable Display", "Noto Sans SC"` 等清透几何字体栈且必须保持 `-webkit-font-smoothing: auto`、禁止 `font-synthesis: none`、禁止 `backdrop-filter`、弹窗入场禁止留存静止 `transform`；Windows 系统常默认开启 `prefers-reduced-motion: reduce`，纯背景装饰光效勿被其一刀切 `display: none` 误杀；UI 改动交付前**必须用内置浏览器打开预览逐页真机截图自检**（严查横向溢出、小字截断、单字换行、按钮拥挤）。
2. **滚动数字组件标签坑**：`RollingNumber.vue` 根节点必须保持 `<data class="rolling-num">` 且写明 `font: inherit; color: inherit;`，绝不能改回 `<span>`，否则会被卡片/算账区的后代 `span` 样式压小发灰。
3. **库存扣减与退租回流对称**：交付验收扣到 `0` 台时标为 `暂不可用`，退租加回机器并调用 `renewResourceValidity` 时若可租台数 > 0 会自动清掉 `暂不可用` 恢复 `可租`。
4. **Windows PowerShell & Git 推送命令**：
   - PowerShell 5.1 无 `&&`，串联用 `; if ($LASTEXITCODE -eq 0) { ... }`；
   - `node --test` 不自动展开通配符，须用 `(Get-ChildItem src-platform/tests/*.test.js | Sort-Object Name | ForEach-Object { $_.FullName })`；
   - 推送必须显式指定账号与超时：`$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"; git -c credential.https://github.com.username=LiJ152 -c http.version=HTTP/1.1 -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 push origin master`；
   - SSH 传 Linux 多行 bash 脚本须先经 `tr -d '\r' | bash -s`。
5. **本地预览 AI 联调**：本地运行前端预览（`5180`）同时拉起后台 `node server/index.mjs`（`3080`），即可在本地直连测试所有 AI 功能。

---

## 6. 双端镜像同步位置
- **Git 仓库路径**：`.agent-memory/TECH_DIRECTOR_CORE.md`
- **Google Drive 文件夹**：`算力撮合台-协作中转`（Folder ID: `1Lqw6ksi10OFvQlItluF1NXqSKx6zDgSf`）
- **Google Drive 镜像文件名**：`技术总监AI专属核心记忆档案.md`
- **Google Drive 固定 File ID**：`1dKoO70gy_yv76qVMUwEIbv7lvQa4edHw`
- **更新约定**：每次完成重大功能里程碑或阿里云上线后，主开发对话同步更新本文件，并用 `gdrive mutate update <FILE_ID> .agent-memory/TECH_DIRECTOR_CORE.md` 原位覆盖云盘镜像（保持单一文件、不留重复副本）。
