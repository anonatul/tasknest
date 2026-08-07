// M12 — Reminder scheduler worker entrypoint (docs/ROADMAP.md M12).
//
// Acquires a Postgres advisory lock, sweeps for currently-applicable reminder
// buckets, inserts one Notification row per in-scope student (exactly once, via
// the `${taskId}:${bucket}` idempotency key), then releases the lock. Loops on
// an interval in daemon mode and exits cleanly on SIGTERM/SIGINT. Supports a
// one-shot sweep for tests and manual runs:
//
//   node --import tsx workers/scheduler.worker.ts            # daemon loop
//   node --import tsx workers/scheduler.worker.ts --once     # single sweep
//   RUN_ONCE=1 ...
//
// Env knobs (read at start, sensible defaults):
//   SCHEDULER_INTERVAL_MS  loop delay when NOT --once (default 60000)
//   LOG_LEVEL               pino level (default info)

import { NotificationType, type Prisma } from '@prisma/client';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';

import {
  DAY_MS,
  REMINDER_ENTITY_TYPE,
  planReminderDispatch,
  type ReminderBucket,
  type ReminderDispatchItem,
} from '@tasknest/shared/jobs/reminderScheduler';

// Side-effect: loads apps/api/.env so the Prisma clients below get DATABASE_URL.
import '../src/config';
import { prisma } from '../src/shared/db';
import { closeSchedulerLockClient, tryAcquireSchedulerLock } from '../src/shared/jobs/dbLock';

// Tasks within ~4.5 days of now are considered (covers the T3 round-to-3 window,
// the T1 window, and T0/overdue). The pure planner then decides the single
// currently-applicable bucket per task.
const SWEEP_SCOPE_MS = Math.round(4.5 * DAY_MS);

const INTERVAL_MS = Number.parseInt(process.env.SCHEDULER_INTERVAL_MS ?? '60000', 10);
const RUN_ONCE = process.argv.includes('--once') || process.env.RUN_ONCE === '1';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

function isEntrypoint(): boolean {
  if (typeof process.argv[1] !== 'string') {
    return false;
  }
  return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

// Reverse of M5 `scopeOf()`: the set of student ids for whom `taskId` is in
// scope. (Pattern mirrors apps/api/src/shared/queues/notifier.ts — read-only.)
async function inScopeStudentIds(taskId: string): Promise<string[]> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { subjectId: true, sessionId: true, divisionId: true },
  });
  if (task === null) {
    return [];
  }

  const subject = await prisma.subject.findUnique({
    where: { id: task.subjectId },
    select: { programId: true, semesterId: true },
  });
  if (subject === null) {
    return [];
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      isActive: true,
      sessionId: task.sessionId,
      programId: subject.programId,
      semesterId: subject.semesterId,
      ...(task.divisionId === null
        ? {}
        : { OR: [{ divisionId: null }, { divisionId: task.divisionId }] }),
    },
    select: { studentId: true },
  });

  return [...new Set(enrollments.map((enrollment) => enrollment.studentId))];
}

interface DispatchOutcome {
  recipients: number;
  inserted: number;
}

async function dispatchBucketReminders(item: ReminderDispatchItem): Promise<DispatchOutcome> {
  const task = await prisma.task.findUnique({
    where: { id: item.taskId },
    select: { title: true },
  });
  const title = task === null ? 'Task deadline reminder' : `Reminder: ${task.title} due soon`;
  const body = `Your task deadline is in ${item.daysBeforeDue} day(s).`;

  const recipients = await inScopeStudentIds(item.taskId);

  // Idempotency: re-derive who already holds a row for this exact bucket key;
  // the pre-check + createMany diff means re-running the same bucket creates
  // nothing new (admits at-most-once even without the advisory lock).
  const existing = await prisma.notification.findMany({
    where: {
      type: NotificationType.REMINDER,
      entityType: REMINDER_ENTITY_TYPE,
      entityId: item.entityId,
    },
    select: { userId: true },
  });
  const alreadyNotified = new Set(existing.map((notification) => notification.userId));
  const freshRecipients = recipients.filter((userId) => !alreadyNotified.has(userId));

  if (freshRecipients.length > 0) {
    const rows: Prisma.NotificationCreateManyInput[] = freshRecipients.map((userId) => ({
      userId,
      type: NotificationType.REMINDER,
      title,
      body,
      entityType: REMINDER_ENTITY_TYPE,
      entityId: item.entityId,
      isRead: false,
    }));
    await prisma.notification.createMany({ data: rows });
  }

  return { recipients: recipients.length, inserted: freshRecipients.length };
}

export interface SweepDispatchedItem {
  taskId: string;
  bucket: ReminderBucket;
  recipients: number;
  inserted: number;
}

export interface SweepResult {
  acquired: boolean;
  insertedTotal: number;
  dispatched: SweepDispatchedItem[];
}

async function sweepUnderLock(now: number | Date): Promise<SweepResult> {
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const windowEnd = new Date(nowMs + SWEEP_SCOPE_MS);

  const tasks = await prisma.task.findMany({
    where: { status: 'OPEN', dueAt: { lte: windowEnd } },
    orderBy: { dueAt: 'asc' },
    select: { id: true, dueAt: true },
  });

  const plan = planReminderDispatch(
    now,
    tasks.map((task) => ({ taskId: task.id, dueAt: task.dueAt })),
  );

  const dispatched: SweepDispatchedItem[] = [];
  let insertedTotal = 0;
  for (const item of plan) {
    const outcome = await dispatchBucketReminders(item);
    insertedTotal += outcome.inserted;
    dispatched.push({
      taskId: item.taskId,
      bucket: item.bucket,
      recipients: outcome.recipients,
      inserted: outcome.inserted,
    });
  }

  return { acquired: true, insertedTotal, dispatched };
}

/**
 * Run one scheduler sweep for `now` (defaults to the current time). Returns
 * immediately with `acquired:false` if another worker holds the advisory lock.
 */
export async function runSweep(now: number | Date = new Date()): Promise<SweepResult> {
  const lock = await tryAcquireSchedulerLock();
  if (lock === null) {
    return { acquired: false, insertedTotal: 0, dispatched: [] };
  }
  try {
    return await sweepUnderLock(now);
  } finally {
    await lock.release();
  }
}

async function runOnce(): Promise<void> {
  let exitCode = 0;
  try {
    const result = await runSweep();
    logger.info(
      {
        acquired: result.acquired,
        inserted: result.insertedTotal,
        dispatched: result.dispatched.length,
      },
      'scheduler sweep done',
    );
  } catch (error) {
    logger.error({ err: error }, 'scheduler sweep failed');
    exitCode = 1;
  } finally {
    await prisma.$disconnect();
    await closeSchedulerLockClient();
  }
  process.exit(exitCode);
}

async function runDaemon(): Promise<void> {
  let shuttingDown = false;
  let timer: NodeJS.Timeout | null = null;
  let inFlight: Promise<void> | null = null;

  const sweep = (): Promise<void> => {
    if (inFlight !== null) {
      return inFlight;
    }
    inFlight = (async () => {
      if (shuttingDown) {
        return;
      }
      const result = await runSweep();
      logger.info(
        {
          acquired: result.acquired,
          inserted: result.insertedTotal,
          dispatched: result.dispatched.length,
        },
        'scheduler sweep completed',
      );
    })().catch((error) => {
      logger.error({ err: error }, 'scheduler sweep failed');
    });

    inFlight
      .then(() => {
        inFlight = null;
      })
      .catch(() => {
        inFlight = null;
      });
    return inFlight;
  };

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'scheduler shutting down');
    if (timer !== null) {
      clearInterval(timer);
    }
    if (inFlight !== null) {
      await inFlight;
    }
    await prisma.$disconnect();
    await closeSchedulerLockClient();
    logger.info('scheduler exited cleanly');
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await sweep();
  if (!shuttingDown) {
    timer = setInterval(() => void sweep(), INTERVAL_MS);
  }
}

async function main(): Promise<void> {
  if (RUN_ONCE) {
    await runOnce();
    return;
  }
  await runDaemon();
}

if (isEntrypoint()) {
  await main();
}
