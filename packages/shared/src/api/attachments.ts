// M10 — attachments & file storage contracts (docs/API.md §5).
// Mirrors the TaskAttachment row shape. Exports are additive only.

export interface AttachmentSummary {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

// POST /tasks/:id/attachments → 201. Single-file uploads return `attachment`;
// the service also accepts multi-file fields (`files[]`) and then returns
// `attachments` (the array form matches docs/API.md §5).
export type UploadedAttachmentResult =
  { attachment: AttachmentSummary } | { attachments: AttachmentSummary[] };

// GET /tasks/:id/attachments → 200.
export interface AttachmentListResult {
  attachments: AttachmentSummary[];
}

// DELETE /tasks/:id/attachments/:attachmentId → 204 (no body). This type is a
// documentation marker so clients have a stable, named shape to rely on.
export interface DeleteResult {
  success: true;
  deleted: number;
}
