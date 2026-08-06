import { API_VERSION } from '@tasknest/shared';

import { config } from '../../config';

export interface HealthStatus {
  status: 'ok';
  version: string;
  env: string;
  uptimeSeconds: number;
  timestamp: string;
}

export const healthService = {
  getHealth(): HealthStatus {
    return {
      status: 'ok',
      version: API_VERSION,
      env: config.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  },
};
