import { ApiErrorCode } from '@tasknest/shared';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';

// Enrollment-scope + teacher-subject-assignment logic, local to the tasks
// module (M7). The M5 scope engine is not yet consumable, so the exact
// matching lives here and nowhere else.

export interface TaskSubjectRef {
  id: string;
  name: string;
  code: string;
  programId: string;
  semesterId: string;
}

export interface TeacherAssignment {
  subject: TaskSubjectRef;
  sessionId: string;
}

export interface TaskScopeTask {
  sessionId: string;
  divisionId: string | null;
  subject: { programId: string; semesterId: string };
}

export interface EnrolledStudent {
  studentId: string;
  fullName: string;
  registrationNumber: string;
  divisionLabel: string | null;
}

export function invalidScope(field: string, message: string): HttpError {
  return new HttpError(403, ApiErrorCode.INVALID_SCOPE, message, [
    { field, code: ApiErrorCode.INVALID_SCOPE, message },
  ]);
}

// 400 variant: a malformed division reference on publish is a client error
// (docs/API.md §5 POST /tasks "divisionId ... must belong ... -> 400 INVALID_SCOPE").
export function invalidScopeBadRequest(field: string, message: string): HttpError {
  return new HttpError(400, ApiErrorCode.INVALID_SCOPE, message, [
    { field, code: ApiErrorCode.INVALID_SCOPE, message },
  ]);
}

export async function currentSessionId(): Promise<string> {
  const session = await prisma.academicSession.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });
  if (session === null) {
    throw HttpError.notFound('No current academic session');
  }
  return session.id;
}

// Teacher publish guard: the subject must exist AND the teacher must have a
// TeacherSubject link for it in the CURRENT session (else 403 INVALID_SCOPE).
export async function assertTeacherSubjectAssignment(
  teacherId: string,
  subjectId: string,
): Promise<TeacherAssignment> {
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, name: true, code: true, programId: true, semesterId: true },
  });
  if (subject === null) {
    throw invalidScope('subjectId', 'Subject not found or teacher is not assigned to it');
  }
  const sessionId = await currentSessionId();
  const link = await prisma.teacherSubject.findUnique({
    where: { teacherId_subjectId_sessionId: { teacherId, subjectId, sessionId } },
    select: { id: true },
  });
  if (link === null) {
    throw invalidScope(
      'subjectId',
      'Teacher is not assigned to this subject in the current session',
    );
  }
  return { subject, sessionId };
}

// A task's division must belong to the subject's semester.
export async function assertDivisionInSubject(
  divisionId: string | null,
  subjectSemesterId: string,
): Promise<void> {
  if (divisionId === null) return;
  const division = await prisma.division.findUnique({
    where: { id: divisionId },
    select: { semesterId: true },
  });
  if (division === null || division.semesterId !== subjectSemesterId) {
    throw invalidScopeBadRequest(
      'divisionId',
      "Division does not belong to the subject's semester",
    );
  }
}

export async function activeEnrollmentOf(
  studentId: string,
  sessionId: string,
): Promise<{
  programId: string;
  semesterId: string;
  divisionId: string | null;
  sessionId: string;
} | null> {
  return prisma.enrollment.findFirst({
    where: { studentId, sessionId, isActive: true },
    select: { programId: true, semesterId: true, divisionId: true, sessionId: true },
    orderBy: { createdAt: 'desc' },
  });
}

// Student scope guard (implicitly covers task/session + subject + division):
// enrollment must be active in task.sessionId AND the enrolled program/semester
// must match the task's subject AND either the task spans all divisions or the
// student's division matches. `forbidden` switches the error to 403 FORBIDDEN
// for read endpoints (docs/API.md §5 GET /tasks/:id) vs 403 INVALID_SCOPE for
// the student status action.
export async function assertStudentInTaskScope(
  studentId: string,
  task: TaskScopeTask,
  options: { forbidden?: boolean } = {},
): Promise<void> {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, sessionId: task.sessionId, isActive: true },
    select: { programId: true, semesterId: true, divisionId: true },
    orderBy: { createdAt: 'desc' },
  });
  const programMatch = enrollment?.programId === task.subject.programId;
  const semesterMatch = enrollment?.semesterId === task.subject.semesterId;
  const divisionMatch = task.divisionId === null || enrollment?.divisionId === task.divisionId;
  if (!programMatch || !semesterMatch || !divisionMatch) {
    if (options.forbidden === true) {
      throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'Task is not in your scope');
    }
    throw invalidScope('task', 'Task is not in your scope');
  }
}

// The in-scope student population of a task (progress matrix rows): active
// enrollments in the task's session for the subject's program/semester,
// restricted to the task's division when one is set.
export async function inScopeStudentsOf(task: TaskScopeTask): Promise<EnrolledStudent[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      sessionId: task.sessionId,
      isActive: true,
      programId: task.subject.programId,
      semesterId: task.subject.semesterId,
      ...(task.divisionId !== null ? { divisionId: task.divisionId } : {}),
    },
    select: {
      studentId: true,
      division: { select: { label: true } },
      student: {
        select: { registrationNumber: true, user: { select: { fullName: true } } },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  return enrollments.map((enrollment) => ({
    studentId: enrollment.studentId,
    fullName: enrollment.student.user.fullName,
    registrationNumber: enrollment.student.registrationNumber,
    divisionLabel: enrollment.division?.label ?? null,
  }));
}

export function assertTaskOwner(task: { teacherId: string }, teacherId: string): void {
  if (task.teacherId !== teacherId) {
    throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'You are not the owner of this task');
  }
}
