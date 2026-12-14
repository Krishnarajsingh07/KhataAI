const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const dbConnected = () => mongoose.connection.readyState === 1;

const basePayload = () => ({
  service: 'khataai-api',
  uptimeSeconds: Math.round(process.uptime()),
  timestamp: new Date().toISOString(),
});

// GET /api/health/live
// Liveness probe: is the process itself running? Always 200 while Node is up,
// even if MongoDB is temporarily unreachable — a liveness failure should only
// trigger a restart for a genuinely dead process, never for a DB blip.
router.get('/live', (req, res) => {
  res.status(200).json({ success: true, status: 'live', ...basePayload() });
});

// GET /api/health/ready
// Readiness probe: can this instance serve traffic? 200 only when MongoDB is
// connected, otherwise 503 so the platform stops routing requests here.
router.get('/ready', (req, res) => {
  const connected = dbConnected();
  res.status(connected ? 200 : 503).json({
    success: connected,
    status: connected ? 'ready' : 'not_ready',
    dbConnected: connected,
    ...basePayload(),
  });
});

// GET /api/health
// Combined liveness + readiness probe (kept for backwards compatibility).
// Returns 200 only when the process is up AND MongoDB is connected, so the
// hosting platform (Render) can detect a degraded instance instead of routing
// traffic to it.
router.get('/', (req, res) => {
  const connected = dbConnected();

  res.status(connected ? 200 : 503).json({
    success: connected,
    status: connected ? 'ok' : 'degraded',
    dbConnected: connected,
    ...basePayload(),
  });
});

module.exports = router;
