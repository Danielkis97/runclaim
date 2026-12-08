# Mobile (iPhone / Android Expo Go) dev mode
# ------------------------------------------------------------------
# - apps/mobile/.env points at http://<LAN-IP>:8000 so the phone can
#   reach this PC over the same Wi-Fi
# - backend (uvicorn) binds to 0.0.0.0:8000 (LAN-reachable)
# - Expo runs in tunnel mode so the phone can pull the bundle even if
#   the LAN router blocks the Metro port directly
#
# Run from the repo root:    powershell scripts/dev-mobile.ps1
# Stop with:                 powershell scripts/dev-stop.ps1
# ------------------------------------------------------------------

[CmdletBinding()]
param(
  [string]$LanIp = ""
)

# Continue rather than Stop - native commands (alembic / npm) emit INFO
# on stderr and PowerShell 5.1 with "Stop" would abort the script there.
$ErrorActionPreference = "Continue"

$repoRoot = Split-Path -Parent $PSScriptRoot
$mobileDir = Join-Path $repoRoot "apps/mobile"
$venvPython = Join-Path $repoRoot ".venv/Scripts/python.exe"
$envFile = Join-Path $mobileDir ".env"
$logDir = Join-Path $repoRoot ".dev-logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

# 1. Auto-detect LAN IP if not provided
if (-not $LanIp) {
  $candidates = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.*" -and $_.InterfaceAlias -notlike "*Loopback*" } |
    Sort-Object InterfaceMetric
  if ($candidates.Count -eq 0) {
    throw "Could not auto-detect a LAN IP. Re-run with -LanIp <ip>."
  }
  $LanIp = $candidates[0].IPAddress
}
Write-Host "[dev-mobile] using LAN IP: $LanIp"

# 2. Write mobile .env
Set-Content -Path $envFile -Encoding ASCII -Value @"
EXPO_PUBLIC_API_BASE_URL=http://${LanIp}:8000
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=
"@
Write-Host "[dev-mobile] wrote $envFile"

# 3. Backend env
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
$env:JWT_SECRET = "local-dev-secret-do-not-commit"
$env:ALLOW_DEV_USER_FALLBACK = "false"
# Disable activity-eligibility minimums (duration, distance, anti-cheat,
# integrity, area floor) for on-device smoke tests. Never set this in prod.
$env:DEV_NO_ACTIVITY_LIMITS = "1"
$env:PATH = [System.Environment]::GetEnvironmentVariable("PATH","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("PATH","User")

# 4. Ensure SQLite is migrated
Push-Location $repoRoot
try {
  & $venvPython -m alembic upgrade head 2>&1 | Out-Null
} finally { Pop-Location }

# 5. Backend on 0.0.0.0:8000 so the phone can reach it
$backendLog = Join-Path $logDir "backend.log"
$backendProc = Start-Process -FilePath $venvPython `
  -ArgumentList "-m","uvicorn","services.api.app.main:app","--host","0.0.0.0","--port","8000" `
  -WorkingDirectory $repoRoot `
  -WindowStyle Hidden `
  -RedirectStandardOutput $backendLog `
  -RedirectStandardError "$backendLog.err" `
  -PassThru
$backendProc.Id | Set-Content -Path (Join-Path $logDir "backend.pid")
Write-Host "[dev-mobile] backend PID $($backendProc.Id) -> http://${LanIp}:8000  (log: $backendLog)"

# 6. Expo in tunnel mode (uses @expo/ngrok globally; install if missing)
$ngrokInstalled = $false
try { npx --no-install --yes @expo/ngrok --version 2>&1 | Out-Null; $ngrokInstalled = $true } catch {}
if (-not $ngrokInstalled) {
  Write-Host "[dev-mobile] installing @expo/ngrok globally (one-time)..."
  npm install -g "@expo/ngrok@^4.1.0" 2>&1 | Out-Null
}

$expoLog = Join-Path $logDir "expo-tunnel.log"
$expoCmd = "cd `"$mobileDir`"; npx --yes expo start --tunnel --clear"
$expoProc = Start-Process -FilePath "powershell" `
  -ArgumentList "-NoProfile","-Command",$expoCmd `
  -WorkingDirectory $mobileDir `
  -WindowStyle Hidden `
  -RedirectStandardOutput $expoLog `
  -RedirectStandardError "$expoLog.err" `
  -PassThru
$expoProc.Id | Set-Content -Path (Join-Path $logDir "expo-tunnel.pid")
Write-Host "[dev-mobile] expo tunnel PID $($expoProc.Id) (log: $expoLog)"

# 7. Wait for tunnel URL to show up in ngrok's local API
Write-Host "[dev-mobile] waiting for tunnel URL..."
$tunnelUrl = $null
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  try {
    $resp = Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels" -TimeoutSec 3 -ErrorAction Stop
    $https = $resp.tunnels | Where-Object { $_.proto -eq "https" } | Select-Object -First 1
    if ($https) {
      $tunnelUrl = $https.public_url
      break
    }
  } catch { }
}

Write-Host ""
Write-Host "==============================================="
Write-Host "  Backend (LAN)  : http://${LanIp}:8000"
if ($tunnelUrl) {
  $expUrl = $tunnelUrl -replace "^https://","exp://"
  Write-Host "  Expo Go URL    : $expUrl"
  Write-Host "  Open in Safari : $tunnelUrl"
} else {
  Write-Host "  Expo Go URL    : (tunnel still starting - check $expoLog in a few seconds)"
}
Write-Host "==============================================="
Write-Host "Stop everything with:"
Write-Host "  powershell scripts/dev-stop.ps1"
