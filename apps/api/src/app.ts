import { API_BASE_PATH } from '@tasknest/shared';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';

import { config } from './config';
import { v1Router } from './routes';
import { errorHandler } from './shared/middleware/error-handler';
import { notFound } from './shared/middleware/not-found';
import { requestId } from './shared/middleware/request-id';

export const logger = pino({
  level: config.LOG_LEVEL,
  transport:
    config.NODE_ENV === 'production'
      ? undefined
      : { target: 'pino-pretty', options: { singleLine: true } },
});

export function buildApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(requestId);
  app.use(express.json({ limit: '1mb' }));
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === `/api/v1/health` },
    }),
  );
  app.use(API_BASE_PATH, v1Router);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
