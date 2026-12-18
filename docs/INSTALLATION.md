# Installation Guide (Windows)

## 1. Prerequisites
- **Windows 10 or Windows 11** with your USB or Network printer installed and working in Windows Settings.
- **Node.js 22+** (`node -v`).
- **LibreOffice** (Recommended for automatic `DOCX`, `PPTX`, `XLSX` → `PDF` conversion): Install to default path `C:\Program Files\LibreOffice\program\soffice.exe` (or set `LIBREOFFICE_PATH` in `.env`). If Microsoft Office is installed, MS Office COM automation is used as a fallback.
- **SumatraPDF** (Included via `pdf-to-printer`, or install SumatraPDF and set `SUMATRA_PDF_PATH` in `.env`).

## 2. One-Click Installation
Open **PowerShell as Administrator** in the project folder and run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\install.ps1
```

This script will:
1. Create `.env` from `.env.example`
2. Install backend and frontend dependencies and build the React UI
3. Configure Windows Firewall rules to allow local Wi-Fi subnet traffic on ports `80`, `3000`, and `443`
4. Register `PrintShopProServer` in Windows Task Scheduler to auto-start silently on boot
5. Create a Desktop shortcut and launch the Printer Detection Wizard

## 3. Configuration (`.env`)
Edit `.env` in the root directory to customize:
- `ADMIN_PASSWORD`: Change from `admin123` to a strong password.
- `JWT_SECRET`: Set a long random string.
- `PORT=80`: Default HTTP port (falls back to `3000` if port 80 is busy or requires admin).
- `REQUIRE_PRINT_CODE=true`: Enable if customers must enter a counter-issued one-time code.
- `HTTPS_ENABLED=true`: Provide `SSL_KEY_PATH` and `SSL_CERT_PATH` for local HTTPS.

## 4. Uninstalling the Auto-Start Service
Run PowerShell as Administrator:
```powershell
npm run service:uninstall
```

