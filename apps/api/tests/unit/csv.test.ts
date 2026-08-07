import { describe, expect, it } from 'vitest';

import { parseCsv } from '../../src/shared/utils/csv';

describe('parseCsv (dependency-free util)', () => {
  it('parses simple comma-separated rows', () => {
    expect(parseCsv('a,b,c\nd,e,f')).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', 'f'],
    ]);
  });

  it('handles CRLF line endings', () => {
    expect(parseCsv('a,b\r\nc,d\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('handles quoted fields containing commas', () => {
    expect(parseCsv('name,note\n"Alice","hello, world"')).toEqual([
      ['name', 'note'],
      ['Alice', 'hello, world'],
    ]);
  });

  it('handles escaped quotes inside quoted fields', () => {
    expect(parseCsv('"a""b",c')).toEqual([['a"b', 'c']]);
  });

  it('handles newlines inside quoted fields', () => {
    const csv = 'title,body\n"multi","line1\nline2"';
    expect(parseCsv(csv)).toEqual([
      ['title', 'body'],
      ['multi', 'line1\nline2'],
    ]);
  });

  it('strips a UTF-8 BOM from the first field', () => {
    expect(parseCsv('\uFEFFa,b')).toEqual([['a', 'b']]);
  });

  it('trims surrounding whitespace by default', () => {
    expect(parseCsv(' a , b \n')).toEqual([['a', 'b']]);
  });

  it('skips blank lines by default', () => {
    expect(parseCsv('a,b\n\nc,d\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('preserves blank lines when skipBlankRows is false', () => {
    expect(parseCsv('a,b\n\nc,d', { skipBlankRows: false })).toEqual([
      ['a', 'b'],
      [''],
      ['c', 'd'],
    ]);
  });

  it('does not trim when trim is false', () => {
    expect(parseCsv(' a , b ', { trim: false })).toEqual([[' a ', ' b ']]);
  });

  it('returns [] for empty input', () => {
    expect(parseCsv('')).toEqual([]);
  });

  it('preserves empty trailing fields', () => {
    expect(parseCsv('a,,c\n')).toEqual([['a', '', 'c']]);
  });

  it('parses a realistic student import header + row', () => {
    const csv = [
      'email,fullName,registrationNumber,programCode,semesterNumber,divisionLabel,sessionName',
      'a@test.local,Alice,MCA-001,MCA,1,A,2026-27',
    ].join('\n');
    expect(parseCsv(csv)).toEqual([
      [
        'email',
        'fullName',
        'registrationNumber',
        'programCode',
        'semesterNumber',
        'divisionLabel',
        'sessionName',
      ],
      ['a@test.local', 'Alice', 'MCA-001', 'MCA', '1', 'A', '2026-27'],
    ]);
  });
});
