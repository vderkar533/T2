/**
 * Lightweight in-memory sliding-window rate limiter with automatic cleanup.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 100, message = "Too many requests. Please try again later." } = {}) {
  const buckets = new Map();

  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length) buckets.set(key, fresh);
      else buckets.delete(key);
    }
  }, Math.max(30 * 1000, Math.min(windowMs, 5 * 60 * 1000)));
  if (typeof cleanup.unref === "function") cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) || []).filter((ts) => ts > cutoff);

    if (recent.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({ message });
    }

    recent.push(now);
    buckets.set(ip, recent);
    return next();
  };
}

module.exports = { createRateLimiter };
