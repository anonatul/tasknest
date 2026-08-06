import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { config as loadEnv } from 'dotenv';

// Mirrors the app's own env load so migrations use the same DATABASE_URL.
loadEnv({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const apiDir = fileURLToPath(new URL('..', import.meta.url));

const TABLES = [
  'audit_logs',
  'refresh_tokens',
  'device_tokens',
  'notifications',
  'task_attachments',
  'task_states',
  'announcements',
  'tasks',
  'teacher_subjects',
  'subjects',
  'enrollments',
  'students',
  'teachers',
  'users',
  'divisions',
  'semesters',
  'programs',
  'departments',
  'academic_sessions',
];

export default async function globalSetup(): Promise<void> {
  const { PrismaClient } = await import('@prisma/client');

  execSync('pnpm db:deploy', { cwd: apiDir, stdio: 'inherit' });

  const prisma = new PrismaClient();
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${TABLES.join('", "')}" CASCADE;`);
  await prisma.$disconnect();
}
