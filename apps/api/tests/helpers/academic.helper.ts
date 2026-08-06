import { prisma } from '../../src/shared/db';
import { signAccessToken } from '../../src/shared/utils/jwt';
import { seedUser } from './auth.helper';

export interface AcademicGraph {
  departmentId: string;
  programId: string;
  otherProgramId: string;
  semesterId: string;
  semester2Id: string;
  otherSemesterId: string;
  divisionId: string;
  otherDivisionId: string;
  foreignDivisionId: string;
  sessionId: string;
  oldSessionId: string;
  subjectId: string;
  otherSubjectId: string;
}

export async function adminToken(): Promise<string> {
  const user = await seedUser({ role: 'ADMIN' });
  return signAccessToken(user.id, user.passwordChangedAt);
}

export async function nonAdminToken(role: 'TEACHER' | 'STUDENT'): Promise<string> {
  const user = await seedUser({ role });
  return signAccessToken(user.id, user.passwordChangedAt);
}

export async function seedTeacher(): Promise<{ userId: string; token: string }> {
  const user = await seedUser({ role: 'TEACHER' });
  await prisma.teacher.create({
    data: { userId: user.id, staffCode: `T-${crypto.randomUUID().slice(0, 8)}` },
  });
  return { userId: user.id, token: signAccessToken(user.id, user.passwordChangedAt) };
}

export async function seedStudent(registrationNumber: string): Promise<{
  userId: string;
  token: string;
}> {
  const user = await seedUser({ role: 'STUDENT' });
  await prisma.student.create({ data: { userId: user.id, registrationNumber } });
  return { userId: user.id, token: signAccessToken(user.id, user.passwordChangedAt) };
}

// Baseline academic graph: one current + one historical session, two programs,
// three semesters, divisions A/B on the primary semester, two subjects.
export async function seedAcademicGraph(): Promise<AcademicGraph> {
  const department = await prisma.department.create({
    data: { name: 'Computer Applications', code: 'CA' },
  });
  const program = await prisma.program.create({
    data: { name: 'MCA', code: 'MCA', departmentId: department.id },
  });
  const otherProgram = await prisma.program.create({
    data: { name: 'BCA', code: 'BCA', departmentId: department.id },
  });

  const semester = await prisma.semester.create({
    data: { programId: program.id, number: 1 },
  });
  const semester2 = await prisma.semester.create({
    data: { programId: program.id, number: 2 },
  });
  const otherSemester = await prisma.semester.create({
    data: { programId: otherProgram.id, number: 1 },
  });

  const division = await prisma.division.create({
    data: { semesterId: semester.id, label: 'A' },
  });
  const otherDivision = await prisma.division.create({
    data: { semesterId: semester.id, label: 'B' },
  });
  const foreignDivision = await prisma.division.create({
    data: { semesterId: semester2.id, label: 'A' },
  });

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
    data: { name: 'DBMS', code: 'DBMS01', programId: program.id, semesterId: semester2.id },
  });

  return {
    departmentId: department.id,
    programId: program.id,
    otherProgramId: otherProgram.id,
    semesterId: semester.id,
    semester2Id: semester2.id,
    otherSemesterId: otherSemester.id,
    divisionId: division.id,
    otherDivisionId: otherDivision.id,
    foreignDivisionId: foreignDivision.id,
    sessionId: session.id,
    oldSessionId: oldSession.id,
    subjectId: subject.id,
    otherSubjectId: otherSubject.id,
  };
}

export interface FixtureTask {
  id: string;
  teacherId: string;
  subjectId: string;
  sessionId: string;
  divisionId: string | null;
}

// Creates a task row bypassing the API (direct fixture for scope testing).
export async function seedTask(input: {
  teacherId: string;
  subjectId: string;
  sessionId: string;
  divisionId?: string | null;
  title?: string;
  status?: 'OPEN' | 'CLOSED';
}): Promise<FixtureTask> {
  const task = await prisma.task.create({
    data: {
      teacherId: input.teacherId,
      subjectId: input.subjectId,
      sessionId: input.sessionId,
      divisionId: input.divisionId ?? null,
      title: input.title ?? `Task ${crypto.randomUUID().slice(0, 8)}`,
      description: 'fixture',
      type: 'ASSIGNMENT',
      priority: 'MEDIUM',
      dueAt: new Date(Date.now() + 86_400_000),
      status: input.status ?? 'OPEN',
    },
  });
  return task;
}
