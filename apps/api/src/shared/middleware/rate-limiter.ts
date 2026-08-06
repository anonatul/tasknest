import type { NextFunction, Request, Response } from 'express';

import { config } from '../../config';
import { HttpError } from '../utils/http-error';

interface Bucket {
  count: number;
  resetAt: number;
}
// Sliding-window (fixed window is fine at login scale) in-memory limiter.
// Single-process dev/CI; swap for Redis when the API horizontally scales.
const buckets = new Map<string, Bucket>();

export function makeRateLimiter(
  limit: number,
  windowSeconds: number,
  keyOf: (req: Request) => string,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = keyOf(req);
    const bucket = buckets.get(key);

    if (bucket === undefined || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      next();
      return;
    }

    if (bucket.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      next(HttpError.tooManyRequests(`Retry after ${retryAfter}s`));
      return;
    }

    bucket.count += 1;
    next();
  };
}

export const loginRateLimiterPerIp = makeRateLimiter(
  config.LOGIN_RATE_LIMIT_PER_IP,
  config.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
  (req) => `ip:${req.ip ?? 'unknown'}`,
);

export const loginRateLimiterPerEmail = makeRateLimiter(
  config.LOGIN_RATE_LIMIT_PER_EMAIL,
  config.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
  (req) =>
    `email:${String((req.body as { email?: string } | undefined)?.email ?? '').toLowerCase()}`,
);

// Test seam: clears all windows so integration tests start from a clean slate.
export function resetRateLimitBuckets(): void {
  buckets.clear();
}
