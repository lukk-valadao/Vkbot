function createMemoryRateLimit(options = {}) {
  const windowMs = options.windowMs || 60_000;
  const max = options.max || 60;
  const buckets = new Map();

  return function rateLimit(key) {
    const now = Date.now();
    const current = buckets.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > current.resetAt) {
      current.count = 0;
      current.resetAt = now + windowMs;
    }

    current.count += 1;
    buckets.set(key, current);

    return {
      allowed: current.count <= max,
      remaining: Math.max(0, max - current.count),
      resetAt: current.resetAt,
    };
  };
}

module.exports = { createMemoryRateLimit };
