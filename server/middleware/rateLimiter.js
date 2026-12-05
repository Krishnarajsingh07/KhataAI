/**
 * Lightweight in-memory sliding-window rate limiter per authenticated user or IP.
 * Keeps zero external runtime dependencies while protecting write endpoints.
 */
const createRateLimiter = ({ windowMs = 60 * 1000, max = 60, message = 'Too many requests. Please try again shortly.' } = {}) => {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.user?._id ? `u:${req.user._id.toString()}` : `ip:${req.ip || 'unknown'}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= max) {
      return res.status(429).json({ success: false, message });
    }
    recent.push(now);
    hits.set(key, recent);

    // Opportunistic cleanup so map stays bounded
    if (hits.size > 2000) {
      for (const [k, timestamps] of hits.entries()) {
        const valid = timestamps.filter((ts) => ts > cutoff);
        if (valid.length === 0) hits.delete(k);
        else hits.set(k, valid);
      }
    }

    return next();
  };
};

module.exports = { createRateLimiter };
