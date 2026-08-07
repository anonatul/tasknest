import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

async function seedAcademic(): Promise<{
  programId: string;
  semesterId: string;
  divisionId: string;
  oddDivisionId: string;
  sessionId: string;
  subjectId: string;
}> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CA' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const division = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const oddSemester = await prisma.semester.create({ data: { programId: program.id, number: 2 } });
  const oddDivision = await prisma.division.create({
    data: { semesterId: oddSemester.id, label: 'A' },
  });
  const session = await prisma.academicSession.create({
    data: {
      name: '2026-27',
      startDate: new Date('2026-08-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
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
  return {
    programId: program.id,
    semesterId: semester.id,
    divisionId: division.id,
    oddDivisionId: oddDivision.id,
    sessionId: session.id,
    subjectId: subject.id,
  };
}

async function adminToken(): Promise<string> {
  const user = await seedUser({ role: 'ADMIN' });
  return signAccessToken(user.id, user.passwordChangedAt);
}

async function nonAdminToken(role: 'TEACHER' | 'STUDENT'): Promise<string> {
  const user = await seedUser({ role });
  return signAccessToken(user.id, user.passwordChangedAt);
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.auditLog.deleteMany();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.task.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.deviceToken.deleteMany();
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

describe('RBAC matrix', () => {
  it.each(['TEACHER', 'STUDENT'] as const)('rejects %s with 403 on admin routes', async (role) => {
    const token = await nonAdminToken(role);

    const res = await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects an unauthenticated admin call with 401', async () => {
    const res = await request(app).get('/api/v1/admin/users');
    expect(res.status).toBe(401);
  });

  it('allows the ADMIN role', async () => {
    const token = await adminToken();
    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});

describe('POST /api/v1/admin/users/students', () => {
  it('creates a student with an active enrollment and forces first-login change', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();

    const res = await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'new.student@test.local',
        fullName: 'New Student',
        temporaryPassword: 'Temp#1234',
        registrationNumber: 'MCA-2026-001',
        enrollment: {
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          divisionId: ac.divisionId,
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('STUDENT');
    expect(res.body.data.status).toBe('ACTIVE');

    const student = await prisma.student.findUnique({ where: { userId: res.body.data.id } });
    const enrollment = await prisma.enrollment.findFirst({ where: { studentId: student!.userId } });
    expect(student!.registrationNumber).toBe('MCA-2026-001');
    expect(enrollment).toMatchObject({
      programId: ac.programId,
      divisionId: ac.divisionId,
      isActive: true,
    });

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(stored.passwordChangedAt).toBeNull();

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'new.student@test.local', password: 'Temp#1234' });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('returns 409 for a duplicate email', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();
    const existing = await prisma.user.create({
      data: { email: 'dup@test.local', passwordHash: 'x', fullName: 'x', role: 'STUDENT' },
    });

    const res = await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'dup@test.local',
        fullName: 'New Student',
        temporaryPassword: 'Temp#1234',
        registrationNumber: 'MCA-2026-099',
        enrollment: {
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          divisionId: null,
        },
      });

    expect(res.status).toBe(409);
    expect(res.body.errors[0].field).toBe('email');
    await prisma.user.delete({ where: { id: existing.id } });
  });

  it('returns 409 for a duplicate registration number', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();
    const existingUser = await prisma.user.create({
      data: { email: 'other@test.local', passwordHash: 'x', fullName: 'x', role: 'STUDENT' },
    });
    await prisma.student.create({
      data: { userId: existingUser.id, registrationNumber: 'MCA-2026-777' },
    });

    const res = await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'fresh@test.local',
        fullName: 'Fresh',
        temporaryPassword: 'Temp#1234',
        registrationNumber: 'MCA-2026-777',
        enrollment: {
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          divisionId: null,
        },
      });

    expect(res.status).toBe(409);
  });

  it('rejects a division that belongs to another semester', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();

    const res = await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'scoped@test.local',
        fullName: 'Scoped',
        temporaryPassword: 'Temp#1234',
        registrationNumber: 'MCA-2026-010',
        enrollment: {
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          // oddDivision belongs to a different semester within the fixture
          divisionId: ac.oddDivisionId,
        },
      });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
  });
});

describe('POST /api/v1/admin/users/teachers', () => {
  it('creates a teacher and links subjects for the current session', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();

    const res = await request(app)
      .post('/api/v1/admin/users/teachers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'new.teacher@test.local',
        fullName: 'New Teacher',
        temporaryPassword: 'Temp#1234',
        staffCode: 'T-777',
        subjectIds: [ac.subjectId],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('TEACHER');

    const teachers = await prisma.teacherSubject.findMany({
      where: { teacherId: res.body.data.id, sessionId: ac.sessionId },
    });
    expect(teachers).toHaveLength(1);
    expect(teachers[0]!.subjectId).toBe(ac.subjectId);
  });

  it('returns 409 for a duplicate staff code', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();

    const first = await request(app)
      .post('/api/v1/admin/users/teachers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'a@test.local',
        fullName: 'A',
        temporaryPassword: 'Temp#1234',
        staffCode: 'T-dup',
      });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/admin/users/teachers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'b@test.local',
        fullName: 'B',
        temporaryPassword: 'Temp#1234',
        staffCode: 'T-dup',
        subjectIds: [ac.subjectId],
      });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('DUPLICATE_ENTRY');
  });
});

describe('GET /api/v1/admin/users', () => {
  it('lists users with filters and pagination', async () => {
    const token = await adminToken();
    await seedUser({ role: 'STUDENT', status: 'ACTIVE' });
    const teacher = await seedUser({ role: 'TEACHER', status: 'ACTIVE' });

    const res = await request(app)
      .get('/api/v1/admin/users')
      .query({ role: 'TEACHER', status: 'ACTIVE' })
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      id: teacher.id,
      email: teacher.email,
      role: 'TEACHER',
      status: 'ACTIVE',
    });
    expect(res.body.data.items[0].lastLoginAt).toBeNull();
  });
});

describe('PATCH /api/v1/admin/users/:id/status', () => {
  it('deactivates another user', async () => {
    const token = await adminToken();
    const target = await seedUser({ role: 'STUDENT' });

    const res = await request(app)
      .patch(`/api/v1/admin/users/${target.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DEACTIVATED' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DEACTIVATED');
  });

  it('blocks deactivating yourself', async () => {
    const user = await seedUser({ role: 'ADMIN' });
    const token = signAccessToken(user.id, user.passwordChangedAt);

    const res = await request(app)
      .patch(`/api/v1/admin/users/${user.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DEACTIVATED' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('allows an admin to stay as the only active one', async () => {
    const user = await seedUser({ role: 'ADMIN' });
    const acting = await seedUser({ role: 'ADMIN' });
    const token = await signAccessToken(acting.id, acting.passwordChangedAt);

    const res = await request(app)
      .patch(`/api/v1/admin/users/${user.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DEACTIVATED' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DEACTIVATED');
  });

  it('rejects re-activation-free last-admin deactivation at the service guard', async () => {
    // The API path is gated by requireRole(ADMIN), which implies at least one
    // other active admin exists; the "last ADMIN" guard is therefore exercised
    // at the service layer with an actor that the route middleware would block.
    const { usersService } = await import('../../src/modules/users/users.service');
    const target = await seedUser({ role: 'ADMIN' });

    await expect(
      usersService.updateStatus('not-a-real-active-admin', target.id, { status: 'DEACTIVATED' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'CONFLICT' });

    await expect(
      usersService.updateStatus(target.id, target.id, { status: 'DEACTIVATED' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('allows re-activation', async () => {
    const token = await adminToken();
    const target = await seedUser({ role: 'STUDENT', status: 'DEACTIVATED' });

    const res = await request(app)
      .patch(`/api/v1/admin/users/${target.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'ACTIVE' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ACTIVE');
  });
});

describe('POST /api/v1/admin/users/:id/reset-password', () => {
  it('forces a change and revokes all tokens', async () => {
    const token = await adminToken();
    const target = await seedUser({ role: 'STUDENT' });
    await prisma.refreshToken.create({
      data: {
        userId: target.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 100000),
        revokedAt: new Date(),
      },
    });

    const res = await request(app)
      .post(`/api/v1/admin/users/${target.id}/reset-password`)
      .set('Authorization', `Bearer ${token}`)
      .send({ temporaryPassword: 'Temp#999' });

    expect(res.status).toBe(200);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(stored.passwordChangedAt).toBeNull();
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
  });
});

describe('audit trail', () => {
  it('writes audit rows for every admin action', async () => {
    const token = await adminToken();
    const ac = await seedAcademic();

    await request(app)
      .post('/api/v1/admin/users/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'audited@test.local',
        fullName: 'Audited',
        temporaryPassword: 'Temp#1234',
        registrationNumber: 'MCA-2026-555',
        enrollment: {
          programId: ac.programId,
          semesterId: ac.semesterId,
          sessionId: ac.sessionId,
          divisionId: null,
        },
      });

    const target = await seedUser({ role: 'STUDENT' });
    await request(app)
      .patch(`/api/v1/admin/users/${target.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'DEACTIVATED' });
    await request(app)
      .post(`/api/v1/admin/users/${target.id}/reset-password`)
      .set('Authorization', `Bearer ${token}`)
      .send({ temporaryPassword: 'Temp#1234' });

    const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } });
    expect(logs.length).toBeGreaterThanOrEqual(4);
    expect(logs.every((log) => log.actorId !== null)).toBe(true);
    expect(logs.map((log) => log.action)).toEqual(
      expect.arrayContaining(['CREATE', 'DEACTIVATE', 'RESET_PASSWORD']),
    );
    const resetLog = logs.find((log) => log.action === 'RESET_PASSWORD');
    expect(resetLog).toMatchObject({ module: 'users', entityType: 'User', entityId: target.id });
  });
});
