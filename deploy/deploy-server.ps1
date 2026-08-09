[CmdletBinding()]
param(
    [string]$Server = "user@denizoglu.online"
)

$ErrorActionPreference = "Stop"
$utf8 = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$artifact = Join-Path $repositoryRoot "apps/server/dist/server.cjs"
$nginxConfig = Join-Path $PSScriptRoot "server/nginx-heroes-server.conf"
$releaseId = [DateTimeOffset]::UtcNow.ToString("yyyyMMddHHmmss")
$remoteStage = "/tmp/ironbound-deploy-$releaseId"

function Invoke-Checked {
    param(
        [Parameter(Mandatory)]
        [scriptblock]$Command,
        [Parameter(Mandatory)]
        [string]$FailureMessage
    )

    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw $FailureMessage
    }
}

Push-Location $repositoryRoot
try {
    Invoke-Checked { npm run check -w @ironbound/server } "Server check failed."
    Invoke-Checked { npm run build -w @ironbound/server } "Server build failed."
    if (-not (Test-Path -LiteralPath $artifact)) {
        throw "Build artifact was not found: $artifact"
    }
    if (-not (Test-Path -LiteralPath $nginxConfig)) {
        throw "Nginx config was not found: $nginxConfig"
    }

    Invoke-Checked { ssh $Server "mkdir -m 700 '$remoteStage'" } "Could not create the remote staging directory."
    Invoke-Checked { scp $artifact $nginxConfig "${Server}:$remoteStage/" } "Could not upload deployment files."

    $activate = @"
set -eu
trap "rm -rf -- '$remoteStage'" EXIT
sudo install -o root -g root -m 0644 '$remoteStage/server.cjs' /opt/ironbound-server/server.cjs
sudo cp -a /etc/nginx/snippets/ironbound-server.conf '$remoteStage/ironbound-server.conf.previous'
sudo install -o root -g root -m 0644 '$remoteStage/nginx-heroes-server.conf' /etc/nginx/snippets/ironbound-server.conf
if ! sudo nginx -t; then
  sudo install -o root -g root -m 0644 '$remoteStage/ironbound-server.conf.previous' /etc/nginx/snippets/ironbound-server.conf
  exit 1
fi
sudo systemctl restart ironbound-server.service
attempt=1
until curl --fail --silent http://127.0.0.1:8787/health >/dev/null; do
  if [ "`$attempt" -ge 30 ]; then
    sudo systemctl --no-pager --full status ironbound-server.service || true
    sudo journalctl -u ironbound-server.service -n 50 --no-pager || true
    exit 1
  fi
  attempt=`$((attempt + 1))
  sleep 1
done
sudo systemctl reload nginx.service
sudo systemctl --no-pager --full status ironbound-server.service
curl --fail --silent --show-error http://127.0.0.1:8787/health
"@
    $activate = $activate.Replace("`r`n", "`n")
    Invoke-Checked { ssh -t $Server $activate } "Could not activate the release on the server."

    try {
        $health = Invoke-RestMethod -Uri "https://denizoglu.online/heroes-backend/health" -TimeoutSec 15
        if ($health.ok -ne $true) {
            throw "Health-check returned an unexpected response."
        }
    }
    catch {
        throw "The process is running, but the public health-check failed. Check nginx: $($_.Exception.Message)"
    }

    Write-Host "Ironbound server deployed successfully: https://denizoglu.online/heroes-backend/health"
}
finally {
    Pop-Location
}
