// M12 — pure reminder-bucket scheduler, clock-freeze tests.
// Exercises the dependency-free decision logic in packages/shared with an
// injected `now` (the scheduler worker/DB is never touched here).

import { describe, expect, it } from 'vitest';

import {
  DAY_MS,
  daysBeforeDue,
  currentReminderBucket,
  planReminderDispatch,
  reminderEntityId,
  REMINDER_ENTITY_TYPE,
} from '@tasknest/shared/jobs/reminderScheduler';

const NOW = new Date('2026-08-10T09:00:00.000Z');

function due(hoursFromNow: number): Date {
  return new Date(NOW.getTime() + hoursFromNow * 3_600_000);
}

const inDays = (days: number): Date => new Date(NOW.getTime() + days * DAY_MS);

describe('currentReminderBucket (clock-freeze)', () => {
  it('returns T3 for a task due in exactly 3 days', () => {
    expect(currentReminderBucket(NOW, inDays(3))).toBe('T3');
    expect(daysBeforeDue(NOW, inDays(3))).toBe(3);
  });

  it('returns T1 for a task due in exactly 1 day', () => {
    expect(currentReminderBucket(NOW, inDays(1))).toBe('T1');
  });

  it('returns T0 for a task due today', () => {
    expect(currentReminderBucket(NOW, due(1))).toBe('T0');
  });

  it('returns T0 for an overdue task (missed window back-fills current bucket)', () => {
    expect(currentReminderBucket(NOW, due(-12))).toBe('T0');
  });

  it('returns null for the 2-day gap and more than 3 days out', () => {
    expect(currentReminderBucket(NOW, inDays(2))).toBeNull();
    expect(currentReminderBucket(NOW, inDays(4))).toBeNull();
    expect(currentReminderBucket(NOW, inDays(10))).toBeNull();
  });

  it('rounds sub-day offsets onto the nearest bucket', () => {
    expect(currentReminderBucket(NOW, due(3 * 24 - 2))).toBe('T3');
    expect(currentReminderBucket(NOW, due(24 + 3))).toBe('T1');
  });
});

describe('planReminderDispatch (clock-freeze)', () => {
  it('plans exactly one T3 item for a task due in 3 days', () => {
    const plan = planReminderDispatch(NOW, [{ taskId: 'task-a', dueAt: inDays(3) }]);
    expect(plan).toEqual([
      {
        taskId: 'task-a',
        bucket: 'T3',
        entityId: 'task-a:T3',
        daysBeforeDue: 3,
      },
    ]);
  });

  it('is deterministic for the same frozen `now` (fire candidate is stable)', () => {
    const candidates = [{ taskId: 'task-a', dueAt: inDays(3) }];
    expect(planReminderDispatch(NOW, candidates)).toEqual(planReminderDispatch(NOW, candidates));
  });

  it('plans only the current bucket (missed T3 window yields only T1)', () => {
    const plan = planReminderDispatch(NOW, [{ taskId: 'task-a', dueAt: inDays(1) }]);
    expect(plan.map((item) => item.bucket)).toEqual(['T1']);
    expect(plan.every((item) => item.bucket !== 'T3')).toBe(true);
  });

  it('plans each task into its own currently-applicable bucket', () => {
    const plan = planReminderDispatch(NOW, [
      { taskId: 't3', dueAt: inDays(3) },
      { taskId: 't1', dueAt: inDays(1) },
      { taskId: 't0', dueAt: due(1) },
      { taskId: 'nocue', dueAt: inDays(10) },
    ]);
    expect(plan.map((item) => [item.taskId, item.bucket, item.entityId])).toEqual([
      ['t3', 'T3', 't3:T3'],
      ['t1', 'T1', 't1:T1'],
      ['t0', 'T0', 't0:T0'],
    ]);
  });
});

describe('reminder identity helpers', () => {
  it('encodes the idempotency-unique entity id per bucket', () => {
    expect(reminderEntityId('task-xyz', 'T3')).toBe('task-xyz:T3');
    expect(reminderEntityId('task-xyz', 'T1')).toBe('task-xyz:T1');
    expect(reminderEntityId('task-xyz', 'T0')).toBe('task-xyz:T0');
  });

  it('exposes a single shared entity type constant', () => {
    expect(REMINDER_ENTITY_TYPE).toBe('TaskReminder');
  });

  it('accepts numeric and Date timestamps interchangeably', () => {
    expect(currentReminderBucket(NOW.getTime(), inDays(3).getTime())).toBe('T3');
  });
});
