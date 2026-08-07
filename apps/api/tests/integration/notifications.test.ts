import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { createFcmTransport } from '../../src/shared/fcm/fcm';
import type { FcmLogger } from '../../src/shared/fcm/fcm';
import { notifyTaskAssigned } from '../../src/shared/queues/notifier';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

interface Graph {
  subject1Id: string;
  sessionId: string;
  divisionAId: string;
  divisionBId: string;
  teacherA: { id: string; passwordChangedAt: Date | null };
  studentAId: string;
  studentBId: string;
  studentCId: string;
  studentForeignId: string;
  studentNullId: string;
}

// Department → program → semester → division → session → subjects → teacher +
// teacher-subject → students + enrollments (mirrors the M5/M7 fixtures).
async function seedGraph(): Promise<Graph> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA-T', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const divisionA = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const divisionB = await prisma.division.create({ data: { semesterId: semester.id, label: 'B' } });
  const otherSemester = await prisma.semester.create({
    data: { programId: program.id, number: 2 },
  });
  const foreignDivision = await prisma.division.create({
    data: { semesterId: otherSemester.id, label: 'A' },
  });
  const session = await prisma.academicSession.create({
    data: {
      name: '2026-27',
      startDate: new Date('2026-08-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
    },
  });
  const subject1 = await prisma.subject.create({
    data: {
      name: 'Data Structures',
      code: 'DS2001',
      programId: program.id,
      semesterId: semester.id,
    },
  });

  const teacherAUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherAUser.id, staffCode: 'TA-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherAUser.id, subjectId: subject1.id, sessionId: session.id },
  });

  async function makeStudent(reg: string, divisionId: string | null, sem: string): Promise<string> {
    const user = await seedUser({ role: 'STUDENT' });
    await prisma.student.create({ data: { userId: user.id, registrationNumber: reg } });
    await prisma.enrollment.create({
      data: {
        studentId: user.id,
        programId: program.id,
        semesterId: sem,
        sessionId: session.id,
        divisionId,
        isActive: true,
      },
    });
    return user.id;
  }

  const studentAId = await makeStudent('2026MCA001', divisionA.id, semester.id);
  const studentBId = await makeStudent('2026MCA002', divisionB.id, semester.id);
  const studentCId = await makeStudent('2026MCA003', divisionA.id, semester.id);
  const studentNullId = await makeStudent('2026MCA004', null, semester.id);
  const studentForeignId = await makeStudent('2026MCA005', foreignDivision.id, otherSemester.id);

  return {
    subject1Id: subject1.id,
    sessionId: session.id,
    divisionAId: divisionA.id,
    divisionBId: divisionB.id,
    teacherA: { id: teacherAUser.id, passwordChangedAt: teacherAUser.passwordChangedAt },
    studentAId,
    studentBId,
    studentCId,
    studentForeignId,
    studentNullId,
  };
}

async function createTask(graph: Graph, divisionId: string | null): Promise<string> {
  const task = await prisma.task.create({
    data: {
      subjectId: graph.subject1Id,
      teacherId: graph.teacherA.id,
      sessionId: graph.sessionId,
      title: 'DS Assignment 4',
      description: 'Solve honestly.',
      type: 'ASSIGNMENT',
      priority: 'HIGH',
      dueAt: new Date(Date.now() + 7 * 86_400_000),
      divisionId,
      status: 'OPEN',
    },
  });
  return task.id;
}

async function directToken(userId: string): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return `Bearer ${signAccessToken(user.id, user.passwordChangedAt)}`;
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.task.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.teacherSubject.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.division.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.program.deleteMany();
  await prisma.department.deleteMany();
  await prisma.academicSession.deleteMany();
  await prisma.task.deleteMany();
  await prisma.student.deleteMany();
  await prisma.user.deleteMany();
});

describe('notifyTaskAssigned — fan-out seam', () => {
  it('inserts one unread Notification per in-scope student (broad task)', async () => {
    const graph = await seedGraph();
    const taskId = await createTask(graph, null);

    const started = Date.now();
    const result = await notifyTaskAssigned(taskId);
    const elapsed = Date.now() - started;

    const expected = [graph.studentAId, graph.studentBId, graph.studentCId, graph.studentNullId];
    expect(result.taskId).toBe(taskId);
    expect(result.type).toBe('TASK_ASSIGNED');
    expect(result.recipients).toEqual(expect.arrayContaining(expected));
    expect(result.recipients).toHaveLength(4);
    expect(result.inserted).toBe(4);
    expect(result.skipped).toBe(0);

    const rows = await prisma.notification.findMany({ where: { entityId: taskId } });
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.isRead === false)).toBe(true);
    expect(rows.every((row) => row.type === 'TASK_ASSIGNED')).toBe(true);
    expect(rows.every((row) => row.entityType === 'Task')).toBe(true);
    expect(rows.every((row) => row.userId !== graph.studentForeignId)).toBe(true);

    // Fire-and-forget path keeps the publish well within the 300 ms budget.
    expect(elapsed).toBeLessThan(300);
  });

  it('honours the task division when resolving the cohort', async () => {
    const graph = await seedGraph();
    const taskId = await createTask(graph, graph.divisionAId);

    const result = await notifyTaskAssigned(taskId);
    const expected = [graph.studentAId, graph.studentCId, graph.studentNullId];
    expect(result.recipients).toEqual(expect.arrayContaining(expected));
    expect(result.recipients).toHaveLength(3);
    expect(result.recipients).not.toContain(graph.studentBId);
  });

  it('is idempotent for the same task+student', async () => {
    const graph = await seedGraph();
    const taskId = await createTask(graph, null);

    const first = await notifyTaskAssigned(taskId);
    const second = await notifyTaskAssigned(taskId);

    expect(first.inserted).toBe(4);
    expect(second.inserted).toBe(0);
    expect(second.skipped).toBe(4);
    expect(await prisma.notification.count({ where: { entityId: taskId } })).toBe(4);
  });
});

describe('GET /notifications — fan-in feed', () => {
  it('returns only my rows, newest first, with unread meta', async () => {
    const graph = await seedGraph();
    const { studentAId, studentBId } = graph;

    const older = await prisma.notification.create({
      data: {
        userId: studentAId,
        type: 'TASK_ASSIGNED',
        title: 'Old unread',
        entityType: 'Task',
        entityId: 't-1',
        isRead: false,
        createdAt: new Date(Date.now() - 10 * 86_400_000),
      },
    });
    const read = await prisma.notification.create({
      data: {
        userId: studentAId,
        type: 'TASK_ASSIGNED',
        title: 'Read one',
        entityType: 'Task',
        entityId: 't-2',
        isRead: true,
        createdAt: new Date(Date.now() - 20 * 86_400_000),
      },
    });
    await prisma.notification.create({
      data: {
        userId: studentAId,
        type: 'TASK_ASSIGNED',
        title: 'Newest',
        entityType: 'Task',
        entityId: 't-3',
        isRead: false,
        createdAt: new Date(),
      },
    });
    await prisma.notification.create({
      data: {
        userId: studentBId,
        type: 'TASK_ASSIGNED',
        title: 'Other user',
        entityType: 'Task',
        entityId: 't-4',
        isRead: false,
      },
    });

    const token = await directToken(studentAId);
    const res = await request(app).get('/api/v1/notifications').set('Authorization', token);

    expect(res.status).toBe(200);
    expect(res.body.data.meta).toMatchObject({ page: 1, limit: 20, total: 3, unread: 2 });
    const items = res.body.data.items as Array<{ id: string; title: string; isRead: boolean }>;
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.id)).toEqual([expect.any(String), older.id, read.id]);
    expect(items.map((item) => item.title)).toEqual(['Newest', 'Old unread', 'Read one']);
    expect(items.every((item) => typeof item.isRead === 'boolean')).toBe(true);
    expect(items.every((item) => item.id !== graph.studentBId)).toBe(true);
  });

  it('filters to unread-only and honours pagination', async () => {
    const graph = await seedGraph();
    for (let i = 0; i < 3; i += 1) {
      await prisma.notification.create({
        data: {
          userId: graph.studentAId,
          type: 'TASK_ASSIGNED',
          title: `item-${i}`,
          isRead: i === 1,
        },
      });
    }

    const token = await directToken(graph.studentAId);

    const unread = await request(app)
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', token);
    expect(unread.status).toBe(200);
    expect(unread.body.data.meta.total).toBe(2);
    expect(unread.body.data.meta.unread).toBe(2);
    expect(unread.body.data.items as unknown[]).toHaveLength(2);
    expect((unread.body.data.items as Array<{ isRead: boolean }>).every((i) => !i.isRead)).toBe(
      true,
    );

    const paged = await request(app)
      .get('/api/v1/notifications?page=2&limit=2')
      .set('Authorization', token);
    expect(paged.status).toBe(200);
    expect(paged.body.data.meta).toMatchObject({ page: 2, limit: 2, total: 3, unread: 2 });
    expect(paged.body.data.items as unknown[]).toHaveLength(1);
  });

  it('rejects an unauthenticated caller with 401', async () => {
    const res = await request(app).get('/api/v1/notifications');
    expect(res.status).toBe(401);
  });
});

describe('PATCH /notifications/:id/read', () => {
  it('marks the owner row read and is idempotent', async () => {
    const graph = await seedGraph();
    const row = await prisma.notification.create({
      data: { userId: graph.studentAId, type: 'TASK_ASSIGNED', title: 'x', isRead: false },
    });

    const token = await directToken(graph.studentAId);
    const first = await request(app)
      .patch(`/api/v1/notifications/${row.id}/read`)
      .set('Authorization', token);
    const second = await request(app)
      .patch(`/api/v1/notifications/${row.id}/read`)
      .set('Authorization', token);

    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ isRead: true });
    expect(second.status).toBe(200);
    expect(
      await prisma.notification.findUniqueOrThrow({ where: { id: row.id } }).then((n) => n.isRead),
    ).toBe(true);
  });

  it('returns 404 for an unknown id or another user row', async () => {
    const graph = await seedGraph();
    const other = await prisma.notification.create({
      data: { userId: graph.studentBId, type: 'TASK_ASSIGNED', title: 'y', isRead: false },
    });

    const token = await directToken(graph.studentAId);
    const foreign = await request(app)
      .patch(`/api/v1/notifications/${other.id}/read`)
      .set('Authorization', token);
    expect(foreign.status).toBe(404);

    const missing = await request(app)
      .patch('/api/v1/notifications/does-not-exist/read')
      .set('Authorization', token);
    expect(missing.status).toBe(404);
  });
});

describe('POST /notifications/read-all', () => {
  it('marks every unread row read and returns 204', async () => {
    const graph = await seedGraph();
    for (let i = 0; i < 5; i += 1) {
      await prisma.notification.create({
        data: {
          userId: graph.studentAId,
          type: 'TASK_ASSIGNED',
          title: `n-${i}`,
          isRead: i % 2 === 0,
        },
      });
    }

    const token = await directToken(graph.studentAId);
    const res = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', token);

    expect(res.status).toBe(204);
    expect(
      await prisma.notification.count({ where: { userId: graph.studentAId, isRead: false } }),
    ).toBe(0);

    const feed = await request(app).get('/api/v1/notifications').set('Authorization', token);
    expect(feed.body.data.meta.unread).toBe(0);
  });
});

describe('POST /devices — register / repoint', () => {
  it('registers a device (201) and re-registering repoints without a duplicate', async () => {
    const graph = await seedGraph();
    const tokenA = await directToken(graph.studentAId);
    const tokenB = await directToken(graph.studentBId);

    const first = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', tokenA)
      .send({ fcmToken: 'tok-1', platform: 'ANDROID' });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ fcmToken: 'tok-1', platform: 'ANDROID' });
    const tokenId = first.body.data.id as string;

    // Same user, same token → 200, still a single row targeting the same user.
    const sameUser = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', tokenA)
      .send({ fcmToken: 'tok-1', platform: 'IOS' });
    expect(sameUser.status).toBe(200);
    expect(sameUser.body.data.id).toBe(tokenId);
    expect(await prisma.deviceToken.count({ where: { fcmToken: 'tok-1' } })).toBe(1);

    // Second user reuses the token → 200, repointed (owner swaps, no duplicate).
    const repointed = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', tokenB)
      .send({ fcmToken: 'tok-1', platform: 'ANDROID' });
    expect(repointed.status).toBe(200);
    const stored = await prisma.deviceToken.findUniqueOrThrow({ where: { fcmToken: 'tok-1' } });
    expect(stored.userId).toBe(graph.studentBId);
    expect(await prisma.deviceToken.count()).toBe(1);
  });

  it('allows multiple devices per user', async () => {
    const graph = await seedGraph();
    const token = await directToken(graph.studentAId);
    await request(app)
      .post('/api/v1/devices')
      .set('Authorization', token)
      .send({ fcmToken: 'a', platform: 'ANDROID' });
    await request(app)
      .post('/api/v1/devices')
      .set('Authorization', token)
      .send({ fcmToken: 'b', platform: 'IOS' });
    expect(await prisma.deviceToken.count({ where: { userId: graph.studentAId } })).toBe(2);
  });

  it('validates platform and token length (400)', async () => {
    const graph = await seedGraph();
    const token = await directToken(graph.studentAId);

    const badPlatform = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', token)
      .send({ fcmToken: 't', platform: 'WINDOWS' });
    expect(badPlatform.status).toBe(400);

    const longToken = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', token)
      .send({ fcmToken: 'x'.repeat(513), platform: 'ANDROID' });
    expect(longToken.status).toBe(400);

    const missing = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', token)
      .send({ platform: 'ANDROID' });
    expect(missing.status).toBe(400);
  });
});

describe('DELETE /devices/:tokenId', () => {
  it('owner can delete (204); foreign or unknown is 404', async () => {
    const graph = await seedGraph();
    const owner = await prisma.deviceToken.create({
      data: { userId: graph.studentAId, fcmToken: 'own-tok', platform: 'ANDROID' },
    });
    await prisma.deviceToken.create({
      data: { userId: graph.studentBId, fcmToken: 'other-tok', platform: 'IOS' },
    });

    const tokenA = await directToken(graph.studentAId);
    const del = await request(app)
      .delete(`/api/v1/devices/${owner.id}`)
      .set('Authorization', tokenA);
    expect(del.status).toBe(204);
    expect(await prisma.deviceToken.findUnique({ where: { id: owner.id } })).toBeNull();

    const foreign = await prisma.deviceToken.findUniqueOrThrow({
      where: { fcmToken: 'other-tok' },
    });
    const forbid = await request(app)
      .delete(`/api/v1/devices/${foreign.id}`)
      .set('Authorization', tokenA);
    expect(forbid.status).toBe(404);

    const missing = await request(app)
      .delete('/api/v1/devices/does-not-exist')
      .set('Authorization', tokenA);
    expect(missing.status).toBe(404);
  });
});

describe('FCM transport — noop seam', () => {
  it('selects the noop transport when FCM env is absent and logs the send', async () => {
    const calls: Array<{ obj: unknown; msg?: string }> = [];
    const logger: FcmLogger = {
      info: (obj, msg) => calls.push({ obj, msg }),
      warn: () => undefined,
      error: () => undefined,
    };

    const transport = createFcmTransport({}, logger);
    expect(transport.kind).toBe('noop');

    const result = await transport.send({
      token: 'tok-1',
      title: 'New task',
      body: 'hello',
    });

    expect(result.success).toBe(true);
    expect(result.messageId).toMatch(/^noop-/);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[0]?.msg).toMatch(/noop.*skip/i);
  });

  it('selects the firebase transport only when both credential env vars are set', () => {
    const transport = createFcmTransport(
      { FCM_SERVICE_ACCOUNT: '{}', FCM_PROJECT_ID: 'proj-1' },
      undefined,
    );
    expect(transport.kind).toBe('firebase');
  });
});
