const express = require('express');
const { getDb } = require('../db/database');
const { normalizeIp } = require('../middleware/lanOnly');
const { validatePrintCode } = require('../middleware/auth');
const { enqueuePrintJob } = require('../services/queueManager');
const { calculateEstimate } = require('../services/pricingService');
const { parsePageRange } = require('../services/pdfService');
const { getPrinters } = require('../services/printerService');

const router = express.Router();

router.post('/estimate', (req, res) => {
  try {
    const {
      totalPages = 1,
      pageRange = 'All',
      copies = 1,
      colorMode = 'bw',
      paperSize = 'A4',
      duplex = 'single',
      quality = 'normal'
    } = req.body;

    let selectedPages = Number(totalPages) || 1;
    if (pageRange && String(pageRange).trim().toLowerCase() !== 'all') {
      selectedPages = parsePageRange(pageRange, totalPages).length;
    }

    const estimate = calculateEstimate({
      selectedPages,
      copies,
      colorMode,
      paperSize,
      duplex,
      quality
    });

    res.json({ estimate });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/print', (req, res) => {
  try {
    const { fileId, fileIds, printerName, options = {}, printCode = null, deviceName = '' } = req.body;
    const ids = Array.isArray(fileIds) && fileIds.length > 0 ? fileIds : fileId ? [fileId] : [];

    if (ids.length === 0) {
      return res.status(400).json({ error: 'fileId or fileIds is required' });
    }

    const printers = getPrinters({ onlyEnabled: true });
    const targetPrinter =
      printerName || printers.find((p) => p.is_default)?.system_name || printers[0]?.system_name;

    if (!targetPrinter) {
      return res.status(400).json({ error: 'No enabled printer is available on the server' });
    }

    const db = getDb();
    const clientIp = normalizeIp(req.ip || req.socket?.remoteAddress);
    const resolvedDevice = deviceName || req.headers['x-device-name'] || clientIp;

    const fileRecords = [];
    let totalRequestedPages = 0;
    for (const id of ids) {
      const f = db.prepare('SELECT * FROM files WHERE id = ?').get(id);
      if (!f) {
        return res.status(404).json({ error: `File ${id} not found` });
      }
      fileRecords.push(f);
      totalRequestedPages += (f.page_count || 1) * Math.max(1, Number(options.copies) || 1);
    }

    const codeCheck = validatePrintCode(printCode, totalRequestedPages, true);
    if (!codeCheck.valid) {
      return res.status(403).json({ error: codeCheck.reason });
    }

    const jobs = fileRecords.map((fileRecord) =>
      enqueuePrintJob({
        fileRecord,
        printerName: targetPrinter,
        options,
        clientIp,
        deviceName: resolvedDevice,
        printCode: codeCheck.code || null
      })
    );

    res.json({
      success: true,
      message: `${jobs.length} print job(s) queued for automatic printing`,
      jobs
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

