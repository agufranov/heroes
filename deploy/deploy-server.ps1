[CmdletBinding()]
param(
    [string]$Server = "user@denizoglu.online"
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$artifact = Join-Path $repositoryRoot "apps/server/dist/server.cjs"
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
    Invoke-Checked { npm run check -w @ironbound/server } "Проверка сервера завершилась ошибкой."
    Invoke-Checked { npm run build -w @ironbound/server } "Сборка сервера завершилась ошибкой."
    if (-not (Test-Path -LiteralPath $artifact)) {
        throw "После сборки не найден $artifact"
    }

    Invoke-Checked { ssh $Server "mkdir -m 700 '$remoteStage'" } "Не удалось создать временный каталог на сервере."
    Invoke-Checked { scp $artifact "${Server}:$remoteStage/server.cjs" } "Не удалось загрузить серверный bundle."

    $activate = @"
set -eu
sudo install -o root -g root -m 0644 '$remoteStage/server.cjs' /opt/ironbound-server/server.cjs
sudo systemctl restart ironbound-server.service
sudo systemctl --no-pager --full status ironbound-server.service
curl --fail --silent --show-error http://127.0.0.1:8787/health
rm -rf -- '$remoteStage'
"@
    $activate = $activate.Replace("`r`n", "`n")
    Invoke-Checked { ssh -t $Server $activate } "Не удалось активировать release на сервере."

    try {
        $health = Invoke-RestMethod -Uri "https://denizoglu.online/heroes-server/health" -TimeoutSec 15
        if ($health.ok -ne $true) {
            throw "Health-check вернул неожиданный ответ."
        }
    }
    catch {
        throw "Процесс запущен, но публичный health-check не прошёл. Проверьте nginx: $($_.Exception.Message)"
    }

    Write-Host "Ironbound server успешно развёрнут: https://denizoglu.online/heroes-server/health"
}
finally {
    Pop-Location
}
