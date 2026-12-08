# Desktop / Web dev mode
# ------------------------------------------------------------------
# - apps/mobile/.env points at http://localhost:8000
# - backend (uvicorn) binds to 127.0.0.1:8000
# - Expo Web serves the bundle at http://localhost:19006
#
# Run from the repo root:    powershell scripts/dev-desktop.ps1
# Stop with:                 powershell scripts/dev-stop.ps1
# ------------------------------------------------------------------

# NOTE: keep $ErrorActionPreference at "Continue" - alembic / npm / uvicorn
# write INFO lines to stderr in dev mode, and PowerShell 5.1 with "Stop"
# treats every stderr line as a script-terminating error.
$ErrorActionPreference = "Continue"

$repoRoot = Split-Path -Parent $PSScriptRoot
$mobileDir = Join-Path $repoRoot "apps/mobile"
$venvPython = Join-Path $repoRoot ".venv/Scripts/python.exe"
$envFile = Join-Path $mobileDir ".env"
$logDir = Join-Path $repoRoot ".dev-logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

# 1. Write the desktop .env (overwrite any existing one)
Set-Content -Path $envFile -Encoding ASCII -Value @"
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=
"@
Write-Host "[dev-desktop] wrote $envFile"

# 2. Backend env
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
$env:JWT_SECRET = "local-dev-secret-do-not-commit"
$env:ALLOW_DEV_USER_FALLBACK = "false"
# Dev override: skip duration/distance/anti-cheat/integrity/area minimums so
# the on-device tester can capture cells without a 5-min real run. Never set
# this in prod.
$env:DEV_NO_ACTIVITY_LIMITS = "1"
$env:PATH = [System.Environment]::GetEnvironmentVariable("PATH","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("PATH","User")

# 3. Ensure SQLite is migrated (idempotent)
Push-Location $repoRoot
try {
  & $venvPython -m alembic upgrade head 2>&1 | Out-Null
} finally { Pop-Location }

# 4. Start backend in the background, logging to .dev-logs/backend.log
$backendLog = Join-Path $logDir "backend.log"
$backendProc = Start-Process -FilePath $venvPython `
  -ArgumentList "-m","uvicorn","services.api.app.main:app","--host","127.0.0.1","--port","8000" `
  -WorkingDirectory $repoRoot `
  -WindowStyle Hidden `
  -RedirectStandardOutput $backendLog `
  -RedirectStandardError "$backendLog.err" `
  -PassThru
$backendProc.Id | Set-Content -Path (Join-Path $logDir "backend.pid")
Write-Host "[dev-desktop] backend PID $($backendProc.Id) -> http://localhost:8000  (log: $backendLog)"

# 5. Start Expo Web in the background on :19006
$expoLog = Join-Path $logDir "expo-web.log"
$expoCmd = "cd `"$mobileDir`"; npx --yes expo start --web --port 19006 --clear"
$expoProc = Start-Process -FilePath "powershell" `
  -ArgumentList "-NoProfile","-Command",$expoCmd `
  -WorkingDirectory $mobileDir `
  -WindowStyle Hidden `
  -RedirectStandardOutput $expoLog `
  -RedirectStandardError "$expoLog.err" `
  -PassThru
$expoProc.Id | Set-Content -Path (Join-Path $logDir "expo-web.pid")
Write-Host "[dev-desktop] expo web PID $($expoProc.Id) -> http://localhost:19006  (log: $expoLog)"

Write-Host ""
Write-Host "==============================================="
Write-Host "  Backend  : http://localhost:8000/health"
Write-Host "  Swagger  : http://localhost:8000/docs"
Write-Host "  App (web): http://localhost:19006"
Write-Host "==============================================="
Write-Host "First bundle takes ~30 s. Stop everything with:"
Write-Host "  powershell scripts/dev-stop.ps1"
