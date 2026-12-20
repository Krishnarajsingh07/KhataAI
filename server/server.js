require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./utils/logger');

const PORT = Number(process.env.PORT) || 5000;
// Bind to all interfaces so the host (Render, Docker, etc.) can reach the app.
const HOST = process.env.HOST || '0.0.0.0';

// Fail-fast: JWT_SECRET must be present and >= 32 chars (256-bit for HS256)
if (!process.env.JWT_SECRET) {
  logger.fatal('JWT_SECRET is required but not set');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  logger.fatal('JWT_SECRET must be at least 32 characters');
  process.exit(1);
}

const startServer = async () => {
  if (process.env.MONGODB_URI) {
    // Wait for MongoDB to be ready before accepting requests; retry if unreachable.
    // A DB outage must NOT crash the process — the app stays up and /api/health
    // reports the degraded state so the platform can observe it.
    await connectDB({ allowRetry: true });
  } else {
    console.warn('Warning: MONGODB_URI not set. Database features will not work.');
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(
      `KhataAI server running on ${HOST}:${PORT} (env: ${process.env.NODE_ENV || 'development'})`
    );
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the existing server process and try again.`);
      process.exit(1);
    }
    console.error('Server error:', err.message);
    process.exit(1);
  });

  // Graceful shutdown — container hosts (Render) send SIGTERM before replacing
  // an instance. Stop accepting new connections, close the DB, then exit so
  // in-flight requests and writes can finish cleanly.
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received — shutting down gracefully.`);

    server.close(() => {
      const mongoose = require('mongoose');
      mongoose.connection
        .close(false)
        .catch(() => {})
        .finally(() => process.exit(0));
    });

    // Safety net: never hang the platform's shutdown window.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  ['SIGTERM', 'SIGINT'].forEach((signal) => {
    process.on(signal, () => shutdown(signal));
  });

  // Last-resort process guards. Node exits on an uncaught exception; pino
  // flushes asynchronously, so log synchronously first and give pino a moment
  // before exiting — otherwise the fatal log is lost before the process dies.
  process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
    console.error(err.stack);
    logger.fatal({ err }, 'uncaughtException');
    setTimeout(() => process.exit(1), 300).unref();
  });

  process.on('unhandledRejection', (reason) => {
    console.error('UNHANDLED REJECTION:', reason);
    logger.error({ reason }, 'unhandledRejection');
    // Log only — do not exit.
  });
};

startServer();
