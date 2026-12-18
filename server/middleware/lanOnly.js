const config = require('../config');
const logger = require('../logger');

/**
 * Extracts normalized IPv4 or IPv6 address from Express req or Socket.IO handshake.
 */
function normalizeIp(rawIp) {
  if (!rawIp) return '';
  let ip = String(rawIp).trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

/**
 * Returns true if the IP belongs to localhost or a private/LAN subnet.
 */
function isPrivateOrLocalIp(rawIp) {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;

  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') {
    return true;
  }

  // IPv6 ULA (fc00::/7) or link-local (fe80::/10)
  const lower = ip.toLowerCase();
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }

  // IPv4 private ranges
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = parts;
  // 10.0.0.0/8
  if (a === 10) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 169.254.0.0/16 (link-local)
  if (a === 169 && b === 254) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;

  return false;
}

function lanOnlyMiddleware(req, res, next) {
  if (!config.security.lanOnly) {
    return next();
  }

  const clientIp = normalizeIp(req.ip || req.socket?.remoteAddress);
  if (isPrivateOrLocalIp(clientIp)) {
    return next();
  }

  logger.warn('Blocked external non-LAN request', { ip: clientIp, path: req.originalUrl });
  return res.status(403).json({
    error: 'Access denied. This print server only accepts connections from the local Wi-Fi network.'
  });
}

module.exports = {
  normalizeIp,
  isPrivateOrLocalIp,
  lanOnlyMiddleware
};

