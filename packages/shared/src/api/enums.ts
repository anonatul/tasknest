// Canonical enums mirroring prisma/schema.prisma (docs/DATABASE.md §2).
// Single source of truth for API shapes; the DB enums are the authority.

export const Role = {
  STUDENT: 'STUDENT',
  TEACHER: 'TEACHER',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const UserStatus = {
  ACTIVE: 'ACTIVE',
  DEACTIVATED: 'DEACTIVATED',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export const TaskType = {
  ASSIGNMENT: 'ASSIGNMENT',
  TUTORIAL: 'TUTORIAL',
  PRESENTATION: 'PRESENTATION',
  PRACTICAL: 'PRACTICAL',
  LAB_WORK: 'LAB_WORK',
  FORMATIVE_ASSESSMENT: 'FORMATIVE_ASSESSMENT',
  TERM_WORK: 'TERM_WORK',
  PROJECT: 'PROJECT',
  VIVA: 'VIVA',
  OTHER: 'OTHER',
} as const;
export type TaskType = (typeof TaskType)[keyof typeof TaskType];

export const Priority = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

// Teacher-owned task lifecycle.
export const TaskStatus = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

// Student-facing progress track.
export const StudentTaskStatus = {
  NOT_STARTED: 'NOT_STARTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
} as const;
export type StudentTaskStatus = (typeof StudentTaskStatus)[keyof typeof StudentTaskStatus];

export const NotificationType = {
  TASK_ASSIGNED: 'TASK_ASSIGNED',
  DEADLINE_UPDATED: 'DEADLINE_UPDATED',
  ANNOUNCEMENT: 'ANNOUNCEMENT',
  REMINDER: 'REMINDER',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const Platform = {
  ANDROID: 'ANDROID',
  IOS: 'IOS',
} as const;
export type Platform = (typeof Platform)[keyof typeof Platform];

export const roles = Role;
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && value in Role;
}
export function isUserStatus(value: unknown): value is UserStatus {
  return typeof value === 'string' && value in UserStatus;
}
