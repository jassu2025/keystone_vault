import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-secret-key-for-keystone-vault-unit-tests';
process.env.AUDIT_HMAC_SECRET = 'test-audit-hmac-secret-key-at-least-32-chars';
process.env.MONGODB_URI = 'mongodb://localhost:27017/keystone_vault_test_placeholder';
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');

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
  await User.deleteMany({});
});

describe('Auth API', () => {
  const validUser = {
    name: 'Alice Tester',
    email: 'alice@example.com',
    password: 'StrongPassword123!',
  };

  test('POST /api/auth/signup creates a user and sets httpOnly cookie', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Alice Tester',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain('kv_session=');
    expect(cookies[0]).toContain('HttpOnly');
    expect(cookies[0]).toContain('SameSite=Strict');
  });

  test('POST /api/auth/signup rejects duplicate email', async () => {
    await request(app).post('/api/auth/signup').set('X-Requested-With', 'XMLHttpRequest').send(validUser);
    const res = await request(app)
      .post('/api/auth/signup')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send(validUser);

    expect(res.status).toBe(409);
  });

  test('POST /api/auth/signup ignores role in request body (mass assignment)', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ ...validUser, role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');

    const dbUser = await User.findOne({ email: validUser.email });
    expect(dbUser.role).toBe('user');
  });

  test('POST /api/auth/login succeeds with valid credentials', async () => {
    await request(app).post('/api/auth/signup').set('X-Requested-With', 'XMLHttpRequest').send(validUser);

    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        email: validUser.email,
        password: validUser.password,
      });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(validUser.email);
    expect(res.headers['set-cookie'][0]).toContain('kv_session=');
  });

  test('POST /api/auth/login fails with wrong password', async () => {
    await request(app).post('/api/auth/signup').send(validUser);

    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        email: validUser.email,
        password: 'WrongPassword123!',
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  test('POST /api/auth/login rejects NoSQL injection objects', async () => {
    await request(app).post('/api/auth/signup').send(validUser);

    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        email: { $ne: null },
        password: { $ne: null },
      });

    expect(res.status).toBe(400);
  });

  test('GET /api/auth/me without cookie returns 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me after logout returns 401', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/signup').set('X-Requested-With', 'XMLHttpRequest').send(validUser);

    const meBefore = await agent.get('/api/auth/me');
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.user.email).toBe(validUser.email);

    const logoutRes = await agent.post('/api/auth/logout').set('X-Requested-With', 'XMLHttpRequest');
    expect(logoutRes.status).toBe(200);

    const meAfter = await agent.get('/api/auth/me');
    expect(meAfter.status).toBe(401);
  });

  test('POST without X-Requested-With header is rejected with 403', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(res.status).toBe(403);
  });
});
