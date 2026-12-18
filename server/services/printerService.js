const fs = require('fs');
const { execFile } = require('child_process');
const { promisify } = require('util');
const ptp = require('pdf-to-printer');
const config = require('../config');
const logger = require('../logger');
const { getDb } = require('../db/database');

const execFileAsync = promisify(execFile);

const STATUS_CODE_MAP = {
  0: 'Ready',
  1: 'Paused',
  2: 'Error',
  3: 'Deleting',
  4: 'Paper Jam',
  5: 'Out of Paper',
  6: 'Manual Feed',
  7: 'Offline',
  8: 'IO Active',
  9: 'Busy',
  10: 'Printing',
  11: 'Output Bin Full',
  12: 'Not Available',
  13: 'Waiting',
  14: 'Processing',
  15: 'Initializing',
  16: 'Warming Up',
  17: 'Toner Low',
  18: 'No Toner',
  19: 'Page Punt',
  20: 'User Intervention',
  21: 'Out of Memory',
  22: 'Door Open'
};

function mapWindowsStatus(rawStatus, workOffline) {
  if (workOffline) return 'Offline';
  if (typeof rawStatus === 'number') {
    return STATUS_CODE_MAP[rawStatus] || 'Ready';
  }
  const s = String(rawStatus || '').toLowerCase();
  if (s.includes('offline')) return 'Offline';
  if (s.includes('paperout') || s.includes('out of paper')) return 'Out of Paper';
  if (s.includes('paused')) return 'Paused';
  if (s.includes('printing') || s.includes('processing')) return 'Printing';
  if (s.includes('error') || s.includes('jam')) return 'Error';
  if (s.includes('normal') || s.includes('idle') || s === '') return 'Ready';
  return String(rawStatus);
}

function detectConnectionType(portName = '') {
  const p = String(portName).toUpperCase();
  if (p.startsWith('USB')) return 'USB';
  if (p.startsWith('WSD') || p.startsWith('IP_') || p.includes('.') || p.startsWith('\\\\')) {
    return 'Network';
  }
  if (p.includes('PORTPROMPT') || p.includes('FILE') || p.includes('PDF') || p.includes('XPS')) {
    return 'Virtual';
  }
  return 'Local';
}

async function runPowerShellJson(script) {
  if (process.platform !== 'win32') return [];
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { timeout: 10000 }
  );
  const trimmed = stdout.trim();
  if (!trimmed) return [];
  const parsed = JSON.parse(trimmed);
  return Array.isArray(parsed) ? parsed : [parsed];
}

/**
 * Queries Windows Print Spooler for installed printers and syncs them to SQLite.
 */
async function syncPrinters() {
  const db = getDb();
  let winPrinters = [];

  try {
    winPrinters = await runPowerShellJson(
      `Get-Printer | Select-Object Name, DriverName, PortName, PrinterStatus, WorkOffline, Shared, Default | ConvertTo-Json -Compress`
    );
  } catch (err) {
    logger.warn('Failed to query Windows Get-Printer, falling back to pdf-to-printer', {
      error: err.message
    });
    try {
      const basic = await ptp.getPrinters();
      winPrinters = basic.map((p) => ({
        Name: p.name,
        DriverName: '',
        PortName: '',
        PrinterStatus: 0,
        WorkOffline: false
      }));
    } catch {
      winPrinters = [];
    }
  }

  let defaultPrinterName = null;
  try {
    const def = await ptp.getDefaultPrinter();
    defaultPrinterName = def?.name || null;
  } catch {
    defaultPrinterName = winPrinters.find((p) => p.Default)?.Name || null;
  }

  const upsert = db.prepare(`
    INSERT INTO printers (system_name, display_name, is_default, driver_name, port_name, connection_type, status, paper_status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(system_name) DO UPDATE SET
      is_default = CASE WHEN excluded.is_default = 1 THEN 1 ELSE printers.is_default END,
      driver_name = excluded.driver_name,
      port_name = excluded.port_name,
      connection_type = excluded.connection_type,
      status = excluded.status,
      paper_status = excluded.paper_status,
      updated_at = datetime('now')
  `);

  for (const wp of winPrinters) {
    const name = wp.Name;
    if (!name) continue;
    const status = mapWindowsStatus(wp.PrinterStatus, wp.WorkOffline);
    const paperStatus = status === 'Out of Paper' ? 'Out of Paper' : status === 'Paper Jam' ? 'Paper Jam' : 'OK';
    const isDef = defaultPrinterName && name === defaultPrinterName ? 1 : 0;

    upsert.run(
      name,
      name,
      isDef,
      wp.DriverName || '',
      wp.PortName || '',
      detectConnectionType(wp.PortName),
      status,
      paperStatus
    );
  }

  return getPrinters();
}

function getPrinters({ onlyEnabled = false } = {}) {
  const db = getDb();
  const query = onlyEnabled
    ? 'SELECT * FROM printers WHERE enabled = 1 ORDER BY is_default DESC, display_name ASC'
    : 'SELECT * FROM printers ORDER BY is_default DESC, display_name ASC';
  const rows = db.prepare(query).all();
  return rows.map((r) => ({
    ...r,
    is_default: Boolean(r.is_default),
    enabled: Boolean(r.enabled),
    trays: (() => {
      try {
        return JSON.parse(r.trays_json || '[]');
      } catch {
        return ['Auto Select'];
      }
    })()
  }));
}

function getPrinterByName(systemName) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM printers WHERE system_name = ?').get(systemName);
  if (!row) return null;
  return {
    ...row,
    is_default: Boolean(row.is_default),
    enabled: Boolean(row.enabled)
  };
}

function updatePrinterSettings(systemName, { displayName, enabled, isDefault }) {
  const db = getDb();
  const existing = getPrinterByName(systemName);
  if (!existing) return null;

  if (isDefault) {
    db.prepare('UPDATE printers SET is_default = 0').run();
    if (process.platform === 'win32') {
      const escaped = systemName.replace(/'/g, "''");
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `(New-Object -ComObject WScript.Network).SetDefaultPrinter('${escaped}')`
        ],
        () => {}
      );
    }
  }

  db.prepare(
    `UPDATE printers
     SET display_name = ?,
         enabled = ?,
         is_default = ?,
         updated_at = datetime('now')
     WHERE system_name = ?`
  ).run(
    displayName !== undefined ? String(displayName).trim() || existing.display_name : existing.display_name,
    enabled !== undefined ? (enabled ? 1 : 0) : existing.enabled ? 1 : 0,
    isDefault !== undefined ? (isDefault ? 1 : 0) : existing.is_default ? 1 : 0,
    systemName
  );

  return getPrinterByName(systemName);
}

/**
 * Sends a PDF directly to the Windows Print Spooler silently (zero PC interaction).
 */
async function printPdfSilently(pdfPath, printerName, options = {}) {
  if (!fs.existsSync(pdfPath)) {
    throw new Error('Printable PDF file not found');
  }

  const ptpOptions = {
    printer: printerName,
    copies: Math.max(1, Number(options.copies) || 1),
    monochrome: options.colorMode === 'bw',
    silent: true
  };

  if (options.orientation === 'landscape' || options.orientation === 'portrait') {
    ptpOptions.orientation = options.orientation;
  }

  if (options.duplex === 'long') {
    ptpOptions.side = 'duplex';
  } else if (options.duplex === 'short') {
    ptpOptions.side = 'duplexshort';
  } else if (options.duplex === 'single') {
    ptpOptions.side = 'simplex';
  }

  if (options.scaling === 'fit') {
    ptpOptions.scale = 'fit';
  } else if (options.scaling === 'actual') {
    ptpOptions.scale = 'noscale';
  } else if (options.scaling === 'fill') {
    ptpOptions.scale = 'shrink';
  }

  if (options.paperSize && options.paperSize !== 'Custom') {
    ptpOptions.paperSize = options.paperSize;
  }

  if (options.tray && options.tray !== 'Auto Select') {
    ptpOptions.bin = options.tray;
  }

  if (config.printing.sumatraPdfPath && fs.existsSync(config.printing.sumatraPdfPath)) {
    ptpOptions.sumatraPdfPath = config.printing.sumatraPdfPath;
  }

  logger.info('Dispatching silent print job to Windows Spooler', {
    printer: printerName,
    pdfPath,
    options: ptpOptions
  });

  await ptp.print(pdfPath, ptpOptions);
  return true;
}

async function getWindowsSpoolerJobs(printerName) {
  try {
    const escaped = printerName.replace(/'/g, "''");
    return await runPowerShellJson(
      `Get-PrintJob -PrinterName '${escaped}' | Select-Object Id, DocumentName, JobStatus, TotalPages, PagesPrinted | ConvertTo-Json -Compress`
    );
  } catch {
    return [];
  }
}

module.exports = {
  syncPrinters,
  getPrinters,
  getPrinterByName,
  updatePrinterSettings,
  printPdfSilently,
  getWindowsSpoolerJobs
};

