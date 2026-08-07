// M12 — Postgres advisory-lock helper (docs/ROADMAP.md M12, acceptance 2).
//
// Exactly-once across concurrent workers is enforced by serializing the
// critical sweep section with a Postgres advisory lock. Advisory locks are
// SESSION-scoped and re-entrant within a session, so a pooled Prisma client
// could re-run pg_try_advisory_lock on a fresh connection and observe "no lock"
// — defeating the two-worker guard. To avoid that, the lock is taken on a
// dedicated client pinned to a single connection (`connection_limit=1`), i.e.
// effectively one session per worker process.

import { PrismaClient } from '@prisma/client';

export const SCHEDULER_LOCK_KEY = 'tasknest_scheduler';

export interface SchedulerLock {
  acquired: true;
  release(): Promise<void>;
  close(): Promise<void>;
}

// Process-lifetime singleton: reusing the pinned connection keeps the advisory
// lock held on one, known session for the life of the worker.
let lockClient: PrismaClient | null = null;

function getLockClient(): PrismaClient {
  if (lockClient !== null) {
    return lockClient;
  }
  const rawUrl = process.env.DATABASE_URL;
  if (rawUrl === undefined || rawUrl === '') {
    throw new Error('DATABASE_URL is required to run the scheduler worker');
  }
  const separator = rawUrl.includes('?') ? '&' : '?';
  lockClient = new PrismaClient({
    datasourceUrl: `${rawUrl}${separator}connection_limit=1`,
  });
  return lockClient;
}

export async function closeSchedulerLockClient(): Promise<void> {
  if (lockClient !== null) {
    await lockClient.$disconnect();
    lockClient = null;
  }
}

/**
 * Try to take the scheduler advisory lock. Returns null when another worker
 * (session) already holds it. The caller must release() after the sweep.
 */
export async function tryAcquireSchedulerLock(): Promise<SchedulerLock | null> {
  const client = getLockClient();
  const rows = await client.$queryRawUnsafe<{ pg_try_advisory_lock: boolean }[]>(
    `SELECT pg_try_advisory_lock(hashtext('${SCHEDULER_LOCK_KEY}'))`,
  );
  if (rows[0]?.pg_try_advisory_lock !== true) {
    return null;
  }
  return {
    acquired: true,
    async release(): Promise<void> {
      await client.$queryRawUnsafe(`SELECT pg_advisory_unlock(hashtext('${SCHEDULER_LOCK_KEY}'))`);
    },
    // The pinned client is a process-lifetime singleton; nothing to close here.
    async close(): Promise<void> {
      /* held for the worker lifetime; see closeSchedulerLockClient() */
    },
  };
}
