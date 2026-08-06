import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { scopeOf, teacherAssignedToSubject } from '../../src/shared/prisma/extensions';
import {
  adminToken,
  nonAdminToken,
  seedAcademicGraph,
  seedStudent,
  seedTask,
  seedTeacher,
} from '../helpers/academic.helper';

const app = buildApp();

// Creates a student already enrolled in the primary graph's semester/session,
// assigned to the graph's division A.
async function seedEnrolledStudent(ac: Graph): Promise<{
  userId: string;
  enrollmentId: string;
}> {
  const student = await seedStudent(`REG-${crypto.randomUUID().slice(0, 8)}`);
  const enrollment = await prisma.enrollment.create({
    data: {
      studentId: student.userId,
      programId: ac.programId,
      semesterId: ac.semesterId,
      sessionId: ac.sessionId,
      divisionId: ac.divisionId,
      isActive: true,
    },
  });
  return { userId: student.userId, enrollmentId: enrollment.id };
}

type Graph = Awaited<ReturnType<typeof seedAcademicGraph>>;
let graph: Graph;
function useGraph(): Graph {
  return graph;
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.taskAttachment.deleteMany();
  await prisma.task.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.teacherSubject.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.division.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.program.deleteMany();
  await prisma.department.deleteMany();
  await prisma.academicSession.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.student.deleteMany();
  await prisma.user.deleteMany();
  graph = await seedAcademicGraph();
});

describe('RBAC matrix (master data)', () => {
  it.each(['TEACHER', 'STUDENT'] as const)('rejects %s with 403', async (role) => {
    const token = await nonAdminToken(role);

    const res = await request(app)
      .post('/api/v1/admin/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'MCA', code: 'MCA', departmentId: 'x' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects an unauthenticated master-data call with 401', async () => {
    const res = await request(app).get('/api/v1/admin/subjects');
    expect(res.status).toBe(401);
  });

  it('allows the ADMIN role', async () => {
    const token = await adminToken();
    const res = await request(app)
      .get('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});

describe('Programs', () => {
  it('creates a program and writes an audit row', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'MCA', code: 'MCA-NEW', departmentId: ac.departmentId });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'MCA',
      code: 'MCA-NEW',
      departmentId: ac.departmentId,
      semesterCount: 0,
    });

    const audit = await prisma.auditLog.findFirst({
      where: { module: 'programs', action: 'CREATE', entityType: 'Program' },
    });
    expect(audit).not.toBeNull();
  });

  it('returns 409 for a duplicate code', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'MCA', code: 'MCA', departmentId: ac.departmentId });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DUPLICATE_ENTRY');
  });

  it('returns 404 for an unknown department', async () => {
    const token = await adminToken();

    const res = await request(app)
      .post('/api/v1/admin/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'MCA', code: 'MCA-2', departmentId: 'missing' });

    expect(res.status).toBe(404);
  });

  it('lists programs with semester counts and nested departments', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .get('/api/v1/admin/programs')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const mca = res.body.data.items.find((item: { code: string }) => item.code === 'MCA');
    expect(mca).toMatchObject({
      name: 'MCA',
      departmentId: ac.departmentId,
      department: { code: 'CA' },
      semesterCount: 2,
    });
  });

  it('lists semesters for a program, ordered by number', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .get(`/api/v1/admin/programs/${ac.programId}/semesters`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items.map((s: { number: number }) => s.number)).toEqual([1, 2]);

    const missing = await request(app)
      .get('/api/v1/admin/programs/missing/semesters')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
  });

  it('patches name and code, rejecting a code collision', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const patch = await request(app)
      .patch(`/api/v1/admin/programs/${ac.programId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Master of Computer Applications' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.name).toBe('Master of Computer Applications');

    const collide = await request(app)
      .patch(`/api/v1/admin/programs/${ac.programId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'BCA' });
    expect(collide.status).toBe(409);
    expect(collide.body.code).toBe('DUPLICATE_ENTRY');

    const missing = await request(app)
      .patch('/api/v1/admin/programs/missing')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Nope' });
    expect(missing.status).toBe(404);
  });
});

describe('Semesters & Divisions', () => {
  it('creates a semester; duplicate number → 409; unknown program → 404', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/semesters')
      .set('Authorization', `Bearer ${token}`)
      .send({ programId: ac.programId, number: 3 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ programId: ac.programId, number: 3, divisionCount: 0 });

    const dup = await request(app)
      .post('/api/v1/admin/semesters')
      .set('Authorization', `Bearer ${token}`)
      .send({ programId: ac.programId, number: 3 });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ENTRY');

    const missing = await request(app)
      .post('/api/v1/admin/semesters')
      .set('Authorization', `Bearer ${token}`)
      .send({ programId: 'missing', number: 4 });
    expect(missing.status).toBe(404);
  });

  it('patches the semester number; collision → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const patch = await request(app)
      .patch(`/api/v1/admin/semesters/${ac.semesterId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ number: 3 });
    expect(patch.status).toBe(200);
    expect(patch.body.data.number).toBe(3);

    const collide = await request(app)
      .patch(`/api/v1/admin/semesters/${ac.semesterId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ number: 2 });
    expect(collide.status).toBe(409);
  });

  it('lists divisions for a semester', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .get(`/api/v1/admin/semesters/${ac.semesterId}/divisions`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items.map((d: { label: string }) => d.label)).toEqual(['A', 'B']);

    const missing = await request(app)
      .get('/api/v1/admin/semesters/missing/divisions')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
  });

  it('creates a division; duplicate label → 409; unknown semester → 404', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/divisions')
      .set('Authorization', `Bearer ${token}`)
      .send({ semesterId: ac.semesterId, label: 'C' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ semesterId: ac.semesterId, label: 'C' });

    const dup = await request(app)
      .post('/api/v1/admin/divisions')
      .set('Authorization', `Bearer ${token}`)
      .send({ semesterId: ac.semesterId, label: 'A' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ENTRY');

    const missing = await request(app)
      .post('/api/v1/admin/divisions')
      .set('Authorization', `Bearer ${token}`)
      .send({ semesterId: 'missing', label: 'X' });
    expect(missing.status).toBe(404);
  });

  it('deletes an unused division → 204 with audit row', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .delete(`/api/v1/admin/divisions/${ac.divisionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);

    expect(await prisma.division.findUnique({ where: { id: ac.divisionId } })).toBeNull();
    const audit = await prisma.auditLog.findFirst({
      where: { module: 'divisions', action: 'DELETE', entityType: 'Division' },
    });
    expect(audit).not.toBeNull();
  });

  it('refuses to delete a division referenced by an enrollment → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();
    await seedEnrolledStudent(ac);

    const res = await request(app)
      .delete(`/api/v1/admin/divisions/${ac.divisionId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('deleting a division SetNuls tasks and broadens scope', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    const task = await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: ac.divisionId,
    });

    const res = await request(app)
      .delete(`/api/v1/admin/divisions/${ac.divisionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);

    const stored = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(stored.divisionId).toBeNull();
  });

  it('returns 404 when deleting an unknown division', async () => {
    const token = await adminToken();

    const res = await request(app)
      .delete('/api/v1/admin/divisions/missing')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});

describe('Sessions — single current guard', () => {
  it('first session becomes current; second does not', async () => {
    const token = await adminToken();
    await prisma.academicSession.deleteMany(); // isolate from the fixture graph

    const first = await request(app)
      .post('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2026-27', startDate: '2026-08-01', endDate: '2027-05-31' });
    expect(first.status).toBe(201);
    expect(first.body.data.isCurrent).toBe(true);

    const second = await request(app)
      .post('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2027-28', startDate: '2027-08-01', endDate: '2028-05-31' });
    expect(second.status).toBe(201);
    expect(second.body.data.isCurrent).toBe(false);

    const currentCount = await prisma.academicSession.count({ where: { isCurrent: true } });
    expect(currentCount).toBe(1);
  });

  it('rejects isCurrent=true while another session is current → 409', async () => {
    const token = await adminToken(); // graph brings its own current session

    const res = await request(app)
      .post('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '2027-28',
        startDate: '2027-08-01',
        endDate: '2028-05-31',
        isCurrent: true,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('validates the date range → 400', async () => {
    const token = await adminToken();

    const res = await request(app)
      .post('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'bad', startDate: '2027-08-01', endDate: '2027-05-31' });

    expect(res.status).toBe(400);
  });

  it('rejects overlapping date ranges → 409', async () => {
    const token = await adminToken();

    const res = await request(app)
      .post('/api/v1/admin/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2026-27-b', startDate: '2026-12-01', endDate: '2027-06-30' });

    expect(res.status).toBe(409);
  });

  it('patches name; blocks date changes on a current session with tasks → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();

    const rename = await request(app)
      .patch(`/api/v1/admin/sessions/${ac.sessionId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2026-27 (amended)' });
    expect(rename.status).toBe(200);
    expect(rename.body.data.name).toBe('2026-27 (amended)');

    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: null,
    });

    const blocked = await request(app)
      .patch(`/api/v1/admin/sessions/${ac.sessionId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startDate: '2026-08-05' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('CONFLICT');
  });

  it('allows date changes on a non-current session that has tasks', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.oldSessionId,
      divisionId: null,
    });

    const res = await request(app)
      .patch(`/api/v1/admin/sessions/${ac.oldSessionId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startDate: '2025-08-05' });
    expect(res.status).toBe(200);
  });

  it('POST /:id/activate rolls the current flag over (one current)', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post(`/api/v1/admin/sessions/${ac.oldSessionId}/activate`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.isCurrent).toBe(true);

    const current = await prisma.academicSession.findMany({ where: { isCurrent: true } });
    expect(current).toHaveLength(1);
    expect(current[0]!.id).toBe(ac.oldSessionId);

    const audit = await prisma.auditLog.findFirst({
      where: { module: 'sessions', action: 'ACTIVATE' },
    });
    expect(audit).not.toBeNull();
  });

  it('activate on a missing session → 404', async () => {
    const token = await adminToken();

    const res = await request(app)
      .post('/api/v1/admin/sessions/missing/activate')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('the DB partial unique index rejects a second current session', async () => {
    await prisma.academicSession.deleteMany(); // isolate from the fixture graph
    await prisma.academicSession.create({
      data: {
        name: 'first',
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    await expect(
      prisma.academicSession.create({
        data: {
          name: 'second',
          startDate: new Date('2027-08-01'),
          endDate: new Date('2028-05-31'),
          isCurrent: true,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('Subjects & teacher assignment list', () => {
  it('creates a subject; duplicate (program, semester, code) → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Operating Systems',
        code: 'OS3001',
        programId: ac.programId,
        semesterId: ac.semesterId,
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ code: 'OS3001', teacherCount: 0 });

    const dup = await request(app)
      .post('/api/v1/admin/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'OS again',
        code: 'DS2001',
        programId: ac.programId,
        semesterId: ac.semesterId,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ENTRY');
  });

  it('rejects a semester from a different program → 403 INVALID_SCOPE', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .post('/api/v1/admin/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Mismatch',
        code: 'MM0001',
        programId: ac.programId,
        semesterId: ac.otherSemesterId,
      });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
  });

  it('filters subjects by programId / semesterId', async () => {
    const token = await adminToken();
    const ac = useGraph();

    const res = await request(app)
      .get('/api/v1/admin/subjects')
      .query({ programId: ac.programId, semesterId: ac.semesterId })
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].id).toBe(ac.subjectId);
  });

  it('patches a subject; code collision → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();
    // second subject in the SAME (program, semester) so a code move collides
    const sibling = await prisma.subject.create({
      data: {
        name: 'Operating Systems',
        code: 'OS3001',
        programId: ac.programId,
        semesterId: ac.semesterId,
      },
    });

    const patch = await request(app)
      .patch(`/api/v1/admin/subjects/${ac.subjectId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Data Structures & Algorithms' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.name).toBe('Data Structures & Algorithms');

    const collide = await request(app)
      .patch(`/api/v1/admin/subjects/${ac.subjectId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'OS3001' });
    expect(collide.status).toBe(409);
    expect(collide.body.code).toBe('DUPLICATE_ENTRY');

    void sibling;
  });

  it('refuses to delete a subject with tasks or announcements → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: null,
    });

    const withTasks = await request(app)
      .delete(`/api/v1/admin/subjects/${ac.subjectId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(withTasks.status).toBe(409);
    expect(withTasks.body.code).toBe('CONFLICT');

    await prisma.announcement.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.otherSubjectId,
        sessionId: ac.sessionId,
        title: 'Class cancelled',
        body: 'Room change',
      },
    });
    const withAnnouncements = await request(app)
      .delete(`/api/v1/admin/subjects/${ac.otherSubjectId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(withAnnouncements.status).toBe(409);
  });

  it('deletes a clean subject → 204 and cascades teacher-subject rows', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    await prisma.teacherSubject.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId,
      },
    });

    const res = await request(app)
      .delete(`/api/v1/admin/subjects/${ac.subjectId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);

    const assignments = await prisma.teacherSubject.count({ where: { subjectId: ac.subjectId } });
    expect(assignments).toBe(0);
  });

  it('lists teachers assigned to a subject', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    await prisma.teacherSubject.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId,
      },
    });

    const res = await request(app)
      .get(`/api/v1/admin/subjects/${ac.subjectId}/teachers`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].teacher.id).toBe(teacher.userId);
    expect(res.body.data.items[0].session.isCurrent).toBe(true);
  });
});

describe('Teacher↔Subject assignments', () => {
  it('creates an assignment; duplicate → 409; unknown refs → 404', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();

    const res = await request(app)
      .post('/api/v1/admin/teacher-subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.teacher.id).toBe(teacher.userId);

    const dup = await request(app)
      .post('/api/v1/admin/teacher-subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ENTRY');

    const badSubject = await request(app)
      .post('/api/v1/admin/teacher-subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ teacherId: teacher.userId, subjectId: 'missing', sessionId: ac.sessionId });
    expect(badSubject.status).toBe(404);

    const badSession = await request(app)
      .post('/api/v1/admin/teacher-subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ teacherId: teacher.userId, subjectId: ac.subjectId, sessionId: 'missing' });
    expect(badSession.status).toBe(404);

    const badTeacher = await request(app)
      .post('/api/v1/admin/teacher-subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ teacherId: 'missing', subjectId: ac.subjectId, sessionId: ac.sessionId });
    expect(badTeacher.status).toBe(404);
  });

  it('refuses delete while OPEN tasks exist → 409; allows after close', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    const assignment = await prisma.teacherSubject.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId,
      },
    });
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: null,
      title: 'Open on assignment',
    });

    const blocked = await request(app)
      .delete(`/api/v1/admin/teacher-subjects/${assignment.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('CONFLICT');

    await prisma.task.updateMany({ where: {}, data: { status: 'CLOSED' } });

    const okRes = await request(app)
      .delete(`/api/v1/admin/teacher-subjects/${assignment.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(okRes.status).toBe(204);

    const missing = await request(app)
      .delete(`/api/v1/admin/teacher-subjects/${assignment.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
  });
});

describe('Enrollments', () => {
  it('creates an enrollment; duplicate (student, session) → 409', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const student = await seedStudent('MCA-2026-101');

    const res = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: ac.divisionId,
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      studentId: student.userId,
      programId: ac.programId,
      semesterId: ac.semesterId,
      divisionId: ac.divisionId,
      isActive: true,
    });
    expect(res.body.data.program.code).toBe('MCA');
    expect(res.body.data.fullName).toBe('Test User');

    const dup = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: null,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_ENTRY');
  });

  it('rejects non-students and inconsistent program/semester/division', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const teacher = await seedTeacher();
    const student = await seedStudent('MCA-2026-102');

    const notStudent = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: teacher.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: null,
      });
    expect(notStudent.status).toBe(403);
    expect(notStudent.body.code).toBe('INVALID_SCOPE');

    const badSemester = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: student.userId,
        programId: ac.programId,
        semesterId: ac.otherSemesterId,
        sessionId: ac.sessionId,
        divisionId: null,
      });
    expect(badSemester.status).toBe(403);
    expect(badSemester.body.code).toBe('INVALID_SCOPE');

    // division lives on semester2 (foreign), not on the enrollment's semester
    const badDivision = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: ac.foreignDivisionId,
      });
    expect(badDivision.status).toBe(403);

    const missingSession = await request(app)
      .post('/api/v1/admin/enrollments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        userId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: 'missing',
        divisionId: null,
      });
    expect(missingSession.status).toBe(404);
  });

  it('lists enrollments with filters and pagination', async () => {
    const token = await adminToken();
    const ac = useGraph();
    for (let i = 0; i < 3; i += 1) {
      const student = await seedStudent(`REG-PAG-${i}`);
      await prisma.enrollment.create({
        data: {
          studentId: student.userId,
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          divisionId: ac.divisionId,
          isActive: true,
        },
      });
    }

    const pageOne = await request(app)
      .get('/api/v1/admin/enrollments')
      .query({ programId: ac.programId, sessionId: ac.sessionId, page: 1, limit: 2 })
      .set('Authorization', `Bearer ${token}`);
    expect(pageOne.status).toBe(200);
    expect(pageOne.body.data.total).toBe(3);
    expect(pageOne.body.data.items).toHaveLength(2);
    expect(pageOne.body.data.page).toBe(1);
    expect(pageOne.body.data.limit).toBe(2);
    expect(pageOne.body.data.items[0].registrationNumber).toMatch(/^REG-PAG-/);

    const pageTwo = await request(app)
      .get('/api/v1/admin/enrollments')
      .query({ page: 2, limit: 2 })
      .set('Authorization', `Bearer ${token}`);
    expect(pageTwo.body.data.items).toHaveLength(1);
  });

  it('patches an enrollment for rollover (isActive=false) and moves division', async () => {
    const token = await adminToken();
    const ac = useGraph();
    const { enrollmentId } = await seedEnrolledStudent(ac);

    const rollover = await request(app)
      .patch(`/api/v1/admin/enrollments/${enrollmentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(rollover.status).toBe(200);
    expect(rollover.body.data.isActive).toBe(false);

    const stored = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    expect(stored.isActive).toBe(false);
    expect(stored.sessionId).toBe(ac.sessionId);

    const move = await request(app)
      .patch(`/api/v1/admin/enrollments/${enrollmentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ divisionId: ac.otherDivisionId });
    expect(move.status).toBe(200);
    expect(move.body.data.divisionId).toBe(ac.otherDivisionId);

    // clearing the division to null is supported too
    const clear = await request(app)
      .patch(`/api/v1/admin/enrollments/${enrollmentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ divisionId: null });
    expect(clear.status).toBe(200);
    expect(clear.body.data.divisionId).toBeNull();

    const badDivision = await request(app)
      .patch(`/api/v1/admin/enrollments/${enrollmentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ divisionId: ac.foreignDivisionId });
    expect(badDivision.status).toBe(403);

    const missing = await request(app)
      .patch('/api/v1/admin/enrollments/missing')
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(missing.status).toBe(404);
  });
});

describe('Scope engine — shared/prisma/extensions.ts', () => {
  it('scopeOf returns the exact in-scope task set', async () => {
    const ac = useGraph();
    const teacher = await seedTeacher();
    const student = await seedStudent('SCOPE-A');
    await prisma.enrollment.create({
      data: {
        studentId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: ac.divisionId,
        isActive: true,
      },
    });

    const t1 = await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: ac.divisionId, // exact division match
    });
    const t2 = await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: null, // division-null reaches the whole class
    });
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.otherSubjectId, // different semester → subject mismatch
      sessionId: ac.sessionId,
      divisionId: null,
    });
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: ac.otherDivisionId, // other division → excluded
    });
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.oldSessionId, // historical session → excluded
      divisionId: null,
    });
    await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.oldSessionId, // historical session → excluded
      divisionId: ac.divisionId,
    });

    const ids = await scopeOf(student.userId);
    expect([...ids].sort()).toEqual([t1.id, t2.id].sort());
  });

  it('scopeOf returns [] when the student has no active enrollment', async () => {
    const student = await seedStudent('SCOPE-NONE');

    expect(await scopeOf(student.userId)).toEqual([]);
  });

  it('rollover keeps only the active session in scope', async () => {
    const ac = useGraph();
    const teacher = await seedTeacher();
    const student = await seedStudent('SCOPE-ROLL');

    const enrollment = await prisma.enrollment.create({
      data: {
        studentId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.oldSessionId,
        divisionId: null,
        isActive: true,
      },
    });
    const historicalTask = await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.oldSessionId,
      divisionId: null,
    });

    expect(await scopeOf(student.userId)).toEqual([historicalTask.id]);

    // Rollover: old session deactivated, current-session enrollment created.
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { isActive: false } });
    await prisma.enrollment.create({
      data: {
        studentId: student.userId,
        programId: ac.programId,
        semesterId: ac.semesterId,
        sessionId: ac.sessionId,
        divisionId: ac.divisionId,
        isActive: true,
      },
    });
    const currentTask = await seedTask({
      teacherId: teacher.userId,
      subjectId: ac.subjectId,
      sessionId: ac.sessionId,
      divisionId: ac.divisionId,
    });

    expect(await scopeOf(student.userId)).toEqual([currentTask.id]);
  });

  it('teacherAssignedToSubject is true only for current-session assignments', async () => {
    const ac = useGraph();
    const teacher = await seedTeacher();

    expect(await teacherAssignedToSubject(teacher.userId, ac.subjectId)).toBe(false);

    await prisma.teacherSubject.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.oldSessionId, // non-current session
      },
    });
    expect(await teacherAssignedToSubject(teacher.userId, ac.subjectId)).toBe(false);

    await prisma.teacherSubject.create({
      data: {
        teacherId: teacher.userId,
        subjectId: ac.subjectId,
        sessionId: ac.sessionId, // current session
      },
    });
    expect(await teacherAssignedToSubject(teacher.userId, ac.subjectId)).toBe(true);
  });
});
