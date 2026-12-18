const config = require('../config');
const { getSetting } = require('../db/database');

function getPricingConfig() {
  return {
    enabled: getSetting('pricing.enabled', config.pricing.enabled),
    currencySymbol: getSetting('pricing.currencySymbol', config.pricing.currencySymbol),
    bwPerPage: Number(getSetting('pricing.bwPerPage', config.pricing.bwPerPage)),
    colorPerPage: Number(getSetting('pricing.colorPerPage', config.pricing.colorPerPage)),
    a3Multiplier: Number(getSetting('pricing.a3Multiplier', config.pricing.a3Multiplier)),
    duplexDiscountPercent: Number(
      getSetting('pricing.duplexDiscountPercent', config.pricing.duplexDiscountPercent)
    )
  };
}

/**
 * Estimates cost, ink usage, and print duration for a job.
 */
function calculateEstimate({
  selectedPages = 1,
  copies = 1,
  colorMode = 'bw',
  paperSize = 'A4',
  duplex = 'single',
  quality = 'normal'
}) {
  const pricing = getPricingConfig();
  const safePages = Math.max(1, Number(selectedPages) || 1);
  const safeCopies = Math.max(1, Number(copies) || 1);
  const totalPages = safePages * safeCopies;

  const baseRate = colorMode === 'color' ? pricing.colorPerPage : pricing.bwPerPage;
  const sizeMultiplier = String(paperSize).toUpperCase() === 'A3' ? pricing.a3Multiplier : 1;
  const isDuplex = duplex === 'long' || duplex === 'short';
  const duplexFactor = isDuplex ? 1 - pricing.duplexDiscountPercent / 100 : 1;

  const rawCost = totalPages * baseRate * sizeMultiplier * duplexFactor;
  const estimatedCost = pricing.enabled ? Math.round(rawCost * 100) / 100 : 0;

  // Estimated print time in seconds
  const secPerPage = quality === 'best' ? 8 : quality === 'draft' ? 2.5 : 4.5;
  const colorFactor = colorMode === 'color' ? 1.4 : 1.0;
  const duplexOverhead = isDuplex ? 1.25 : 1.0;
  const estimatedSeconds = Math.ceil(totalPages * secPerPage * colorFactor * duplexOverhead + 3);

  // Rough ink usage estimate in mL (for UI guidance)
  const mlPerPage = colorMode === 'color' ? 0.14 : 0.04;
  const qualityFactor = quality === 'best' ? 1.35 : quality === 'draft' ? 0.65 : 1.0;
  const estimatedInkMl = Math.round(totalPages * mlPerPage * qualityFactor * 100) / 100;

  return {
    selectedPages: safePages,
    copies: safeCopies,
    totalPages,
    unitPrice: Math.round(baseRate * sizeMultiplier * 1000) / 1000,
    estimatedCost,
    currencySymbol: pricing.currencySymbol,
    pricingEnabled: pricing.enabled,
    estimatedSeconds,
    estimatedInkMl
  };
}

function formatReceipt(historyRow) {
  return {
    receiptNo: `RCP-${historyRow.id.slice(0, 8).toUpperCase()}`,
    shopName: getSetting('server.shopName', config.server.shopName),
    shopTagline: getSetting('server.shopTagline', config.server.shopTagline),
    date: historyRow.created_at,
    fileName: historyRow.file_name,
    printer: historyRow.printer_display_name,
    pages: historyRow.pages,
    copies: historyRow.copies,
    totalPages: historyRow.total_pages,
    colorMode: historyRow.color_mode === 'color' ? 'Color' : 'Black & White',
    paperSize: historyRow.paper_size,
    duplex: historyRow.duplex === 'single' ? 'Single-Sided' : `Double-Sided (${historyRow.duplex})`,
    status: historyRow.status,
    totalCost: historyRow.cost,
    currency: historyRow.currency,
    device: historyRow.device_name || historyRow.client_ip
  };
}

module.exports = {
  getPricingConfig,
  calculateEstimate,
  formatReceipt
};

