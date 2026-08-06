// M5 — scope engine (docs/ROADMAP.md M5, docs/DATABASE.md §4).
// Task reachability for a student (see DATABASE.md "Relation semantics"):
//   task.subject ∈ subjects of the student's active enrollment
//     AND task.session_id = enrollment.session_id
//     AND (task.division_id IS NULL OR task.division_id = enrollment.division_id)

import { prisma } from '../db';

// Exact in-scope task ids for a student, resolved from their ACTIVE
// enrollments. A student with no active enrollment is out of scope everywhere.
// historical-session exclusion: a task whose session does not match the
// enrollment's session is excluded.
export async function scopeOf(studentId: string): Promise<string[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId, isActive: true },
    select: { sessionId: true, programId: true, semesterId: true, divisionId: true },
  });
  if (enrollments.length === 0) {
    return [];
  }

  const subjects = await prisma.subject.findMany({
    where: {
      OR: enrollments.map((enrollment) => ({
        programId: enrollment.programId,
        semesterId: enrollment.semesterId,
      })),
    },
    select: { id: true, programId: true, semesterId: true },
  });

  const subjectIdsByProgramSemester = new Map<string, string[]>();
  for (const subject of subjects) {
    const key = `${subject.programId}:${subject.semesterId}`;
    const ids = subjectIdsByProgramSemester.get(key) ?? [];
    ids.push(subject.id);
    subjectIdsByProgramSemester.set(key, ids);
  }

  const tasks = await prisma.task.findMany({
    where: {
      OR: enrollments.flatMap((enrollment) => {
        const subjectIds =
          subjectIdsByProgramSemester.get(`${enrollment.programId}:${enrollment.semesterId}`) ?? [];
        return [
          {
            subjectId: { in: subjectIds },
            sessionId: enrollment.sessionId,
            OR:
              enrollment.divisionId === null
                ? [{ divisionId: null }]
                : [{ divisionId: null }, { divisionId: enrollment.divisionId }],
          },
        ];
      }),
    },
    select: { id: true },
  });

  return [...new Set(tasks.map((task) => task.id))];
}

// True when the teacher holds a TeacherSubject for `subjectId` in the CURRENT
// session. Used by teacher-gated task/announcement publishing (M7/M13).
export async function teacherAssignedToSubject(
  teacherId: string,
  subjectId: string,
): Promise<boolean> {
  const count = await prisma.teacherSubject.count({
    where: { teacherId, subjectId, session: { isCurrent: true } },
  });
  return count > 0;
}
