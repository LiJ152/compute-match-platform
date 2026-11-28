param(
  [string]$ServerHost = "47.109.153.131",
  [string]$User = "root",
  [string]$RemoteDir = "/opt/suanli-platform",
  [string]$Domain = "",
  [int]$Port = 3080,
  [string]$KeyFile = "$env:USERPROFILE\.ssh\pingtai.pem"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot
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

Write-Host "==> 3. 上传到 ${User}@${ServerHost}:${RemoteDir} (如提示输入密码请输入服务器 root 密码)..." -ForegroundColor Cyan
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

# 自动安装 Node.js 20 LTS（若缺失或低于 18）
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

tar -xzf /tmp/suanli-deploy.tar.gz -C ${RemoteDir}
rm -f /tmp/suanli-deploy.tar.gz

if [ ! -f ${RemoteDir}/.env ]; then
  cat > ${RemoteDir}/.env <<EOF
PORT=${Port}
HOST=${ListenHost}
DATA_DIR=${RemoteDir}/server-data
DIST_DIR=${RemoteDir}/dist-platform
ADMIN_USER=admin
ADMIN_PASS=Suanli@2026
COOKIE_SECURE=${CookieSecure}
EOF
else
  sed -i "s/^HOST=.*/HOST=${ListenHost}/" ${RemoteDir}/.env || true
  sed -i "s/^COOKIE_SECURE=.*/COOKIE_SECURE=${CookieSecure}/" ${RemoteDir}/.env || true
fi

cp ${RemoteDir}/deploy/suanli-platform.service /etc/systemd/system/suanli-platform.service
id -u www-data >/dev/null 2>&1 || useradd --system --no-create-home www-data
chown -R www-data:www-data ${RemoteDir}
systemctl daemon-reload
systemctl enable suanli-platform
systemctl restart suanli-platform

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
ssh @SshOpts "${User}@${ServerHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "远程部署命令执行失败" }

Remove-Item $Bundle -Force -ErrorAction SilentlyContinue
if ($Domain) {
  Write-Host "`n部署完成！请访问：https://${Domain}" -ForegroundColor Green
  Write-Host "请确保阿里云轻量应用服务器防火墙已放行 80 和 443 端口，且域名 A 记录已指向 ${ServerHost}。" -ForegroundColor Yellow
} else {
  Write-Host "`n部署完成！请访问：http://${ServerHost}:${Port}" -ForegroundColor Green
  Write-Host "请确保阿里云轻量应用服务器防火墙已放行 ${Port} 端口（若绑定域名可加 -Domain suanli.你的域名.com 自动配免费 HTTPS）。" -ForegroundColor Yellow
}
