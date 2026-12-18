const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server: SocketIOServer } = require('socket.io');

const config = require('./config');
const logger = require('./logger');
const { initDatabase } = require('./db/database');
const { lanOnlyMiddleware, isPrivateOrLocalIp, normalizeIp } = require('./middleware/lanOnly');
const { apiLimiter } = require('./middleware/rateLimit');
const { syncPrinters } = require('./services/printerService');
const { setSocketIo } = require('./services/queueManager');
const { startCleanupScheduler, stopCleanupScheduler } = require('./services/cleanupService');
const {
  getPrimaryServerInfo,
  startMdnsBroadcast,
  stopMdnsBroadcast
} = require('./services/networkService');

const statusRoutes = require('./routes/status');
const printersRoutes = require('./routes/printers');
const uploadRoutes = require('./routes/upload');
const printRoutes = require('./routes/print');
const queueRoutes = require('./routes/queue');
const historyRoutes = require('./routes/history');
const presetsRoutes = require('./routes/presets');
const adminRoutes = require('./routes/admin');

function createApp() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    })
  );
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Enforce Local Wi-Fi / LAN-only access
  app.use(lanOnlyMiddleware);
  app.use('/api', apiLimiter);

  // Primary REST API routes
  app.use('/api', statusRoutes);
  app.use('/api/printers', printersRoutes);
  app.use('/api', uploadRoutes);
  app.use('/api', printRoutes);
  app.use('/api', queueRoutes);
  app.use('/api', historyRoutes);
  app.use('/api/presets', presetsRoutes);
  app.use('/api/admin', adminRoutes);

  // Direct top-level aliases matching spec examples (/upload, /print, /printers, /queue, /history, /status, /cancel, /pause, /resume)
  app.use('/', statusRoutes);
  app.use('/printers', printersRoutes);
  app.use('/', uploadRoutes);
  app.use('/', printRoutes);
  app.use('/', queueRoutes);
  app.use('/', historyRoutes);

  // Serve built React frontend in production
  if (fs.existsSync(config.clientDistDir)) {
    app.use(express.static(config.clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(path.join(config.clientDistDir, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    logger.error('Unhandled Express error', { error: err.message, path: req.originalUrl });
    res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  let server;
  if (
    config.server.httpsEnabled &&
    config.server.sslKeyPath &&
    config.server.sslCertPath &&
    fs.existsSync(config.server.sslKeyPath) &&
    fs.existsSync(config.server.sslCertPath)
  ) {
    server = https.createServer(
      {
        key: fs.readFileSync(config.server.sslKeyPath),
        cert: fs.readFileSync(config.server.sslCertPath)
      },
      app
    );
  } else {
    server = http.createServer(app);
  }

  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true }
  });

  io.use((socket, next) => {
    if (!config.security.lanOnly) return next();
    const ip = normalizeIp(socket.handshake.address);
    if (isPrivateOrLocalIp(ip)) return next();
    return next(new Error('LAN-only access enforced'));
  });

  app.set('io', io);
  app.set('connectedClientsCount', 0);
  setSocketIo(io);

  io.on('connection', (socket) => {
    const count = io.engine.clientsCount;
    app.set('connectedClientsCount', count);
    io.emit('clients:count', count);

    socket.on('disconnect', () => {
      const nextCount = io.engine.clientsCount;
      app.set('connectedClientsCount', nextCount);
      io.emit('clients:count', nextCount);
    });
  });

  // Initial printer sync & periodic printer health polling
  await syncPrinters().catch((err) => {
    logger.warn('Initial printer sync failed', { error: err.message });
  });

  const printerPollInterval = setInterval(async () => {
    try {
      const printers = await syncPrinters();
      io.emit('printers:updated', printers);
    } catch {
      // Ignore transient spooler errors
    }
  }, 15000);
  printerPollInterval.unref();

  startCleanupScheduler();

  const desiredPort = config.server.httpsEnabled ? config.server.httpsPort : config.server.port;

  const listenOnPort = (portToTry) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve(portToTry);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(portToTry, config.server.host);
    });

  let activePort = desiredPort;
  try {
    await listenOnPort(desiredPort);
  } catch (err) {
    if ((err.code === 'EACCES' || err.code === 'EADDRINUSE') && desiredPort !== config.server.fallbackPort) {
      logger.warn(`Port ${desiredPort} unavailable (${err.code}), falling back to port ${config.server.fallbackPort}`);
      activePort = config.server.fallbackPort;
      await listenOnPort(activePort);
    } else {
      throw err;
    }
  }

  app.set('activePort', activePort);
  startMdnsBroadcast(activePort);

  const info = getPrimaryServerInfo(activePort);
    logger.info(`PrintDock Server running`, {
      url: info.url,
      mdnsUrl: info.mdnsUrl,
      port: activePort
    });

    const shutdown = () => {
      logger.info('Shutting down PrintDock Server...');
      clearInterval(printerPollInterval);
      stopCleanupScheduler();
      stopMdnsBroadcast();
      server.close(() => process.exit(0));
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    return { app, server, io, activePort };
  }

if (require.main === module) {
    startServer().catch((err) => {
      logger.error('Fatal server startup error', { error: err.message });
      process.exit(1);
    });
  }

  module.exports = { createApp, startServer };

