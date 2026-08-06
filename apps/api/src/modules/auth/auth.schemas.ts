import {
  AUTH_MAX_EMAIL_LENGTH,
  AUTH_MAX_PASSWORD_LENGTH,
  AUTH_MIN_PASSWORD_LENGTH,
} from '@tasknest/shared';
import { z } from 'zod';

const email = z.string().email('Must be a valid email').max(AUTH_MAX_EMAIL_LENGTH);

const password = z
  .string()
  .min(AUTH_MIN_PASSWORD_LENGTH, `Must be at least ${AUTH_MIN_PASSWORD_LENGTH} characters`)
  .max(AUTH_MAX_PASSWORD_LENGTH, `Must be at most ${AUTH_MAX_PASSWORD_LENGTH} characters`);

export const loginSchema = z.object({
  email: email.toLowerCase(),
  password: z.string().max(AUTH_MAX_PASSWORD_LENGTH),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(1),
});

// newPassword must contain a letter and a number/symbol, and differ from current.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().max(AUTH_MAX_PASSWORD_LENGTH),
    newPassword: password.refine(
      (value) => /[A-Za-z]/.test(value) && /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]/.test(value),
      'Must include a letter and a number or symbol',
    ),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'New password must differ from the current one',
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
