param([int]$Port = 8088)

$ErrorActionPreference = "Stop"
$ruleName = "Jadeer Docs (TCP $Port, LocalSubnet)"

if (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue) {
    Write-Output ("Firewall rule already exists: " + $ruleName)
    exit 0
}

New-NetFirewallRule `
    -DisplayName $ruleName `
    -Description ("Allow local-subnet devices to reach the Jadeer docs site on TCP " + $Port + ".") `
    -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Profile Any `
    -RemoteAddress LocalSubnet | Out-Null

Write-Output ("Added inbound rule: " + $ruleName + " (local subnet only)")
