# 算力整合平台 · 协作规范与工程红线

> 适用范围：仅在处理「算力整合平台」（`撮合测试版`）相关开发、测试、部署与维护任务时生效。

## 1. 定位与工程红线
- **产品定位**：纯算力中介日常工作台，追求轻快顺手，不做重型 ERP、云调度或复杂金融模块。
- **架构红线**：保持后端零外部 npm 依赖；严禁改动旧移动端 `src/**`、`index.html`、`vite.config.js`（每批验收需验证 `git diff 550d0e6 -- src/` 为空）。
- **安全红线**：不在代码、脚本或文档中硬编码真实公网 IP、管理员密码、私钥路径或密钥；`server-data/` 严禁入库。
- **核心不变量**：保留黄金算例 `4439.70 元 / 41.88396226415095%`；文案不得出现「锁货/锁库存/锁量/保证现货」等违禁表述。

## 2. 标准四步迭代流程（「Gemini 出方案 + 反重力实施」）
1. **接单先去重**：收到方案后先对照本地代码核对，列出「已存在跳过/合并项、拟修改文件与落点」，等用户确认后再写代码。
2. **编排器自主执行**：当用户直接向反重力或编排器提需求时，无需等待 Gemini 出方案或验收，按指令直接去重核对、开发、跑通全量测试并推送；每次推送完成后顺手更新 `HANDOFF.md` 的最新 Commit 和一句话摘要，方便后续按需交由 Gemini 复查。
3. **小步实现 + 必跑全量单测**：每批改动完成后，必须在 `src-platform/tests/` 下逐文件跑通全部 `node --test`（含新增单测）及 `npx vite build --config vite.platform.config.js`。
4. **规范提交**：每批独立 commit 并推送 Git 仓库（**默认仅推 Git，暂不自动同步阿里云，待用户明确确认上线时再部署**）。
5. **Google Drive 仅作备用通道**：日常简短沟通与交付回执继续在聊天中直接收发，不走 Google Drive；仅在「仓库改私有后需要 Gemini 审代码/查 diff」或「长方案、大段报错日志、业务报价表/数据备份不方便复制」时，通过 Google Drive 的「算力撮合台-协作中转」文件夹中转。严禁将服务器密码、SSH 私钥、`.env` 或 `.env.deploy` 放进 Google Drive。
6. **标准交付回执**：每批推送完成后固定按以下结构汇报，**全程使用大白话，禁止堆砌代码变量名或晦涩技术术语**：
   - **最新 Commit**：`<commit-hash>`
   - **本次落地**：必须使用 Markdown 对比表（`改动项 | 改之前 | 改之后`）讲清实际体验与效果变化
   - **跳过/合并项**：原方案中因重复或过重未做的项及一句大白话原因
   - **测试结果**：共多少个测试文件 / 多少条全部通过，新增了哪些验证点
   - **线上同步**：已同步部署阿里云 / 仅推 Git 暂未上线
   - **待确认/遗留点**：边界情况或需用户拍板的交互

## 3. Windows 与远程部署环境约定
- PowerShell 5.1 不支持 `&&`，串联命令统一使用 `; if ($LASTEXITCODE -eq 0) { ... }`。
- `node --test` 在 Windows PowerShell 下不展开通配符，须显式列出 `src-platform/tests/*.test.js` 的具体文件名。
- 通过 SSH 向 Linux 传入多行 bash 脚本时，先经 `tr -d '\r' | bash -s` 剥离 CRLF。
- 本机 Git 凭据管理器存在多个 GitHub 账号，非交互推送本仓库时须显式指定账号与防卡死超时：`$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"; git -c credential.https://github.com.username=LiJ152 -c http.version=HTTP/1.1 -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 push origin master`。
