// M5 — academic master data & scope engine (docs/API.md §10, docs/ROADMAP.md M5).
// DTO types consumed by the API responses. Request-body validation stays in the
// API module zod schemas (M4 convention) so this package keeps zero deps.

export interface DepartmentRef {
  id: string;
  name: string;
  code: string;
}

export interface ProgramSummary {
  id: string;
  name: string;
  code: string;
  departmentId: string;
  department: DepartmentRef;
  semesterCount: number;
}

export interface SemesterSummary {
  id: string;
  programId: string;
  number: number;
  divisionCount: number;
}

export interface DivisionSummary {
  id: string;
  semesterId: string;
  label: string;
}

export interface AcademicSessionSummary {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface SubjectSummary {
  id: string;
  name: string;
  code: string;
  programId: string;
  semesterId: string;
  program: { id: string; name: string; code: string };
  semester: { id: string; number: number };
  teacherCount: number;
}

export interface TeacherRef {
  id: string;
  fullName: string;
  email: string;
  staffCode: string | null;
}

export interface TeacherAssignmentSummary {
  id: string;
  teacherId: string;
  subjectId: string;
  sessionId: string;
  teacher: TeacherRef;
  session: { id: string; name: string; isCurrent: boolean };
}

export interface EnrollmentSummary {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  registrationNumber: string;
  programId: string;
  program: { id: string; name: string; code: string };
  semesterId: string;
  semester: { id: string; number: number };
  sessionId: string;
  session: { id: string; name: string; isCurrent: boolean };
  divisionId: string | null;
  division: { id: string; label: string } | null;
  isActive: boolean;
}

export interface EnrollmentListResult {
  items: EnrollmentSummary[];
  page: number;
  limit: number;
  total: number;
}

// Generic paginated list response used by the non-enrollment master-data lists.
export interface MasterDataListResult<T> {
  items: T[];
  total: number;
}
