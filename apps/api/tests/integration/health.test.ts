import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';

const app = buildApp();

describe('GET /api/v1/health', () => {
  it('returns a success envelope with health data', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.version).toBe('v1');
  });
});

describe('route fallthrough', () => {
  it('returns a failure envelope for unknown /api/v1 routes', async () => {
    const res = await request(app).get('/api/v1/nope');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  it('returns 404 for the root path', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(404);
  });
});
