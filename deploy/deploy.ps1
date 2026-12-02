param(
  [string]$ServerHost = "",
  [string]$User = "",
  [string]$RemoteDir = "",
  [string]$Domain = "",
  [int]$Port = 0,
  [string]$KeyFile = "",
  [string]$AdminUser = "",
  [string]$AdminPass = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

# 从仓库根目录 .env.deploy 读取私有配置（已被 .gitignore 忽略）
$EnvDeployFile = Join-Path $RepoRoot ".env.deploy"
$Cfg = @{}
if (Test-Path $EnvDeployFile) {
  Get-Content $EnvDeployFile -Encoding UTF8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line -match "^([^=]+)=(.*)$") {
      $Cfg[$Matches[1].Trim()] = $Matches[2].Trim()
    }
  }
}

if (-not $ServerHost) { $ServerHost = $Cfg["SERVER_HOST"] }
if (-not $User)       { $User = if ($Cfg["SERVER_USER"]) { $Cfg["SERVER_USER"] } else { "root" } }
if (-not $RemoteDir)  { $RemoteDir = if ($Cfg["REMOTE_DIR"]) { $Cfg["REMOTE_DIR"] } else { "/opt/suanli-platform" } }
if (-not $Domain -and $Cfg["DOMAIN"]) { $Domain = $Cfg["DOMAIN"] }
if ($Port -le 0)      { $Port = if ($Cfg["PORT"]) { [int]$Cfg["PORT"] } else { 3080 } }
if (-not $KeyFile -and $Cfg["SSH_KEY_FILE"]) { $KeyFile = $Cfg["SSH_KEY_FILE"] }
if (-not $AdminUser)  { $AdminUser = if ($Cfg["ADMIN_USER"]) { $Cfg["ADMIN_USER"] } else { "admin" } }
if (-not $AdminPass -and $Cfg["ADMIN_PASS"]) { $AdminPass = $Cfg["ADMIN_PASS"] }

if (-not $ServerHost) {
  throw "未配置 SERVER_HOST。请先复制 deploy/.env.deploy.example 为根目录 .env.deploy 并填写服务器地址，或传入 -ServerHost 参数。"
}

$SshOpts = @("-o", "StrictHostKeyChecking=accept-new")
if ($KeyFile -and (Test-Path $KeyFile)) {
  $SshOpts += @("-i", $KeyFile)
}

Write-Host "==> 1. 构建前端生产包 (dist-platform)..." -ForegroundColor Cyan
npx vite build --config vite.platform.config.js
if ($LASTEXITCODE -ne 0) { throw "前端构建失败" }

Write-Host "==> 2. 打包待上传文件..." -ForegroundColor Cyan
$Bundle = Join-Path $env:TEMP "suanli-deploy.tar.gz"
if (Test-Path $Bundle) { Remove-Item $Bundle -Force }
tar -czf $Bundle dist-platform server deploy

Write-Host "==> 3. 上传到 ${User}@${ServerHost}:${RemoteDir} ..." -ForegroundColor Cyan
ssh @SshOpts "${User}@${ServerHost}" "mkdir -p ${RemoteDir}/server-data"
if ($LASTEXITCODE -ne 0) { throw "SSH 连接失败" }
scp @SshOpts $Bundle "${User}@${ServerHost}:/tmp/suanli-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "SCP 上传失败" }

$ListenHost = if ($Domain) { "127.0.0.1" } else { "0.0.0.0" }
$CookieSecure = if ($Domain) { "true" } else { "false" }

Write-Host "==> 4. 远程安装环境、解压并重启服务 (Ubuntu 22.04)..." -ForegroundColor Cyan
$remoteCmd = @"
set -e
export DEBIAN_FRONTEND=noninteractive

NEED_NODE=0
if ! command -v node >/dev/null 2>&1; then
  NEED_NODE=1
else
  NODE_MAJOR=`$(node -v | sed 's/v//' | cut -d. -f1)
  if [ "`$NODE_MAJOR" -lt 18 ]; then NEED_NODE=1; fi
fi

if [ "`$NEED_NODE" -eq 1 ]; then
  echo "Installing Node.js 20 LTS..."
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

STAGE_DIR="/tmp/suanli-stage-`$`$"
rm -rf "`$STAGE_DIR"
mkdir -p "`$STAGE_DIR"
tar -xzf /tmp/suanli-deploy.tar.gz -C "`$STAGE_DIR"
rm -f /tmp/suanli-deploy.tar.gz

# 原子切换 dist-platform / server / deploy，杜绝部署中途页面 404
rm -rf "${RemoteDir}/dist-platform.old"
if [ -d "${RemoteDir}/dist-platform" ]; then
  mv "${RemoteDir}/dist-platform" "${RemoteDir}/dist-platform.old"
fi
mv "`$STAGE_DIR/dist-platform" "${RemoteDir}/dist-platform"
rm -rf "${RemoteDir}/dist-platform.old"
rm -rf "${RemoteDir}/server" "${RemoteDir}/deploy"
mv "`$STAGE_DIR/server" "${RemoteDir}/server"
mv "`$STAGE_DIR/deploy" "${RemoteDir}/deploy"
rm -rf "`$STAGE_DIR"

if [ ! -f ${RemoteDir}/.env ]; then
  if [ -z "${AdminPass}" ]; then
    echo "ERROR: 首次初始化需要提供 ADMIN_PASS（请在 .env.deploy 设置 ADMIN_PASS 或传 -AdminPass）" >&2
    exit 1
  fi
  cat > ${RemoteDir}/.env <<EOF
PORT=${Port}
HOST=${ListenHost}
DATA_DIR=${RemoteDir}/server-data
DIST_DIR=${RemoteDir}/dist-platform
ADMIN_USER=${AdminUser}
ADMIN_PASS=${AdminPass}
COOKIE_SECURE=${CookieSecure}
EOF
else
  sed -i "s/^HOST=.*/HOST=${ListenHost}/" ${RemoteDir}/.env || true
  sed -i "s/^COOKIE_SECURE=.*/COOKIE_SECURE=${CookieSecure}/" ${RemoteDir}/.env || true
fi

cp ${RemoteDir}/deploy/suanli-platform.service /etc/systemd/system/suanli-platform.service
id -u www-data >/dev/null 2>&1 || useradd --system --no-create-home www-data
# 最小权限隔离：代码只读归 root:www-data，仅 server-data 与 .env 授权给运行用户
chown -R root:www-data ${RemoteDir}/dist-platform ${RemoteDir}/server ${RemoteDir}/deploy
chmod -R a+rX,go-w ${RemoteDir}/dist-platform ${RemoteDir}/server ${RemoteDir}/deploy
chown -R www-data:www-data ${RemoteDir}/server-data
chmod 750 ${RemoteDir}/server-data
chown root:www-data ${RemoteDir}/.env
chmod 640 ${RemoteDir}/.env
systemctl daemon-reload
systemctl enable suanli-platform
systemctl restart suanli-platform

# 启动后自动健康探活，确保服务真正就绪
HEALTH_OK=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "http://127.0.0.1:${Port}/api/health" >/dev/null 2>&1; then
    HEALTH_OK=1
    break
  fi
  sleep 1
done
if [ "`$HEALTH_OK" -ne 1 ]; then
  echo "ERROR: /api/health 探活失败，请查看 journalctl -u suanli-platform" >&2
  systemctl status suanli-platform --no-pager -l | tail -n 20 >&2
  exit 1
fi

if [ -n "${Domain}" ]; then
  if ! command -v caddy >/dev/null 2>&1; then
    echo "Installing Caddy for automatic HTTPS..."
    apt-get update -y
    apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg --yes
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y
    apt-get install -y caddy
  fi
  sed "s/YOUR_DOMAIN/${Domain}/g" ${RemoteDir}/deploy/Caddyfile > /etc/caddy/Caddyfile
  systemctl enable caddy
  systemctl reload caddy || systemctl restart caddy
fi

systemctl status suanli-platform --no-pager -l | head -n 12
"@

# 剥离 Windows CRLF 后通过管道交由远程 bash 执行，避免 set: -\r 报错
($remoteCmd -replace "`r`n", "`n") | ssh @SshOpts "${User}@${ServerHost}" "tr -d '\r' | bash -s"
if ($LASTEXITCODE -ne 0) { throw "远程部署命令执行失败" }

Remove-Item $Bundle -Force -ErrorAction SilentlyContinue
if ($Domain) {
  Write-Host "`n部署完成！请访问：https://${Domain}" -ForegroundColor Green
} else {
  Write-Host "`n部署完成！请访问：http://${ServerHost}:${Port}" -ForegroundColor Green
}
