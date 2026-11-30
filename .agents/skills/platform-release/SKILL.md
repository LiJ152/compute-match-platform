---
name: platform-release
description: >-
  Use this skill when running full regression verification, committing/pushing to Git,
  or deploying the Compute Match Platform (算力整合平台 / 撮合测试版) to Aliyun.
---

# 算力整合平台 · 验收、提交与上线标准流程

## 1. 本地全量验收（每次业务代码改动必跑）
在 `D:\工作区\算力中心\撮合测试版` 下执行（PowerShell 5.1 不支持 `&&`，统一用 `; if ($LASTEXITCODE -eq 0) { ... }` 串联）：
1. 显式列出 `src-platform/tests/` 下全部 `.test.js` 文件执行 `node --test`（Windows PowerShell 不展开通配符，可用 `(Get-ChildItem src-platform/tests/*.test.js | ForEach-Object { $_.FullName })` 传入 `node --test`），确认全部通过（基线 `113/113`）。
2. 执行真实前端构建：`npx vite build --config vite.platform.config.js`（严禁使用 `npm run build`）。
3. 核查冻结目录未改动：`git diff 550d0e6 -- src/` 输出必须为空。

## 2. 安全提交与显式账号推送 Git
本机 Git 凭据管理器存在多个 GitHub 账号，推送时必须显式指定账号与防卡死超时：
```powershell
$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"; git -c credential.https://github.com.username=LiJ152 -c http.version=HTTP/1.1 -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 push origin master
```

## 3. 同步上线阿里云（仅用户明确要求上线时执行）
1. 执行 `.\deploy\deploy.ps1`，确认退出码为 0 且远端 `suanli-platform.service` 状态为 `active (running)`。
2. 更新 `HANDOFF.md` 中的最新代码基线与线上同步基线，提交并推送 `origin/master`。

## 4. 交付回执检查
- 全程使用大白话，输出标准 6 字段回执，前后对比表必须**单独成段并在上下留空行**。
- **安全脱敏检查**：回执与文档中严禁泄露真实公网 IP、管理员密码、私钥路径或密钥。
