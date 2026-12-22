param(
    [switch]$Docker
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root
$PidFile = Join-Path $Root ".run-pids.json"

if (Test-Path $PidFile) {
    $entries = Get-Content $PidFile -Raw | ConvertFrom-Json
    foreach ($entry in @($entries)) {
        if ($entry.pid) {
            $proc = Get-Process -Id $entry.pid -ErrorAction SilentlyContinue
            if ($proc) {
                Write-Host "Stopping $($entry.name) (PID $($entry.pid))..." -ForegroundColor Yellow
                Stop-Process -Id $entry.pid -Force -ErrorAction SilentlyContinue
            }
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
} else {
    Write-Host "No .run-pids.json found (only processes started by .\start.ps1 are tracked)." -ForegroundColor Yellow
}

if ($Docker) {
    Write-Host "Stopping Docker containers (keeping data volumes)..." -ForegroundColor Cyan
    docker compose down
}

Write-Host "Done." -ForegroundColor Green
