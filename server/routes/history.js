const express = require('express');
const { getDb } = require('../db/database');
const { formatReceipt } = require('../services/pricingService');

const router = express.Router();

router.get('/history', (req, res) => {
  const db = getDb();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const rows = db
    .prepare('SELECT * FROM print_history ORDER BY created_at DESC LIMIT ?')
    .all(limit);
  res.json({ history: rows });
});

router.get('/history/:id/receipt', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM print_history WHERE id = ? OR job_id = ?').get(
    req.params.id,
    req.params.id
  );
  if (!row) {
    return res.status(404).json({ error: 'Receipt not found' });
  }
  res.json({ receipt: formatReceipt(row) });
});

router.get('/analytics', (req, res) => {
  const db = getDb();

  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as totalJobs,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_pages ELSE 0 END), 0) as totalPages,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN cost ELSE 0 END), 0) as totalEarnings,
        COALESCE(SUM(CASE WHEN status = 'Completed' AND color_mode = 'color' THEN total_pages ELSE 0 END), 0) as colorPages,
        COALESCE(SUM(CASE WHEN status = 'Completed' AND color_mode = 'bw' THEN total_pages ELSE 0 END), 0) as bwPages
       FROM print_history`
    )
    .get();

  const daily = db
    .prepare(
      `SELECT
        date(created_at) as day,
        COUNT(*) as jobs,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_pages ELSE 0 END), 0) as pages,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN cost ELSE 0 END), 0) as earnings
       FROM print_history
       WHERE created_at >= datetime('now', '-30 days')
       GROUP BY date(created_at)
       ORDER BY day DESC`
    )
    .all();

  const monthly = db
    .prepare(
      `SELECT
        strftime('%Y-%m', created_at) as month,
        COUNT(*) as jobs,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_pages ELSE 0 END), 0) as pages,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN cost ELSE 0 END), 0) as earnings
       FROM print_history
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month DESC
       LIMIT 12`
    )
    .all();

  const topDevices = db
    .prepare(
      `SELECT
        COALESCE(NULLIF(device_name, ''), client_ip, 'Unknown') as device,
        COUNT(*) as jobs,
        COALESCE(SUM(total_pages), 0) as pages,
        COALESCE(SUM(cost), 0) as spent
       FROM print_history
       WHERE status = 'Completed'
       GROUP BY device
       ORDER BY pages DESC
       LIMIT 10`
    )
    .all();

  const topPrinters = db
    .prepare(
      `SELECT
        printer_display_name as printer,
        COUNT(*) as jobs,
        COALESCE(SUM(total_pages), 0) as pages
       FROM print_history
       WHERE status = 'Completed'
       GROUP BY printer_display_name
       ORDER BY pages DESC
       LIMIT 10`
    )
    .all();

  res.json({
    totals,
    daily,
    monthly,
    topDevices,
    topPrinters
  });
});

module.exports = router;

