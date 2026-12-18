const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const sharp = require('sharp');
const AdmZip = require('adm-zip');
const config = require('../config');
const logger = require('../logger');
const { getPdfPageCount } = require('./pdfService');

const execFileAsync = promisify(execFile);

const PAGE_DIMENSIONS = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  LETTER: [612, 792],
  LEGAL: [612, 1008]
};

function getPageSizePoints(paperSize = 'A4', orientation = 'portrait') {
  const key = String(paperSize || 'A4').toUpperCase();
  const [w, h] = PAGE_DIMENSIONS[key] || PAGE_DIMENSIONS.A4;
  return orientation === 'landscape' ? [h, w] : [w, h];
}

function findLibreOfficePath() {
  if (config.printing.libreOfficePath && fs.existsSync(config.printing.libreOfficePath)) {
    return config.printing.libreOfficePath;
  }
  const candidates = [
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

async function convertOfficeWithLibreOffice(inputPath, outputDir) {
  const soffice = findLibreOfficePath();
  if (!soffice) return null;

  await execFileAsync(
    soffice,
    ['--headless', '--norestore', '--convert-to', 'pdf', '--outdir', outputDir, inputPath],
    { timeout: 60000 }
  );

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const expectedPdf = path.join(outputDir, `${baseName}.pdf`);
  if (fs.existsSync(expectedPdf)) {
    return expectedPdf;
  }
  return null;
}

async function convertOfficeWithMsOfficeCom(inputPath, outputPdfPath, ext) {
  if (process.platform !== 'win32') return null;

  const escapedIn = inputPath.replace(/'/g, "''");
  const escapedOut = outputPdfPath.replace(/'/g, "''");
  let psScript = '';

  if (ext === '.doc' || ext === '.docx') {
    psScript = `
      $word = New-Object -ComObject Word.Application
      $word.Visible = $false
      $word.DisplayAlerts = 0
      try {
        $doc = $word.Documents.Open('${escapedIn}', $false, $true)
        $doc.ExportAsFixedFormat('${escapedOut}', 17)
        $doc.Close($false)
      } finally {
        $word.Quit()
      }
    `;
  } else if (ext === '.ppt' || ext === '.pptx') {
    psScript = `
      $ppt = New-Object -ComObject PowerPoint.Application
      try {
        $pres = $ppt.Presentations.Open('${escapedIn}', $true, $false, $false)
        $pres.SaveAs('${escapedOut}', 32)
        $pres.Close()
      } finally {
        $ppt.Quit()
      }
    `;
  } else if (ext === '.xls' || ext === '.xlsx') {
    psScript = `
      $excel = New-Object -ComObject Excel.Application
      $excel.Visible = $false
      $excel.DisplayAlerts = $false
      try {
        $wb = $excel.Workbooks.Open('${escapedIn}', $false, $true)
        $wb.ExportAsFixedFormat(0, '${escapedOut}')
        $wb.Close($false)
      } finally {
        $excel.Quit()
      }
    `;
  } else {
    return null;
  }

  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
    { timeout: 60000 }
  );

  return fs.existsSync(outputPdfPath) ? outputPdfPath : null;
}

async function convertImageToPdf(inputPath, outputPdfPath, options = {}) {
  const { paperSize = 'A4', orientation = 'portrait', margins = 'normal' } = options;
  const [pageW, pageH] = getPageSizePoints(paperSize, orientation);
  const marginPt = margins === 'none' ? 0 : 28;

  // Normalize any image (PNG, JPG, WEBP, SVG) to PNG buffer via sharp
  const pngBuffer = await sharp(inputPath).rotate().png().toBuffer();

  const pdfDoc = await PDFDocument.create();
  const img = await pdfDoc.embedPng(pngBuffer);
  const page = pdfDoc.addPage([pageW, pageH]);

  const availW = pageW - marginPt * 2;
  const availH = pageH - marginPt * 2;
  const scale = Math.min(availW / img.width, availH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;

  page.drawImage(img, {
    x: (pageW - drawW) / 2,
    y: (pageH - drawH) / 2,
    width: drawW,
    height: drawH
  });

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPdfPath, pdfBytes);
  return outputPdfPath;
}

async function convertTextToPdf(inputPath, outputPdfPath, options = {}) {
  const { paperSize = 'A4', orientation = 'portrait' } = options;
  const [pageW, pageH] = getPageSizePoints(paperSize, orientation);
  const text = fs.readFileSync(inputPath, 'utf8').replace(/\r\n/g, '\n');

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontSize = 10.5;
  const lineHeight = 14.5;
  const margin = 42;
  const maxWidth = pageW - margin * 2;
  const maxLinesPerPage = Math.floor((pageH - margin * 2) / lineHeight);

  // Word-wrap lines
  const wrappedLines = [];
  for (const rawLine of text.split('\n')) {
    if (rawLine.length === 0) {
      wrappedLines.push('');
      continue;
    }
    let current = '';
    for (const word of rawLine.split(' ')) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) wrappedLines.push(current);
        current = word;
      }
    }
    if (current) wrappedLines.push(current);
  }

  if (wrappedLines.length === 0) wrappedLines.push(' ');

  for (let i = 0; i < wrappedLines.length; i += maxLinesPerPage) {
    const chunk = wrappedLines.slice(i, i + maxLinesPerPage);
    const page = pdfDoc.addPage([pageW, pageH]);
    chunk.forEach((line, idx) => {
      page.drawText(line, {
        x: margin,
        y: pageH - margin - (idx + 1) * lineHeight,
        size: fontSize,
        font,
        color: rgb(0.1, 0.1, 0.1)
      });
    });
  }

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPdfPath, pdfBytes);
  return outputPdfPath;
}

async function generateThumbnail(inputPath, ext, fileId) {
  const thumbPath = path.join(config.thumbnailDir, `${fileId}.png`);
  try {
    if (['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)) {
      await sharp(inputPath)
        .rotate()
        .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toFile(thumbPath);
      return thumbPath;
    }
  } catch (err) {
    logger.debug('Thumbnail generation skipped', { fileId, error: err.message });
  }
  return null;
}

/**
 * Converts any supported document into a printable PDF in config.convertedDir.
 */
async function convertToPdf(fileRecord, options = {}) {
  const ext = fileRecord.extension.toLowerCase();
  const sourcePath = fileRecord.file_path;

  if (ext === '.pdf') {
    const pageCount = await getPdfPageCount(sourcePath);
    return { pdfPath: sourcePath, pageCount };
  }

  const outPdfPath = path.join(config.convertedDir, `${fileRecord.id}.pdf`);

  if (['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)) {
    await convertImageToPdf(sourcePath, outPdfPath, options);
    return { pdfPath: outPdfPath, pageCount: 1 };
  }

  if (ext === '.txt') {
    await convertTextToPdf(sourcePath, outPdfPath, options);
    const pageCount = await getPdfPageCount(outPdfPath);
    return { pdfPath: outPdfPath, pageCount };
  }

  if (['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx'].includes(ext)) {
    let resultPdf = null;
    try {
      resultPdf = await convertOfficeWithLibreOffice(sourcePath, config.convertedDir);
      if (resultPdf && resultPdf !== outPdfPath) {
        fs.renameSync(resultPdf, outPdfPath);
        resultPdf = outPdfPath;
      }
    } catch (err) {
      logger.warn('LibreOffice conversion failed, trying MS Office COM', { error: err.message });
    }

    if (!resultPdf) {
      try {
        resultPdf = await convertOfficeWithMsOfficeCom(sourcePath, outPdfPath, ext);
      } catch (err) {
        logger.error('MS Office COM conversion failed', { error: err.message });
      }
    }

    if (!resultPdf || !fs.existsSync(outPdfPath)) {
      throw new Error(
        `Cannot convert ${ext.toUpperCase()} to PDF. Install LibreOffice (recommended) or Microsoft Office on the Windows host.`
      );
    }

    const pageCount = await getPdfPageCount(outPdfPath);
    return { pdfPath: outPdfPath, pageCount };
  }

  throw new Error(`Unsupported file format for conversion: ${ext}`);
}

/**
 * Safely extracts supported files from a ZIP archive.
 */
function extractZipArchive(zipPath, destDir) {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();
  const extracted = [];
  const supported = new Set([
    '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
    '.txt', '.png', '.jpg', '.jpeg', '.webp', '.svg'
  ]);

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const baseName = path.basename(entry.entryName);
    if (!baseName || baseName.startsWith('.')) continue;

    const ext = path.extname(baseName).toLowerCase();
    if (!supported.has(ext)) continue;

    // Prevent Zip Slip
    const targetPath = path.resolve(destDir, baseName);
    if (!targetPath.startsWith(path.resolve(destDir))) continue;

    fs.writeFileSync(targetPath, entry.getData());
    extracted.push({
      originalName: baseName,
      filePath: targetPath,
      extension: ext,
      sizeBytes: entry.header.size || fs.statSync(targetPath).size
    });
  }

  return extracted;
}

module.exports = {
  convertToPdf,
  generateThumbnail,
  extractZipArchive,
  findLibreOfficePath
};

