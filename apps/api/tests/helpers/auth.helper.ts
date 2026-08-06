import type { UserStatus } from '@prisma/client';

import { prisma } from '../../src/shared/db';
import { hashPassword } from '../../src/shared/utils/password';

export interface SeedUser {
  id: string;
  email: string;
  password: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  status: UserStatus;
  passwordChangedAt: Date | null;
}

export async function seedUser(overrides: Partial<SeedUser> = {}): Promise<SeedUser> {
  const user = {
    email: `user-${crypto.randomUUID().slice(0, 8)}@test.local`,
    password: 'S3curePass!1',
    role: 'STUDENT' as const,
    status: 'ACTIVE' as const,
    passwordChangedAt: new Date(),
    ...overrides,
  };

  const created = await prisma.user.create({
    data: {
      email: user.email,
      passwordHash: await hashPassword(user.password),
      fullName: 'Test User',
      role: user.role,
      status: user.status,
      passwordChangedAt: user.passwordChangedAt,
    },
  });

  return { ...user, id: created.id };
}
