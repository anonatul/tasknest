import {
  ApiErrorCode,
  STUDENT_IMPORT_COLUMNS,
  STUDENT_IMPORT_REQUIRED_COLUMNS,
} from '@tasknest/shared';
import type { ImportFailure, ImportResult } from '@tasknest/shared';
import { randomUUID } from 'node:crypto';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { parseCsv } from '../../shared/utils/csv';
import { HttpError } from '../../shared/utils/http-error';
import { hashPassword } from '../../shared/utils/password';

// Temporary first-login credential for every imported student. The account is
// created with passwordChangedAt = null, so the student MUST set their own
// password on first login — the shared hash is never usable beyond that.
const IMPORT_TEMPORARY_PASSWORD = 'TaskNest#2026';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

interface ResolvedRow {
  line: number;
  email: string;
  fullName: string;
  registrationNumber: string;
  programId: string;
  semesterId: string;
  sessionId: string;
  divisionId: string | null;
}

// Maps the CSV header to zero-based column indexes keyed by canonical column
// name, so columns may appear in any order and any case. Unknown headers are
// ignored.
function buildColumnIndex(header: string[]): Map<string, number> {
  const index = new Map<string, number>();
  header.forEach((cell, position) => {
    const name = cell.trim().toLowerCase();
    const canonical = STUDENT_IMPORT_COLUMNS.find((c) => c.toLowerCase() === name);
    if (canonical !== undefined) {
      index.set(canonical, position);
    }
  });
  return index;
}

function badRequest(message: string): HttpError {
  return new HttpError(400, ApiErrorCode.VALIDATION_FAILED, message, [
    { field: 'file', code: ApiErrorCode.INVALID_FORMAT, message },
  ]);
}

const CHUNK_SIZE = 500;

export const studentsImportService = {
  /**
   * Bulk-registers students from an uploaded CSV (multipart "file" field).
   *
   * Deterministic, per-row behavior:
   * - A row that fails validation is recorded in `failures` and skipped; the
   *   rest of the batch still commits.
   * - Duplicate detection is email-or-registration-number FIRST-WINS: the
   *   first occurrence (by CSV line) is kept; later occurrences of the same
   *   email or registration number fail with "duplicate email" / "duplicate
   *   registration number", whether they collide with the database or with a
   *   previous row in the same file. Re-importing the same file is therefore
   *   idempotent — already-created rows are never re-created.
   */
  async import(actorId: string, file: Express.Multer.File | undefined): Promise<ImportResult> {
    if (file === undefined) {
      throw new HttpError(400, ApiErrorCode.REQUIRED, 'A multipart "file" field is required', [
        {
          field: 'file',
          code: ApiErrorCode.REQUIRED,
          message: 'A multipart "file" field is required',
        },
      ]);
    }

    const rows = parseCsv(file.buffer.toString('utf8'));
    if (rows.length === 0) throw badRequest('CSV file is empty');
    const columnIndex = buildColumnIndex(rows[0]!);

    for (const required of STUDENT_IMPORT_REQUIRED_COLUMNS) {
      if (!columnIndex.has(required)) {
        throw badRequest(`Missing required CSV column "${required}"`);
      }
    }

    // ── Reference data, loaded once per import ─────────────────────────────
    const [programs, semesters, divisions, sessions, departments, users, students] =
      await Promise.all([
        prisma.program.findMany({ select: { id: true, code: true, departmentId: true } }),
        prisma.semester.findMany({ select: { id: true, programId: true, number: true } }),
        prisma.division.findMany({ select: { id: true, semesterId: true, label: true } }),
        prisma.academicSession.findMany({ select: { id: true, name: true, isCurrent: true } }),
        prisma.department.findMany({ select: { id: true, code: true } }),
        prisma.user.findMany({ select: { email: true } }),
        prisma.student.findMany({ select: { registrationNumber: true } }),
      ]);

    const programByCode = new Map(programs.map((p) => [p.code, p]));
    const semesterByKey = new Map(semesters.map((s) => [`${s.programId}:${s.number}`, s]));
    const departmentByCode = new Map(departments.map((d) => [d.code, d]));
    const emailTaken = new Set(users.map((u) => u.email.toLowerCase()));
    const registrationTaken = new Set(students.map((s) => s.registrationNumber));

    // First-wins keys within the current batch.
    const seenEmails = new Set<string>();
    const seenRegistrations = new Set<string>();

    const failures: ImportFailure[] = [];
    const resolved: ResolvedRow[] = [];

    // rows[0] is the header (CSV line 1); data rows start at line 2.
    for (let i = 1; i < rows.length; i += 1) {
      const cells = rows[i]!;
      const line = i + 1;
      const fail = (reason: string): void => {
        failures.push({ row: line, reason });
      };
      const read = (column: string): string => {
        const position = columnIndex.get(column);
        if (position === undefined || position >= cells.length) return '';
        return cells[position] ?? '';
      };

      const email = read('email').trim().toLowerCase();
      const fullName = read('fullName').trim();
      const registrationNumber = read('registrationNumber').trim();
      const programCode = read('programCode').trim();
      const semesterRaw = read('semesterNumber').trim();
      const divisionLabel = read('divisionLabel').trim() || null;
      const sessionName = read('sessionName').trim() || null;
      const department = read('department').trim() || null;

      // Blank lines are skipped silently (never counted as failures).
      if (
        email === '' &&
        fullName === '' &&
        registrationNumber === '' &&
        programCode === '' &&
        semesterRaw === '' &&
        divisionLabel === null &&
        sessionName === null &&
        department === null
      ) {
        continue;
      }

      // ── Field-level validation ───────────────────────────────────────────
      if (email === '' || email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
        fail('invalid email');
        continue;
      }
      if (fullName === '') {
        fail('missing full name');
        continue;
      }
      if (registrationNumber === '') {
        fail('missing registration number');
        continue;
      }
      if (semesterRaw === '') {
        fail('missing semester number');
        continue;
      }
      const semesterNumber = Number(semesterRaw);
      if (!Number.isInteger(semesterNumber) || semesterNumber < 1) {
        fail('invalid semester number');
        continue;
      }

      // ── Reference resolution ─────────────────────────────────────────────
      const program = programCode === '' ? undefined : programByCode.get(programCode);
      if (program === undefined) {
        fail('invalid program code');
        continue;
      }

      if (department !== null) {
        const departmentMatch = departmentByCode.get(department);
        if (departmentMatch === undefined || departmentMatch.id !== program.departmentId) {
          fail('invalid department');
          continue;
        }
      }

      const semester = semesterByKey.get(`${program.id}:${semesterNumber}`);
      if (semester === undefined) {
        fail('semester not found');
        continue;
      }

      let divisionId: string | null = null;
      if (divisionLabel !== null) {
        const division = divisions.find(
          (d) => d.semesterId === semester.id && d.label === divisionLabel,
        );
        if (division === undefined) {
          fail('invalid division');
          continue;
        }
        divisionId = division.id;
      }

      let sessionId: string;
      if (sessionName !== null) {
        const session = sessions.find((s) => s.name === sessionName);
        if (session === undefined) {
          fail('invalid session');
          continue;
        }
        sessionId = session.id;
      } else {
        const current = sessions.find((s) => s.isCurrent);
        if (current === undefined) {
          fail('no current academic session');
          continue;
        }
        sessionId = current.id;
      }

      // ── Duplicate detection (email-or-registration FIRST-WINS) ───────────
      if (registrationTaken.has(registrationNumber) || seenRegistrations.has(registrationNumber)) {
        fail('duplicate registration number');
        continue;
      }
      if (emailTaken.has(email) || seenEmails.has(email)) {
        fail('duplicate email');
        continue;
      }
      seenRegistrations.add(registrationNumber);
      seenEmails.add(email);

      resolved.push({
        line,
        email,
        fullName,
        registrationNumber,
        programId: program.id,
        semesterId: semester.id,
        sessionId,
        divisionId,
      });
    }

    // ── Commit (batch inserts; single password hash shared by the batch) ──
    const created = resolved.length;
    if (created > 0) {
      const hashedPassword = await hashPassword(IMPORT_TEMPORARY_PASSWORD);
      const records = resolved.map((row) => ({ id: randomUUID(), ...row }));

      for (let offset = 0; offset < records.length; offset += CHUNK_SIZE) {
        const chunk = records.slice(offset, offset + CHUNK_SIZE);
        await prisma.user.createMany({
          data: chunk.map((r) => ({
            id: r.id,
            email: r.email,
            passwordHash: hashedPassword,
            fullName: r.fullName,
            role: 'STUDENT',
            passwordChangedAt: null,
          })),
        });
        await prisma.student.createMany({
          data: chunk.map((r) => ({ userId: r.id, registrationNumber: r.registrationNumber })),
        });
        await prisma.enrollment.createMany({
          data: chunk.map((r) => ({
            studentId: r.id,
            programId: r.programId,
            semesterId: r.semesterId,
            sessionId: r.sessionId,
            divisionId: r.divisionId,
            isActive: true,
          })),
        });
      }

      await writeAudit({
        actorId,
        module: 'students',
        action: 'CREATE',
        entityType: 'Student',
        metadata: { created, failed: failures.length },
      });
    }

    return { created, failed: failures.length, failures };
  },
};
