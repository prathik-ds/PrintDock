const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const DEFAULT_CONFIG_PATH = path.join(ROOT_DIR, 'config', 'default.json');
const defaultConfig = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, 'utf8'));

function parseBool(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  return String(val).toLowerCase() === 'true' || String(val) === '1';
}

function parseNum(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const CONVERTED_DIR = path.join(DATA_DIR, 'converted');
const THUMBNAIL_DIR = path.join(DATA_DIR, 'thumbnails');
const LOG_DIR = path.join(DATA_DIR, 'logs');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

for (const dir of [DATA_DIR, UPLOAD_DIR, CONVERTED_DIR, THUMBNAIL_DIR, LOG_DIR, BACKUP_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const config = {
  rootDir: ROOT_DIR,
  dataDir: DATA_DIR,
  uploadDir: UPLOAD_DIR,
  convertedDir: CONVERTED_DIR,
  thumbnailDir: THUMBNAIL_DIR,
  logDir: LOG_DIR,
  backupDir: BACKUP_DIR,
  dbPath: path.join(DATA_DIR, 'printshop.db'),
  clientDistDir: path.join(ROOT_DIR, 'client', 'dist'),

  server: {
    port: parseNum(process.env.PORT, defaultConfig.server.port),
    fallbackPort: parseNum(process.env.FALLBACK_PORT, defaultConfig.server.fallbackPort),
    host: process.env.HOST || defaultConfig.server.host,
    mdnsHostname: process.env.MDNS_HOSTNAME || defaultConfig.server.mdnsHostname,
    shopName: defaultConfig.server.shopName,
    shopTagline: defaultConfig.server.shopTagline,
    httpsEnabled: parseBool(process.env.HTTPS_ENABLED, false),
    httpsPort: parseNum(process.env.HTTPS_PORT, 443),
    sslKeyPath: process.env.SSL_KEY_PATH || '',
    sslCertPath: process.env.SSL_CERT_PATH || ''
  },

  security: {
    adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
    jwtSecret: process.env.JWT_SECRET || 'printshop-local-dev-secret-change-me',
    lanOnly: parseBool(process.env.LAN_ONLY, defaultConfig.security.lanOnly),
    requirePrintCode: parseBool(process.env.REQUIRE_PRINT_CODE, defaultConfig.security.requirePrintCode),
    rateLimitWindowMs: defaultConfig.security.rateLimitWindowMs,
    rateLimitMaxRequests: defaultConfig.security.rateLimitMaxRequests,
    uploadRateLimitMax: defaultConfig.security.uploadRateLimitMax,
    enableVirusScan: parseBool(process.env.ENABLE_VIRUS_SCAN, defaultConfig.security.enableVirusScan),
    maxFileSizeMb: parseNum(process.env.MAX_FILE_SIZE_MB, defaultConfig.security.maxFileSizeMb),
    maxFilesPerUpload: parseNum(process.env.MAX_FILES_PER_UPLOAD, defaultConfig.security.maxFilesPerUpload)
  },

  pricing: {
    enabled: defaultConfig.pricing.enabled,
    currencySymbol: process.env.CURRENCY_SYMBOL || defaultConfig.pricing.currencySymbol,
    bwPerPage: parseNum(process.env.PRICE_BW_PER_PAGE, defaultConfig.pricing.bwPerPage),
    colorPerPage: parseNum(process.env.PRICE_COLOR_PER_PAGE, defaultConfig.pricing.colorPerPage),
    a3Multiplier: defaultConfig.pricing.a3Multiplier,
    duplexDiscountPercent: parseNum(process.env.DUPLEX_DISCOUNT_PERCENT, defaultConfig.pricing.duplexDiscountPercent)
  },

  cleanup: {
    enabled: defaultConfig.cleanup.enabled,
    retentionHours: parseNum(process.env.FILE_RETENTION_HOURS, defaultConfig.cleanup.retentionHours),
    intervalMinutes: defaultConfig.cleanup.intervalMinutes
  },

  printing: {
    ...defaultConfig.printing,
    sumatraPdfPath: process.env.SUMATRA_PDF_PATH || '',
    libreOfficePath: process.env.LIBREOFFICE_PATH || ''
  }
};

module.exports = config;

