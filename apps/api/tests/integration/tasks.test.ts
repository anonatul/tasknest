import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();
const pastIso = (): string => new Date(Date.now() - 86_400_000).toISOString();

interface Graph {
  subject1Id: string;
  subject2Id: string;
  divisionAId: string;
  divisionBId: string;
  foreignDivisionId: string;
  sessionId: string;
  teacherA: { id: string; passwordChangedAt: Date | null };
  teacherB: { id: string; passwordChangedAt: Date | null };
  studentAId: string;
  studentBId: string;
  studentCId: string;
}

// Department → program → semester → division → session → subjects →
// teacher + teacher-subject → student + enrollment.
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
    foreignDivisionId: foreignDivision.id,
    sessionId: session.id,
    teacherA: { id: teacherAUser.id, passwordChangedAt: teacherAUser.passwordChangedAt },
    teacherB: { id: teacherBUser.id, passwordChangedAt: teacherBUser.passwordChangedAt },
    studentAId,
    studentBId,
    studentCId,
  };
}

function publishPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    subjectId: '',
    title: 'DBMS Assignment 3',
    description: 'Solve the exercises honestly.',
    type: 'ASSIGNMENT',
    priority: 'HIGH',
    dueAt: inDays(7),
    divisionId: null,
    ...overrides,
  };
}

async function publishTask(
  teacherId: string,
  passwordChangedAt: Date | null,
  subjectId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const token = signAccessToken(teacherId, passwordChangedAt);
  const res = await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${token}`)
    .send(publishPayload({ subjectId, ...overrides }));
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

async function setStatus(
  studentId: string,
  taskId: string,
  status: 'IN_PROGRESS' | 'COMPLETED',
): Promise<request.Response> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
  const token = signAccessToken(user.id, user.passwordChangedAt);
  return request(app)
    .post(`/api/v1/tasks/${taskId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({ status });
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.task.deleteMany();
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

describe('POST /api/v1/tasks — teacher publish', () => {
  it('publishes a task for an assigned subject in the current session', async () => {
    const graph = await seedGraph();
    const token = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: graph.subject1Id }));

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      subjectId: graph.subject1Id,
      subject: { id: graph.subject1Id, name: 'Data Structures', code: 'DS2001' },
      title: 'DBMS Assignment 3',
      type: 'ASSIGNMENT',
      priority: 'HIGH',
      divisionId: null,
      status: 'OPEN',
      attachments: [],
      attachmentCount: 0,
      division: null,
    });
    expect(typeof res.body.data.teacher.fullName).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.data.dueAt))).toBe(false);

    const stored = await prisma.task.findUnique({ where: { id: res.body.data.id } });
    expect(stored).not.toBeNull();
    expect(stored).toMatchObject({
      subjectId: graph.subject1Id,
      teacherId: graph.teacherA.id,
      sessionId: graph.sessionId,
      status: 'OPEN',
    });

    const audit = await prisma.auditLog.findFirst({ where: { action: 'CREATE' } });
    expect(audit).toMatchObject({
      module: 'tasks',
      action: 'CREATE',
      entityType: 'Task',
      entityId: stored!.id,
      actorId: graph.teacherA.id,
    });
  });

  it('rejects an unassigned teacher with 403 INVALID_SCOPE', async () => {
    const graph = await seedGraph();
    const token = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: graph.subject1Id }));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
    expect(res.body.errors[0].field).toBe('subjectId');
  });

  it('rejects an unknown subject with 403 INVALID_SCOPE', async () => {
    const graph = await seedGraph();
    const token = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: 'does-not-exist' }));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
  });

  it('rejects a deadline that is not in the future with 400 NOT_IN_FUTURE', async () => {
    const graph = await seedGraph();
    const token = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: graph.subject1Id, dueAt: pastIso() }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('NOT_IN_FUTURE');
    expect(res.body.errors[0].field).toBe('dueAt');
  });

  it('rejects a division belonging to another semester with 400 INVALID_SCOPE', async () => {
    const graph = await seedGraph();
    const token = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: graph.subject1Id, divisionId: graph.foreignDivisionId }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_SCOPE');
    expect(res.body.errors[0].field).toBe('divisionId');
  });

  it('blocks a student from publishing with 403 FORBIDDEN', async () => {
    const graph = await seedGraph();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: graph.studentAId } });
    const token = signAccessToken(user.id, user.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send(publishPayload({ subjectId: graph.subject1Id }));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
});

describe('owner-only: PATCH / DELETE / close / progress', () => {
  const graphPromise = (): Promise<Graph> => seedGraph();
  let graph: Graph;
  let ownerToken: string;
  let taskId: string;

  beforeEach(async () => {
    graph = await graphPromise();
    ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );
  });

  it('lets the owner PATCH a task and audits UPDATE', async () => {
    const res = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Renamed assignment', priority: 'CRITICAL' });

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Renamed assignment');
    expect(res.body.data.priority).toBe('CRITICAL');

    const audit = await prisma.auditLog.findFirst({ where: { action: 'UPDATE' } });
    expect(audit).toMatchObject({ module: 'tasks', entityType: 'Task', entityId: taskId });
  });

  it('rejects a non-owner teacher PATCH with 403 FORBIDDEN', async () => {
    const token = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);

    const res = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Hijacked' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects a non-owner teacher DELETE with 403 and keeps the task', async () => {
    const token = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);

    const res = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
    expect(await prisma.task.count({ where: { id: taskId } })).toBe(1);
  });

  it('rejects a non-owner teacher close with 403 FORBIDDEN', async () => {
    const token = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/close`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects a non-owner teacher progress view with 403 FORBIDDEN', async () => {
    const token = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);

    const res = await request(app)
      .get(`/api/v1/tasks/${taskId}/progress`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('owner DELETE cascades task_states and writes an audit row', async () => {
    await setStatus(graph.studentAId, taskId, 'IN_PROGRESS');

    const res = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(204);
    expect(await prisma.task.count({ where: { id: taskId } })).toBe(0);
    expect(await prisma.taskState.count({ where: { taskId } })).toBe(0);

    const audit = await prisma.auditLog.findFirst({ where: { action: 'DELETE' } });
    expect(audit).toMatchObject({ module: 'tasks', entityType: 'Task', entityId: taskId });
  });

  it('close is idempotent for the owner', async () => {
    const first = await request(app)
      .post(`/api/v1/tasks/${taskId}/close`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
    const second = await request(app)
      .post(`/api/v1/tasks/${taskId}/close`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ status: 'CLOSED' });
    expect(second.status).toBe(200);
    expect(second.body.data).toEqual({ status: 'CLOSED' });

    expect(await prisma.auditLog.count({ where: { action: 'CLOSE' } })).toBe(1);
    const stored = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(stored.status).toBe('CLOSED');
  });
});

describe('POST /api/v1/tasks/:id/status — student in scope', () => {
  it('transitions IN_PROGRESS → COMPLETED with a single lazy TaskState row', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );

    const first = await setStatus(graph.studentAId, taskId, 'IN_PROGRESS');
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ status: 'IN_PROGRESS' });
    expect(typeof first.body.data.updatedAt).toBe('string');

    const second = await setStatus(graph.studentAId, taskId, 'COMPLETED');
    expect(second.status).toBe(200);
    expect(second.body.data.status).toBe('COMPLETED');
    expect(typeof second.body.data.updatedAt).toBe('string');

    const rows = await prisma.taskState.findMany({
      where: { taskId, studentId: graph.studentAId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('COMPLETED');

    const audit = await prisma.auditLog.findFirst({ where: { action: 'STATUS' } });
    expect(audit).toMatchObject({
      module: 'tasks',
      entityType: 'Task',
      entityId: taskId,
      actorId: graph.studentAId,
    });
  });

  it('cannot downgrade a COMPLETED task (409 CONFLICT)', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );

    await setStatus(graph.studentAId, taskId, 'COMPLETED');

    const downgrade = await setStatus(graph.studentAId, taskId, 'IN_PROGRESS');
    expect(downgrade.status).toBe(409);
    expect(downgrade.body.code).toBe('CONFLICT');
  });

  it('rejects a status update on a closed task (403 FORBIDDEN)', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );
    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    await request(app)
      .post(`/api/v1/tasks/${taskId}/close`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    const res = await setStatus(graph.studentAId, taskId, 'IN_PROGRESS');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects an out-of-scope student with 403 INVALID_SCOPE (division mismatch)', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      { divisionId: graph.divisionAId },
    );

    const res = await setStatus(graph.studentBId, taskId, 'IN_PROGRESS');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
  });
});

describe('GET /api/v1/tasks/:id/progress — owner matrix', () => {
  it('renders real states next to derived NOT_STARTED rows', async () => {
    const graph = await seedGraph();
    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    // Division-null task: spans all divisions, so studentB (division B) is in
    // scope with no TaskState row → the derived NOT_STARTED matrix entry.
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );

    await setStatus(graph.studentAId, taskId, 'IN_PROGRESS');
    await setStatus(graph.studentCId, taskId, 'COMPLETED');

    const res = await request(app)
      .get(`/api/v1/tasks/${taskId}/progress`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      taskId,
      title: 'DBMS Assignment 3',
      totalStudents: 3,
      totalSubmissions: 2,
      notStarted: 1,
      inProgress: 1,
      completed: 1,
    });

    const rows = res.body.data.students as Array<{
      userId: string;
      division: string | null;
      taskState: { status: string; updatedAt: string } | null;
    }>;
    expect(rows).toHaveLength(3);
    expect(rows.filter((row) => row.division === 'A')).toHaveLength(2);
    expect(rows.filter((row) => row.division === 'B')).toHaveLength(1);

    const a = rows.find((row) => row.userId === graph.studentAId);
    const c = rows.find((row) => row.userId === graph.studentCId);
    const b = rows.find((row) => row.userId === graph.studentBId);
    expect(a!.taskState?.status).toBe('IN_PROGRESS');
    expect(c!.taskState?.status).toBe('COMPLETED');
    expect(c!.taskState?.updatedAt).toEqual(expect.any(String));
    expect(b!.taskState).toBeNull();
  });
});

describe('GET /api/v1/tasks — role-scoped list', () => {
  it('teacher GET /tasks returns only authored tasks with submission counts', async () => {
    const graph = await seedGraph();
    const taskA = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );
    const taskA2 = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      { title: 'Second DS task' },
    );
    await publishTask(graph.teacherB.id, graph.teacherB.passwordChangedAt, graph.subject2Id);

    await setStatus(graph.studentAId, taskA, 'IN_PROGRESS');

    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    const res = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.meta.total).toBe(2);
    const items = res.body.data.items as Array<{
      id: string;
      teacher: { id: string };
      progress: { totalSubmissions: number };
    }>;
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.teacher.id === graph.teacherA.id)).toBe(true);
    expect(items.find((item) => item.id === taskA)!.progress).toEqual({ totalSubmissions: 1 });
    expect(items.find((item) => item.id === taskA2)!.progress).toEqual({ totalSubmissions: 0 });
  });

  it('student list honours session scope, subject scope and division-null breadth', async () => {
    const graph = await seedGraph();

    const broadId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      {
        title: 'Broad task',
      },
    );
    const divAId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      { title: 'Division A task', divisionId: graph.divisionAId },
    );
    const divBId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      { title: 'Division B task', divisionId: graph.divisionBId },
    );

    const userA = await prisma.user.findUniqueOrThrow({ where: { id: graph.studentAId } });
    const tokenA = signAccessToken(userA.id, userA.passwordChangedAt);
    const res = await request(app).get('/api/v1/tasks').set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.meta.total).toBe(2);
    const ids = (res.body.data.items as Array<{ id: string }>).map((item) => item.id);
    expect(ids).toContain(broadId);
    expect(ids).toContain(divAId);
    expect(ids).not.toContain(divBId);
  });

  it('student list exposes a null myStatus before any action and the real one after', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
    );

    const userA = await prisma.user.findUniqueOrThrow({ where: { id: graph.studentAId } });
    const tokenA = signAccessToken(userA.id, userA.passwordChangedAt);
    const before = await request(app).get('/api/v1/tasks').set('Authorization', `Bearer ${tokenA}`);
    const beforeItem = (before.body.data.items as Array<{ id: string; myStatus: unknown }>).find(
      (item) => item.id === taskId,
    );
    expect(beforeItem?.myStatus).toBeNull();

    await setStatus(graph.studentAId, taskId, 'COMPLETED');

    const after = await request(app).get('/api/v1/tasks').set('Authorization', `Bearer ${tokenA}`);
    const afterItem = (
      after.body.data.items as Array<{ id: string; myStatus: string | null }>
    ).find((item) => item.id === taskId);
    expect(afterItem?.myStatus).toBe('COMPLETED');
  });

  it('GET /tasks/:id enforces per-role visibility', async () => {
    const graph = await seedGraph();
    const taskId = await publishTask(
      graph.teacherA.id,
      graph.teacherA.passwordChangedAt,
      graph.subject1Id,
      { divisionId: graph.divisionAId },
    );

    const userA = await prisma.user.findUniqueOrThrow({ where: { id: graph.studentAId } });
    const tokenA = signAccessToken(userA.id, userA.passwordChangedAt);
    const inScope = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(inScope.status).toBe(200);
    expect(inScope.body.data.taskState).toBeNull();

    const userB = await prisma.user.findUniqueOrThrow({ where: { id: graph.studentBId } });
    const tokenB = signAccessToken(userB.id, userB.passwordChangedAt);
    const outOfScope = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(outOfScope.status).toBe(403);
    expect(outOfScope.body.code).toBe('FORBIDDEN');

    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    const owner = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(owner.status).toBe(200);
    expect(owner.body.data.progress.totalStudents).toBe(2);

    const strangerToken = signAccessToken(graph.teacherB.id, graph.teacherB.passwordChangedAt);
    const stranger = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(stranger.status).toBe(403);
    expect(stranger.body.code).toBe('FORBIDDEN');
  });
});
