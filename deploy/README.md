# 算力整合平台 · 阿里云轻量服务器（Ubuntu 22.04）一键部署指南

目标服务器：`47.109.153.131`（西南1成都 · Ubuntu 22.04）
本平台后端（`server/index.mjs`）**零外部 npm 依赖**，数据原子保存于 `server-data/state.json`，每天自动生成一份快照到 `server-data/backups/YYYY-MM-DD.json`。

---

## 第一步：一键上传并启动（二选一）

### 方式 1：已经把域名 A 记录解析到 `47.109.153.131`（推荐，自动配免费 HTTPS）
在仓库根目录打开 PowerShell 运行：
```powershell
.\deploy\deploy.ps1 -Domain suanli.你的域名.com
```
*(脚本会自动安装 Node.js 20 + Caddy，签发免费 HTTPS 证书；请在阿里云控制台「防火墙」放行 **80** 和 **443** 端口。)*

### 方式 2：先用 IP 直接访问测试（暂不绑域名）
```powershell
.\deploy\deploy.ps1
```
*(请在阿里云控制台「防火墙」放行 **3080** 端口，然后浏览器访问 `http://47.109.153.131:3080`。)*

---

## 首次登录门禁
- **默认账号**：`admin`
- **初始密码**：`Suanli@2026`
- 登录后请第一时间点右上角齿轮 → **「数据与备份 → 账号安全」** 修改为你自己的密码。

---

## 日常更新
以后本地改完任何功能，不需要走 git，再执行一次部署命令即可秒更线上：
```powershell
.\deploy\deploy.ps1 -Domain suanli.你的域名.com
```
*(未绑域名时直接运行 `.\deploy\deploy.ps1`。)*
