# One-Click Windows Installer for PrintDock
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "   PrintDock - Local Wi-Fi Print Server Setup   " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# 1. Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js 22+ is required. Please install from https://nodejs.org/" -ForegroundColor Red
    exit 1
}

Set-Location $RootDir

# 2. Create .env if missing
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "[OK] Created .env from .env.example" -ForegroundColor Green
}

# 3. Install dependencies and build frontend
Write-Host "`nInstalling backend & frontend dependencies..." -ForegroundColor Yellow
npm run install:all
Write-Host "`nBuilding React frontend..." -ForegroundColor Yellow
npm run build

# 4. Check LibreOffice for Office document conversion
$loPath = "C:\Program Files\LibreOffice\program\soffice.exe"
if (-not (Test-Path $loPath)) {
    Write-Host "`n[INFO] LibreOffice not found. Office files (DOCX/PPTX/XLSX) will use MS Office COM if installed, or install LibreOffice for best results." -ForegroundColor Yellow
} else {
    Write-Host "[OK] LibreOffice detected for Office -> PDF conversion." -ForegroundColor Green
}

# 5. Firewall & Service (if Administrator)
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
    & "$PSScriptRoot\create-firewall-rule.ps1"
    node "$PSScriptRoot\service-install.js"
} else {
    Write-Host "`n[WARN] Not running as Administrator. Skipping Firewall rule & Windows Boot Service." -ForegroundColor Yellow
    Write-Host "       Re-run this script as Administrator to enable auto-start on boot and firewall rules." -ForegroundColor Yellow
}

# 6. Create Desktop Shortcut
$DesktopPath = [Environment]::GetFolderPath("Desktop")
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("$DesktopPath\PrintDock Dashboard.lnk")
$Shortcut.TargetPath = "http://localhost:3000"
$Shortcut.Save()
Write-Host "[OK] Desktop shortcut created." -ForegroundColor Green

# 7. Run Printer Detection Wizard
& "$PSScriptRoot\printer-wizard.ps1"

Write-Host "`nSetup Complete! Open http://localhost or http://localhost:3000" -ForegroundColor Green

