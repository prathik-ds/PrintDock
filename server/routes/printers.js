const express = require('express');
const { syncPrinters, getPrinters, updatePrinterSettings } = require('../services/printerService');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const includeDisabled = req.query.all === 'true';
    if (req.query.refresh === 'true') {
      await syncPrinters();
    }
    const printers = getPrinters({ onlyEnabled: !includeDisabled });
    res.json({ printers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sync', async (req, res) => {
  try {
    const printers = await syncPrinters();
    const io = req.app.get('io');
    if (io) io.emit('printers:updated', printers);
    res.json({ printers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:name', requireAdmin, (req, res) => {
  try {
    const systemName = decodeURIComponent(req.params.name);
    const { displayName, enabled, isDefault } = req.body;
    const updated = updatePrinterSettings(systemName, { displayName, enabled, isDefault });
    if (!updated) {
      return res.status(404).json({ error: 'Printer not found' });
    }
    const io = req.app.get('io');
    if (io) io.emit('printers:updated', getPrinters());
    res.json({ printer: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

