# Troubleshooting Guide

## Phones / Tablets Cannot Open `http://192.168.x.x`
1. **Check Wi-Fi Network**: Ensure both the Windows PC and the phone/tablet are on the **same Wi-Fi network** (not Guest Wi-Fi, which often isolates clients).
2. **Windows Network Profile**: Set your Wi-Fi connection in Windows Settings → Network & Internet → Wi-Fi to **Private** (not Public).
3. **Firewall**: Run `scripts\create-firewall-rule.ps1` as Administrator.
4. **Port 80 in use**: If IIS, Skype, or another service uses port 80, the server automatically falls back to port `3000` (`http://192.168.x.x:3000`). Check the Status Banner or terminal logs for the exact URL.

## `DOCX` / `PPTX` / `XLSX` Conversion Fails
- Install **LibreOffice** (64-bit) to `C:\Program Files\LibreOffice\program\soffice.exe`.
- Verify `soffice.exe --headless --version` works in PowerShell.

## Printer Status Shows "Offline" or Jobs Do Not Print
1. Verify the printer prints a test page from Windows Settings → Printers & Scanners.
2. Ensure the Windows **Print Spooler** service (`Spooler`) is running (`services.msc`).
3. Click the **Refresh Printers** icon in the PrintDock dashboard or check the Admin tab to ensure the printer is **Enabled**.

## "Access denied. This print server only accepts connections from the local Wi-Fi network."
- This security feature (`LAN_ONLY=true`) blocks external/public IPs. Ensure you are connecting directly over local Wi-Fi rather than through a public VPN or tunnel.

