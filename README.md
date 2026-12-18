# PrintDock — Local Wi-Fi Print Server

A production-ready **Cyber Café / Print Shop** local Wi-Fi print server for Windows. Any phone, tablet, or laptop on the same Wi-Fi network can open `http://192.168.x.x` (or `http://printshop.local`), upload documents, configure full print options, and print **automatically with zero interaction on the Windows PC**.

## Key Features
- **Zero-Touch Automatic Printing**: Documents upload, auto-convert to PDF, and enter the Windows Print Spooler silently via SumatraPDF / `pdf-to-printer`.
- **Supported Formats**: `PDF`, `DOC`, `DOCX`, `PPT`, `PPTX`, `XLS`, `XLSX`, `TXT`, `PNG`, `JPG`, `JPEG`, `WEBP`, `SVG`, and `ZIP` archives.
- **Cyber Café Print Options**: Printer selection, Paper Size (`A4`, `A3`, `Letter`, `Legal`, `A5`, `Custom`), Orientation, Copies, Page Ranges (`1-3, 5, 7-10`), Color / B&W, Duplex (Long/Short Edge), Quality, Scaling, Margins, Collate, Paper Tray, and Favorite Presets.
- **Live WebSocket Dashboard**: Real-time printer status, queue progress bars, toast notifications, QR code for mobile access, and Dark/Light mode.
- **Print Shop Billing & Analytics**: Per-page B&W/Color pricing, live cost/ink/time estimator, printable receipts, daily & monthly revenue reports, and one-time print codes.
- **Security**: Strictly restricted to local Wi-Fi / LAN subnets (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`), rate limiting, magic-byte validation, Windows Defender scanning, and password-protected Admin Dashboard.

## Quick Start

```powershell
# 1. Run one-click installer (Run PowerShell as Administrator for Firewall + Auto-Start Service)
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1

# Or manually:
npm run install:all
npm run build
npm start
```

## Documentation
- [Installation Guide](docs/INSTALLATION.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)

## REST API Endpoints
- `GET /api/status` (or `/status`) — Server IP, hostname, Wi-Fi status, active queue, pricing
- `GET /api/qr` — QR code data URL for mobile devices
- `GET /api/printers` (or `/printers`) — List available printers
- `POST /api/upload` (or `/upload`) — Upload documents (multipart `files`)
- `POST /api/estimate` — Calculate page count, ink, time, and cost
- `POST /api/print` (or `/print`) — Queue and automatically print document(s)
- `GET /api/queue` (or `/queue`) — List active & recent jobs
- `DELETE /api/queue/:id` — Remove job from queue
- `POST /api/cancel`, `/api/pause`, `/api/resume`, `/api/reprint` — Queue controls
- `GET /api/history` (or `/history`) & `GET /api/history/:id/receipt` — Print history & receipts
- `GET /api/analytics` — Daily/monthly reports, earnings, top devices, top printers
- `POST /api/admin/login` — Admin authentication

