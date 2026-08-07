// Dependency-free RFC-4180-styled CSV parser used by the M6 student import.
// Designed to be pure and unit-testable; no I/O, no node types.

export interface CsvParseOptions {
  /** Trim surrounding whitespace from every unquoted field (default: true). */
  trim?: boolean;
  /** Skip rows whose every field is empty (blank lines). Default: true. */
  skipBlankRows?: boolean;
}

const DEFAULT_OPTIONS: Required<CsvParseOptions> = { trim: true, skipBlankRows: true };

/**
 * Parses CSV text into rows of string fields.
 *
 * Handles CRLF/LF line endings, quoted fields containing commas and newlines,
 * escaped quotes (`""`), and a leading UTF-8 BOM.
 */
export function parseCsv(input: string, options: CsvParseOptions = {}): string[][] {
  const { trim, skipBlankRows } = { ...DEFAULT_OPTIONS, ...options };
  // Strip a UTF-8 byte-order mark if present.
  let src = input.replace(/^\uFEFF/, '');
  if (src.endsWith('\n')) src = src.slice(0, -1);
  if (src.endsWith('\r')) src = src.slice(0, -1);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < src.length) {
    const char = src[i]!;

    if (inQuotes) {
      if (char === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (char === ',') {
      const value = trim ? field.trim() : field;
      row.push(value);
      field = '';
      i += 1;
      continue;
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && src[i + 1] === '\n') i += 1;
      const value = trim ? field.trim() : field;
      row.push(value);
      if (!skipBlankRows || row.some((f) => f.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
      i += 1;
      continue;
    }

    field += char;
    i += 1;
  }

  const value = trim ? field.trim() : field;
  row.push(value);
  if (!skipBlankRows || row.some((f) => f.length > 0)) {
    rows.push(row);
  }

  return rows;
}
