import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { TaskType } from '@tasknest/shared';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

interface Fixture {
  subject1Id: string;
  subject2Id: string;
  divisionAId: string;
  divisionBId: string;
  sessionId: string;
  teacherAId: string;
  teacherBId: string;
  studentAId: string;
  studentBId: string;
  studentCId: string;
}

const inDays = (days: number): Date => new Date(Date.now() + days * 86_400_000);

// Department → program → semester → division → session → subjects →
// teacher + teacher-subject → student + enrollment. Matches tasks.test.ts.
async function seedGraph(): Promise<Fixture> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA-T', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const divisionA = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const divisionB = await prisma.division.create({ data: { semesterId: semester.id, label: 'B' } });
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
  const subject2 = await prisma.subject.create({
    data: { name: 'DBMS', code: 'DB2001', programId: program.id, semesterId: semester.id },
  });

  const teacherAUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherAUser.id, staffCode: 'TA-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherAUser.id, subjectId: subject1.id, sessionId: session.id },
  });

  const teacherBUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherBUser.id, staffCode: 'TB-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherBUser.id, subjectId: subject2.id, sessionId: session.id },
  });

  async function makeStudent(reg: string, divisionId: string): Promise<string> {
    const user = await seedUser({ role: 'STUDENT' });
    await prisma.student.create({ data: { userId: user.id, registrationNumber: reg } });
    await prisma.enrollment.create({
      data: {
        studentId: user.id,
        programId: program.id,
        semesterId: semester.id,
        sessionId: session.id,
        divisionId,
        isActive: true,
      },
    });
    return user.id;
  }

  const studentAId = await makeStudent('2026MCA001', divisionA.id);
  const studentBId = await makeStudent('2026MCA002', divisionB.id);
  const studentCId = await makeStudent('2026MCA003', divisionA.id);

  return {
    subject1Id: subject1.id,
    subject2Id: subject2.id,
    divisionAId: divisionA.id,
    divisionBId: divisionB.id,
    sessionId: session.id,
    teacherAId: teacherAUser.id,
    teacherBId: teacherBUser.id,
    studentAId,
    studentBId,
    studentCId,
  };
}

interface TaskOverrides {
  subjectId?: string;
  teacherId?: string;
  type?: TaskType;
  status?: 'OPEN' | 'CLOSED';
  divisionId?: string | null;
}

async function createTask(fx: Fixture, overrides: TaskOverrides = {}): Promise<string> {
  const task = await prisma.task.create({
    data: {
      subjectId: overrides.subjectId ?? fx.subject1Id,
      teacherId: overrides.teacherId ?? fx.teacherAId,
      sessionId: fx.sessionId,
      title: 'Analytics fixture task',
      description: 'seeded directly for aggregate verification',
      type: overrides.type ?? 'ASSIGNMENT',
      status: overrides.status ?? 'OPEN',
      divisionId: overrides.divisionId ?? null,
      dueAt: inDays(7),
    },
  });
  return task.id;
}

async function createState(
  taskId: string,
  studentId: string,
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED',
): Promise<void> {
  await prisma.taskState.create({ data: { taskId, studentId, status } });
}

// Seeds the canonical analytics fixture: 3 students, 2 teachers, 2 subjects,
// 5 tasks (varied type/status/division), 4 task-states, 2 announcements.
async function seedAnalyticsFixture(): Promise<Fixture> {
  const fx = await seedGraph();

  const task1 = await createTask(fx, { type: 'ASSIGNMENT', divisionId: fx.divisionAId });
  const task2 = await createTask(fx, { type: 'ASSIGNMENT' });
  const task3 = await createTask(fx, {
    type: 'PROJECT',
    status: 'CLOSED',
    divisionId: fx.divisionAId,
  });
  const task4 = await createTask(fx, {
    subjectId: fx.subject2Id,
    teacherId: fx.teacherBId,
    type: 'TUTORIAL',
    divisionId: fx.divisionBId,
  });
  await createTask(fx, { subjectId: fx.subject2Id, teacherId: fx.teacherBId, type: 'TUTORIAL' });

  await createState(task1, fx.studentAId, 'COMPLETED');
  await createState(task1, fx.studentBId, 'IN_PROGRESS');
  await createState(task2, fx.studentAId, 'NOT_STARTED');
  await createState(task2, fx.studentBId, 'COMPLETED');
  await createState(task3, fx.studentCId, 'COMPLETED');
  await createState(task4, fx.studentAId, 'COMPLETED');

  await prisma.announcement.create({
    data: {
      teacherId: fx.teacherAId,
      subjectId: fx.subject1Id,
      sessionId: fx.sessionId,
      divisionId: fx.divisionAId,
      title: 'Welcome to DS',
      body: 'Class begins Monday.',
    },
  });
  await prisma.announcement.create({
    data: {
      teacherId: fx.teacherBId,
      subjectId: fx.subject2Id,
      sessionId: fx.sessionId,
      title: 'DBMS lab change',
      body: 'Lab moved to Lab 3.',
    },
  });

  return fx;
}

async function adminToken(): Promise<string> {
  const user = await seedUser({ role: 'ADMIN' });
  return signAccessToken(user.id, user.passwordChangedAt);
}

async function teacherToken(fx: Fixture): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: fx.teacherAId } });
  return signAccessToken(user.id, user.passwordChangedAt);
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.task.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.teacherSubject.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.student.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.division.deleteMany();
  await prisma.program.deleteMany();
  await prisma.department.deleteMany();
  await prisma.academicSession.deleteMany();
});

describe('GET /api/v1/analytics/summary — ADMIN totals', () => {
  it('returns exact entity totals and the task lifecycle split', async () => {
    await seedAnalyticsFixture();
    const token = await adminToken();

    const res = await request(app)
      .get('/api/v1/analytics/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      students: 3,
      teachers: 2,
      subjects: 2,
      tasks: 5,
      announcements: 2,
      tasksByStatus: { open: 4, closed: 1 },
    });
  });

  it('responds in under 500ms on fixture data', async () => {
    await seedAnalyticsFixture();
    const token = await adminToken();

    const start = Date.now();
    const res = await request(app)
      .get('/api/v1/analytics/summary')
      .set('Authorization', `Bearer ${token}`);
    const elapsed = Date.now() - start;

    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(500);
  });
});

describe('GET /api/v1/analytics/tasks/by-type — type drill-down', () => {
  it('returns zero-filled counts per task type', async () => {
    await seedAnalyticsFixture();
    const token = await adminToken();

    const res = await request(app)
      .get('/api/v1/analytics/tasks/by-type')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const rows = res.body.data as Array<{ type: string; count: number }>;
    const counts = new Map(rows.map((row) => [row.type, row.count]));
    expect(counts.get('ASSIGNMENT')).toBe(2);
    expect(counts.get('PROJECT')).toBe(1);
    expect(counts.get('TUTORIAL')).toBe(2);
    expect(counts.get('PRESENTATION')).toBe(0);
    expect(counts.get('PRACTICAL')).toBe(0);
    expect(counts.get('LAB_WORK')).toBe(0);
    expect(counts.get('FORMATIVE_ASSESSMENT')).toBe(0);
    expect(counts.get('TERM_WORK')).toBe(0);
    expect(counts.get('VIVA')).toBe(0);
    expect(counts.get('OTHER')).toBe(0);
    expect(rows).toHaveLength(10);
  });
});

describe('GET /api/v1/analytics/tasks/by-subject — subject drill-down', () => {
  it('returns per-subject task volume and completion counts', async () => {
    const fx = await seedAnalyticsFixture();
    const token = await adminToken();

    const res = await request(app)
      .get('/api/v1/analytics/tasks/by-subject')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const rows = res.body.data as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(2);

    const byName = new Map(rows.map((row) => [row.subjectName, row]));
    expect(byName.get('Data Structures')).toMatchObject({
      subjectId: fx.subject1Id,
      subjectCode: 'DS2001',
      tasks: 3,
      completed: 3,
      inProgress: 1,
      notStarted: 1,
    });
    expect(byName.get('DBMS')).toMatchObject({
      subjectId: fx.subject2Id,
      subjectCode: 'DB2001',
      tasks: 2,
      completed: 1,
      inProgress: 0,
      notStarted: 0,
    });
  });
});

describe('GET /api/v1/analytics/completion — student progress drill-down', () => {
  it('returns exact counts across real task_state rows', async () => {
    await seedAnalyticsFixture();
    const token = await adminToken();

    const res = await request(app)
      .get('/api/v1/analytics/completion')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const rows = res.body.data as Array<{ status: string; count: number }>;
    const counts = new Map(rows.map((row) => [row.status, row.count]));
    expect(counts.get('COMPLETED')).toBe(4);
    expect(counts.get('IN_PROGRESS')).toBe(1);
    expect(counts.get('NOT_STARTED')).toBe(1);
  });
});

describe('GET /api/v1/analytics — combined ops summary', () => {
  it('bundles totals, type/subject/completion breakdowns', async () => {
    await seedAnalyticsFixture();
    const token = await adminToken();

    const res = await request(app).get('/api/v1/analytics').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totals).toEqual({
      students: 3,
      teachers: 2,
      subjects: 2,
      tasks: 5,
      announcements: 2,
      tasksByStatus: { open: 4, closed: 1 },
    });
    expect(res.body.data.byType).toHaveLength(10);
    expect(res.body.data.bySubject).toHaveLength(2);
    expect(res.body.data.completion).toHaveLength(3);
  });
});

describe('RBAC — analytics is ADMIN-only', () => {
  it('rejects a TEACHER with 403 FORBIDDEN on every endpoint', async () => {
    const fx = await seedAnalyticsFixture();
    const token = await teacherToken(fx);

    const endpoints = [
      '/api/v1/analytics',
      '/api/v1/analytics/summary',
      '/api/v1/analytics/tasks/by-type',
      '/api/v1/analytics/tasks/by-subject',
      '/api/v1/analytics/completion',
    ];

    for (const path of endpoints) {
      const res = await request(app).get(path).set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect(res.body.message).toMatch(/Insufficient permissions/i);
    }
  });

  it('rejects an unauthenticated call with 401', async () => {
    const res = await request(app).get('/api/v1/analytics/summary');
    expect(res.status).toBe(401);
  });
});
