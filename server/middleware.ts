import type { Request, Response, NextFunction } from 'express';

/**
 * Lightweight structured request logger (skips noisy health/static pings).
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/mcp')) {
    next();
    return;
  }
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (process.env.QUIET_LOGS === '1') return;
    const entry = {
      ts: new Date().toISOString(),
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: duration,
      user: req.user?.id ?? undefined,
    };
    if (res.statusCode >= 500) {
      console.error(JSON.stringify(entry));
    } else if (req.path !== '/api/health') {
      console.log(JSON.stringify(entry));
    }
  });
  next();
}

/**
 * In-memory sliding-window rate limiter protecting auth, chat, and MCP endpoints.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, val] of buckets.entries()) {
      if (val.resetAt <= now) buckets.delete(key);
    }
  }, options.windowMs);
  cleanup.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    // Allow automated local eval suites to run uninterrupted
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
        error_code: 'RATE_LIMITED',
        retry_after_seconds: retryAfterSec,
      });
      return;
    }
    next();
  };
}

/**
 * Security response headers suitable for a modern web app.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}
