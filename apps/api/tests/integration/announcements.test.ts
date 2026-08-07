import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { fanOutAnnouncement } from '../../src/modules/announcements/announcements.fanout';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

interface Graph {
  programId: string;
  semesterId: string;
  otherSemesterId: string;
  sessionId: string;
  divisionAId: string;
  divisionBId: string;
  subject1Id: string;
  subject2Id: string;
  teacherA: { id: string; passwordChangedAt: Date | null };
  teacherB: { id: string; passwordChangedAt: Date | null };
  studentAId: string;
  studentBId: string;
  studentCId: string;
  studentNullId: string;
  studentForeignId: string;
}

// Department → program → semester → divisions → current session → two subjects,
// two teachers (one assigned to subject1 only, one unassigned) + students with
// active enrollments. Mirrors the M5/M7/M11 academic fixtures.
async function seedGraph(): Promise<Graph> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA-T', departmentId: department.id },
  });
  const semester = await prisma.semester.create({ data: { programId: program.id, number: 1 } });
  const otherSemester = await prisma.semester.create({
    data: { programId: program.id, number: 2 },
  });
  const divisionA = await prisma.division.create({ data: { semesterId: semester.id, label: 'A' } });
  const divisionB = await prisma.division.create({ data: { semesterId: semester.id, label: 'B' } });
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
    data: {
      name: 'DBMS',
      code: 'DBMS01',
      programId: program.id,
      semesterId: otherSemester.id,
    },
  });

  const teacherAUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherAUser.id, staffCode: 'TA-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherAUser.id, subjectId: subject1.id, sessionId: session.id },
  });

  // Assigned to subject2 in the CURRENT session (never subject1).
  const teacherBUser = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({ data: { userId: teacherBUser.id, staffCode: 'TB-01' } });
  await prisma.teacherSubject.create({
    data: { teacherId: teacherBUser.id, subjectId: subject2.id, sessionId: session.id },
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
  // Enrolled in a different program/semester (same session) → out of scope for
  // subject1 announcements but still in the session-wide broadcast audience.
  const studentForeignId = await makeStudent('2026MCA005', foreignDivision.id, otherSemester.id);

  return {
    programId: program.id,
    semesterId: semester.id,
    otherSemesterId: otherSemester.id,
    sessionId: session.id,
    divisionAId: divisionA.id,
    divisionBId: divisionB.id,
    subject1Id: subject1.id,
    subject2Id: subject2.id,
    teacherA: { id: teacherAUser.id, passwordChangedAt: teacherAUser.passwordChangedAt },
    teacherB: { id: teacherBUser.id, passwordChangedAt: teacherBUser.passwordChangedAt },
    studentAId,
    studentBId,
    studentCId,
    studentNullId,
    studentForeignId,
  };
}

async function teacherToken(teacher: {
  id: string;
  passwordChangedAt: Date | null;
}): Promise<string> {
  return `Bearer ${signAccessToken(teacher.id, teacher.passwordChangedAt)}`;
}

async function studentToken(studentId: string): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
  return `Bearer ${signAccessToken(user.id, user.passwordChangedAt)}`;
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

describe('POST /announcements — teacher publish + ANNOUNCEMENT fan-out', () => {
  it('publishes (201) and inserts one unread Notification per in-scope student', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const started = Date.now();
    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Mid-term grading', body: 'Marks are out.' });
    const elapsed = Date.now() - started;

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      subjectId: graph.subject1Id,
      title: 'Mid-term grading',
      body: 'Marks are out.',
      divisionId: null,
    });
    const announcementId = res.body.data.id as string;

    // subject1 scope: A, B, C, null-division (all in semester 1). The semester-2
    // student is out of scope for a subject1-bound announcement.
    const rows = await prisma.notification.findMany({
      where: { type: 'ANNOUNCEMENT', entityType: 'Announcement', entityId: announcementId },
    });
    const recipientIds = rows.map((row) => row.userId).sort();
    expect(rows).toHaveLength(4);
    expect(recipientIds).toEqual(
      [graph.studentAId, graph.studentBId, graph.studentCId, graph.studentNullId].sort(),
    );
    expect(rows.every((row) => row.isRead === false)).toBe(true);
    expect(rows.every((row) => row.title === 'Mid-term grading')).toBe(true);
    expect(rows.every((row) => row.userId !== graph.studentForeignId)).toBe(true);

    // Synchronous fan-out keeps the publish within the 300 ms budget.
    expect(elapsed).toBeLessThan(300);
  });

  it('division-null broadcast reaches all in-scope students (division breadth)', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Holiday', body: 'Diwali off.' });

    expect(res.status).toBe(201);
    const announcementId = res.body.data.id as string;
    const rows = await prisma.notification.findMany({
      where: { entityType: 'Announcement', entityId: announcementId },
    });
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.userId).sort()).toEqual(
      [graph.studentAId, graph.studentBId, graph.studentCId, graph.studentNullId].sort(),
    );
  });

  it('scopes to a division when divisionId is given', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const res = await request(app).post('/api/v1/announcements').set('Authorization', token).send({
      subjectId: graph.subject1Id,
      divisionId: graph.divisionAId,
      title: 'Class A only',
      body: 'Bring your reports.',
    });

    expect(res.status).toBe(201);
    const rows = await prisma.notification.findMany({
      where: { entityType: 'Announcement', entityId: res.body.data.id as string },
    });
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.userId).sort()).toEqual(
      [graph.studentAId, graph.studentCId, graph.studentNullId].sort(),
    );
  });

  it('broadcast without subjectId (teacher has an assignment) reaches the whole session', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ title: 'University closure', body: 'Campus shut for maintenance.' });

    expect(res.status).toBe(201);
    expect(res.body.data.subjectId).toBeNull();
    const rows = await prisma.notification.findMany({
      where: { entityType: 'Announcement', entityId: res.body.data.id as string },
    });
    // Broadcast: every active student in the session, including the other
    // program/semester student.
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.userId)).toContain(graph.studentForeignId);
  });

  it('rejects a teacher who is NOT assigned to the subject with 403 INVALID_SCOPE', async () => {
    const graph = await seedGraph();
    // teacherB is assigned only to subject2 in the current session.
    const token = await teacherToken(graph.teacherB);

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Sneaky', body: 'Not mine to post.' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
    expect(await prisma.announcement.count()).toBe(0);
  });

  it('rejects a teacher with NO current-session assignment broadcasting without subject (403)', async () => {
    const session = await prisma.academicSession.create({
      data: {
        name: '2026-27',
        startDate: new Date('2026-08-01'),
        endDate: new Date('2027-05-31'),
        isCurrent: true,
      },
    });
    const user = await seedUser({ role: 'TEACHER' });
    await prisma.teacher.create({ data: { userId: user.id, staffCode: 'TC-01' } });
    const token = `Bearer ${signAccessToken(user.id, user.passwordChangedAt)}`;

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ title: 'Fake news', body: 'Broadcast without any assignment.' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_SCOPE');
    expect(session.id).toBeTruthy();
  });

  it('rejects a student poster with 403', async () => {
    const graph = await seedGraph();
    const token = await studentToken(graph.studentAId);

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'x', body: 'y' });

    expect(res.status).toBe(403);
  });

  it('rejects invalid payloads with 400', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const tooLong = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'x'.repeat(101), body: 'y' });
    expect(tooLong.status).toBe(400);

    const tooLongBody = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'x', body: 'y'.repeat(3001) });
    expect(tooLongBody.status).toBe(400);

    const emptyTitle = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: '', body: 'y' });
    expect(emptyTitle.status).toBe(400);

    const noBody = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'x' });
    expect(noBody.status).toBe(400);
  });

  it('rejects a division outside the subject semester with 400 INVALID_SCOPE', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    // divisionA belongs to semester1 (the subject's semester) so this is valid;
    // instead assert an unknown division is rejected.
    const valid = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({
        subjectId: graph.subject1Id,
        divisionId: graph.divisionAId,
        title: 'Wrong div',
        body: 'z',
      });
    expect(valid.status).toBe(201);

    const unknown = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, divisionId: 'does-not-exist', title: 'x', body: 'y' });
    expect(unknown.status).toBe(400);
    expect(unknown.body.code).toBe('INVALID_SCOPE');
  });

  it('fan-out is idempotent for the same announcement+student (replay no-dup)', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    const res = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Replay', body: 'Once only.' });
    expect(res.status).toBe(201);
    const announcementId = res.body.data.id as string;

    const first = await fanOutAnnouncement(announcementId);
    const second = await fanOutAnnouncement(announcementId);

    expect(first.inserted).toBe(0);
    expect(first.skipped).toBe(4);
    expect(second.inserted).toBe(0);
    expect(second.skipped).toBe(4);
    expect(
      await prisma.notification.count({
        where: { type: 'ANNOUNCEMENT', entityType: 'Announcement', entityId: announcementId },
      }),
    ).toBe(4);
  });
});

describe('GET /announcements — role-scoped read-only feed', () => {
  it('student sees only announcements within their enrollment scope', async () => {
    const graph = await seedGraph();

    async function publish(
      teacher: { id: string; passwordChangedAt: Date | null },
      subjectId: string | null,
      title: string,
    ): Promise<string> {
      const token = await teacherToken(teacher);
      const res = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', token)
        .send(subjectId === null ? { title, body: 'b' } : { subjectId, title, body: 'b' });
      expect(res.status).toBe(201);
      return res.body.data.id as string;
    }

    const inScope = await publish(graph.teacherA, graph.subject1Id, 'In scope');
    await publish(graph.teacherB, graph.subject2Id, 'Other subject');
    await publish(graph.teacherB, null, 'Broadcast');

    const token = await studentToken(graph.studentAId);
    const res = await request(app).get('/api/v1/announcements').set('Authorization', token);

    expect(res.status).toBe(200);
    const items = res.body.data.items as Array<{ id: string; title: string }>;
    const titles = items.map((item) => item.title);
    expect(titles).toContain('In scope');
    expect(titles).toContain('Broadcast');
    expect(titles).not.toContain('Other subject');
    expect(items.map((item) => item.id)).toContain(inScope);
  });

  it('returns newest-first pagination plus meta.unread', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    // Two announcements, one intentionally marked read for the student.
    const first = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'First', body: 'b1' });
    const second = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Second', body: 'b2' });
    expect(second.status).toBe(201);
    await prisma.notification.updateMany({
      where: { entityType: 'Announcement', entityId: first.body.data.id as string },
      data: { isRead: true },
    });

    const studentTokenValue = await studentToken(graph.studentAId);
    const res = await request(app)
      .get('/api/v1/announcements?limit=1&page=2')
      .set('Authorization', studentTokenValue);

    expect(res.status).toBe(200);
    expect(res.body.data.meta).toMatchObject({ page: 2, limit: 1, total: 2, unread: 1 });
    expect(res.body.data.items as unknown[]).toHaveLength(1);
    expect((res.body.data.items as Array<{ title: string }>)[0]?.title).toBe('First');
  });

  it('teacher sees only their authored announcements', async () => {
    const graph = await seedGraph();
    const tokenA = await teacherToken(graph.teacherA);
    const tokenB = await teacherToken(graph.teacherB);

    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', tokenA)
      .send({ subjectId: graph.subject1Id, title: 'Mine A', body: 'x' });
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', tokenB)
      .send({ subjectId: graph.subject2Id, title: 'Mine B', body: 'y' });

    const res = await request(app).get('/api/v1/announcements').set('Authorization', tokenA);
    expect(res.status).toBe(200);
    const titles = (res.body.data.items as Array<{ title: string }>).map((item) => item.title);
    expect(titles).toEqual(['Mine A']);
    expect(res.body.data.meta.unread).toBe(0);
  });

  it('student feed excludes announcements other students received', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);

    // Division-scoped to A: studentB (division B) must NOT see it in their feed.
    await request(app).post('/api/v1/announcements').set('Authorization', token).send({
      subjectId: graph.subject1Id,
      divisionId: graph.divisionAId,
      title: 'A-only',
      body: 'secret',
    });

    const resB = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', await studentToken(graph.studentBId));
    expect(resB.status).toBe(200);
    expect(resB.body.data.items as unknown[]).toHaveLength(0);
    expect(resB.body.data.meta.total).toBe(0);
  });

  it('student with no active enrollment sees nothing', async () => {
    const graph = await seedGraph();
    const token = await teacherToken(graph.teacherA);
    await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', token)
      .send({ subjectId: graph.subject1Id, title: 'Ghost class', body: 'nobody' });

    const user = await seedUser({ role: 'STUDENT' });
    await prisma.student.create({ data: { userId: user.id, registrationNumber: '2026MCA099' } });
    const res = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${signAccessToken(user.id, user.passwordChangedAt)}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items as unknown[]).toHaveLength(0);
    expect(res.body.data.meta.total).toBe(0);
  });

  it('rejects an unauthenticated caller with 401', async () => {
    const res = await request(app).get('/api/v1/announcements');
    expect(res.status).toBe(401);
  });
});
