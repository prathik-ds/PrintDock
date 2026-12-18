#Requires -RunAsAdministrator
Write-Host "Creating Windows Firewall rules for PrintDock (Local Wi-Fi Subnet Only)..." -ForegroundColor Cyan

$rules = @(
    @{ Name = "PrintDock HTTP (Port 80)"; Port = 80 },
    @{ Name = "PrintDock Fallback (Port 3000)"; Port = 3000 },
    @{ Name = "PrintDock HTTPS (Port 443)"; Port = 443 }
)

foreach ($r in $rules) {
    Remove-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue
    New-NetFirewallRule `
        -DisplayName $r.Name `
        -Direction Inbound `
        -Protocol TCP `
        -LocalPort $r.Port `
        -RemoteAddress LocalSubnet `
        -Profile Private, Domain `
        -Action Allow | Out-Null
    Write-Host "  [OK] $($r.Name)" -ForegroundColor Green
}

Write-Host "Firewall configured: Only devices on your local Wi-Fi subnet can connect." -ForegroundColor Green

