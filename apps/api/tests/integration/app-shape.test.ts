import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';

const app = buildApp();

describe('app shape', () => {
  it('rejects malformed JSON bodies with 400', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{invalid json');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('sends helmet security headers', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('does not expose x-powered-by', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
