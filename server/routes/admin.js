const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const logger = require('../logger');
const { getDb, getAllSettings, setSetting } = require('../db/database');
const { requireAdmin, signAdminToken } = require('../middleware/auth');
const { getConnectedLanDevices } = require('../services/networkService');
const { runCleanup } = require('../services/cleanupService');
const { getPricingConfig } = require('../services/pricingService');

const router = express.Router();

function getFolderSizeBytes(dirPath) {
  let total = 0;
  if (!fs.existsSync(dirPath)) return 0;
  for (const entry of fs.readdirSync(dirPath)) {
    const full = path.join(dirPath, entry);
    const stat = fs.statSync(full);
    if (stat.isFile()) total += stat.size;
  }
  return total;
}

router.post('/login', (req, res) => {
  const { password } = req.body;
  if (!password || password !== config.security.adminPassword) {
    return res.status(401).json({ error: 'Invalid admin password' });
  }
  const token = signAdminToken({ role: 'admin', loginAt: Date.now() });
  res.json({ token });
});

router.get('/overview', requireAdmin, async (req, res) => {
  const db = getDb();
  const storageBytes = {
    uploads: getFolderSizeBytes(config.uploadDir),
    converted: getFolderSizeBytes(config.convertedDir),
    thumbnails: getFolderSizeBytes(config.thumbnailDir),
    logs: getFolderSizeBytes(config.logDir),
    database: fs.existsSync(config.dbPath) ? fs.statSync(config.dbPath).size : 0
  };

  const totalStorageMb =
    Math.round(
      (Object.values(storageBytes).reduce((a, b) => a + b, 0) / (1024 * 1024)) * 100
    ) / 100;

  const lanDevices = await getConnectedLanDevices();
  const settings = getAllSettings();

  res.json({
    health: {
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      cpuLoad: os.loadavg(),
      freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
      totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024)
    },
    storage: {
      ...storageBytes,
      totalMb: totalStorageMb
    },
    lanDevices,
    connectedWebClients: req.app.get('connectedClientsCount') || 0,
    pricing: getPricingConfig(),
    settings,
    totalHistoryRecords: db.prepare('SELECT COUNT(*) as cnt FROM print_history').get().cnt
  });
});

router.put('/settings', requireAdmin, (req, res) => {
  const updates = req.body || {};
  for (const [key, value] of Object.entries(updates)) {
    setSetting(key, value);
  }
  logger.info('Admin updated server settings', { keys: Object.keys(updates) });
  res.json({ success: true, settings: getAllSettings(), pricing: getPricingConfig() });
});

router.get('/codes', requireAdmin, (req, res) => {
  const db = getDb();
  const codes = db.prepare('SELECT * FROM print_codes ORDER BY created_at DESC LIMIT 100').all();
  res.json({ codes });
});

router.post('/codes', requireAdmin, (req, res) => {
  const { maxUses = 1, maxPages = null, note = '', expiresInHours = 24 } = req.body;
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  const expiresAt = expiresInHours
    ? new Date(Date.now() + Number(expiresInHours) * 3600 * 1000).toISOString()
    : null;

  const db = getDb();
  db.prepare(
    'INSERT INTO print_codes (code, max_uses, max_pages, note, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(code, Math.max(1, Number(maxUses) || 1), maxPages ? Number(maxPages) : null, note, expiresAt);

  const created = db.prepare('SELECT * FROM print_codes WHERE code = ?').get(code);
  res.json({ code: created });
});

router.delete('/codes/:code', requireAdmin, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM print_codes WHERE code = ?').run(req.params.code);
  res.json({ success: true });
});

router.get('/logs', requireAdmin, (req, res) => {
  const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 100));
  const level = req.query.level || null;
  res.json({ logs: logger.getRecentLogs(limit, level) });
});

router.post('/cleanup', requireAdmin, (req, res) => {
  const result = runCleanup();
  res.json({ success: true, ...result });
});

router.post('/backup', requireAdmin, (req, res) => {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(config.backupDir, `printshop-backup-${timestamp}.db`);
    fs.copyFileSync(config.dbPath, backupFile);
    logger.info('Database backup created', { backupFile });
    res.json({ success: true, backupFile: path.basename(backupFile) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

