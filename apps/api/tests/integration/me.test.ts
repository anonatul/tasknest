import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

interface Seed {
  teacherId: string;
  studentId: string;
  subjectId: string;
}

async function seedGraph(): Promise<Seed> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA-T', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const session = await prisma.academicSession.create({
    data: {
      name: '2026-27',
      startDate: new Date('2026-08-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
    },
  });
  const staleSession = await prisma.academicSession.create({
    data: {
      name: '2025-26',
      startDate: new Date('2025-08-01'),
      endDate: new Date('2026-05-31'),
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

  const teacherUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherUser.id, staffCode: 'TA-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherUser.id, subjectId: subject.id, sessionId: session.id },
  });
  // Assigned to the same subject but only in a STALE (non-current) session — must be excluded.
  await prisma.teacherSubject.create({
    data: { teacherId: teacherUser.id, subjectId: subject.id, sessionId: staleSession.id },
  });

  const studentUser = await seedUser({ role: 'STUDENT' });
  await prisma.student.create({
    data: { userId: studentUser.id, registrationNumber: '2026MCA001' },
  });

  return { teacherId: teacherUser.id, studentId: studentUser.id, subjectId: subject.id };
}

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.deviceToken.deleteMany();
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
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
});

describe('GET /api/v1/me/subjects', () => {
  it('returns the teacher’s assigned subjects for the current session only', async () => {
    const graph = await seedGraph();
    const token = await signAccessToken(graph.teacherId, new Date());

    const response = await request(app)
      .get('/api/v1/me/subjects')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toEqual([
      { id: graph.subjectId, name: 'Data Structures', code: 'DS2001' },
    ]);
  });

  it('returns an empty list for a teacher with no current-session assignment', async () => {
    const graph = await seedGraph();
    // Revoke the current-session assignment (stale-session one remains).
    await prisma.teacherSubject.deleteMany({
      where: { teacherId: graph.teacherId, session: { isCurrent: true } },
    });
    const token = await signAccessToken(graph.teacherId, new Date());

    const response = await request(app)
      .get('/api/v1/me/subjects')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it('rejects a student with 403 FORBIDDEN', async () => {
    const graph = await seedGraph();
    const token = await signAccessToken(graph.studentId, new Date());

    const response = await request(app)
      .get('/api/v1/me/subjects')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('requires an access token (401)', async () => {
    await seedGraph();
    const response = await request(app).get('/api/v1/me/subjects');
    expect(response.status).toBe(401);
  });
});
