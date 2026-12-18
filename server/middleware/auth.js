const jwt = require('jsonwebtoken');
const config = require('../config');
const { getDb, getSetting } = require('../db/database');

function signAdminToken(payload = { role: 'admin' }) {
  return jwt.sign(payload, config.security.jwtSecret, { expiresIn: '12h' });
}

function verifyAdminToken(token) {
  return jwt.verify(token, config.security.jwtSecret);
}

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Admin authentication required' });
  }

  try {
    const decoded = verifyAdminToken(token);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    req.admin = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

/**
 * Validates and optionally consumes a one-time print code if requirePrintCode is enabled.
 */
function validatePrintCode(code, pageCount = 1, consume = false) {
  const requireCode = getSetting('security.requirePrintCode', config.security.requirePrintCode);
  if (!requireCode && !code) {
    return { valid: true, required: false };
  }

  if (requireCode && !code) {
    return { valid: false, required: true, reason: 'A one-time print code is required to print.' };
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM print_codes WHERE code = ?').get(String(code).trim());
  if (!row || !row.active) {
    return { valid: false, required: true, reason: 'Invalid or inactive print code.' };
  }

  if (row.expires_at && new Date(row.expires_at) < new Date()) {
    return { valid: false, required: true, reason: 'This print code has expired.' };
  }

  if (row.uses_count >= row.max_uses) {
    return { valid: false, required: true, reason: 'This print code has already been used.' };
  }

  if (row.max_pages !== null && pageCount > row.max_pages) {
    return {
      valid: false,
      required: true,
      reason: `Print code allows at most ${row.max_pages} pages (requested ${pageCount}).`
    };
  }

  if (consume) {
    const nextUses = row.uses_count + 1;
    const stillActive = nextUses < row.max_uses ? 1 : 0;
    db.prepare('UPDATE print_codes SET uses_count = ?, active = ? WHERE code = ?').run(
      nextUses,
      stillActive,
      row.code
    );
  }

  return { valid: true, required: true, code: row.code };
}

module.exports = {
  signAdminToken,
  verifyAdminToken,
  requireAdmin,
  validatePrintCode
};

