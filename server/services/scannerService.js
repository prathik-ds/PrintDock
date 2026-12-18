const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const config = require('../config');
const logger = require('../logger');

const execFileAsync = promisify(execFile);

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.zip'
]);

const BLOCKED_EXECUTABLES = new Set([
  '.exe', '.bat', '.cmd', '.ps1', '.vbs', '.js', '.msi', '.scr', '.com', '.dll', '.sh'
]);

const MAGIC_SIGNATURES = {
  '.pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
  '.png': [0x89, 0x50, 0x4e, 0x47], // .PNG
  '.jpg': [0xff, 0xd8, 0xff],
  '.jpeg': [0xff, 0xd8, 0xff],
  '.zip': [0x50, 0x4b, 0x03, 0x04] // PK.. (also docx/pptx/xlsx)
};

function isExtensionAllowed(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (BLOCKED_EXECUTABLES.has(ext)) return false;
  return ALLOWED_EXTENSIONS.has(ext);
}

function checkMagicBytes(filePath, ext) {
  const expected = MAGIC_SIGNATURES[ext];
  if (!expected) return true;

  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(expected.length);
    fs.readSync(fd, buf, 0, expected.length, 0);
    fs.closeSync(fd);

    // Reject MZ executable header regardless of extension
    if (buf[0] === 0x4d && buf[1] === 0x5a) {
      return false;
    }

    for (let i = 0; i < expected.length; i++) {
      if (buf[i] !== expected[i]) {
        // Allow empty zip (PK\x05\x06)
        if (ext === '.zip' && buf[0] === 0x50 && buf[1] === 0x4b) return true;
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function scanWithWindowsDefender(filePath) {
  if (!config.security.enableVirusScan || process.platform !== 'win32') {
    return { clean: true, engine: 'skipped' };
  }

  const mpCmdPaths = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe'),
    'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform'
  ];

  let exePath = fs.existsSync(mpCmdPaths[0]) ? mpCmdPaths[0] : null;
  if (!exePath && fs.existsSync(mpCmdPaths[1])) {
    try {
      const dirs = fs.readdirSync(mpCmdPaths[1]).sort().reverse();
      for (const d of dirs) {
        const candidate = path.join(mpCmdPaths[1], d, 'MpCmdRun.exe');
        if (fs.existsSync(candidate)) {
          exePath = candidate;
          break;
        }
      }
    } catch {
      // Ignore permission issues
    }
  }

  if (!exePath) {
    return { clean: true, engine: 'none' };
  }

  try {
    await execFileAsync(exePath, ['-Scan', '-ScanType', '3', '-File', filePath, '-DisableRemediation'], {
      timeout: 15000
    });
    return { clean: true, engine: 'Windows Defender' };
  } catch (err) {
    // Exit code 2 means threat detected; other codes may mean service disabled
    if (err && err.code === 2) {
      logger.warn('Windows Defender detected a threat in uploaded file', { filePath });
      return { clean: false, engine: 'Windows Defender', reason: 'Malware or threat detected' };
    }
    logger.debug('Windows Defender scan skipped/unavailable', { error: err.message });
    return { clean: true, engine: 'unavailable' };
  }
}

async function scanUploadedFile(filePath, originalName) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  if (!isExtensionAllowed(originalName)) {
    return { clean: false, reason: `File type ${ext || 'unknown'} is not permitted.` };
  }

  if (!checkMagicBytes(filePath, ext)) {
    return { clean: false, reason: 'File header does not match its extension.' };
  }

  const avResult = await scanWithWindowsDefender(filePath);
  if (!avResult.clean) {
    return avResult;
  }

  return { clean: true, engine: avResult.engine };
}

module.exports = {
  ALLOWED_EXTENSIONS,
  isExtensionAllowed,
  scanUploadedFile
};

