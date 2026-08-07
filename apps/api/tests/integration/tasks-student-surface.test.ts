import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();

interface Graph {
  subject1Id: string;
  subject2Id: string;
  sessionId: string;
  teacherA: { id: string; passwordChangedAt: Date | null };
  teacherB: { id: string; passwordChangedAt: Date | null };
  studentAId: string;
  studentBId: string;
}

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

  return {
    subject1Id: subject1.id,
    subject2Id: subject2.id,
    sessionId: session.id,
    teacherA: { id: teacherAUser.id, passwordChangedAt: teacherAUser.passwordChangedAt },
    teacherB: { id: teacherBUser.id, passwordChangedAt: teacherBUser.passwordChangedAt },
    studentAId,
    studentBId,
  };
}

interface Surface {
  graph: Graph;
  tasks: { t1: string; t2: string; t3: string; t4: string; tB: string };
  due: { d1: string; d3: string; d5: string; d7: string; dB: string };
}

async function publish(
  teacher: { id: string; passwordChangedAt: Date | null },
  subjectId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const token = signAccessToken(teacher.id, teacher.passwordChangedAt);
  const res = await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${token}`)
    .send({
      subjectId,
      title: 'Base task',
      description: 'Solve the exercises honestly.',
      type: 'ASSIGNMENT',
      priority: 'HIGH',
      dueAt: inDays(7),
      divisionId: null,
      ...overrides,
    });
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

// teacherA authors 4 subject-1 tasks with distinct attributes; teacherB authors
// one subject-2 task. The student enrollment (division A) sees all five OPEN.
async function seedSurface(): Promise<Surface> {
  const graph = await seedGraph();
  const due = { d1: inDays(1), d3: inDays(3), d5: inDays(5), d7: inDays(7), dB: inDays(4) };
  const t1 = await publish(graph.teacherA, graph.subject1Id, {
    title: 'Alpha assignment',
    dueAt: due.d1,
    type: 'ASSIGNMENT',
    priority: 'HIGH',
  });
  const t2 = await publish(graph.teacherA, graph.subject1Id, {
    title: 'Beta tutorial',
    dueAt: due.d3,
    type: 'TUTORIAL',
    priority: 'LOW',
  });
  const t3 = await publish(graph.teacherA, graph.subject1Id, {
    title: 'Gamma project',
    dueAt: due.d5,
    type: 'PROJECT',
    priority: 'CRITICAL',
  });
  const t4 = await publish(graph.teacherA, graph.subject1Id, {
    title: 'Delta lab work fantastic',
    dueAt: due.d7,
    type: 'LAB_WORK',
    priority: 'MEDIUM',
  });
  const tB = await publish(graph.teacherB, graph.subject2Id, {
    title: 'TeacherB homework',
    dueAt: due.dB,
    type: 'ASSIGNMENT',
    priority: 'MEDIUM',
  });
  return { graph, tasks: { t1, t2, t3, t4, tB }, due };
}

async function getAs(
  userId: string,
  url: string,
): Promise<{
  status: number;
  body: {
    code?: string;
    data: {
      items?: Array<{ id: string }>;
      meta: { total: number; page: number; limit: number };
    };
  };
}> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const token = signAccessToken(user.id, user.passwordChangedAt);
  return request(app).get(url).set('Authorization', `Bearer ${token}`);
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

describe('GET /api/v1/tasks — student surface (M8)', () => {
  it('lists all in-scope OPEN tasks with correct pagination meta', async () => {
    const { graph, tasks } = await seedSurface();
    const res = await getAs(graph.studentAId, '/api/v1/tasks');

    expect(res.status).toBe(200);
    expect(res.body.data.meta).toEqual({ page: 1, limit: 20, total: 5 });
    const ids = (res.body.data.items ?? []).map((item) => item.id);
    expect(ids).toHaveLength(5);
    for (const id of Object.values(tasks)) {
      expect(ids).toContain(id);
    }
  });

  it('keeps CLOSED tasks out of the student set regardless of the status filter', async () => {
    const { graph, tasks } = await seedSurface();
    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    await request(app)
      .post(`/api/v1/tasks/${tasks.t4}/close`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    const open = await getAs(graph.studentAId, '/api/v1/tasks?status=OPEN');
    expect(open.body.data.meta.total).toBe(4);

    const closed = await getAs(graph.studentAId, '/api/v1/tasks?status=CLOSED');
    expect(closed.status).toBe(200);
    expect(closed.body.data.meta.total).toBe(0);
  });

  it('filters by type (each value returns the correct subset)', async () => {
    const { graph, tasks } = await seedSurface();

    const tutorial = await getAs(graph.studentAId, `/api/v1/tasks?type=TUTORIAL`);
    const tutorialIds = (tutorial.body.data.items ?? []).map((item) => item.id);
    expect(tutorial.body.data.meta.total).toBe(1);
    expect(tutorialIds).toEqual([tasks.t2]);

    const assignment = await getAs(graph.studentAId, '/api/v1/tasks?type=ASSIGNMENT');
    expect(assignment.body.data.meta.total).toBe(2); // t1 (subject1) + tB (subject2)
  });

  it('filters by priority', async () => {
    const { graph, tasks } = await seedSurface();
    const res = await getAs(graph.studentAId, '/api/v1/tasks?priority=CRITICAL');
    expect(res.body.data.meta.total).toBe(1);
    expect((res.body.data.items ?? []).map((item) => item.id)).toEqual([tasks.t3]);
  });

  it('filters by subjectId', async () => {
    const { graph, tasks } = await seedSurface();
    const res = await getAs(graph.studentAId, `/api/v1/tasks?subjectId=${graph.subject1Id}`);
    const ids = (res.body.data.items ?? []).map((item) => item.id);
    expect(res.body.data.meta.total).toBe(4);
    expect(new Set(ids)).toEqual(new Set([tasks.t1, tasks.t2, tasks.t3, tasks.t4]));
  });

  it('from is inclusive on the dueAt boundary', async () => {
    const { graph, tasks, due } = await seedSurface();
    const url = `/api/v1/tasks?subjectId=${graph.subject1Id}&from=${encodeURIComponent(due.d3)}`;
    const res = await getAs(graph.studentAId, url);
    const ids = (res.body.data.items ?? []).map((item) => item.id);
    expect(res.body.data.meta.total).toBe(3); // d3 (t2) + d5 (t3) + d7 (t4)
    expect(ids).toContain(tasks.t2);
    expect(ids).not.toContain(tasks.t1);
  });

  it('to is inclusive on the dueAt boundary', async () => {
    const { graph, tasks, due } = await seedSurface();
    const url = `/api/v1/tasks?subjectId=${graph.subject1Id}&to=${encodeURIComponent(due.d3)}`;
    const res = await getAs(graph.studentAId, url);
    const ids = (res.body.data.items ?? []).map((item) => item.id);
    expect(res.body.data.meta.total).toBe(2); // d1 (t1) + d3 (t2)
    expect(ids).toContain(tasks.t2);
    expect(ids).not.toContain(tasks.t3);
  });

  it('supports a from+to range', async () => {
    const { graph, tasks, due } = await seedSurface();
    const url =
      `/api/v1/tasks?subjectId=${graph.subject1Id}` +
      `&from=${encodeURIComponent(due.d3)}&to=${encodeURIComponent(due.d5)}`;
    const res = await getAs(graph.studentAId, url);
    const ids = (res.body.data.items ?? []).map((item) => item.id);
    expect(res.body.data.meta.total).toBe(2);
    expect(ids).toContain(tasks.t2);
    expect(ids).toContain(tasks.t3);
  });

  it('search is a case-insensitive ILIKE on the title', async () => {
    const { graph, tasks } = await seedSurface();

    const lower = await getAs(graph.studentAId, '/api/v1/tasks?search=alpha');
    expect(lower.body.data.meta.total).toBe(1);
    expect((lower.body.data.items ?? []).map((item) => item.id)).toEqual([tasks.t1]);

    const upper = await getAs(graph.studentAId, '/api/v1/tasks?search=ALPHA');
    expect(upper.body.data.meta.total).toBe(1);

    const partial = await getAs(graph.studentAId, '/api/v1/tasks?search=lab work');
    expect(partial.body.data.meta.total).toBe(1);
    expect((partial.body.data.items ?? []).map((item) => item.id)).toEqual([tasks.t4]);

    const none = await getAs(graph.studentAId, '/api/v1/tasks?search=zzzz-no-match');
    expect(none.body.data.meta.total).toBe(0);
    expect(none.body.data.items).toEqual([]);
  });

  it('q is accepted as an alias for search', async () => {
    const { graph, tasks } = await seedSurface();
    const res = await getAs(graph.studentAId, '/api/v1/tasks?q=beta');
    expect(res.body.data.meta.total).toBe(1);
    expect((res.body.data.items ?? []).map((item) => item.id)).toEqual([tasks.t2]);
  });

  it('composes filters together', async () => {
    const { graph, tasks, due } = await seedSurface();
    const url =
      `/api/v1/tasks?subjectId=${graph.subject1Id}` +
      `&from=${encodeURIComponent(due.d1)}&to=${encodeURIComponent(due.d5)}` +
      '&priority=HIGH';
    const res = await getAs(graph.studentAId, url);
    expect(res.body.data.meta.total).toBe(1);
    expect((res.body.data.items ?? []).map((item) => item.id)).toEqual([tasks.t1]);
  });

  it('pagination meta reflects the filtered set across pages', async () => {
    const { graph, tasks } = await seedSurface();
    const page1 = await getAs(graph.studentAId, '/api/v1/tasks?limit=2&page=1');
    expect(page1.body.data.meta).toEqual({ page: 1, limit: 2, total: 5 });
    expect(page1.body.data.items).toHaveLength(2);

    const page2 = await getAs(graph.studentAId, '/api/v1/tasks?limit=2&page=2');
    expect(page2.body.data.meta).toEqual({ page: 2, limit: 2, total: 5 });
    expect(page2.body.data.items).toHaveLength(2);

    const page3 = await getAs(graph.studentAId, '/api/v1/tasks?limit=2&page=3');
    expect(page3.body.data.meta).toEqual({ page: 3, limit: 2, total: 5 });
    expect(page3.body.data.items).toHaveLength(1);

    const first = page1.body.data.items![0]!.id;
    const page1Ids = page1.body.data.items!.map((item) => item.id);
    const page2Ids = page2.body.data.items!.map((item) => item.id);
    const page3Ids = page3.body.data.items!.map((item) => item.id);
    expect([...page1Ids, ...page2Ids, ...page3Ids].sort()).toEqual(Object.values(tasks).sort());
    void first;
  });

  it('pagination total reflects the filtered subset', async () => {
    const { graph } = await seedSurface();
    const res = await getAs(graph.studentAId, '/api/v1/tasks?type=ASSIGNMENT&limit=1&page=2');
    expect(res.body.data.meta).toEqual({ page: 2, limit: 1, total: 2 });
    expect(res.body.data.items).toHaveLength(1);
  });
});

describe('GET /api/v1/tasks — sort whitelist (M8)', () => {
  it('sorts by dueAt ascending/descending', async () => {
    const { graph, tasks, due } = await seedSurface();
    const byDue: Record<string, string> = {
      [tasks.t1]: due.d1,
      [tasks.t2]: due.d3,
      [tasks.t3]: due.d5,
      [tasks.t4]: due.d7,
    };
    const asc = await getAs(graph.teacherA.id, '/api/v1/tasks?sort=dueAt_asc');
    const ascIds = asc.body.data.items!.map((item) => item.id);
    expect(ascIds).toEqual([tasks.t1, tasks.t2, tasks.t3, tasks.t4]);

    const desc = await getAs(graph.teacherA.id, '/api/v1/tasks?sort=dueAt_desc');
    expect(desc.body.data.items!.map((item) => item.id)).toEqual([
      tasks.t4,
      tasks.t3,
      tasks.t2,
      tasks.t1,
    ]);
    void byDue;
  });

  it('sorts by priority (LOW → CRITICAL)', async () => {
    const { graph, tasks } = await seedSurface();
    const res = await getAs(graph.teacherA.id, '/api/v1/tasks?sort=priority_asc');
    const ids = res.body.data.items!.map((item) => item.id);
    // t2=LOW, t4=MEDIUM, t1=HIGH, t3=CRITICAL
    expect(ids).toEqual([tasks.t2, tasks.t4, tasks.t1, tasks.t3]);
  });

  it('rejects a non-whitelisted sort with 400 VALIDATION_FAILED', async () => {
    const { graph } = await seedSurface();
    for (const bad of ['banana', 'dueAt_sideways', 'title_asc', '']) {
      const res = await getAs(graph.studentAId, `/api/v1/tasks?sort=${bad}`);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });
});

describe('GET /api/v1/tasks — teacher surface filters (M8)', () => {
  it('returns only authored tasks and never leaks the other teacher tasks', async () => {
    const { graph, tasks } = await seedSurface();

    const all = await getAs(graph.teacherA.id, '/api/v1/tasks');
    expect(all.body.data.meta.total).toBe(4);
    const ids = all.body.data.items!.map((item) => item.id);
    expect(ids).not.toContain(tasks.tB);

    const filtered = await getAs(graph.teacherA.id, `/api/v1/tasks?subjectId=${graph.subject2Id}`);
    expect(filtered.body.data.meta.total).toBe(0);

    const search = await getAs(graph.teacherA.id, '/api/v1/tasks?search=homework');
    expect(search.body.data.meta.total).toBe(0);
  });

  it('teacher status filter returns only the matching lifecycle', async () => {
    const { graph, tasks } = await seedSurface();
    const ownerToken = signAccessToken(graph.teacherA.id, graph.teacherA.passwordChangedAt);
    await request(app)
      .post(`/api/v1/tasks/${tasks.t4}/close`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    const closed = await getAs(graph.teacherA.id, '/api/v1/tasks?status=CLOSED');
    expect(closed.body.data.meta.total).toBe(1);
    expect(closed.body.data.items!.map((item) => item.id)).toEqual([tasks.t4]);

    const open = await getAs(graph.teacherA.id, '/api/v1/tasks?status=OPEN');
    expect(open.body.data.meta.total).toBe(3);
  });

  it('applies type/priority/range filters on the authored set', async () => {
    const { graph, tasks, due } = await seedSurface();
    const url =
      `/api/v1/tasks?type=LAB_WORK&from=${encodeURIComponent(due.d5)}` +
      `&to=${encodeURIComponent(due.d7)}&priority=MEDIUM`;
    const res = await getAs(graph.teacherA.id, url);
    expect(res.body.data.meta.total).toBe(1);
    expect(res.body.data.items!.map((item) => item.id)).toEqual([tasks.t4]);
  });

  it('teacher sort is whitelisted and rejects anything else', async () => {
    const { graph } = await seedSurface();
    const ok = await getAs(graph.teacherA.id, '/api/v1/tasks?sort=createdAt_desc');
    expect(ok.status).toBe(200);

    const bad = await getAs(graph.teacherA.id, '/api/v1/tasks?sort=id_asc');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('GET /api/v1/tasks — invalid params (M8)', () => {
  it('rejects invalid enum values with 400 VALIDATION_FAILED', async () => {
    const { graph } = await seedSurface();
    for (const url of [
      '/api/v1/tasks?status=NOPE',
      '/api/v1/tasks?type=QUIZ',
      '/api/v1/tasks?priority=URGENT',
      '/api/v1/tasks?sort=dueAt_asc_desc',
    ]) {
      const res = await getAs(graph.studentAId, url);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });

  it('rejects malformed dates and out-of-range pagination with 400', async () => {
    const { graph } = await seedSurface();
    for (const url of [
      '/api/v1/tasks?from=not-a-date',
      '/api/v1/tasks?to=yesterday',
      '/api/v1/tasks?page=0',
      '/api/v1/tasks?page=-3',
      '/api/v1/tasks?limit=0',
      '/api/v1/tasks?limit=101',
    ]) {
      const res = await getAs(graph.studentAId, url);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });
});
