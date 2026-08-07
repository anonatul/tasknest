import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

const DAY_MS = 86_400_000;

interface Graph {
  programId: string;
  semesterId: string;
  sessionId: string;
  divisionId: string;
  subjectId: string;
  otherSubjectId: string;
  oldSessionId: string;
  teacherId: string;
  teacherToken: string;
  studentId: string;
  studentToken: string;
  student2Id: string;
}

async function seedGraph(): Promise<Graph> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP9' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA9', departmentId: department.id },
  });
  const foreignProgram = await prisma.program.create({
    data: { name: 'BCA', code: 'BCA9', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const foreignSemester = await prisma.semester.create({
    data: { programId: foreignProgram.id, number: 1 },
  });
  const division = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const session = await prisma.academicSession.create({
    data: {
      name: '2026-27',
      startDate: new Date('2026-08-01T00:00:00.000Z'),
      endDate: new Date('2027-05-31T00:00:00.000Z'),
      isCurrent: true,
    },
  });
  const oldSession = await prisma.academicSession.create({
    data: {
      name: '2025-26',
      startDate: new Date('2025-08-01T00:00:00.000Z'),
      endDate: new Date('2026-05-31T00:00:00.000Z'),
      isCurrent: false,
    },
  });
  const subject = await prisma.subject.create({
    data: {
      name: 'Data Structures',
      code: 'DS2001',
      programId: program.id,
      semesterId: semester.id,
    },
  });
  const otherSubject = await prisma.subject.create({
    data: {
      name: 'DBMS',
      code: 'DBMS01',
      programId: foreignProgram.id,
      semesterId: foreignSemester.id,
    },
  });

  const teacherUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherUser.id, staffCode: 'T-9' } });
  const teacherToken = `Bearer ${signAccessToken(teacherUser.id, teacherUser.passwordChangedAt)}`;

  async function makeStudent(reg: string): Promise<{ id: string; token: string }> {
    const user = await seedUser({ role: 'STUDENT' });
    await prisma.student.create({ data: { userId: user.id, registrationNumber: reg } });
    await prisma.enrollment.create({
      data: {
        studentId: user.id,
        programId: program.id,
        semesterId: semester.id,
        sessionId: session.id,
        divisionId: division.id,
        isActive: true,
      },
    });
    return { id: user.id, token: `Bearer ${signAccessToken(user.id, user.passwordChangedAt)}` };
  }

  const studentA = await makeStudent('2026MCA9001');
  const studentB = await makeStudent('2026MCA9002');

  return {
    programId: program.id,
    semesterId: semester.id,
    sessionId: session.id,
    divisionId: division.id,
    subjectId: subject.id,
    otherSubjectId: otherSubject.id,
    oldSessionId: oldSession.id,
    teacherId: teacherUser.id,
    teacherToken,
    studentId: studentA.id,
    studentToken: studentA.token,
    student2Id: studentB.id,
  };
}

// Local "start of today" (mirrors the service's boundary split).
function localDayStart(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

async function seedInScopeFixture(
  graph: Graph,
  dueAt: Date,
  title: string,
  opts: { status?: 'OPEN' | 'CLOSED' } = {},
): Promise<string> {
  const task = await prisma.task.create({
    data: {
      teacherId: graph.teacherId,
      subjectId: graph.subjectId,
      sessionId: graph.sessionId,
      divisionId: null,
      title,
      description: 'fixture',
      type: 'ASSIGNMENT',
      priority: 'HIGH',
      dueAt,
      status: opts.status ?? 'OPEN',
    },
  });
  return task.id;
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.announcement.deleteMany();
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
  await prisma.student.deleteMany();
  await prisma.user.deleteMany();
});

describe('GET /dashboard — student aggregation', () => {
  it('returns correctly-classified counts over in-scope OPEN tasks', async () => {
    const graph = await seedGraph();
    const start = localDayStart(new Date());

    await seedInScopeFixture(graph, new Date(start.getTime() - DAY_MS + 6 * 3_600_000), 'overdue');
    await seedInScopeFixture(graph, new Date(start.getTime() + 12 * 3_600_000), 'today');
    await seedInScopeFixture(
      graph,
      new Date(start.getTime() + 2 * DAY_MS + 12 * 3_600_000),
      'soon',
    );
    await seedInScopeFixture(
      graph,
      new Date(start.getTime() + 10 * DAY_MS + 12 * 3_600_000),
      'later',
    );
    await seedInScopeFixture(graph, new Date(start.getTime() + 12 * 3_600_000), 'closed-task', {
      status: 'CLOSED',
    });
    await prisma.task.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: graph.otherSubjectId,
        sessionId: graph.sessionId,
        divisionId: null,
        title: 'foreign-subject',
        description: 'fixture',
        type: 'ASSIGNMENT',
        priority: 'MEDIUM',
        dueAt: new Date(start.getTime() + 12 * 3_600_000),
        status: 'OPEN',
      },
    });
    await prisma.task.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: graph.subjectId,
        sessionId: graph.oldSessionId,
        divisionId: null,
        title: 'old-session',
        description: 'fixture',
        type: 'ASSIGNMENT',
        priority: 'MEDIUM',
        dueAt: new Date(start.getTime() + 12 * 3_600_000),
        status: 'OPEN',
      },
    });

    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', graph.studentToken);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ pending: 3, dueToday: 1, overdue: 1, upcoming: 1 });
    expect(res.body.data.unread).toBe(0);
    expect(res.body.data.latestAnnouncement).toBeNull();
  });

  it('reflects real unread count and the latest in-scope announcement', async () => {
    const graph = await seedGraph();

    await prisma.notification.create({
      data: { userId: graph.studentId, type: 'TASK_ASSIGNED', title: 'unread-a', isRead: false },
    });
    await prisma.notification.create({
      data: { userId: graph.studentId, type: 'TASK_ASSIGNED', title: 'unread-b', isRead: false },
    });
    await prisma.notification.create({
      data: { userId: graph.studentId, type: 'TASK_ASSIGNED', title: 'read-c', isRead: true },
    });
    await prisma.notification.create({
      data: {
        userId: graph.student2Id,
        type: 'TASK_ASSIGNED',
        title: 'unread-other',
        isRead: false,
      },
    });

    const expected = await prisma.announcement.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: null,
        sessionId: graph.sessionId,
        divisionId: null,
        title: 'Welcome message',
        body: 'hello',
        createdAt: new Date('2026-08-10T00:00:00.000Z'),
      },
    });
    await prisma.announcement.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: null,
        sessionId: graph.oldSessionId,
        divisionId: null,
        title: 'Old session announcement',
        body: 'old',
        createdAt: new Date('2026-08-11T00:00:00.000Z'),
      },
    });
    await prisma.announcement.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: graph.otherSubjectId,
        sessionId: graph.sessionId,
        divisionId: null,
        title: 'Foreign subject announcement',
        body: 'foreign',
        createdAt: new Date('2026-08-12T00:00:00.000Z'),
      },
    });
    // Newest *in-scope* announcement: same session, broadcast subject, matching division.
    const scopedLatest = await prisma.announcement.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: null,
        sessionId: graph.sessionId,
        divisionId: graph.divisionId,
        title: 'Division scoped (matches)',
        body: 'div',
        createdAt: new Date('2026-08-13T00:00:00.000Z'),
      },
    });

    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', graph.studentToken);
    expect(res.status).toBe(200);
    expect(res.body.data.unread).toBe(2);
    expect(res.body.data.latestAnnouncement).toMatchObject({
      id: scopedLatest.id,
      title: 'Division scoped (matches)',
    });
    expect(res.body.data.latestAnnouncement).not.toMatchObject({ id: expected.id });
    expect(Date.parse(res.body.data.latestAnnouncement.createdAt)).not.toBeNaN();
    expect(res.body.data.pending).toBe(0);
  });

  it('returns a teacher 403', async () => {
    const graph = await seedGraph();
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', graph.teacherToken);
    expect(res.status).toBe(403);
  });

  it('is N+1-free: a fixed task-query budget regardless of in-scope task count', async () => {
    const graph = await seedGraph();
    const start = localDayStart(new Date());
    for (let i = 0; i < 25; i += 1) {
      await seedInScopeFixture(
        graph,
        new Date(start.getTime() + (i + 1) * DAY_MS + 12 * 3_600_000),
        `bulk-${i}`,
      );
    }

    // Count task lookups (findMany/findUnique) on the shared client. A naive
    // N+1 dashboard would do one lookup per task (25+); the M9 service does
    // exactly two task queries regardless of the count.
    const originalFindMany = prisma.task.findMany.bind(prisma.task);
    const originalFindUnique = prisma.task.findUnique.bind(prisma.task);
    let taskQueries = 0;
    const taskDelegate = prisma.task as unknown as {
      findMany: (
        ...args: Parameters<typeof prisma.task.findMany>
      ) => ReturnType<typeof prisma.task.findMany>;
      findUnique: (
        ...args: Parameters<typeof prisma.task.findUnique>
      ) => ReturnType<typeof prisma.task.findUnique>;
    };
    taskDelegate.findMany = (...args) => {
      taskQueries += 1;
      return originalFindMany(...args);
    };
    taskDelegate.findUnique = (...args) => {
      taskQueries += 1;
      return originalFindUnique(...args);
    };

    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', graph.studentToken);
    expect(res.status).toBe(200);
    expect(res.body.data.pending).toBe(25);
    expect(taskQueries).toBeGreaterThan(0);
    expect(taskQueries).toBeLessThanOrEqual(3);
  });

  it('rejects an unauthenticated caller (401)', async () => {
    const res = await request(app).get('/api/v1/dashboard');
    expect(res.status).toBe(401);
  });
});

describe('GET /calendar — student month mapping', () => {
  it('maps in-scope OPEN tasks onto the requested month inclusively', async () => {
    const graph = await seedGraph();
    const firstDay = await seedInScopeFixture(
      graph,
      new Date('2027-05-01T00:00:00.000Z'),
      'first-day',
    );
    const midIn = await seedInScopeFixture(graph, new Date('2027-05-15T12:00:00.000Z'), 'mid-day');
    const lastOfMonth = await seedInScopeFixture(
      graph,
      new Date('2027-05-31T23:59:59.000Z'),
      'last-day',
    );
    await seedInScopeFixture(graph, new Date('2027-06-01T00:00:00.000Z'), 'next-month-first');
    await seedInScopeFixture(graph, new Date('2027-04-30T23:59:59.000Z'), 'previous-month-end');
    await seedInScopeFixture(graph, new Date('2027-05-10T00:00:00.000Z'), 'closed-ignored', {
      status: 'CLOSED',
    });
    await prisma.task.create({
      data: {
        teacherId: graph.teacherId,
        subjectId: graph.otherSubjectId,
        sessionId: graph.sessionId,
        divisionId: null,
        title: 'foreign-ignored',
        description: 'fixture',
        type: 'ASSIGNMENT',
        priority: 'MEDIUM',
        dueAt: new Date('2027-05-10T00:00:00.000Z'),
        status: 'OPEN',
      },
    });

    const res = await request(app)
      .get('/api/v1/calendar?year=2027&month=5')
      .set('Authorization', graph.studentToken);

    expect(res.status).toBe(200);
    expect(res.body.data.month).toBe('2027-05');
    const ids = (res.body.data.items as Array<{ taskId: string }>).map((item) => item.taskId);
    expect(ids).toEqual(expect.arrayContaining([firstDay, midIn, lastOfMonth]));
    expect(ids).toHaveLength(3);
    const item = (res.body.data.items as Array<Record<string, unknown>>).find(
      (i) => i.taskId === lastOfMonth,
    );
    expect(item).toMatchObject({ title: 'last-day', type: 'ASSIGNMENT' });
    expect(item?.dueAt).toBe('2027-05-31T23:59:59.000Z');
  });

  it('returns an empty result for a month with no in-scope tasks', async () => {
    const graph = await seedGraph();
    const res = await request(app)
      .get('/api/v1/calendar?year=2030&month=1')
      .set('Authorization', graph.studentToken);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ month: '2030-01', items: [] });
  });

  it('rejects invalid or absent year/month with 400 VALIDATION_FAILED', async () => {
    const graph = await seedGraph();
    const cases = [
      '/api/v1/calendar?year=2027',
      '/api/v1/calendar?month=5',
      '/api/v1/calendar',
      '/api/v1/calendar?year=abc&month=5',
      '/api/v1/calendar?year=2027&month=0',
      '/api/v1/calendar?year=2027&month=13',
      '/api/v1/calendar?year=20274&month=5',
    ];
    for (const url of cases) {
      const res = await request(app).get(url).set('Authorization', graph.studentToken);
      expect(res.status, url).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });

  it('rejects an unauthenticated caller (401) and a teacher (403)', async () => {
    const graph = await seedGraph();
    const anon = await request(app).get('/api/v1/calendar?year=2027&month=5');
    expect(anon.status).toBe(401);

    const teacher = await request(app)
      .get('/api/v1/calendar?year=2027&month=5')
      .set('Authorization', graph.teacherToken);
    expect(teacher.status).toBe(403);
  });
});
