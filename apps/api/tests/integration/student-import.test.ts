import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { seedUser } from '../helpers/auth.helper';
import {
  adminToken,
  nonAdminToken,
  seedAcademicGraph,
  seedStudent,
} from '../helpers/academic.helper';

const app = buildApp();

const HEADER =
  'email,fullName,registrationNumber,programCode,semesterNumber,divisionLabel,sessionName,department';
const HEADER_NO_DEPARTMENT =
  'email,fullName,registrationNumber,programCode,semesterNumber,divisionLabel,sessionName';

interface Graph {
  programId: string;
  semesterId: string;
  sessionId: string;
  divisionId: string;
}
let graph: Graph;

function importCsv(csv: string): request.Test {
  return request(app)
    .post('/api/v1/admin/students/import')
    .attach('file', Buffer.from(csv), { filename: 'students.csv', contentType: 'text/csv' });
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
  const ac = await seedAcademicGraph();
  graph = {
    programId: ac.programId,
    semesterId: ac.semesterId,
    sessionId: ac.sessionId,
    divisionId: ac.divisionId,
  };
});

describe('POST /admin/students/import — authorization', () => {
  it('rejects a missing/invalid token with 401', async () => {
    const res = await request(app).post('/api/v1/admin/students/import');
    expect(res.status).toBe(401);
  });

  it.each(['TEACHER', 'STUDENT'] as const)('rejects %s with 403', async (role) => {
    const token = await nonAdminToken(role);
    const res = await importCsv(`${HEADER}\nfast@test.local,Alice,REG-A-1,MCA,1,A,2026-27,CA`).set(
      'Authorization',
      `Bearer ${token}`,
    );
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
});

describe('POST /admin/students/import — valid import', () => {
  it('creates students, enrollments and an audit row (201)', async () => {
    const token = await adminToken();
    const csv = [
      HEADER,
      'alice@test.local,Alice,MCA-2026-001,MCA,1,A,2026-27,CA',
      'bob@test.local,Bob,MCA-2026-002,MCA,1,A,2026-27,CA',
    ].join('\n');

    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ created: 2, failed: 0, failures: [] });

    const users = await prisma.user.findMany({
      where: { role: 'STUDENT' },
      orderBy: { email: 'asc' },
    });
    expect(users).toHaveLength(2);
    expect(users.map((u) => u.email)).toEqual(['alice@test.local', 'bob@test.local']);
    expect(users.every((u) => u.passwordChangedAt === null)).toBe(true);

    const enrolled = await prisma.enrollment.findMany({
      where: { programId: graph.programId, sessionId: graph.sessionId },
    });
    expect(enrolled).toHaveLength(2);
    expect(enrolled.every((e) => e.divisionId === graph.divisionId && e.isActive)).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { module: 'students', action: 'CREATE', entityType: 'Student' },
    });
    expect(audit).not.toBeNull();
    expect(audit!.metadata).toEqual({ created: 2, failed: 0 });
  });

  it('accepts a CSV without the optional department column and resolves the current session', async () => {
    const token = await adminToken();
    const csv = `${HEADER_NO_DEPARTMENT}\ncarol@test.local,Carol,MCA-2026-003,MCA,1,A,2026-27`;

    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data.created).toBe(1);
  });

  it('resolves a session by name when provided and rejects an unknown session', async () => {
    const token = await adminToken();
    const good = await importCsv(
      `${HEADER}\ncarol@test.local,Carol,MCA-2026-004,MCA,1,A,2026-27,CA`,
    ).set('Authorization', `Bearer ${token}`);
    expect(good.status).toBe(201);
    expect(good.body.data.created).toBe(1);

    const bad = await importCsv(
      `${HEADER}\ncarol2@test.local,Carol,MCA-2026-005,MCA,1,A,does-not-exist,CA`,
    ).set('Authorization', `Bearer ${token}`);
    expect(bad.status).toBe(201);
    expect(bad.body.data).toMatchObject({
      created: 0,
      failed: 1,
      failures: [{ row: 2, reason: 'invalid session' }],
    });
  });

  it('returns 400 when a required column is missing', async () => {
    const token = await adminToken();
    const csv = `fullName,registrationNumber\nAlice,REG`;
    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('POST /admin/students/import — per-row failures', () => {
  it('captures bad program code and missing semester while other rows commit', async () => {
    const token = await adminToken();
    const csv = [
      HEADER,
      'ok@test.local,One,MCA-2026-010,MCA,1,A,2026-27,CA',
      'badprog@test.local,Two,REG-BADP,XYZ,1,A,2026-27,CA',
      'nosem@test.local,Three,REG-NOSEM,MCA,,A,2026-27,CA',
    ].join('\n');

    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      created: 1,
      failed: 2,
      failures: [
        { row: 3, reason: 'invalid program code' },
        { row: 4, reason: 'missing semester number' },
      ],
    });

    expect(
      await prisma.student.findUnique({ where: { registrationNumber: 'MCA-2026-010' } }),
    ).not.toBeNull();
  });

  it('captures duplicate email, duplicate registration number and invalid department', async () => {
    const existingUser = await seedUser({ role: 'STUDENT', email: 'existing@test.local' });
    await prisma.student.create({
      data: { userId: existingUser.id, registrationNumber: 'REG-TAKEN' },
    });

    const token = await adminToken();
    const csv = [
      HEADER,
      'existing@test.local,Dup Email,MCA-2026-008,MCA,1,A,2026-27,CA',
      'newemail@test.local,Dup Reg,REG-TAKEN,MCA,1,A,2026-27,CA',
      'baddept@test.local,Bad Dept,MCA-2026-009,MCA,1,A,2026-27,ZZ',
      'ok2@test.local,Four,MCA-2026-010,MCA,1,A,2026-27,CA',
    ].join('\n');

    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      created: 1,
      failed: 3,
      failures: [
        { row: 2, reason: 'duplicate email' },
        { row: 3, reason: 'duplicate registration number' },
        { row: 4, reason: 'invalid department' },
      ],
    });

    expect(
      await prisma.student.findUnique({ where: { registrationNumber: 'MCA-2026-010' } }),
    ).not.toBeNull();
  });

  it('fails a single unknown-program row with the exact reason', async () => {
    const token = await adminToken();
    const csv = `${HEADER}\nwhoop@test.local,x,MCA-2026-011,UNKNOWN,1,A,2026-27,CA`;
    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      created: 0,
      failed: 1,
      failures: [{ row: 2, reason: 'invalid program code' }],
    });
  });

  it('fails a missing-semester row with the exact reason', async () => {
    const token = await adminToken();
    const csv = `${HEADER}\nwhoop@test.local,x,MCA-2026-012,MCA,,A,2026-27,CA`;
    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      created: 0,
      failed: 1,
      failures: [{ row: 2, reason: 'missing semester number' }],
    });
  });
});

describe('POST /admin/students/import — idempotency', () => {
  it('re-importing the same file never duplicates already-created rows', async () => {
    const token = await adminToken();
    const csv = [
      HEADER,
      'alice@test.local,Alice,A-1,MCA,1,A,2026-27,CA',
      'bob@test.local,Bob,A-2,MCA,1,A,2026-27,CA',
      'carol@test.local,Carol,A-3,MCA,1,A,2026-27,CA',
    ].join('\n');

    const first = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(201);
    expect(first.body.data.created).toBe(3);

    const second = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    expect(second.status).toBe(201);
    expect(second.body.data.created).toBe(0);
    expect(second.body.data.failed).toBe(3);
    // Every re-run row collides on registration number (checked before email).
    expect(second.body.data.failures).toEqual([
      { row: 2, reason: 'duplicate registration number' },
      { row: 3, reason: 'duplicate registration number' },
      { row: 4, reason: 'duplicate registration number' },
    ]);

    expect(await prisma.user.count({ where: { role: 'STUDENT' } })).toBe(3);
    expect(await prisma.enrollment.count()).toBe(3);
  });
});

describe('POST /admin/students/import — performance', () => {
  it('imports 200 rows cleanly', async () => {
    const token = await adminToken();
    await seedStudent('REG-REQ-1'); // pre-existing student that must not collide
    const rows = Array.from(
      { length: 200 },
      (_, idx) =>
        `${idx + 1}_student@test.local,Student ${idx + 1},BULK-${String(idx + 1).padStart(4, '0')},MCA,1,A,2026-27,CA`,
    );
    const csv = [HEADER, ...rows].join('\n');

    const start = Date.now();
    const res = await importCsv(csv).set('Authorization', `Bearer ${token}`);
    const elapsed = Date.now() - start;

    expect(res.status).toBe(201);
    expect(res.body.data.created).toBe(200);
    expect(res.body.data.failed).toBe(0);
    // 200 imported + 1 pre-existing student from the fixture.
    expect(await prisma.user.count({ where: { role: 'STUDENT' } })).toBe(201);
    expect(await prisma.enrollment.count()).toBe(200);
    expect(elapsed).toBeLessThan(5000);
  });
});
