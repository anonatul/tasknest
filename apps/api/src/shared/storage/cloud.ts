// M10 — file-storage seam (docs/ROADMAP.md M10, "shared/storage/cloudinary.ts").
//
// Real object storage (Cloudinary) needs a credentialled account, which is not
// available in this environment. Mirroring the M11 FCM seam, this file ships a
// transport INTERFACE plus a factory:
//
//   - LocalTestStorage   (the default) — writes uploaded bytes to a temp dir
//     (os.tmpdir()/tasknest-attachments) and returns an `http://localhost`
//     URL. This keeps tests green without any external account.
//   - CloudinaryStorage   — used only when CLOUDINARY_CLOUD_NAME,
//     CLOUDINARY_API_KEY AND CLOUDINARY_API_SECRET are all present. The
//     cloudinary v2 SDK is resolved via a COMPUTED dynamic import, so the
//     package is not a hard dependency of the app until a credentialled
//     deployment actually uses it.
//
// Wire-up note: the attachments module calls `getStorage()` (module-level) so
// the CHOSEN storage is read from the environment ONCE and cached. Because
// tests do not export any of the CLOUDINARY_* variables, `getStorage()` yields
// the LocalTestStorage in tests automatically.

import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface UploadRequest {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

export interface UploadResult {
  publicId: string;
  url: string;
}

export interface CloudStorage {
  readonly kind: 'local' | 'cloudinary';
  upload(request: UploadRequest): Promise<UploadResult>;
  destroy(publicId: string): Promise<void>;
}

export interface CloudStorageEnv {
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
}

const LOCAL_DIR = join(tmpdir(), 'tasknest-attachments');

function isSet(value: string | undefined): value is string {
  return value !== undefined && value !== '';
}

// ── Local fallback (used by tests; no external account required) ───────────
export class LocalTestStorage implements CloudStorage {
  readonly kind = 'local' as const;

  async upload(request: UploadRequest): Promise<UploadResult> {
    await mkdir(LOCAL_DIR, { recursive: true });
    const publicId = `${randomUUID()}-${sanitizeFileName(request.fileName)}`;
    const path = join(LOCAL_DIR, publicId);
    await writeFile(path, request.buffer);
    return { publicId, url: `http://localhost/tmp-file/${publicId}` };
  }

  async destroy(publicId: string): Promise<void> {
    try {
      await rm(join(LOCAL_DIR, publicId), { force: true });
    } catch {
      // Removal is best-effort; a missing/corrupt local file is not fatal.
    }
  }
}

function sanitizeFileName(fileName: string): string {
  const base = fileName
    .split('.')
    .join('-')
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const slug = base.length === 0 ? 'file' : base.slice(0, 64);
  return slug.endsWith('-') ? `${slug}bin` : slug;
}

// ── Real Cloudinary client (deployable-when-credentialled) ─────────────────
// Minimal surface of the cloudinary v2 SDK we rely on, declared locally so the
// package never needs to be installed for type-checking this branch.
interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
  secure: boolean;
}

interface CloudinaryUploadStream {
  end(buffer: Buffer): void;
}

type CloudinaryUploadCallback = (
  error: unknown,
  result: { public_id: string; secure_url: string } | undefined,
) => void;

interface CloudinaryModuleLike {
  v2: {
    config(options: CloudinaryConfig): unknown;
    uploader: {
      upload_stream(options: unknown, callback: CloudinaryUploadCallback): CloudinaryUploadStream;
      destroy(publicId: string): Promise<unknown>;
    };
  };
}

export class CloudinaryStorage implements CloudStorage {
  readonly kind = 'cloudinary' as const;

  private client: CloudinaryModuleLike | null = null;

  constructor(
    private readonly cloudName: string,
    private readonly apiKey: string,
    private readonly apiSecret: string,
  ) {}

  private async api(): Promise<CloudinaryModuleLike> {
    if (this.client === null) {
      // Computed specifier keeps TS from statically resolving (and thus
      // requiring) the cloudinary package; it only loads at runtime — and only
      // when this credentialled transport is actually selected.
      const specifier = 'cloudinary';
      const mod = (await import(specifier)) as unknown as CloudinaryModuleLike;
      mod.v2.config({
        cloud_name: this.cloudName,
        api_key: this.apiKey,
        api_secret: this.apiSecret,
        secure: true,
      });
      this.client = mod;
    }
    return this.client;
  }

  async upload(request: UploadRequest): Promise<UploadResult> {
    const client = await this.api();
    return new Promise<UploadResult>((resolve, reject) => {
      const stream = client.v2.uploader.upload_stream(
        { folder: 'tasknest/attachments', resource_type: 'auto' },
        (error, result) => {
          if (error !== null && error !== undefined) {
            reject(error);
            return;
          }
          if (result === undefined) {
            reject(new Error('cloudinary upload returned no result'));
            return;
          }
          resolve({ publicId: result.public_id, url: result.secure_url });
        },
      );
      stream.end(request.buffer);
    });
  }

  async destroy(publicId: string): Promise<void> {
    const client = await this.api();
    await client.v2.uploader.destroy(publicId);
  }
}

export function createStorage(env: CloudStorageEnv = process.env): CloudStorage {
  const name = env.CLOUDINARY_CLOUD_NAME;
  const key = env.CLOUDINARY_API_KEY;
  const secret = env.CLOUDINARY_API_SECRET;
  if (isSet(name) && isSet(key) && isSet(secret) && process.env.NODE_ENV !== 'test') {
    return new CloudinaryStorage(name, key, secret);
  }
  return new LocalTestStorage();
}

// Module-level singleton: the storage is chosen ONCE from the environment at
// first use and cached, so tests (which never set the CLOUDINARY_* vars) get
// the LocalTestStorage deterministically.
let chosen: CloudStorage | null = null;

export function getStorage(): CloudStorage {
  if (chosen === null) {
    chosen = createStorage();
  }
  return chosen;
}
