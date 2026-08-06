import { Role, UserStatus } from './enums';

// Admin-facing user summary (never contains passwordHash).
export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  student?: { registrationNumber: string } | null;
  teacher?: { staffCode: string | null } | null;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
