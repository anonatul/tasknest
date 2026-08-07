// M12 — scheduler worker integration tests (isolated DB tasknest_m12).
//
// Proves the M12 acceptance criteria against the real worker + Postgres:
//   1. Clock-freeze: T3 / T1 / T0 each fire exactly once (idempotency key).
//   2. Two workers spawned concurrently → single-fire (advisory lock).
//   3. Missed window back-fills the current bucket only (no retro-firing).
//   4. SIGTERM → clean exit code 0.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NotificationType } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';

import { DAY_MS } from '@tasknest/shared/jobs/reminderScheduler';
import { prisma } from '../../src/shared/db';
import { seedUser } from '../helpers/auth.helper';

const apiDir = fileURLToPath(new URL('../../', import.meta.url));

const inDays = (from: Date, days: number): Date => new Date(from.getTime() + days * DAY_MS);

interface Graph {
  subjectId: string;
  divisionId: string;
  sessionId: string;
  studentIds: string[];
}

async function seedGraph(): Promise<Graph> {
  const department = await prisma.department.create({ data: { name: 'CS', code: 'CS-M12' } });
  const program = await prisma.program.create({
    data: { name: 'BCA', code: 'BCA-M12', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const division = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const session = await prisma.academicSession.create({
    data: {
      name: '2026-27',
      startDate: new Date('2026-08-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
    },
  });
  const subject = await prisma.subject.create({
    data: { name: 'Algorithms', code: 'AL2001', programId: program.id, semesterId: semester.id },
  });

  const teacherUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherUser.id, staffCode: 'M12-T1' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherUser.id, subjectId: subject.id, sessionId: session.id },
  });

  const studentIds: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const studentUser = await seedUser({ role: 'STUDENT' });
    await prisma.student.create({
      data: { userId: studentUser.id, registrationNumber: `M12-S-${i}` },
    });
    await prisma.enrollment.create({
      data: {
        studentId: studentUser.id,
        programId: program.id,
        semesterId: semester.id,
        sessionId: session.id,
        divisionId: division.id,
        isActive: true,
      },
    });
    studentIds.push(studentUser.id);
  }

  return { subjectId: subject.id, divisionId: division.id, sessionId: session.id, studentIds };
}

async function createTask(graph: Graph, teacherId: string, dueAt: Date): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: teacherId } });
  const task = await prisma.task.create({
    data: {
      subjectId: graph.subjectId,
      teacherId: user.id,
      sessionId: graph.sessionId,
      title: 'Reminder scheduling task',
      description: 'fanned out to enrolled students',
      type: 'ASSIGNMENT',
      priority: 'HIGH',
      dueAt,
      divisionId: graph.divisionId,
      status: 'OPEN',
    },
  });
  return task.id;
}

async function teacherId(): Promise<string> {
  const teacher = await prisma.teacher.findFirst();
  return teacher!.userId;
}

async function reminderCount(taskId: string): Promise<number> {
  return prisma.notification.count({
    where: {
      type: NotificationType.REMINDER,
      entityId: { startsWith: `${taskId}:` },
    },
  });
}

async function reminderRows(taskId: string) {
  return prisma.notification.findMany({
    where: {
      type: NotificationType.REMINDER,
      entityId: { startsWith: `${taskId}:` },
    },
    select: { userId: true, entityId: true, entityType: true },
  });
}

beforeEach(async () => {
  await prisma.auditLog.deleteMany();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.task.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.division.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.program.deleteMany();
  await prisma.department.deleteMany();
  await prisma.academicSession.deleteMany();
  await prisma.teacherSubject.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.student.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
});

describe('reminder scheduler — clock-freeze exactly-once (idempotency)', () => {
  it('a task due in exactly 3 days fires T3 exactly once across two sweeps', async () => {
    const graph = await seedGraph();
    const now = new Date();
    const taskId = await createTask(graph, await teacherId(), inDays(now, 3));

    const { runSweep } = await import('../../workers/scheduler.worker');
    const first = await runSweep(now);
    expect(first.acquired).toBe(true);
    expect(first.insertedTotal).toBe(graph.studentIds.length);
    expect(first.dispatched).toEqual([
      expect.objectContaining({ taskId, bucket: 'T3', inserted: graph.studentIds.length }),
    ]);

    const rows = await reminderRows(taskId);
    expect(rows).toHaveLength(graph.studentIds.length);
    expect(rows.every((row) => row.entityId === `${taskId}:T3`)).toBe(true);
    expect(rows.every((row) => row.entityType === 'TaskReminder')).toBe(true);

    const second = await runSweep(now);
    expect(second.acquired).toBe(true);
    expect(second.insertedTotal).toBe(0);
    expect(await reminderCount(taskId)).toBe(graph.studentIds.length);
  });

  it('a task due in exactly 1 day fires T1 exactly once', async () => {
    const graph = await seedGraph();
    const now = new Date();
    const taskId = await createTask(graph, await teacherId(), inDays(now, 1));

    const { runSweep } = await import('../../workers/scheduler.worker');
    const first = await runSweep(now);
    expect(first.insertedTotal).toBe(graph.studentIds.length);

    const rows = await reminderRows(taskId);
    expect(rows).toHaveLength(graph.studentIds.length);
    expect(rows.every((row) => row.entityId === `${taskId}:T1`)).toBe(true);

    await runSweep(now);
    expect(await reminderCount(taskId)).toBe(graph.studentIds.length);
  });

  it('fires T0 for a task due today (due/overdue)', async () => {
    const graph = await seedGraph();
    const now = new Date();
    const taskId = await createTask(graph, await teacherId(), new Date(now.getTime() + 2 * 60_000));

    const { runSweep } = await import('../../workers/scheduler.worker');
    const result = await runSweep(now);
    expect(result.insertedTotal).toBe(graph.studentIds.length);

    const rows = await reminderRows(taskId);
    expect(rows.every((row) => row.entityId === `${taskId}:T0`)).toBe(true);
  });
});

describe('worker — missed-window back-fill (current bucket only)', () => {
  it('a task whose T3 window passed but is now T1 gets only the T1 reminder', async () => {
    const graph = await seedGraph();
    const now = new Date();
    const taskId = await createTask(graph, await teacherId(), inDays(now, 1));

    const { runSweep } = await import('../../workers/scheduler.worker');
    await runSweep(now);

    const rows = await reminderRows(taskId);
    expect(rows.length).toBe(graph.studentIds.length);
    expect(rows.every((row) => row.entityId === `${taskId}:T1`)).toBe(true);

    const retroT3 = await prisma.notification.count({
      where: { type: NotificationType.REMINDER, entityId: `${taskId}:T3` },
    });
    expect(retroT3).toBe(0);
  });
});

describe('worker — two concurrent processes single-fire (advisory lock)', () => {
  interface WorkerExit {
    code: number | null;
    signal: NodeJS.Signals | null;
  }

  function spawnOnce(): Promise<WorkerExit> {
    return new Promise((resolveExit) => {
      const child = spawn(
        process.execPath,
        ['--import', 'tsx', 'workers/scheduler.worker.ts', '--once'],
        { cwd: apiDir, stdio: 'ignore', env: { ...process.env } },
      );
      child.on('exit', (code, signal) => resolveExit({ code, signal }));
      child.on('error', () => resolveExit({ code: null, signal: null }));
    });
  }

  it('produces exactly one set of reminder rows', async () => {
    const graph = await seedGraph();
    const taskId = await createTask(graph, await teacherId(), inDays(new Date(), 3));

    const exits = await Promise.all([spawnOnce(), spawnOnce()]);
    expect(exits.every((exit) => exit.code === 0)).toBe(true);

    expect(await reminderCount(taskId)).toBe(graph.studentIds.length);
    const rows = await reminderRows(taskId);
    expect(rows.every((row) => row.entityId === `${taskId}:T3`)).toBe(true);
  });
});

describe('worker — clean SIGTERM shutdown', () => {
  it('exits with code 0 after SIGTERM', async () => {
    await seedGraph();

    const child = spawn(process.execPath, ['--import', 'tsx', 'workers/scheduler.worker.ts'], {
      cwd: apiDir,
      stdio: 'ignore',
      env: { ...process.env },
    });

    const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
      (resolveExit) => {
        child.on('exit', (code, signal) => resolveExit({ code, signal }));
        child.on('error', () => resolveExit({ code: null, signal: null }));
      },
    );

    await new Promise((r) => setTimeout(r, 1200));
    child.kill('SIGTERM');

    const result = await exit;
    expect(result.code).toBe(0);
    expect(result.signal).toBeNull();
  });
});
