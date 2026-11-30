# 算力整合平台 · 协作规范、工程红线与防错铁律

> 适用范围：仅在处理「算力整合平台」（`撮合测试版`）相关开发、测试、部署与维护任务时生效；其他项目不适用。

## 1. 定位、重点保护路径与核心不变量
- **产品定位**：纯算力中介日常工作台（供需直签、单列居间服务费、不垫资不锁量），追求轻快顺手，不做重型 ERP、云调度或复杂金融模块。
- **重点保护路径（两级管控）**：
  - **严禁触碰（绝对冻结）**：`src/**`、`index.html`、`vite.config.js`（旧移动端冻结，每批验收必检 `git diff 550d0e6 -- src/` 为空）。
  - **核心业务保护（未经明确需求不随意改动，改动必跑全量单测）**：`src-platform/calculations.js`、`src-platform/data.js`、`src-platform/chatparse.js`、`src-platform/store/*`（`catalog.js`、`match.js`、`seed.js`、`spec-kb.js`、`templates.js`）、`server/index.mjs`。
- **架构与安全红线**：
  - 保持后端零外部 npm 依赖（Node 原生模块）。
  - 严禁在代码、脚本或文档中硬编码真实公网 IP、管理员密码、私钥路径或 API Key；`server-data/` 与 `.env.deploy` 严禁入库。
- **核心不变量**：保留黄金算例 `4439.70 元 / 41.88396226415095%`；文案与 AI 提示词严禁出现「锁货/锁库存/锁量/锁定/保证现货」等违禁表述。

## 2. 任务分流与先读后写
- **纯提问 / 查代码**：只读分析，直接回答，不动任何文件。
- **单文件微调**（改文案、调间距、修明显拼写错误）：直接修改并验收，无需繁琐确认。
- **需求模糊**：先**一次只问一个关键问题**（附带推荐选项），对齐后再继续，严禁靠猜写代码。
- **中等及以上改动**（涉及 >2 个文件、改页面布局、动公共组件或方案落地）：动手前必须先读取目标源码及其引用的 Store/API/样式变量/子组件，列出「去重核对 + 修改文件清单 + 影响范围」，确认后再动手。
- **编排器自主执行**：当用户直接向反重力或编排器提需求时，无需等待 Gemini 出方案或验收，按指令直接去重核对、开发、跑通全量测试并推送；每次推送完成后顺手更新 `HANDOFF.md` 的最新 Commit 和一句话摘要，方便后续按需交由 Gemini 复查。
- **严禁擅自调用 swarm**：未经用户当次明确输入 `/swarm` 或明确要求使用 swarm，严禁擅自启动或调用 swarm（多智能体蜂群），一律单兵直接处理。

## 3. Vue 3 + Vite 防踩坑与审美铁律
- **最小 Diff**：只改与当前任务直接相关的代码，绝不顺手格式化或重构无关代码块；禁止擅自删除原有注释、兼容处理与空值兜底。
- **防连带误伤**：修改公共组件、全局样式 `src-platform/styles.css` 或布局容器前，必须先排查所有引用页面并告知影响范围。
- **样式与响应式安全**：组件样式默认使用 `<style scoped>`，优先复用现有 CSS 变量与组件；禁止直接修改 `props`；使用 `src-platform/data.js` 与 `src-platform/store/*` 原生 `reactive` 状态时注意保持响应式；定时器与事件监听必须在 `onUnmounted` 中清理。
- **环境与 Git 纪律**：禁止未经许可安装/升级依赖、改动 `vite.config.*` / `package.json`，以及执行 `git reset --hard`、`rm -rf` 等破坏性命令。
- **UI / 交互审美基线**：坚持商业级克制与主次分明，忌廉价 AI 套娃框、荧光小竖条、晦涩技术黑话（用业务人话如“存为新单 / 补到老货源 / 补到老需求”）；抽屉与弹窗保持核心必填直出、进阶参数折叠。

## 4. 报错 2 次熔断机制
- 同一个报错或构建异常如果**连续修复 2 次仍未解决，立刻停止改代码**。
- 向用户汇报：报错原因、已尝试的 2 种方案以及接下来的建议选项，由用户决定如何处理，禁止死循环瞎试。

## 5. 验收、提交与备用通道
- **真实构建命令**：`npx vite build --config vite.platform.config.js`（**绝不使用 `package.json` 中的 `npm run build`**，那是旧移动端构建命令）。
- **全量回归**：每批改动完成后，必须在 `src-platform/tests/` 下显式列出并跑通全部 11 个测试文件（当前基线 `106/106`）+ `vite build` + `git diff 550d0e6 -- src/` 为空。
- **规范提交**：每批独立 commit 并推送 `origin/master`（**默认仅推 Git，暂不自动同步阿里云，待用户明确确认上线时再执行 `.\deploy\deploy.ps1`**）。
- **Google Drive 仅作备用通道**：日常简短沟通与交付回执继续在聊天中直接收发，不走 Google Drive；仅在「仓库改私有后需要 Gemini 审代码/查 diff」或「长方案、大段报错日志、业务报价表/数据备份不方便复制」时，通过 Google Drive 的「算力撮合台-协作中转」文件夹中转。严禁将服务器密码、SSH 私钥、`.env` 或 `.env.deploy` 放进 Google Drive。
- **标准交付回执**：每批推送完成后固定按以下结构汇报，**全程使用大白话，禁止堆砌代码变量名或晦涩技术术语**：
  - **最新 Commit**：`<commit-hash>`
  - **本次落地**：必须使用 Markdown 对比表（`改动项 | 改之前 | 改之后`）讲清实际体验与效果变化
  - **跳过/合并项**：原方案中因重复或过重未做的项及一句大白话原因
  - **测试结果**：共多少个测试文件 / 多少条全部通过，新增了哪些验证点
  - **线上同步**：已同步部署阿里云 / 仅推 Git 暂未上线
  - **待确认/遗留点**：边界情况或需用户拍板的交互

## 6. Windows 与远程部署环境约定
- PowerShell 5.1 不支持 `&&`，串联命令统一使用 `; if ($LASTEXITCODE -eq 0) { ... }`。
- `node --test` 在 Windows PowerShell 下不展开通配符，须显式列出 `src-platform/tests/*.test.js` 的具体文件名。
- 通过 SSH 向 Linux 传入多行 bash 脚本时，先经 `tr -d '\r' | bash -s` 剥离 CRLF。
- 本机 Git 凭据管理器存在多个 GitHub 账号，非交互推送本仓库时须显式指定账号与防卡死超时：`$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"; git -c credential.https://github.com.username=LiJ152 -c http.version=HTTP/1.1 -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 push origin master`。
