import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { attachmentsService } from '../../src/modules/attachments/attachments.service';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

// Minimal valid magic prefixes for the two formats used heavily here.
const PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PDF_BUFFER = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

const tmpDir = join(tmpdir(), 'tasknest-attachments');
const LOCAL_TMP_FILE = (publicId: string): string => join(tmpDir, publicId);

async function fileExists(path: string): Promise<boolean> {
  const { access } = await import('node:fs/promises');
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

interface Graph {
  subjectId: string;
  sessionId: string;
  divisionId: string;
  teacherA: { id: string; passwordChangedAt: Date | null };
  teacherB: { id: string; passwordChangedAt: Date | null };
  studentId: string;
}

async function seedGraph(): Promise<Graph> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CMP' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA-T', departmentId: department.id },
  });
  const semester = await prisma.semester.create({
    data: { programId: program.id, number: 1 },
  });
  const division = await prisma.division.create({
    data: { semesterId: semester.id, label: 'A' },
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

  async function makeTeacher(staffCode: string) {
    const user = await seedUser({ role: 'TEACHER' });
    await prisma.teacher.create({ data: { userId: user.id, staffCode } });
    await prisma.teacherSubject.create({
      data: { teacherId: user.id, subjectId: subject.id, sessionId: session.id },
    });
    return user;
  }

  const teacherA = await makeTeacher('TA-01');
  const teacherB = await makeTeacher('TB-01');

  const studentUser = await seedUser({ role: 'STUDENT' });
  await prisma.student.create({
    data: { userId: studentUser.id, registrationNumber: '2026MCA001' },
  });

  return {
    subjectId: subject.id,
    sessionId: session.id,
    divisionId: division.id,
    teacherA: { id: teacherA.id, passwordChangedAt: teacherA.passwordChangedAt },
    teacherB: { id: teacherB.id, passwordChangedAt: teacherB.passwordChangedAt },
    studentId: studentUser.id,
  };
}

async function createTask(
  teacherId: string,
  subjectId: string,
  sessionId: string,
  divisionId: string,
): Promise<string> {
  return prisma.task
    .create({
      data: {
        subjectId,
        teacherId,
        sessionId,
        divisionId,
        title: 'DBMS Assignment 3',
        description: 'Solve the exercises honestly.',
        type: 'ASSIGNMENT',
        priority: 'HIGH',
        dueAt: new Date(Date.now() + 7 * 86_400_000),
        status: 'OPEN',
      },
      select: { id: true },
    })
    .then((t) => t.id);
}

function tokenFor(id: string, passwordChangedAt: Date | null): string {
  return signAccessToken(id, passwordChangedAt);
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

describe('POST /api/v1/tasks/:id/attachments', () => {
  it('uploads a file, writes the row + audit, and lists it back', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PNG_BUFFER, { filename: 'diagram.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.data.attachment).toMatchObject({
      mimeType: 'image/png',
      sizeBytes: PNG_BUFFER.length,
    });
    const attachmentId = res.body.data.attachment.id as string;
    expect(typeof attachmentId).toBe('string');
    expect(typeof res.body.data.attachment.url).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.data.attachment.createdAt))).toBe(false);

    const stored = await prisma.taskAttachment.findFirst({ where: { taskId } });
    expect(stored).toMatchObject({ mimeType: 'image/png', sizeBytes: PNG_BUFFER.length });

    const audit = await prisma.auditLog.findFirst({ where: { action: 'CREATE' } });
    expect(audit).toMatchObject({
      module: 'attachments',
      action: 'CREATE',
      entityType: 'Attachment',
      entityId: stored!.id,
      actorId: g.teacherA.id,
    });

    const list = await request(app)
      .get(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.attachments).toHaveLength(1);
    expect(list.body.data.attachments[0].id).toBe(attachmentId);
  });

  it('rejects a non-owner TEACHER with 403', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherB.id, g.teacherB.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects a STUDENT with 403', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: g.studentId } });
    const token = tokenFor(user.id, user.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' });

    expect(res.status).toBe(403);
  });

  it('rejects an unsupported declared MIME with 400 UNSUPPORTED_MEDIA', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PDF_BUFFER, { filename: 'notes.txt', contentType: 'text/plain' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('UNSUPPORTED_MEDIA');
    const rows = await prisma.taskAttachment.count({ where: { taskId } });
    expect(rows).toBe(0);
  });

  it('rejects a magic-byte mismatch with 415', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PDF_BUFFER, { filename: 'fake.png', contentType: 'image/png' });

    expect(res.status).toBe(415);
    expect(res.body.code).toBe('UNSUPPORTED_MEDIA');
  });

  it('rejects an oversized file with 413 TOO_LARGE', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);
    const big = Buffer.alloc(21 * 1024 * 1024);

    const res = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', big, { filename: 'huge.png', contentType: 'image/png' });

    expect(res.status).toBe(413);
    expect(res.body.code).toBe('TOO_LARGE');
  });

  it('enforces the ≤ 5 files-per-task rule', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post(`/api/v1/tasks/${taskId}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', PNG_BUFFER, { filename: `f${i}.png`, contentType: 'image/png' });
      expect(res.status).toBe(201);
    }

    const overflow = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', JPEG_BUFFER, { filename: 'sixth.jpg', contentType: 'image/jpeg' });
    expect(overflow.status).toBe(400);

    const count = await prisma.taskAttachment.count({ where: { taskId } });
    expect(count).toBe(5);
  });
});

describe('DELETE /api/v1/tasks/:id/attachments/:attachmentId', () => {
  it('deletes the row and purges the local file (204)', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const up = await request(app)
      .post(`/api/v1/tasks/${taskId}/attachments`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' });
    const attachmentId = up.body.data.attachment.id as string;

    const stored = await prisma.taskAttachment.findUniqueOrThrow({ where: { id: attachmentId } });
    const localPath = LOCAL_TMP_FILE(stored.cloudinaryPublicId);
    expect(await fileExists(localPath)).toBe(true);

    const del = await request(app)
      .delete(`/api/v1/tasks/${taskId}/attachments/${attachmentId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    expect(await prisma.taskAttachment.count({ where: { id: attachmentId } })).toBe(0);
    expect(await fileExists(localPath)).toBe(false);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'DELETE', entityId: attachmentId },
    });
    expect(audit).toMatchObject({ module: 'attachments', action: 'DELETE' });
  });

  it('returns 404 for a foreign/non-owner task attachment', async () => {
    const g = await seedGraph();
    const taskA = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const tokenA = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const up = await request(app)
      .post(`/api/v1/tasks/${taskA}/attachments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' });
    const attachmentId = up.body.data.attachment.id as string;

    const tokenB = tokenFor(g.teacherB.id, g.teacherB.passwordChangedAt);
    const res = await request(app)
      .delete(`/api/v1/tasks/${taskA}/attachments/${attachmentId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(404);
    expect(await prisma.taskAttachment.count({ where: { id: attachmentId } })).toBe(1);
  });

  it('returns 404 for an unknown attachment id', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    const res = await request(app)
      .delete(`/api/v1/tasks/${taskId}/attachments/does-not-exist`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});

describe('purgeTaskAttachments (integrator seam)', () => {
  it('destroys every remote file and removes all rows for a task', async () => {
    const g = await seedGraph();
    const taskId = await createTask(g.teacherA.id, g.subjectId, g.sessionId, g.divisionId);
    const token = tokenFor(g.teacherA.id, g.teacherA.passwordChangedAt);

    for (let i = 0; i < 3; i += 1) {
      await request(app)
        .post(`/api/v1/tasks/${taskId}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', PNG_BUFFER, { filename: `f${i}.png`, contentType: 'image/png' });
    }
    const before = await prisma.taskAttachment.findMany({ where: { taskId } });
    expect(before).toHaveLength(3);
    const localPaths = before.map((row) => LOCAL_TMP_FILE(row.cloudinaryPublicId));

    const result = await attachmentsService.purgeTaskAttachments(taskId);
    expect(result.deleted).toBe(3);

    expect(await prisma.taskAttachment.count({ where: { taskId } })).toBe(0);
    for (const path of localPaths) {
      expect(await fileExists(path)).toBe(false);
    }
  });
});
