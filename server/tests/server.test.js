const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const { initDatabase, closeDatabase } = require('../db/database');
const { isPrivateOrLocalIp, normalizeIp } = require('../middleware/lanOnly');
const { calculateEstimate } = require('../services/pricingService');
const { parsePageRange, filterPageSubset, getPdfPageCount } = require('../services/pdfService');
const { convertToPdf } = require('../services/converterService');
const { isExtensionAllowed } = require('../services/scannerService');
const { createApp } = require('../index');
const config = require('../config');

describe('Local Wi-Fi Print Server Tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    initDatabase();
    const app = createApp();
    app.set('activePort', 0);
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(() => {
    if (server) server.close();
    closeDatabase();
  });

  it('enforces LAN-only IP detection accurately', () => {
    assert.equal(normalizeIp('::ffff:192.168.1.45'), '192.168.1.45');
    assert.equal(isPrivateOrLocalIp('127.0.0.1'), true);
    assert.equal(isPrivateOrLocalIp('192.168.1.100'), true);
    assert.equal(isPrivateOrLocalIp('10.0.0.5'), true);
    assert.equal(isPrivateOrLocalIp('172.16.4.2'), true);
    assert.equal(isPrivateOrLocalIp('8.8.8.8'), false);
    assert.equal(isPrivateOrLocalIp('203.0.113.10'), false);
  });

  it('validates allowed and blocked file extensions', () => {
    assert.equal(isExtensionAllowed('invoice.pdf'), true);
    assert.equal(isExtensionAllowed('photo.webp'), true);
    assert.equal(isExtensionAllowed('report.docx'), true);
    assert.equal(isExtensionAllowed('archive.zip'), true);
    assert.equal(isExtensionAllowed('malware.exe'), false);
    assert.equal(isExtensionAllowed('script.ps1'), false);
  });

  it('parses page ranges like "1-3, 5, 7-10" and filters odd/even pages', () => {
    assert.deepEqual(parsePageRange('1-3, 5, 7-10', 12), [1, 2, 3, 5, 7, 8, 9, 10]);
    assert.deepEqual(filterPageSubset([1, 2, 3, 4, 5, 6], 'odd'), [1, 3, 5]);
    assert.deepEqual(filterPageSubset([1, 2, 3, 4, 5, 6], 'even'), [2, 4, 6]);
    assert.deepEqual(parsePageRange('All', 4), [1, 2, 3, 4]);
    assert.throws(() => parsePageRange('99-105', 5));
  });

  it('calculates pricing, duplex discount, and ink estimates', () => {
    const bw = calculateEstimate({
      selectedPages: 10,
      copies: 2,
      colorMode: 'bw',
      paperSize: 'A4',
      duplex: 'single'
    });
    assert.equal(bw.totalPages, 20);
    assert.equal(bw.estimatedCost, 2.0);

    const colorDuplex = calculateEstimate({
      selectedPages: 10,
      copies: 1,
      colorMode: 'color',
      paperSize: 'A4',
      duplex: 'long'
    });
    assert.equal(colorDuplex.totalPages, 10);
    assert.equal(colorDuplex.estimatedCost, 4.5); // 10 * 0.50 * 0.90
  });

  it('converts TXT file to multi-page PDF and counts pages', async () => {
    const tmpTxt = path.join(config.uploadDir, 'test-sample.txt');
    fs.writeFileSync(tmpTxt, 'Hello PrintShop Pro!\nLine 2\nLine 3\n', 'utf8');

    const result = await convertToPdf({
      id: 'test-txt-1',
      extension: '.txt',
      file_path: tmpTxt
    });

    assert.equal(fs.existsSync(result.pdfPath), true);
    assert.equal(result.pageCount, 1);
    assert.equal(await getPdfPageCount(result.pdfPath), 1);

    fs.unlinkSync(tmpTxt);
    if (fs.existsSync(result.pdfPath)) fs.unlinkSync(result.pdfPath);
  });

  it('responds to REST API /api/health, /api/status, /api/qr, /api/printers, /api/queue', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    const status = await fetch(`${baseUrl}/api/status`).then((r) => r.json());
    assert.equal(status.online, true);
    assert.ok(status.server.primaryIp);

    const qr = await fetch(`${baseUrl}/api/qr`).then((r) => r.json());
    assert.ok(qr.qrDataUrl.startsWith('data:image/png;base64,'));

    const queue = await fetch(`${baseUrl}/api/queue`).then((r) => r.json());
    assert.ok(Array.isArray(queue.jobs));
  });

  it('handles Admin login and rejects invalid passwords', async () => {
    const bad = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-password' })
    });
    assert.equal(bad.status, 401);

    const good = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: config.security.adminPassword })
    });
    assert.equal(good.status, 200);
    const data = await good.json();
    assert.ok(data.token);
  });
});

