param(
    [switch]$Workers,
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$Python = Join-Path $Root ".venv\Scripts\python.exe"
$PidFile = Join-Path $Root ".run-pids.json"

if (-not (Test-Path (Join-Path $Root ".env"))) {
    throw ".env is missing. Copy .env.example to .env and configure local demo values first."
}
if (-not (Test-Path $Python)) {
    throw ".venv is missing. Create it and install dependencies first (see README.md)."
}

function Test-Port([int]$Port) {
    return $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
}

Write-Host "[1/4] Starting Docker services (PostgreSQL, Redis, Ollama)..." -ForegroundColor Cyan
docker compose up -d --wait
if ($LASTEXITCODE -ne 0) {
    throw "docker compose failed. Ensure Docker Desktop is running."
}

Write-Host "[2/4] Ensuring database schema is up to date..." -ForegroundColor Cyan
& $Python -m alembic upgrade head
if ($LASTEXITCODE -ne 0) {
    throw "alembic upgrade head failed."
}

$Started = @()

Write-Host "[3/4] Starting API and frontend..." -ForegroundColor Cyan
if (Test-Port 8000) {
    Write-Host "  - API already listening on http://127.0.0.1:8000 (skipping)" -ForegroundColor Yellow
} else {
    $apiProc = Start-Process -FilePath $Python `
        -ArgumentList "-m", "uvicorn", "estatepilot.main:app", "--no-access-log", "--port", "8000" `
        -WorkingDirectory $Root `
        -WindowStyle Minimized `
        -PassThru
    $Started += @{ name = "api"; pid = $apiProc.Id }
    Write-Host "  - Started API (PID $($apiProc.Id))" -ForegroundColor Green
}

if (Test-Port 5173) {
    Write-Host "  - Frontend already listening on http://127.0.0.1:5173 (skipping)" -ForegroundColor Yellow
} else {
    $webProc = Start-Process -FilePath "npm.cmd" `
        -ArgumentList "--prefix", "apps/web", "run", "dev" `
        -WorkingDirectory $Root `
        -WindowStyle Minimized `
        -PassThru
    $Started += @{ name = "web"; pid = $webProc.Id }
    Write-Host "  - Started Frontend (PID $($webProc.Id))" -ForegroundColor Green
}

if ($Workers) {
    Write-Host "  - Starting Celery workers and single Beat scheduler..." -ForegroundColor Cyan
    $w1 = Start-Process -FilePath $Python `
        -ArgumentList "-m", "celery", "-A", "estatepilot.worker:app", "worker", "-Q", "estatepilot", "--pool=solo", "--loglevel=INFO" `
        -WorkingDirectory $Root -WindowStyle Minimized -PassThru
    $w2 = Start-Process -FilePath $Python `
        -ArgumentList "-m", "celery", "-A", "estatepilot.worker:app", "worker", "-Q", "estatepilot.documents", "--pool=solo", "--hostname=documents@%h", "--loglevel=INFO" `
        -WorkingDirectory $Root -WindowStyle Minimized -PassThru
    $beat = Start-Process -FilePath $Python `
        -ArgumentList "-m", "celery", "-A", "estatepilot.worker:app", "beat", "--loglevel=INFO" `
        -WorkingDirectory $Root -WindowStyle Minimized -PassThru
    $Started += @(
        @{ name = "worker-main"; pid = $w1.Id },
        @{ name = "worker-documents"; pid = $w2.Id },
        @{ name = "beat"; pid = $beat.Id }
    )
    Write-Host "  - Started workers (PIDs $($w1.Id), $($w2.Id)) and Beat (PID $($beat.Id))" -ForegroundColor Green
}

if ($Started.Count -gt 0) {
    $Existing = @()
    if (Test-Path $PidFile) {
        $parsed = Get-Content $PidFile -Raw | ConvertFrom-Json
        if ($parsed) { $Existing = @($parsed) }
    }
    ($Existing + $Started) | ConvertTo-Json | Set-Content $PidFile
}

Write-Host "[4/4] Waiting for API readiness and frontend..." -ForegroundColor Cyan
$Ready = $false
for ($i = 0; $i -lt 30; $i++) {
    if ((Test-Port 8000) -and (Test-Port 5173)) {
        try {
            $r = Invoke-RestMethod "http://127.0.0.1:8000/api/v1/ready" -TimeoutSec 2
            if ($r.status -eq "ready") {
                $Ready = $true
                break
            }
        } catch {
            # API still warming up or running an older process without /ready
            try {
                $h = Invoke-RestMethod "http://127.0.0.1:8000/api/v1/health" -TimeoutSec 2
                if ($h.status -eq "ok") {
                    $Ready = $true
                    break
                }
            } catch {}
        }
    }
    Start-Sleep -Seconds 1
}

if (-not $Ready) {
    Write-Warning "Services started, but readiness check timed out. Check the minimized API/Frontend windows."
} else {
    Write-Host ""
    Write-Host "EstatePilot AI is running!" -ForegroundColor Green
    Write-Host "  Frontend : http://127.0.0.1:5173"
    Write-Host "  API Docs : http://127.0.0.1:8000/docs"
    Write-Host "  Readiness: http://127.0.0.1:8000/api/v1/ready"
    Write-Host "  Demo user: admin / sales (passwords are in .env)"
    Write-Host "  Stop all : .\stop.ps1  (or .\stop.ps1 -Docker to also stop containers)"
    if ($OpenBrowser) {
        Start-Process "http://127.0.0.1:5173"
    }
}
