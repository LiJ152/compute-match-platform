# 待执行精修蓝图：找客鱼塘 + 录单窗拓客升级（已于 `d8ae269` 全量落地）

> **当前状态**：已于 `d8ae269` 全量落地并通过 16 个测试文件 / 147 条单测 + Vite 正式构建（仅推 GitHub，待老板验收确认后再同步阿里云）。  
> **安全声明**：本文件不含任何真实服务器 IP、密码、私钥或 API 密钥。

---

## 目标与深度打磨说明

本方案以《03-找客鱼塘精修施工方案》为底本，对齐**当前真实最新仓库基线（`672b9ae`，15 个测试文件 `137/137` 全绿，已全量上线阿里云）**，按**「有效拓客：没用的花架子全砍、真有用的补齐最后一厘米」**原则完成定稿设计：

- **左加一页**：左侧导航栏「人脉同行」正下方新增 `找客鱼塘`（路由 `/fishpond`，组件 `src-platform/views/GrowthFishpondView.vue`），含 `蹲鱼塘截流` 与 `小红书3分钟出图` 两段切换。
- **右升两处**：原地升级右上角 `RecordDrawer.vue` 的 `群聊批量筛`（多 `.txt` 防乱码、踢单卡短时散客、带客同行对缝话术、含税同口径拆穿未税假低价、半熟买方先存鱼塘）与 `单条粘贴拆`（1 对 1 微信私聊认出在谈老单、一句话进展、相对日期换算、客户还价调用黄金公式反推最高上游底价）。

---

## 相比 03 原稿必做的 7 项关键纠偏与实战补强

| 序号 | 原 03 方案写法 / 盲区 | 为什么会有问题 | 精修后的做法（施工必按此执行） |
| :--- | :--- | :--- | :--- |
| **1** | 小红书推荐条写的是扫描 `state.leases` | 平台真实状态里**根本没有 `state.leases` 数组**，在租单均在 `state.deals` 中 | 按「在租台账」同一口径扫描 `state.deals` 中 **15 天内到期且未退租/未续签**的在租机器 + `state.resources` 新录上架好货 |
| **2** | 顶部通搜雷达只写了 `site:edu.cn` 等高级搜索语法 | 百度对复杂括号与 `site:` 组合支持极差；不开代理打不开 Google | 雷达右上角提供 **`必应直搜（默认免翻，完美支持高级语法） / 百度 / Google`** 切换，第 1 颗按钮同时覆盖高校与政企招采询价公示 |
| **3** | 鱼塘评论防吞评只给固定 1 句模板，且仅提示“去对方主页留话” | 同帖回复多条同文案易被折叠；复制评论只有昵称无主页链接 | 防吞评话术内置 **3 套内行切入角度（显存互联 / 含税包电 / 远程实测）支持「换一句口吻」**；评论人旁配 **「复制昵称去搜主页」**；点鱼塘帖「开帖巡塘」时**自动选中该帖并聚焦粘贴框** |
| **4** | 小红书封面图只写了「下载高清 PNG」 | 电脑端发群或网页版创作者中心先存盘再找文件太慢 | 同时提供 **「一键复制高清图到剪贴板」+「下载高清 PNG」** |
| **5** | 群聊筛出的买方线索只能直接进「正式需求全表」 | 半生不熟的问价客直接塞进正式需求表会污染主账本 | 群聊批量筛底部补 **「半熟买方先存鱼塘」** 分流按钮，聊响再一键转正式需求 |
| **6** | 单条粘贴私聊“按称呼或讨论卡型匹配在谈老单” | 若仅凭同卡型（如 H200）匹配，录新客会被误认成老客户 | **加严防误认规则**：优先必须命中**客户名 / 联系人姓名 / 微信号 / 手机号**；仅当多轮 1 对 1 对话且无新客名冲突时在右栏顶部显示轻巧「已认出在谈商机」快捷条，不挡正常录新单 |
| **7** | 顶部再摆一排 4 张统计大卡片 | 白占鱼塘首屏高度；且左侧栏新增项需兼顾小屏笔记本高度 | **砍掉鱼塘页顶部冗余大统计卡**，首屏直出「通搜雷达 + 鱼塘夹 + 双栏收菜台」；微调 `.side-rail` 间距确保 `1280×768` 零纵向滚动条 |

---

## 分层文件施工清单

1. **[NEW] `src-platform/store/growth.js`**：
   - 双层违禁词与公域限流词检测及 `sanitizePublicCopy` 一键合规替换（敏感词字典仅放此纯 JS 文件，`.vue` 文件零违禁词字面量，确保 `workbench.test.js` 全绿）；
   - `parseFishpondInput(rawText, { post, today })`：自动识别评论区多楼层（过滤水贴/帖主自回、`帖主未回` 标红置顶、继承 `post.model`）与高校/政企采购询价公告（配置、预算、截止倒计时、老师电话邮箱、过期归档）；
   - `buildFishpondOutreachTexts({ lead, resource, role, variantIndex, marginRate })`：隐去供应商真名与拿货底价，输出 3 套可切换口吻的评论区 0 数字/0 联系方式防吞评话术 + 区间活口价主页/私聊报价（非 `boss` 视角严格隐藏底价与毛利计算）；
   - `getXhsRecommendedSources(state, { today })` + `buildXhsCopyPack(...)` + `formatRangeLivePrice(...)`；
   - `matchActiveDealFromPrivateChat(rawText, state, { today })`：中文相对日期换算 `YYYY-MM-DD` + 提取客户还价调用 `reverseCalculateDeal` 反推最高上游底价 + 精准老单识别。
2. **[MODIFY] `src-platform/data.js` & `src-platform/store/seed.js`**：
   - `emptyState`、`normalizeState`、`BACKUP_COLLECTION_KEYS`、`resetDemo`、`clearLocalBusinessState` 纳入 `fishpondPosts` 与 `fishpondLeads`；
   - 导出 `saveFishpondPost`、`deleteFishpondPost`、`touchFishpondPostChecked`、`saveFishpondLeads`、`updateFishpondLeadStatus`、`convertFishpondLeadToDemand`；
   - `seed.js` 内置 2 条演示鱼塘帖与 3 条演示潜客（`isDemo: true`，零违禁词）。
3. **[MODIFY] `src-platform/chatparse.js`**：
   - `decodeChatFileBuffer(arrayBuffer)`：`TextDecoder('utf-8', { fatal: true })` 失败自动回退 `TextDecoder('gb18030')`；
   - `analyzeGroupChat` 增量踢除单卡小时级学生散客（归入 `noiseItems` 可展开防误杀）、高亮 `带客同行` 并生成对缝保护话术、新增 `evaluateBatchResourcePriceTruth` 按 13% 专票同口径拆穿未税假低价。
4. **[MODIFY] `server/index.mjs`**：
   - `/api/ai/chat` 内仅新增可选分支 `task === "fishpond_parse"` 与 `task === "followup_summary"`（均强制过 `sanitizeForbiddenText`）。
5. **[NEW] `src-platform/views/GrowthFishpondView.vue` + [MODIFY] `src-platform/router.js` & `src-platform/App.vue`**：
   - 左侧栏「人脉同行」正下方新增 `找客鱼塘`（极简纯数字 `.rail-badge` 仅显示鲜活待搭话人数）；
   - 完整实现 `蹲鱼塘截流`（通搜雷达 + 常青鱼塘夹 + 5 天自动归档双栏坐席台 + 5 秒撤销 + 机房胶囊秒换双招话术）与 `小红书3分钟出图`（`1080×1440` 原生 Canvas 手机备忘录 & 省钱算账表 2 版式 × 3 配色 + 一键复制图片/下载 PNG + 双层违禁词标红替换）。
6. **[MODIFY] `src-platform/components/RecordDrawer.vue`**：
   - 保持 `min(1080px, 96vw) × min(790px, 90vh)` 固定居中尺寸不抖动；接入多 `.txt` 拖入解码、四向洗客展示、半熟买方先存鱼塘、单条私聊认老单一键记入商机时间线。
7. **[NEW] `src-platform/tests/growth.test.js`**：
   - 覆盖全部新增规则、GB18030 解码、双层违禁词拦截、`.vue` 源码 0 违禁词扫描与非 `boss` 脱敏断言；全量跑通 **16 个测试文件** + `npx vite build --config vite.platform.config.js` + `git diff 550d0e6 -- src/ index.html vite.config.js` 为空 + 内置浏览器实测截图。
