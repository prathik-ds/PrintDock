const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../logger');
const { getDb, getSetting } = require('../db/database');

let cleanupTimer = null;

function runCleanup() {
  const enabled = getSetting('cleanup.enabled', config.cleanup.enabled);
  if (!enabled) return { removedFiles: 0 };

  const retentionHours = Number(getSetting('cleanup.retentionHours', config.cleanup.retentionHours));
  const cutoffMs = Date.now() - retentionHours * 60 * 60 * 1000;
  const db = getDb();

  // Only delete files not referenced by active (Pending/Converting/Printing/Paused) jobs
  const oldFiles = db
    .prepare(
      `SELECT f.* FROM files f
       WHERE datetime(f.created_at) < datetime(?, 'unixepoch')
         AND NOT EXISTS (
           SELECT 1 FROM print_jobs j
           WHERE j.file_id = f.id AND j.status IN ('Pending', 'Converting', 'Printing', 'Paused')
         )`
    )
    .all(Math.floor(cutoffMs / 1000));

  let removedFiles = 0;
  for (const file of oldFiles) {
    for (const p of [file.file_path, file.converted_pdf_path, file.thumbnail_path]) {
      if (p && fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch (err) {
          logger.warn('Failed to unlink expired file', { path: p, error: err.message });
        }
      }
    }
    db.prepare('DELETE FROM files WHERE id = ?').run(file.id);
    removedFiles++;
  }

  // Also sweep any orphaned files in temp/converted older than cutoff
  for (const dir of [config.uploadDir, config.convertedDir, config.thumbnailDir]) {
    try {
      for (const entry of fs.readdirSync(dir)) {
        const fullPath = path.join(dir, entry);
        const stat = fs.statSync(fullPath);
        if (stat.isFile() && stat.mtimeMs < cutoffMs) {
          const inDb = db
            .prepare(
              'SELECT 1 FROM files WHERE file_path = ? OR converted_pdf_path = ? OR thumbnail_path = ?'
            )
            .get(fullPath, fullPath, fullPath);
          if (!inDb) {
            fs.unlinkSync(fullPath);
          }
        }
      }
    } catch {
      // Ignore directory sweep errors
    }
  }

  if (removedFiles > 0) {
    logger.info('Automatic file cleanup completed', { removedFiles, retentionHours });
  }
  return { removedFiles };
}

function startCleanupScheduler() {
  if (cleanupTimer) return;
  const intervalMs = Math.max(5, config.cleanup.intervalMinutes) * 60 * 1000;
  cleanupTimer = setInterval(runCleanup, intervalMs);
  cleanupTimer.unref();
}

function stopCleanupScheduler() {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

module.exports = {
  runCleanup,
  startCleanupScheduler,
  stopCleanupScheduler
};

