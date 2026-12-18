const express = require('express');
const os = require('os');
const config = require('../config');
const { getDb, getSetting } = require('../db/database');
const { getPrimaryServerInfo, generateServerQrCode, getConnectedLanDevices } = require('../services/networkService');
const { getPrinters } = require('../services/printerService');
const { getPricingConfig } = require('../services/pricingService');

const router = express.Router();

router.get('/status', async (req, res) => {
  try {
    const activePort = req.app.get('activePort') || config.server.port;
    const serverInfo = getPrimaryServerInfo(activePort);
    const printers = getPrinters({ onlyEnabled: true });
    const db = getDb();
    const activeJobs = db
      .prepare("SELECT COUNT(*) as cnt FROM print_jobs WHERE status IN ('Pending', 'Converting', 'Printing')")
      .get();
    const currentJob = db
      .prepare("SELECT * FROM print_jobs WHERE status IN ('Printing', 'Converting') ORDER BY started_at DESC LIMIT 1")
      .get();
    const lanDevices = await getConnectedLanDevices();
    const connectedClients = req.app.get('connectedClientsCount') || 0;

    res.json({
      online: true,
      shopName: getSetting('server.shopName', config.server.shopName),
      shopTagline: getSetting('server.shopTagline', config.server.shopTagline),
      server: serverInfo,
      printersCount: printers.length,
      defaultPrinter: printers.find((p) => p.is_default) || printers[0] || null,
      activeQueueCount: activeJobs?.cnt || 0,
      currentJob: currentJob || null,
      connectedWebClients: connectedClients,
      discoveredLanDevicesCount: lanDevices.length,
      pricing: getPricingConfig(),
      requirePrintCode: Boolean(getSetting('security.requirePrintCode', config.security.requirePrintCode)),
      maxFileSizeMb: config.security.maxFileSizeMb,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryUsageMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      platform: os.platform()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/qr', async (req, res) => {
  try {
    const activePort = req.app.get('activePort') || config.server.port;
    const serverInfo = getPrimaryServerInfo(activePort);
    const qrDataUrl = await generateServerQrCode(serverInfo.url);
    res.json({
      url: serverInfo.url,
      mdnsUrl: serverInfo.mdnsUrl,
      qrDataUrl
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

module.exports = router;

