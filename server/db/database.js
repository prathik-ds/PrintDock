const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const logger = require('../logger');

let db = null;

function initDatabase(customDbPath = null) {
  if (db) return db;

  const targetPath = customDbPath || config.dbPath;
  db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schemaSql);

  seedDefaultPresets();
  logger.info('SQLite database initialized', { path: targetPath });
  return db;
}

function getDb() {
  if (!db) {
    return initDatabase();
  }
  return db;
}

function seedDefaultPresets() {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM print_presets').get();
  if (countRow && countRow.cnt > 0) return;

  const defaults = [
    {
      id: 'preset-bw-doc',
      name: 'Standard B&W Document',
      description: 'A4, Portrait, Black & White, Normal quality',
      is_template: 1,
      options: {
        paperSize: 'A4',
        orientation: 'portrait',
        colorMode: 'bw',
        duplex: 'single',
        quality: 'normal',
        scaling: 'fit',
        margins: 'normal',
        collate: true
      }
    },
    {
      id: 'preset-bw-duplex',
      name: 'Eco Double-Sided',
      description: 'A4, B&W, Double-sided (Long Edge), Draft/Normal',
      is_template: 1,
      options: {
        paperSize: 'A4',
        orientation: 'portrait',
        colorMode: 'bw',
        duplex: 'long',
        quality: 'normal',
        scaling: 'fit',
        margins: 'normal',
        collate: true
      }
    },
    {
      id: 'preset-color-photo',
      name: 'High-Quality Color',
      description: 'A4, Color, Best quality, No Margin',
      is_template: 1,
      options: {
        paperSize: 'A4',
        orientation: 'portrait',
        colorMode: 'color',
        duplex: 'single',
        quality: 'best',
        scaling: 'fill',
        margins: 'none',
        collate: true
      }
    }
  ];

  const stmt = db.prepare(`
    INSERT INTO print_presets (id, name, description, options_json, is_template)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const p of defaults) {
    stmt.run(p.id, p.name, p.description, JSON.stringify(p.options), p.is_template);
  }
}

function getSetting(key, fallback = null) {
  const row = getDb().prepare('SELECT value_json FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return fallback;
  }
}

function setSetting(key, value) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
    )
    .run(key, JSON.stringify(value));
}

function getAllSettings() {
  const rows = getDb().prepare('SELECT key, value_json FROM settings').all();
  const result = {};
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value_json);
    } catch {
      result[row.key] = row.value_json;
    }
  }
  return result;
}

function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  getSetting,
  setSetting,
  getAllSettings,
  closeDatabase
};

