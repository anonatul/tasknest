import {
  AUTH_MAX_EMAIL_LENGTH,
  AUTH_MAX_PASSWORD_LENGTH,
  AUTH_MIN_PASSWORD_LENGTH,
} from '@tasknest/shared';
import { z } from 'zod';

const passwordStrength = z
  .string()
  .min(AUTH_MIN_PASSWORD_LENGTH, `Must be at least ${AUTH_MIN_PASSWORD_LENGTH} characters`)
  .max(AUTH_MAX_PASSWORD_LENGTH, `Must be at most ${AUTH_MAX_PASSWORD_LENGTH} characters`)
  .refine(
    (value) => /[A-Za-z]/.test(value) && /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]/.test(value),
    'Must include a letter and a number or symbol',
  );

const email = z.string().email('Must be a valid email').max(AUTH_MAX_EMAIL_LENGTH).toLowerCase();

export const createStudentSchema = z.object({
  email,
  fullName: z.string().min(1).max(120),
  temporaryPassword: passwordStrength,
  registrationNumber: z.string().min(1).max(64),
  enrollment: z.object({
    programId: z.string().min(1),
    semesterId: z.string().min(1),
    sessionId: z.string().min(1),
    divisionId: z.string().min(1).nullable(),
  }),
});

export const createTeacherSchema = z.object({
  email,
  fullName: z.string().min(1).max(120),
  temporaryPassword: passwordStrength,
  staffCode: z.string().min(1).max(64).optional(),
  subjectIds: z.array(z.string().min(1)).default([]),
});

export const updateStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'DEACTIVATED']),
});

export const resetPasswordSchema = z.object({
  temporaryPassword: passwordStrength,
});

export const userListQuerySchema = z.object({
  role: z.enum(['STUDENT', 'TEACHER', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'DEACTIVATED']).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
