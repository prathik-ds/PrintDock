Write-Host "===============================================" -ForegroundColor Cyan
Write-Host "   PrintDock - Printer Detection Wizard    " -ForegroundColor Cyan
Write-Host "===============================================" -ForegroundColor Cyan

$printers = Get-Printer | Select-Object Name, DriverName, PortName, PrinterStatus, Default

if (-not $printers) {
    Write-Host "No printers detected on this Windows PC." -ForegroundColor Red
    Write-Host "Please connect your USB printer or add a Network printer in Windows Settings." -ForegroundColor Yellow
    exit 1
}

$i = 1
$list = @($printers)
foreach ($p in $list) {
    $defTag = if ($p.Default) { " [DEFAULT]" } else { "" }
    Write-Host "[$i] $($p.Name)$defTag" -ForegroundColor White
    Write-Host "    Port: $($p.PortName) | Status: $($p.PrinterStatus)" -ForegroundColor Gray
    $i++
}

$choice = Read-Host "`nEnter number to set as Windows Default Printer (or press Enter to keep current)"
if ($choice -match '^\d+$') {
    $idx = [int]$choice - 1
    if ($idx -ge 0 -and $idx -lt $list.Count) {
        $selected = $list[$idx].Name
        (New-Object -ComObject WScript.Network).SetDefaultPrinter($selected)
        Write-Host "Default printer set to: $selected" -ForegroundColor Green
    }
}

