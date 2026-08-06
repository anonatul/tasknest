import 'dotenv/config';

import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Demo credentials for local development; override the password at seed time
// with SEED_USER_PASSWORD. Never reuse in production.
const seededPassword = process.env.SEED_USER_PASSWORD ?? 'TaskNest#2026';

async function main(): Promise<void> {
  const hash = await argon2.hash(seededPassword, { type: argon2.argon2id });

  const department = await prisma.department.upsert({
    where: { code: 'CA' },
    update: {},
    create: { name: 'Computer Applications', code: 'CA' },
  });

  let session = await prisma.academicSession.findFirst({ where: { name: '2026-27' } });
  if (session === null) {
    session = await prisma.academicSession.create({
      data: {
        name: '2026-27',
        startDate: new Date('2026-08-01T00:00:00Z'),
        endDate: new Date('2027-05-31T00:00:00Z'),
        isCurrent: true,
      },
    });
  } else if (!session.isCurrent) {
    session = await prisma.academicSession.update({
      where: { id: session.id },
      data: { isCurrent: true },
    });
  }

  const programs = [
    { name: 'MCA', semesters: [1, 2, 3, 4] },
    { name: 'BCA', semesters: [1, 2, 3, 4, 5, 6] },
  ];

  const subjects: Array<{
    id: string;
    code: string;
    name: string;
    programId: string;
    semesterId: string;
  }> = [];

  for (const { name, semesters } of programs) {
    const program = await prisma.program.upsert({
      where: { code: name },
      update: {},
      create: { departmentId: department.id, name, code: name },
    });

    for (const number of semesters) {
      const semester = await prisma.semester.upsert({
        where: { programId_number: { programId: program.id, number } },
        update: {},
        create: { programId: program.id, number },
      });

      if (number === 1) {
        await prisma.division.upsert({
          where: { semesterId_label: { semesterId: semester.id, label: 'A' } },
          update: {},
          create: { semesterId: semester.id, label: 'A' },
        });
      }

      if (name === 'MCA' && number === 1) {
        const subject = await prisma.subject.upsert({
          where: {
            programId_semesterId_code: {
              programId: program.id,
              semesterId: semester.id,
              code: 'DS2001',
            },
          },
          update: {},
          create: {
            code: 'DS2001',
            name: 'Data Structures',
            programId: program.id,
            semesterId: semester.id,
          },
        });
        subjects.push(subject);
      }
    }
  }

  const admin = await prisma.user.upsert({
    where: { email: 'admin@tasknest.local' },
    update: {},
    create: {
      email: 'admin@tasknest.local',
      passwordHash: hash,
      fullName: 'System Administrator',
      role: 'ADMIN',
      passwordChangedAt: new Date(),
    },
  });

  const teacherUser = await prisma.user.upsert({
    where: { email: 'teacher@tasknest.local' },
    update: {},
    create: {
      email: 'teacher@tasknest.local',
      passwordHash: hash,
      fullName: 'Ramesh Kumar',
      passwordChangedAt: new Date(),
      role: 'TEACHER',
    },
  });

  const teacher = await prisma.teacher.upsert({
    where: { userId: teacherUser.id },
    update: {},
    create: { userId: teacherUser.id, staffCode: 'T-001' },
  });

  const studentUser = await prisma.user.upsert({
    where: { email: 'student@tasknest.local' },
    update: {},
    create: {
      email: 'student@tasknest.local',
      passwordHash: hash,
      fullName: 'Priya Sharma',
      passwordChangedAt: new Date(),
      role: 'STUDENT',
    },
  });

  const student = await prisma.student.upsert({
    where: { userId: studentUser.id },
    update: {},
    create: { userId: studentUser.id, registrationNumber: '2026MCA001' },
  });

  const mcaProgram = await prisma.program.findUniqueOrThrow({ where: { code: 'MCA' } });
  const mcaSem1 = await prisma.semester.findUniqueOrThrow({
    where: { programId_number: { programId: mcaProgram.id, number: 1 } },
  });
  const divisionA = await prisma.division.findUniqueOrThrow({
    where: { semesterId_label: { semesterId: mcaSem1.id, label: 'A' } },
  });
  const dataStructures = subjects[0]!;

  await prisma.enrollment.upsert({
    where: { studentId_sessionId: { studentId: student.userId, sessionId: session.id } },
    update: {},
    create: {
      studentId: student.userId,
      programId: mcaProgram.id,
      semesterId: mcaSem1.id,
      sessionId: session.id,
      divisionId: divisionA.id,
      isActive: true,
    },
  });

  await prisma.teacherSubject.upsert({
    where: {
      teacherId_subjectId_sessionId: {
        teacherId: teacher.userId,
        subjectId: dataStructures.id,
        sessionId: session.id,
      },
    },
    update: {},
    create: {
      teacherId: teacher.userId,
      subjectId: dataStructures.id,
      sessionId: session.id,
    },
  });

  console.log('Seed complete:');
  console.log(`  department: ${department.code}`);
  console.log(`  session:    ${session.name} (current=${session.isCurrent})`);
  console.log(`  programs:   ${programs.map((p) => p.name).join(', ')}`);
  console.log(
    `  users:      ${admin.email} (ADMIN), ${teacherUser.email} (TEACHER), ${studentUser.email} (STUDENT)`,
  );
  console.log(`  subject:    ${dataStructures.code} ${dataStructures.name}`);
  console.log(`  demo login: password=${seededPassword} (set SEED_USER_PASSWORD to override)`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
