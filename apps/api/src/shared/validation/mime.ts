// M10 — MIME/magic-byte validation for attachments (docs/API.md §5).
//
// Allowed types: PDF, PNG, JPEG, DOCX, PPTX. Each entry pairs the declared
// MIME type with the leading magic bytes that must be present in the uploaded
// buffer. The declared `Content-Type` must be in the allowed set AND the bytes
// must match — both must pass, otherwise the upload is rejected.
//
// DOCX and PPTX are both `PK` ZIP containers, so they share the same leading
// magic; the exact office flavour is not differentiated here.
//
// Response mapping:
//   - declared MIME not in the allowed set            → 400 UNSUPPORTED_MEDIA
//   - declared MIME allowed but bytes do not match   → 415 UNSUPPORTED_MEDIA
//   - payload exceeds the size limit                → 413 TOO_LARGE

import { ApiErrorCode } from '@tasknest/shared';

import { HttpError } from '../utils/http-error';

export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024; // 20 MB
export const ATTACHMENT_MAX_PER_TASK = 5;
export const ATTACHMENT_MAX_PER_REQUEST = 5;

export const ATTACHMENT_MIMES = {
  PDF: 'application/pdf',
  PNG: 'image/png',
  JPEG: 'image/jpeg',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

export type AttachmentMime = (typeof ATTACHMENT_MIMES)[keyof typeof ATTACHMENT_MIMES];

interface AllowedEntry {
  mime: AttachmentMime;
  ext: string;
  magic: number[];
}

const ALLOWED_ENTRIES: AllowedEntry[] = [
  {
    mime: ATTACHMENT_MIMES.PDF,
    ext: 'pdf',
    magic: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  },
  {
    mime: ATTACHMENT_MIMES.PNG,
    ext: 'png',
    magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], // \x89PNG\r\n\x1a\n
  },
  {
    mime: ATTACHMENT_MIMES.JPEG,
    ext: 'jpg',
    magic: [0xff, 0xd8, 0xff], // SOI marker
  },
  {
    mime: ATTACHMENT_MIMES.DOCX,
    ext: 'docx',
    magic: [0x50, 0x4b, 0x03, 0x04], // PK\x03\x04 (ZIP)
  },
  {
    mime: ATTACHMENT_MIMES.PPTX,
    ext: 'pptx',
    magic: [0x50, 0x4b, 0x03, 0x04], // PK\x03\x04 (ZIP)
  },
];

const ENTRY_BY_MIME = new Map<string, AllowedEntry>(
  ALLOWED_ENTRIES.map((entry) => [entry.mime, entry]),
);

function unsupportedMedia(): HttpError {
  return new HttpError(400, ApiErrorCode.UNSUPPORTED_MEDIA, 'File type is not allowed', [
    { field: 'file', code: ApiErrorCode.UNSUPPORTED_MEDIA, message: 'File type is not allowed' },
  ]);
}

function magicMismatch(mime: string): HttpError {
  return new HttpError(
    415,
    ApiErrorCode.UNSUPPORTED_MEDIA,
    'File content does not match its type',
    [
      {
        field: 'file',
        code: ApiErrorCode.UNSUPPORTED_MEDIA,
        message: `Content of a ${mime} file does not match its declared type`,
      },
    ],
  );
}

export interface AttachmentLike {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

// Matches the compound leading magic bytes of `buffer` for `mime`; exported for
// unit-level reuse. Returns false for unknown MIME types or short buffers.
export function magicMatches(mime: string, buffer: Buffer): boolean {
  const entry = ENTRY_BY_MIME.get(mime);
  if (entry === undefined) return false;
  if (buffer.length < entry.magic.length) return false;
  for (let i = 0; i < entry.magic.length; i += 1) {
    if (buffer[i] !== entry.magic[i]) return false;
  }
  return true;
}

// Safe for any `mime` string; returns the extension for a known type ('' for
// unknown). Never throws.
export function extensionFor(mime: string): string {
  return ENTRY_BY_MIME.get(mime)?.ext ?? '';
}

// Asserts a single uploaded file. Throws HttpError 400/415/413 on violation and
// returns the validated MIME type when the file is clean.
export function assertAllowedFile(file: AttachmentLike): AttachmentMime {
  if (file.size > ATTACHMENT_MAX_BYTES) {
    throw new HttpError(413, ApiErrorCode.TOO_LARGE, 'Attachment exceeds the 20 MB limit', [
      { field: 'file', code: ApiErrorCode.TOO_LARGE, message: 'Attachment must be ≤ 20 MB' },
    ]);
  }

  if (file.buffer.length > ATTACHMENT_MAX_BYTES) {
    throw new HttpError(413, ApiErrorCode.TOO_LARGE, 'Attachment exceeds the 20 MB limit', [
      { field: 'file', code: ApiErrorCode.TOO_LARGE, message: 'Attachment must be ≤ 20 MB' },
    ]);
  }

  const entry = ENTRY_BY_MIME.get(file.mimetype);
  if (entry === undefined) {
    throw unsupportedMedia();
  }
  if (!magicMatches(entry.mime, file.buffer)) {
    throw magicMismatch(entry.mime);
  }
  return entry.mime;
}
