import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../src/app';
import { prisma } from '../../src/shared/db';
import { resetRateLimitBuckets } from '../../src/shared/middleware/rate-limiter';
import { seedUser } from '../helpers/auth.helper';

const app = buildApp();

beforeEach(async () => {
  resetRateLimitBuckets();
  await prisma.taskAttachment.deleteMany();
  await prisma.taskState.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.task.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
});

describe('POST /api/v1/auth/login', () => {
  it('returns a token pair and user for valid credentials', async () => {
    const user = await seedUser();

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.expiresIn).toBe(900);
    expect(res.body.data.user).toEqual({
      id: user.id,
      email: user.email,
      fullName: 'Test User',
      role: 'STUDENT',
      status: 'ACTIVE',
    });
  });

  it('rejects a wrong password with INVALID_CREDENTIALS', async () => {
    const user = await seedUser();

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'WrongPass!1' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('does not enumerate unknown emails', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@test.local', password: 'S3curePass!1' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects deactivated accounts with ACCOUNT_DEACTIVATED', async () => {
    const user = await seedUser({ status: 'DEACTIVATED' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_DEACTIVATED');
  });

  it('forces first-login password change', async () => {
    const user = await seedUser({ passwordChangedAt: null });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('returns 429 after the per-IP attempt limit', async () => {
    const user = await seedUser();
    const bad = 'S3curePass!1';
    const wrong = 'WrongPass!1';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: attempt % 2 === 0 ? user.email : 'other@test.local', password: wrong });
      expect([200, 401]).toContain(res.status);
    }

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: bad });
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeTruthy();
  });

  it('rejects a malformed login body with 400', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ password: 'x' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    const first = login.body.data.refreshToken;

    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });

    expect(res.status).toBe(200);
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).not.toBe(first);
  });

  it('revokes the whole session chain on reuse of a rotated token', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    const first = login.body.data.refreshToken;

    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(rotated.status).toBe(200);
    const second = rotated.body.data.refreshToken;

    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe('INVALID_REFRESH_TOKEN');

    const chainReplay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: second });
    expect(chainReplay.status).toBe(401);
  });

  it('rejects a revoked token after logout', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    const token = login.body.data.refreshToken;

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ refreshToken: token });
    expect(logout.status).toBe(204);

    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/change-password', () => {
  it('changes the password and invalidates all prior tokens', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    const { accessToken, refreshToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'BrandNew#99' });

    expect(res.status).toBe(200);

    const stale = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(stale.status).toBe(401);

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshed.status).toBe(401);

    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'BrandNew#99' });
    expect(relogin.status).toBe(200);
  });

  it('rejects a wrong current password', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ currentPassword: 'WrongPass!1', newPassword: 'BrandNew#99' });

    expect(res.status).toBe(401);
  });

  it('rejects a weak new password', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'weak' });

    expect(res.status).toBe(400);
  });

  it('allows the first-login password change', async () => {
    const user = await seedUser({ passwordChangedAt: null });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    expect(login.status).toBe(403);

    // A locked account cannot login, but the reset flow uses an admin-issued
    // token in M4; here we mint one directly to verify the guard is open.
    const { signAccessToken } = await import('../../src/shared/utils/jwt');
    const accessToken = signAccessToken(user.id, user.passwordChangedAt);

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'BrandNew#99' });

    expect(res.status).toBe(200);
  });
});

describe('protected routes', () => {
  it('blocks /api/v1/me without a token', async () => {
    const res = await request(app).get('/api/v1/me');
    expect(res.status).toBe(401);
  });

  it('blocks /api/v1/me with a garbage token', async () => {
    const res = await request(app).get('/api/v1/me').set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
  });

  it('returns the current user for a valid token', async () => {
    const user = await seedUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: user.id,
      email: user.email,
      fullName: 'Test User',
      role: 'STUDENT',
      status: 'ACTIVE',
    });
  });

  it('rejects expired access tokens', async () => {
    const user = await seedUser();
    const jwt = await import('jsonwebtoken');
    const { config } = await import('../../src/config');
    const expired = jwt.sign({}, config.JWT_SECRET, {
      subject: user.id,
      expiresIn: -1,
      algorithm: 'HS256',
    });

    const res = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });
});
