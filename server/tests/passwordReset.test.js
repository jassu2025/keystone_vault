import { jest } from '@jest/globals';
import crypto from 'crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-secret-key-for-keystone-vault-unit-tests';
process.env.AUDIT_HMAC_SECRET = 'test-audit-hmac-secret-key-at-least-32-chars';
process.env.MONGODB_URI = 'mongodb://localhost:27017/keystone_vault_test_placeholder';
process.env.CLIENT_ORIGIN = 'https://vault.example.com';
process.env.NODE_ENV = 'test';

const sendPasswordResetEmailMock = jest.fn().mockResolvedValue(undefined);
const sendPasswordChangedEmailMock = jest.fn().mockResolvedValue(undefined);

jest.unstable_mockModule('../src/services/mailer.js', () => ({
  sendPasswordResetEmail: sendPasswordResetEmailMock,
  sendPasswordChangedEmail: sendPasswordChangedEmailMock,
}));

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { PasswordReset } = await import('../src/models/PasswordReset.js');
const { AuditLog } = await import('../src/models/AuditLog.js');

jest.setTimeout(30000);

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  jest.clearAllMocks();
  await Promise.all([
    User.deleteMany({}),
    PasswordReset.deleteMany({}),
    AuditLog.collection.deleteMany({}),
    mongoose.connection.db.collection('auditchainheads').deleteMany({}),
  ]);
});

async function createUser(email = 'alice@test.com', password = 'OldPassword123!') {
  const passwordHash = await bcrypt.hash(password, 10);
  return User.create({ name: 'Alice', email, passwordHash, role: 'user' });
}

describe('Password Reset API', () => {
  test('1. forgot-password returns 404 EMAIL_NOT_FOUND for unknown email and 200 for known email', async () => {
    await createUser('alice@test.com');

    const resMissing = await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'nobody@test.com' });

    expect(resMissing.status).toBe(404);
    expect(resMissing.body.code).toBe('EMAIL_NOT_FOUND');
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
    expect(await PasswordReset.countDocuments({})).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'password_reset' })).toBe(0);

    const resExisting = await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice@test.com' });

    expect(resExisting.status).toBe(200);
    expect(resExisting.body.message).toContain('alice@test.com');
  });

  test('5b. per-email limit returns 429 on 4th request within an hour', async () => {
    await createUser('ratelimit@test.com');

    for (let i = 0; i < 3; i += 1) {
      const ok = await request(app)
        .post('/api/auth/forgot-password')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ email: 'ratelimit@test.com' });
      expect(ok.status).toBe(200);
    }

    const fourth = await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'ratelimit@test.com' });
    expect(fourth.status).toBe(429);
    expect(fourth.body.code).toBe('RATE_LIMITED');
  });

  test('2 & 8. token is stored hashed, invalidates old tokens, and uses CLIENT_ORIGIN despite malicious Host header', async () => {
    const user = await createUser('alice@test.com');

    await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Host', 'evil.attacker.com')
      .send({ email: 'alice@test.com' });

    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    const [, firstUrl] = sendPasswordResetEmailMock.mock.calls[0];
    expect(firstUrl.startsWith('https://vault.example.com/reset-password?token=')).toBe(true);
    const rawToken1 = new URL(firstUrl).searchParams.get('token');

    const stored = await PasswordReset.find({ userId: user._id });
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).not.toBe(rawToken1);
    expect(stored[0].tokenHash).toBe(crypto.createHash('sha256').update(rawToken1).digest('hex'));

    // Second request invalidates first token
    await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice@test.com' });

    const storedAfter = await PasswordReset.find({ userId: user._id });
    expect(storedAfter).toHaveLength(1);
  });

  test('3 & 4. valid token works once; reuse, expired, made-up, and parallel race return 400', async () => {
    const user = await createUser('alice3@test.com');

    await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice3@test.com' });

    const rawToken = new URL(sendPasswordResetEmailMock.mock.calls[0][1]).searchParams.get('token');

    // Parallel race: 2 requests with same token -> exactly 1 succeeds
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/auth/reset-password')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ token: rawToken, password: 'NewStrongPassword123!' }),
      request(app)
        .post('/api/auth/reset-password')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ token: rawToken, password: 'NewStrongPassword123!' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 400]);

    // Reuse returns 400 with same message
    const reuse = await request(app)
      .post('/api/auth/reset-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ token: rawToken, password: 'AnotherPassword123!' });
    expect(reuse.status).toBe(400);

    // Made-up token returns 400 with same message
    const fake = await request(app)
      .post('/api/auth/reset-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ token: 'made-up-token', password: 'AnotherPassword123!' });
    expect(fake.status).toBe(400);
    expect(reuse.body.error).toBe(fake.body.error);

    // Expired token returns 400 with same message
    const expToken = 'expired-raw-token';
    await PasswordReset.create({
      userId: user._id,
      tokenHash: crypto.createHash('sha256').update(expToken).digest('hex'),
      expiresAt: new Date(Date.now() - 1000),
    });
    const expRes = await request(app)
      .post('/api/auth/reset-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ token: expToken, password: 'AnotherPassword123!' });
    expect(expRes.status).toBe(400);
    expect(expRes.body.error).toBe(fake.body.error);
  });

  test('5 & 9. reset kills old sessions, updates password, and writes exactly one password_reset audit entry', async () => {
    await createUser('alice5@test.com', 'OldPassword123!');

    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice5@test.com', password: 'OldPassword123!' });

    expect((await agent.get('/api/auth/me')).status).toBe(200);

    // Wait >1s so passwordChangedAt > jwt.iat (1s resolution)
    await new Promise((r) => setTimeout(r, 1100));

    await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice5@test.com' });

    const rawToken = new URL(sendPasswordResetEmailMock.mock.calls[0][1]).searchParams.get('token');

    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ token: rawToken, password: 'BrandNewPassword123!' });
    expect(resetRes.status).toBe(200);

    // Old session cookie now returns 401
    expect((await agent.get('/api/auth/me')).status).toBe(401);

    // Old password fails, new password works
    expect(
      (
        await request(app)
          .post('/api/auth/login')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ email: 'alice5@test.com', password: 'OldPassword123!' })
      ).status
    ).toBe(401);

    expect(
      (
        await request(app)
          .post('/api/auth/login')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ email: 'alice5@test.com', password: 'BrandNewPassword123!' })
      ).status
    ).toBe(200);

    const resetAudits = await AuditLog.find({ action: 'password_reset' });
    expect(resetAudits).toHaveLength(1);
  });

  test('6. weak password, same-as-old password, and NoSQL injection are rejected', async () => {
    await createUser('alice6@test.com', 'OldPassword123!');
    await request(app)
      .post('/api/auth/forgot-password')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'alice6@test.com' });
    const rawToken = new URL(sendPasswordResetEmailMock.mock.calls[0][1]).searchParams.get('token');

    expect(
      (
        await request(app)
          .post('/api/auth/reset-password')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ token: rawToken, password: 'short' })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post('/api/auth/reset-password')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ token: rawToken, password: 'OldPassword123!' })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post('/api/auth/forgot-password')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ email: { $ne: null } })
      ).status
    ).toBe(400);
  });
});
