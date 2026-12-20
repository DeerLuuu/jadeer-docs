param(
    [int]$Port = 8088,
    [string]$BindAddress = "0.0.0.0"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RunDir = Join-Path $Root ".run"
$LogDir = Join-Path $RunDir "logs"
$PidFile = Join-Path $RunDir "jadeer-docs.pid"
$ServerFile = Join-Path $Root "server.mjs"
$HealthUrl = "http://127.0.0.1:$Port/healthz"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

try {
    $existing = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
    if ($existing.ok -and $existing.service -eq "jadeer-docs") {
        Write-Output ("Jadeer docs is already running: http://127.0.0.1:{0}/" -f $Port)
        exit 0
    }
} catch {
    # No healthy existing instance; continue and start one.
}

if (-not (Test-Path (Join-Path $Root "dist\index.html"))) {
    Write-Output "dist/ not found; building the docs site..."
    & npm.cmd --prefix $Root run build
    if ($LASTEXITCODE -ne 0) { throw "Docs site build failed." }
}

$node = (Get-Command node -ErrorAction Stop).Source
$stdout = Join-Path $LogDir "server.out.log"
$stderr = Join-Path $LogDir "server.err.log"
$argList = @("`"$ServerFile`"", "--host", $BindAddress, "--port", "$Port")
$process = Start-Process -FilePath $node -ArgumentList $argList `
    -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr

$ok = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 300
    if ($process.HasExited) { break }
    try {
        $health = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 1
        if ($health.ok -and $health.service -eq "jadeer-docs") {
            $ok = $true
            break
        }
    } catch {
        # Server is still starting.
    }
}

if (-not $ok) {
    if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
    Write-Error ("Failed to start Jadeer docs. Check " + $stderr)
    exit 1
}

Set-Content -Path $PidFile -Value $process.Id -Encoding ascii

$addresses = @("127.0.0.1")
try {
    $addresses += Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
        Select-Object -ExpandProperty IPAddress -Unique
} catch {
    # Get-NetIPAddress is Windows-only; keep the loopback URL.
}

Write-Output ("Jadeer docs started (PID {0})" -f $process.Id)
foreach ($address in ($addresses | Select-Object -Unique)) {
    if ($address -eq "127.0.0.1") {
        Write-Output ("  Local:   http://{0}:{1}/" -f $address, $Port)
    } else {
        Write-Output ("  Network: http://{0}:{1}/" -f $address, $Port)
    }
}
Write-Output ("  Logs:    " + $LogDir)
