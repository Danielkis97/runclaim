# Stop any dev server started by dev-desktop.ps1 or dev-mobile.ps1
# ------------------------------------------------------------------

$ErrorActionPreference = "SilentlyContinue"

$repoRoot = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $repoRoot ".dev-logs"

function Stop-PidFile($pidFile) {
  if (-not (Test-Path $pidFile)) { return }
  $pids = Get-Content $pidFile -ErrorAction SilentlyContinue
  foreach ($p in $pids) {
    if ($p -as [int]) {
      $proc = Get-Process -Id $p -ErrorAction SilentlyContinue
      if ($proc) {
        Write-Host "[dev-stop] killing $($proc.ProcessName) (PID $p)"
        # PowerShell jobs spawn a child Node - kill the tree, not just the parent.
        try { taskkill /F /T /PID $p 2>&1 | Out-Null } catch {}
      }
    }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

Stop-PidFile (Join-Path $logDir "backend.pid")
Stop-PidFile (Join-Path $logDir "expo-web.pid")
Stop-PidFile (Join-Path $logDir "expo-tunnel.pid")

# Belt and braces - anything still bound to the dev ports
foreach ($port in 8000, 8081, 19006, 4040) {
  $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conn) {
    try {
      Write-Host "[dev-stop] killing leftover PID $($c.OwningProcess) on port $port"
      taskkill /F /T /PID $c.OwningProcess 2>&1 | Out-Null
    } catch {}
  }
}

Write-Host "[dev-stop] done."
