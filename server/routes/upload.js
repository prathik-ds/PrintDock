const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const logger = require('../logger');
const { getDb } = require('../db/database');
const { uploadLimiter } = require('../middleware/rateLimit');
const { normalizeIp } = require('../middleware/lanOnly');
const { scanUploadedFile, isExtensionAllowed } = require('../services/scannerService');
const { generateThumbnail, extractZipArchive } = require('../services/converterService');
const { getPdfPageCount } = require('../services/pdfService');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.security.maxFileSizeMb * 1024 * 1024,
    files: config.security.maxFilesPerUpload
  },
  fileFilter: (req, file, cb) => {
    if (!isExtensionAllowed(file.originalname)) {
      return cb(new Error(`Unsupported or blocked file type: ${path.extname(file.originalname)}`));
    }
    cb(null, true);
  }
});

async function registerSingleFile({ originalName, filePath, mimeType, sizeBytes, clientIp, deviceName }) {
  const db = getDb();
  const ext = path.extname(originalName).toLowerCase();
  const fileId = uuidv4();

  const scan = await scanUploadedFile(filePath, originalName);
  if (!scan.clean) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    throw new Error(scan.reason || 'File failed security scan');
  }

  let pageCount = 1;
  if (ext === '.pdf') {
    try {
      pageCount = await getPdfPageCount(filePath);
    } catch {
      pageCount = 1;
    }
  }

  const thumbnailPath = await generateThumbnail(filePath, ext, fileId);
  const storedName = path.basename(filePath);

  db.prepare(
    `INSERT INTO files (
      id, original_name, stored_name, file_path, thumbnail_path,
      mime_type, extension, size_bytes, page_count, client_ip, device_name, scan_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    fileId,
    originalName,
    storedName,
    filePath,
    thumbnailPath,
    mimeType || 'application/octet-stream',
    ext,
    sizeBytes,
    pageCount,
    clientIp,
    deviceName,
    scan.engine
  );

  return db.prepare('SELECT * FROM files WHERE id = ?').get(fileId);
}

router.post('/upload', uploadLimiter, (req, res) => {
  upload.array('files', config.security.maxFilesPerUpload)(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }

    const uploadedFiles = req.files || [];
    if (uploadedFiles.length === 0) {
      return res.status(400).json({ error: 'No files were uploaded' });
    }

    const clientIp = normalizeIp(req.ip || req.socket?.remoteAddress);
    const deviceName = req.headers['x-device-name'] || req.headers['user-agent']?.slice(0, 60) || clientIp;
    const registered = [];
    const errors = [];

    for (const f of uploadedFiles) {
      const ext = path.extname(f.originalname).toLowerCase();
      try {
        if (ext === '.zip') {
          const scan = await scanUploadedFile(f.path, f.originalname);
          if (!scan.clean) {
            fs.unlinkSync(f.path);
            errors.push({ file: f.originalname, error: scan.reason });
            continue;
          }
          const extracted = extractZipArchive(f.path, config.uploadDir);
          fs.unlinkSync(f.path);
          if (extracted.length === 0) {
            errors.push({ file: f.originalname, error: 'ZIP contained no supported documents' });
            continue;
          }
          for (const item of extracted) {
            const record = await registerSingleFile({
              originalName: item.originalName,
              filePath: item.filePath,
              mimeType: 'application/octet-stream',
              sizeBytes: item.sizeBytes,
              clientIp,
              deviceName
            });
            registered.push(record);
          }
        } else {
          const record = await registerSingleFile({
            originalName: f.originalname,
            filePath: f.path,
            mimeType: f.mimetype,
            sizeBytes: f.size,
            clientIp,
            deviceName
          });
          registered.push(record);
        }
      } catch (fileErr) {
        logger.warn('Upload processing failed', { file: f.originalname, error: fileErr.message });
        errors.push({ file: f.originalname, error: fileErr.message });
      }
    }

    if (registered.length === 0 && errors.length > 0) {
      return res.status(400).json({ error: errors[0].error, errors });
    }

    res.json({ files: registered, errors });
  });
});

router.get('/files/recent', (req, res) => {
  const db = getDb();
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const files = db
    .prepare('SELECT * FROM files ORDER BY created_at DESC LIMIT ?')
    .all(limit)
    .filter((f) => fs.existsSync(f.file_path));
  res.json({ files });
});

router.get('/files/:id/preview', (req, res) => {
  const db = getDb();
  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
  if (!file || !fs.existsSync(file.file_path)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const target = file.converted_pdf_path && fs.existsSync(file.converted_pdf_path)
    ? file.converted_pdf_path
    : file.file_path;
  res.sendFile(path.resolve(target));
});

router.get('/files/:id/thumbnail', (req, res) => {
  const db = getDb();
  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
  if (!file || !file.thumbnail_path || !fs.existsSync(file.thumbnail_path)) {
    return res.status(404).json({ error: 'Thumbnail not available' });
  }
  res.sendFile(path.resolve(file.thumbnail_path));
});

module.exports = router;

