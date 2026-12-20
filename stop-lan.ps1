$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PidFile = Join-Path $Root ".run\jadeer-docs.pid"

if (-not (Test-Path $PidFile)) {
    Write-Output "No Jadeer docs PID file was found."
    exit 0
}

$serverPid = [int](Get-Content $PidFile -Raw).Trim()
$process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
if (-not $process) {
    Remove-Item $PidFile -Force
    Write-Output ("PID {0} is no longer running; removed the stale PID file." -f $serverPid)
    exit 0
}

$cim = Get-CimInstance Win32_Process -Filter "ProcessId = $serverPid" -ErrorAction SilentlyContinue
if ($process.ProcessName -ne "node" -or -not ($cim.CommandLine) -or $cim.CommandLine -notmatch "server\.mjs") {
    Write-Error ("PID {0} is not the docs server started by this directory; refusing to stop it." -f $serverPid)
    exit 1
}

Stop-Process -Id $serverPid
Remove-Item $PidFile -Force
Write-Output ("Stopped Jadeer docs (PID {0})." -f $serverPid)
