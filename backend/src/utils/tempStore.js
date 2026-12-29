class TempStore {
  constructor(defaultTtlMs = 10 * 60 * 1000, maxAttempts = 5) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxAttempts = maxAttempts;
    this.store = new Map();
    this.cleanupTimer = setInterval(() => this.prune(), Math.min(defaultTtlMs, 5 * 60 * 1000));
    if (typeof this.cleanupTimer.unref === "function") {
      this.cleanupTimer.unref();
    }
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    const existing = this.store.get(key);
    if (existing?.timeoutId) clearTimeout(existing.timeoutId);

    const timeoutId = setTimeout(() => this.store.delete(key), ttlMs);
    if (typeof timeoutId.unref === "function") timeoutId.unref();

    this.store.set(key, {
      ...value,
      attempts: 0,
      timeoutId,
      expiresAt: Date.now() + ttlMs,
    });
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.delete(key);
      return null;
    }
    return entry;
  }

  recordFailedAttempt(key) {
    const entry = this.get(key);
    if (!entry) return { locked: true, remaining: 0 };

    entry.attempts += 1;
    if (entry.attempts >= this.maxAttempts) {
      this.delete(key);
      return { locked: true, remaining: 0 };
    }

    return { locked: false, remaining: this.maxAttempts - entry.attempts };
  }

  delete(key) {
    const entry = this.store.get(key);
    if (entry?.timeoutId) clearTimeout(entry.timeoutId);
    this.store.delete(key);
  }

  prune() {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.delete(key);
      }
    }
  }

  stop() {
    clearInterval(this.cleanupTimer);
    for (const entry of this.store.values()) {
      if (entry?.timeoutId) clearTimeout(entry.timeoutId);
    }
    this.store.clear();
  }
}

module.exports = { TempStore };
