const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

/**
 * Parses a page range string like "1-3, 5, 7-10" into 1-based sorted unique page numbers.
 */
function parsePageRange(rangeStr, totalPages) {
  const maxPages = Math.max(1, Number(totalPages) || 1);
  if (!rangeStr || String(rangeStr).trim().toLowerCase() === 'all' || String(rangeStr).trim() === '') {
    return Array.from({ length: maxPages }, (_, i) => i + 1);
  }

  const selected = new Set();
  const parts = String(rangeStr).split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;

    if (part.includes('-')) {
      const [startRaw, endRaw] = part.split('-').map((s) => parseInt(s.trim(), 10));
      if (!Number.isInteger(startRaw) || !Number.isInteger(endRaw)) {
        throw new Error(`Invalid page range segment: "${part}"`);
      }
      const start = Math.max(1, Math.min(startRaw, endRaw));
      const end = Math.min(maxPages, Math.max(startRaw, endRaw));
      for (let p = start; p <= end; p++) {
        selected.add(p);
      }
    } else {
      const page = parseInt(part, 10);
      if (!Number.isInteger(page)) {
        throw new Error(`Invalid page number: "${part}"`);
      }
      if (page >= 1 && page <= maxPages) {
        selected.add(page);
      }
    }
  }

  if (selected.size === 0) {
    throw new Error(`No valid pages in range "${rangeStr}" (document has ${maxPages} pages)`);
  }

  return Array.from(selected).sort((a, b) => a - b);
}

async function getPdfPageCount(pdfPath) {
  const bytes = fs.readFileSync(pdfPath);
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return pdfDoc.getPageCount();
}

/**
 * Extracts specific 1-based pages from a PDF into a new PDF file.
 */
async function extractPdfPages(sourcePdfPath, destPdfPath, pageNumbers) {
  const bytes = fs.readFileSync(sourcePdfPath);
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();

  const zeroBasedIndices = pageNumbers
    .map((p) => p - 1)
    .filter((idx) => idx >= 0 && idx < total);

  if (zeroBasedIndices.length === 0) {
    throw new Error('No valid pages to extract');
  }

  const outDoc = await PDFDocument.create();
  const copiedPages = await outDoc.copyPages(srcDoc, zeroBasedIndices);
  for (const page of copiedPages) {
    outDoc.addPage(page);
  }

  const outBytes = await outDoc.save();
  fs.writeFileSync(destPdfPath, outBytes);
  return destPdfPath;
}

function filterPageSubset(pages, subset = 'all') {
  const s = String(subset || 'all').toLowerCase();
  if (s === 'odd') return pages.filter((p) => p % 2 === 1);
  if (s === 'even') return pages.filter((p) => p % 2 === 0);
  return pages;
}

module.exports = {
  parsePageRange,
  filterPageSubset,
  getPdfPageCount,
  extractPdfPages
};

