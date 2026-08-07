// M6 — bulk student import (docs/API.md §6: POST /admin/students/import).
// Exports are additive only; shared/index.ts already re-exports this module.

/** Per-row import failure captured without aborting the batch. */
export interface ImportFailure {
  /** 1-based CSV line number (the header is line 1). */
  row: number;
  /** Exact, deterministic reason for the row being skipped. */
  reason: string;
}

/** Outcome of a bulk student import. */
export interface ImportResult {
  /** Number of students successfully created (+ enrollment). */
  created: number;
  /** Number of rows skipped. */
  failed: number;
  /** Per-row failure details. */
  failures: ImportFailure[];
}

/**
 * CSV column contract for the import endpoint (docs/API.md §9).
 * `department` is optional; the rest are required (in any column order).
 */
export const STUDENT_IMPORT_COLUMNS = [
  'email',
  'fullName',
  'registrationNumber',
  'programCode',
  'semesterNumber',
  'divisionLabel',
  'sessionName',
  'department',
] as const;

export type StudentImportColumn = (typeof STUDENT_IMPORT_COLUMNS)[number];

/** Columns that must be present in the CSV header for the import to proceed. */
export const STUDENT_IMPORT_REQUIRED_COLUMNS: readonly StudentImportColumn[] = [
  'email',
  'fullName',
  'registrationNumber',
  'programCode',
  'semesterNumber',
];
