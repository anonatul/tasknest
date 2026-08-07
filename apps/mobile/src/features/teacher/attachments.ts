import type { DocumentPickerAsset } from 'expo-document-picker';

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

export const ATTACHMENT_MIME_WHITELIST: Readonly<Record<string, string>> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
};

export interface PendingFile {
  uri: string;
  name: string;
  type: string;
  sizeBytes: number;
  mimeType: string;
  extension: string;
}

export type PickResult = { ok: true; files: PendingFile[] } | { ok: false; message: string };

function normalizeMime(type: string | undefined): string {
  return (type ?? 'application/octet-stream').toLowerCase();
}

function extFromMime(mime: string): string | null {
  return ATTACHMENT_MIME_WHITELIST[mime] ?? null;
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toUpperCase() : '';
}

export function pickAllowedError(file: DocumentPickerAsset): string | null {
  const mime = normalizeMime(file.mimeType);
  const extension = extensionOf(file.name);
  const knownExt = Object.values(ATTACHMENT_MIME_WHITELIST).includes(extension);
  if (!ATTACHMENT_MIME_WHITELIST[mime] && !knownExt) {
    return 'Only PDF, PNG, JPEG, DOCX or PPTX files are allowed.';
  }
  if (file.size !== undefined && file.size > MAX_ATTACHMENT_BYTES) {
    return 'Each file must be 20 MB or smaller.';
  }
  return null;
}

export function toPendingFile(file: DocumentPickerAsset): PendingFile {
  const mime = normalizeMime(file.mimeType);
  const extension = extFromMime(mime) ?? extensionOf(file.name) ?? 'FILE';
  return {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || 'application/octet-stream',
    sizeBytes: file.size ?? 0,
    mimeType: mime,
    extension,
  };
}

export function validatePendingFiles(files: PendingFile[]): PickResult {
  for (const file of files) {
    if (file.mimeType && !ATTACHMENT_MIME_WHITELIST[file.mimeType]) {
      return {
        ok: false,
        message: `"${file.name}" — only PDF, PNG, JPEG, DOCX or PPTX are allowed.`,
      };
    }
    if (file.sizeBytes > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        message: `"${file.name}" is over the 20 MB limit.`,
      };
    }
  }
  return { ok: true, files };
}

export function canAddMore(current: number): boolean {
  return current < MAX_ATTACHMENTS;
}
