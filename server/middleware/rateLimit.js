const rateLimit = require('express-rate-limit');
const config = require('../config');

const apiLimiter = rateLimit({
  windowMs: config.security.rateLimitWindowMs,
  max: config.security.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this device. Please wait a moment.' }
});

const uploadLimiter = rateLimit({
  windowMs: config.security.rateLimitWindowMs,
  max: config.security.uploadRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Upload rate limit reached. Please wait a minute before uploading more files.' }
});

module.exports = {
  apiLimiter,
  uploadLimiter
};

