const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM print_presets ORDER BY is_template DESC, created_at DESC').all();
  res.json({
    presets: rows.map((r) => ({
      ...r,
      is_template: Boolean(r.is_template),
      options: JSON.parse(r.options_json || '{}')
    }))
  });
});

router.post('/', (req, res) => {
  const { name, description = '', options } = req.body;
  if (!name || !options) {
    return res.status(400).json({ error: 'name and options are required' });
  }
  const db = getDb();
  const id = uuidv4();
  db.prepare(
    'INSERT INTO print_presets (id, name, description, options_json, is_template) VALUES (?, ?, ?, ?, 0)'
  ).run(id, String(name).trim(), String(description).trim(), JSON.stringify(options));

  const created = db.prepare('SELECT * FROM print_presets WHERE id = ?').get(id);
  res.json({
    preset: {
      ...created,
      is_template: false,
      options: JSON.parse(created.options_json)
    }
  });
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM print_presets WHERE id = ?').run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Preset not found' });
  }
  res.json({ success: true });
});

module.exports = router;

