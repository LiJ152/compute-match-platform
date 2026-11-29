# 算力整合平台 · 云服务器部署指南（Ubuntu 22.04）

本平台后端（`server/index.mjs`）**零外部 npm 依赖**，业务数据原子保存于 `server-data/state.json`，每次保存自动生成滚动快照，并按北京时间每日生成一份快照到 `server-data/backups/YYYY-MM-DD.json`。

---

## 第一步：准备本地部署配置（不入库）

1. 复制 `deploy/.env.deploy.example` 到仓库根目录并命名为 `.env.deploy`（已在 `.gitignore` 中忽略，严禁提交到 Git）。
2. 在 `.env.deploy` 中填写你的服务器连接信息：
   - `SERVER_HOST`：你的服务器公网 IP
   - `SERVER_USER`：SSH 登录用户名（默认 `root`）
   - `SSH_KEY_FILE`：如使用 `.pem` 私钥，填写本机路径（已配置免密公钥可留空）
   - `ADMIN_PASS`：仅首次全新初始化服务端 `.env` 时必填强密码（平滑升级已有服务器可留空）
   - `DOMAIN`：如需绑定域名并自动配置 Caddy 免费 HTTPS，填写域名；留空则使用 `http://<SERVER_IP>:3080`

---

## 第二步：一键上传并启动

在仓库根目录打开 PowerShell 运行：
```powershell
.\deploy\deploy.ps1
```
- **域名模式**：若配置了 `DOMAIN`（或在命令中传 `-Domain <你的域名>`），请确保域名 A 记录已解析到服务器 IP，且云防火墙放行 **80** 和 **443** 端口。
- **IP 直连模式**：未配置域名时，请确保云防火墙放行 **3080** 端口，浏览器访问 `http://<SERVER_IP>:3080`。

---

## 安全提醒
- 首次登录后，请及时在右上角 **系统设置 → 数据与备份 → 账号安全** 中定期更新强密码。
- 平滑升级不会覆盖服务器上的 `.env` 与 `server-data/` 真实业务数据。
