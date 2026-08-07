// M12 — pure reminder-bucket scheduler (docs/ROADMAP.md M12).
//
// This module is deliberately free of Prisma, I/O and side effects: it only
// decides, given an injected `now`, which reminder bucket a task currently
// falls in. The apps/api scheduler worker (`workers/scheduler.worker.ts`) is
// the sole consumer; injecting `now` makes the logic clock-freeze testable.
//
// Buckets are anchored to a task's due timestamp by whole-day offsets:
//   - T3 → 3 days before due  (T-3d)
//   - T1 → 1 day before due   (T-1d)
//   - T0 → due today / overdue (due-today)
//
// Exactly one bucket is "currently applicable" for a task at any `now`, so a
// sweep can never fire a past bucket retroactively — a task whose T3 window has
// passed is simply reported as T1 (or T0) instead. Exactly-once firing is
// guaranteed downstream by the idempotency key → see the worker's entityId
// encoding: `${taskId}:${bucket}`.

export const DAY_MS = 86_400_000;

export const REMINDER_BUCKETS = ['T3', 'T1', 'T0'] as const;
export type ReminderBucket = (typeof REMINDER_BUCKETS)[number];

// Entity type stamped on reminder Notification rows (paired with the
// bucket-encoded entityId to form the idempotency-unique key).
export const REMINDER_ENTITY_TYPE = 'TaskReminder';

export interface ReminderBucketDef {
  key: ReminderBucket;
  /** Whole days before the due timestamp this reminder is scheduled at. */
  offsetDays: number;
}

// Most-imminent-first ordering; the planner below only ever selects the single
// currently-applicable bucket so a sweep never fires a past bucket.
export const REMINDER_BUCKET_DEFS: ReadonlyArray<ReminderBucketDef> = [
  { key: 'T3', offsetDays: 3 },
  { key: 'T1', offsetDays: 1 },
  { key: 'T0', offsetDays: 0 },
];

export interface ReminderCandidate {
  taskId: string;
  dueAt: number | Date;
}

export interface ReminderDispatchItem {
  taskId: string;
  bucket: ReminderBucket;
  entityId: string;
  daysBeforeDue: number;
}

function toMs(value: number | Date): number {
  return typeof value === 'number' ? value : value.getTime();
}

/**
 * Whole-day count of days remaining until `dueAt`, measured from `now`
 * (rounded to the nearest day). 0 or negative means "due today / overdue".
 */
export function daysBeforeDue(now: number | Date, dueAt: number | Date): number {
  return Math.round((toMs(dueAt) - toMs(now)) / DAY_MS);
}

/**
 * The single currently-applicable reminder bucket for a task, or `null` when no
 * reminder is scheduled for right now (e.g. more than 3 days out, or the
 * 2-day gap between the T3 and T1 markers).
 */
export function currentReminderBucket(
  now: number | Date,
  dueAt: number | Date,
): ReminderBucket | null {
  const days = daysBeforeDue(now, dueAt);
  if (days <= 0) {
    return 'T0';
  }
  for (const def of REMINDER_BUCKET_DEFS) {
    if (days === def.offsetDays) {
      return def.key;
    }
  }
  return null;
}

/**
 * Bucket-encoded entityId used as (part of) the idempotency-unique key for a
 * reminder notification row. Re-deriving this from `(taskId, bucket)` lets a
 * re-run of the same bucket create nothing new.
 */
export function reminderEntityId(taskId: string, bucket: ReminderBucket): string {
  return `${taskId}:${bucket}`;
}

/**
 * Pure plan: which tasks should have which currently-applicable bucket reminder
 * dispatched at `now`. Clock-freeze safe — deterministic for a fixed `now`.
 */
export function planReminderDispatch(
  now: number | Date,
  candidates: ReadonlyArray<ReminderCandidate>,
): ReminderDispatchItem[] {
  const items: ReminderDispatchItem[] = [];
  for (const candidate of candidates) {
    const bucket = currentReminderBucket(now, candidate.dueAt);
    if (bucket === null) {
      continue;
    }
    items.push({
      taskId: candidate.taskId,
      bucket,
      entityId: reminderEntityId(candidate.taskId, bucket),
      daysBeforeDue: daysBeforeDue(now, candidate.dueAt),
    });
  }
  return items;
}
