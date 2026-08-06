import {
  ApiErrorCode,
  Role,
  UserStatus,
  type AuthUser,
  type LoginResponse,
  type TokenPair,
} from '@tasknest/shared';
import { z } from 'zod';

export const roleSchema = z.enum([Role.STUDENT, Role.TEACHER, Role.ADMIN] as const);

export const userStatusSchema = z.enum([UserStatus.ACTIVE, UserStatus.DEACTIVATED] as const);

export const userSchema: z.ZodType<AuthUser> = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  fullName: z.string().min(1),
  role: roleSchema,
  status: userStatusSchema,
});

export const tokenPairShape = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});

export const tokenPairSchema: z.ZodType<TokenPair> = tokenPairShape;

export const loginResponseSchema: z.ZodType<LoginResponse> = tokenPairShape.extend({
  user: userSchema,
});

export const apiErrorCodeSchema = z.enum(
  Object.values(ApiErrorCode) as [ApiErrorCode, ...ApiErrorCode[]],
);

export const apiFieldErrorSchema = z.object({
  field: z.string(),
  code: apiErrorCodeSchema,
  message: z.string(),
});

export const apiFailureSchema = z.object({
  success: z.literal(false),
  message: z.string(),
  code: apiErrorCodeSchema.optional(),
  errors: z.array(apiFieldErrorSchema).optional(),
  requestId: z.string().optional(),
});
