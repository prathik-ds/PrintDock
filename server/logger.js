const path = require('path');
const { Writable } = require('stream');
const winston = require('winston');
const config = require('./config');

// Keep a rolling in-memory buffer of recent logs for the Admin Dashboard
const recentLogs = [];
const MAX_MEMORY_LOGS = 500;

const memoryStream = new Writable({
  write(chunk, _encoding, callback) {
    const message = chunk.toString();
    try {
      const parsed = JSON.parse(message);
      recentLogs.unshift(parsed);
      if (recentLogs.length > MAX_MEMORY_LOGS) {
        recentLogs.length = MAX_MEMORY_LOGS;
      }
    } catch {
      recentLogs.unshift({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: message.trim()
      });
    }
    callback();
  }
});

const memoryTransport = new winston.transports.Stream({
  stream: memoryStream
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({
      filename: path.join(config.logDir, 'error.log'),
      level: 'error',
      maxsize: 5 * 1024 * 1024,
      maxFiles: 3
    }),
    new winston.transports.File({
      filename: path.join(config.logDir, 'combined.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5
    }),
    memoryTransport,
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
          return `[${timestamp}] ${level}: ${message}${metaStr}`;
        })
      )
    })
  ]
});

logger.getRecentLogs = (limit = 100, level = null) => {
  const filtered = level ? recentLogs.filter((l) => l.level === level) : recentLogs;
  return filtered.slice(0, limit);
};

module.exports = logger;

