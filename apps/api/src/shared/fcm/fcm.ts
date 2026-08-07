// M11 — FCM push transport seam (docs/ROADMAP.md M11, item 2).
//
// Real push (Google Cloud Messaging / Firebase Cloud Messaging) needs a service
// account + project id, which are not available in this environment. This file
// ships a transport INTERFACE plus a factory:
//   - NoopFcmTransport  (the default) — logs every send via pino and reports
//     success, so callers can be wired up before credentials exist.
//   - FirebaseFcmTransport — used only when FCM_SERVICE_ACCOUNT AND
//     FCM_PROJECT_ID are both present. Deployable-when-credentialed: the
//     firebase-admin SDK is resolved via a COMPUTED dynamic import, so this
//     package is not a hard dependency of the app until a credentialed
//     deployment actually uses it (nothing is imported at module top-level).
//
// Wire-up note: the tasks integrator (or a future push worker) calls
// `appTransport.send({ token, title, body, data })` fire-and-forget after the
// fan-out has inserted the in-app Notification rows. The transport is
// intentionally orthogonal to the in-app feed.

import pino from 'pino';

export interface FcmLogger {
  info: (obj: Record<string, unknown> | string, msg?: string) => void;
  warn: (obj: Record<string, unknown> | string, msg?: string) => void;
  error: (obj: Record<string, unknown> | string, msg?: string) => void;
}

export interface FcmMessage {
  token: string;
  title?: string;
  body?: string;
  data?: Record<string, string>;
}

export interface FcmSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface FcmTransport {
  readonly kind: 'noop' | 'firebase';
  send(message: FcmMessage): Promise<FcmSendResult>;
}

export interface FcmEnv {
  FCM_SERVICE_ACCOUNT?: string;
  FCM_PROJECT_ID?: string;
}

const defaultLogger: FcmLogger = pino({ level: 'info' });

// Minimum surface of the firebase-admin SDK we rely on, declared locally so the
// package never needs to be installed for type-checking this branch.
interface FirebaseMessagingLike {
  send(message: unknown): Promise<string>;
}

interface FirebaseAdminModuleLike {
  apps: ReadonlyArray<unknown>;
  app(): unknown;
  initializeApp(config: Record<string, unknown>): unknown;
  credential: { cert(json: Record<string, string>): unknown };
  messaging(): FirebaseMessagingLike;
}

export class NoopFcmTransport implements FcmTransport {
  readonly kind = 'noop' as const;

  constructor(private readonly logger: FcmLogger = defaultLogger) {}

  async send(message: FcmMessage): Promise<FcmSendResult> {
    this.logger.info(
      { token: message.token, title: message.title, body: message.body },
      'fcm noop: push skipped, credentials not configured',
    );
    return { success: true, messageId: `noop-${crypto.randomUUID()}` };
  }
}

export class FirebaseFcmTransport implements FcmTransport {
  readonly kind = 'firebase' as const;

  private messaging: FirebaseMessagingLike | null = null;

  constructor(
    private readonly serviceAccountJson: string,
    private readonly projectId: string,
    private readonly logger: FcmLogger = defaultLogger,
  ) {}

  private async client(): Promise<FirebaseMessagingLike> {
    if (this.messaging === null) {
      // Computed specifier keeps TS from statically resolving (and thus
      // requiring) the firebase-admin module; it only loads at runtime — and
      // only when this credentialed transport is actually selected.
      const specifier = 'firebase-admin';
      const admin = (await import(specifier)) as FirebaseAdminModuleLike;
      if (admin.apps.length === 0) {
        admin.initializeApp({
          projectId: this.projectId,
          credential: admin.credential.cert(
            JSON.parse(this.serviceAccountJson) as Record<string, string>,
          ),
        });
      }
      this.messaging = admin.messaging();
    }
    return this.messaging;
  }

  async send(message: FcmMessage): Promise<FcmSendResult> {
    try {
      const messaging = await this.client();
      const hasNotification = message.title !== undefined || message.body !== undefined;
      const messageId = await messaging.send({
        token: message.token,
        notification: hasNotification ? { title: message.title, body: message.body } : undefined,
        data: message.data,
      });
      return { success: true, messageId };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error({ error: reason }, 'fcm send failed');
      return { success: false, error: reason };
    }
  }
}

// Returns a REAL FirebaseFcmTransport only when both credential vars are
// present; otherwise the safe, always-success NoopFcmTransport.
export function createFcmTransport(
  env: NodeJS.ProcessEnv = process.env,
  logger: FcmLogger = defaultLogger,
): FcmTransport {
  const serviceAccount = env.FCM_SERVICE_ACCOUNT;
  const projectId = env.FCM_PROJECT_ID;
  if (
    serviceAccount !== undefined &&
    serviceAccount !== '' &&
    projectId !== undefined &&
    projectId !== ''
  ) {
    return new FirebaseFcmTransport(serviceAccount, projectId, logger);
  }
  return new NoopFcmTransport(logger);
}
