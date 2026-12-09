import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-secret-key-for-keystone-vault-unit-tests';
process.env.AUDIT_HMAC_SECRET = 'test-audit-hmac-secret-key-at-least-32-chars';
process.env.MONGODB_URI = 'mongodb://localhost:27017/keystone_vault_test_placeholder';
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Document } = await import('../src/models/Document.js');
const { Share } = await import('../src/models/Share.js');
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
  await Promise.all([
    User.deleteMany({}),
    Document.deleteMany({}),
    Share.deleteMany({}),
    AuditLog.collection.deleteMany({}),
    mongoose.connection.db.collection('auditchainheads').deleteMany({}),
  ]);
});

async function createAgentUser({ name, email, password = 'StrongPassword123!', role = 'user' }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role });
  const agent = request.agent(app);
  await agent
    .post('/api/auth/login')
    .set('X-Requested-With', 'XMLHttpRequest')
    .send({ email, password });
  return { agent, user };
}

describe('Keystone Vault Security & Access Control', () => {
  test('User B cannot see User A documents; malformed IDs also return 404; gridFsId is never exposed', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });

    const uploadRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Secret Plan')
      .attach('file', Buffer.from('top secret'), { filename: 'secret.txt', contentType: 'text/plain' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.document.gridFsId).toBeUndefined();
    const docId = uploadRes.body.document.id;

    expect((await bob.get(`/api/documents/${docId}`)).status).toBe(404);
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(404);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(404);
    expect((await bob.get('/api/documents/not-a-valid-id')).status).toBe(404);
  });

  test('View user can view with security headers but cannot download; revoke kills URL immediately', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob, user: bobUser } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });

    const uploadRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Report')
      .attach('file', Buffer.from('hello vault'), { filename: 'report.txt', contentType: 'text/plain' });

    const docId = uploadRes.body.document.id;

    const shareRes = await alice
      .post(`/api/documents/${docId}/share`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'bob@test.com', permission: 'view' });
    expect(shareRes.status).toBe(200);

    const viewRes = await bob.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['cache-control']).toContain('no-store');
    expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(viewRes.headers['content-security-policy']).toContain('sandbox');
    expect(viewRes.headers['content-disposition']).toContain('inline');

    const dlRes = await bob.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(404);
    expect(dlRes.headers['cache-control']).toBe('no-store');

    const revokeRes = await alice
      .delete(`/api/documents/${docId}/share/${bobUser._id}`)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(revokeRes.status).toBe(200);

    const viewAfterRevoke = await bob.get(`/api/documents/${docId}/view`);
    expect(viewAfterRevoke.status).toBe(404);
  });

  test('Non-owner cannot share, revoke, or delete; Admin cannot view/download unless shared', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob, user: bobUser } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });
    const { agent: admin } = await createAgentUser({
      name: 'Admin',
      email: 'admin@test.com',
      role: 'admin',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Private')
      .attach('file', Buffer.from('data'), { filename: 'data.txt', contentType: 'text/plain' });
    const docId = uploadRes.body.document.id;

    expect(
      (
        await bob
          .post(`/api/documents/${docId}/share`)
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ email: 'bob@test.com', permission: 'download' })
      ).status
    ).toBe(404);

    expect(
      (await bob.delete(`/api/documents/${docId}/share/${bobUser._id}`).set('X-Requested-With', 'XMLHttpRequest'))
        .status
    ).toBe(404);

    expect((await bob.delete(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);

    // Admin can read audit log, but cannot view or download unshared file
    expect((await admin.get(`/api/documents/${docId}/audit`)).status).toBe(200);
    expect((await admin.get(`/api/documents/${docId}/view`)).status).toBe(404);
    expect((await admin.get(`/api/documents/${docId}/download`)).status).toBe(404);
  });

  test('Each action writes exactly one audit entry, and tampering breaks verify', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: admin } = await createAgentUser({
      name: 'Admin',
      email: 'admin@test.com',
      role: 'admin',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Audited')
      .attach('file', Buffer.from('audit me'), { filename: 'audit.txt', contentType: 'text/plain' });
    const docId = uploadRes.body.document.id;

    await alice.get(`/api/documents/${docId}/view`);
    await alice.get(`/api/documents/${docId}/download`);

    const docAudits = await AuditLog.find({ documentId: docId }).sort({ _id: 1 });
    expect(docAudits.map((a) => a.action)).toEqual(['upload', 'view', 'download']);

    // Non-admin cannot verify
    expect((await alice.get('/api/admin/audit/verify')).status).toBe(404);

    // Admin verify passes before tampering
    const validRes = await admin.get('/api/admin/audit/verify');
    expect(validRes.status).toBe(200);
    expect(validRes.body.valid).toBe(true);

    // Tamper directly in MongoDB collection
    await AuditLog.collection.updateOne({ _id: docAudits[1]._id }, { $set: { action: 'delete' } });

    const brokenRes = await admin.get('/api/admin/audit/verify');
    expect(brokenRes.status).toBe(200);
    expect(brokenRes.body.valid).toBe(false);
    expect(brokenRes.body.brokenId).toBe(String(docAudits[1]._id));
  });

  test('Audit endpoint supports pagination, enforces max limit, rejects invalid params, and preserves isolation', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });

    const uploadRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Paginated')
      .attach('file', Buffer.from('page me'), { filename: 'page.txt', contentType: 'text/plain' });
    const docId = uploadRes.body.document.id;

    for (let i = 0; i < 4; i += 1) {
      await alice.get(`/api/documents/${docId}/view`);
    }

    // Default pagination (page=1, limit=10)
    const defRes = await alice.get(`/api/documents/${docId}/audit`);
    expect(defRes.status).toBe(200);
    expect(defRes.body.audit).toHaveLength(5);
    expect(defRes.body.pagination).toEqual({ total: 5, page: 1, limit: 10, totalPages: 1 });

    // Custom page & limit (final page has 1 item)
    const p2Res = await alice.get(`/api/documents/${docId}/audit?page=2&limit=4`);
    expect(p2Res.status).toBe(200);
    expect(p2Res.body.audit).toHaveLength(1);
    expect(p2Res.body.pagination).toEqual({ total: 5, page: 2, limit: 4, totalPages: 2 });

    // Empty page beyond totalPages
    const p3Res = await alice.get(`/api/documents/${docId}/audit?page=3&limit=4`);
    expect(p3Res.status).toBe(200);
    expect(p3Res.body.audit).toEqual([]);

    // Max limit clamped to 100
    const maxRes = await alice.get(`/api/documents/${docId}/audit?limit=500`);
    expect(maxRes.status).toBe(200);
    expect(maxRes.body.pagination.limit).toBe(100);

    // Invalid page / limit -> 400
    expect((await alice.get(`/api/documents/${docId}/audit?page=0`)).status).toBe(400);
    expect((await alice.get(`/api/documents/${docId}/audit?limit=-5`)).status).toBe(400);
    expect((await alice.get(`/api/documents/${docId}/audit?page=abc`)).status).toBe(400);

    // Unauthorized user -> 404
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(404);
  });

  test('System-wide admin audit endpoint: access, pagination, filters, and hash-chain integrity', async () => {
    const alice = request.agent(app);
    await alice.post('/api/auth/signup').set('X-Requested-With', 'keystone').send({
      name: 'Alice',
      email: 'alice-sys@example.com',
      password: 'Password123!',
    });

    const adminUser = await User.create({
      name: 'Admin',
      email: 'admin-sys@example.com',
      passwordHash: await bcrypt.hash('AdminPassword123!', 12),
      role: 'admin',
    });
    const admin = request.agent(app);
    await admin.post('/api/auth/login').set('X-Requested-With', 'keystone').send({
      email: 'admin-sys@example.com',
      password: 'AdminPassword123!',
    });

    // Ordinary user gets 403
    const nonAdminRes = await alice.get('/api/admin/audit');
    expect(nonAdminRes.status).toBe(403);

    // Create some audit entries via upload + view
    const upRes = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'keystone')
      .field('title', 'System Audit Doc')
      .attach('file', Buffer.from('hello world'), 'hello.txt');
    expect(upRes.status).toBe(201);
    const docId = upRes.body.document.id;
    await alice.get(`/api/documents/${docId}/view`);

    // Admin retrieves system-wide audit entries with default pagination
    const listRes = await admin.get('/api/admin/audit');
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.audit)).toBe(true);
    expect(listRes.body.audit.length).toBeGreaterThanOrEqual(3);
    expect(listRes.body.pagination.page).toBe(1);
    expect(listRes.body.pagination.limit).toBe(10);

    // No sensitive fields exposed
    const serialized = JSON.stringify(listRes.body.audit);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('tokenHash');

    // Pagination works
    const p2Res = await admin.get('/api/admin/audit?page=2&limit=2');
    expect(p2Res.status).toBe(200);
    expect(p2Res.body.audit).toHaveLength(1);
    expect(p2Res.body.pagination.page).toBe(2);
    expect(p2Res.body.pagination.limit).toBe(2);

    // Action filter works
    const uploadFilterRes = await admin.get('/api/admin/audit?action=upload');
    expect(uploadFilterRes.status).toBe(200);
    expect(uploadFilterRes.body.audit.length).toBeGreaterThanOrEqual(1);
    expect(uploadFilterRes.body.audit.every((e) => e.action === 'upload')).toBe(true);

    // Invalid filter / pagination values -> 400
    expect((await admin.get('/api/admin/audit?limit=101')).status).toBe(400);
    expect((await admin.get('/api/admin/audit?action=invalid_action')).status).toBe(400);
    expect((await admin.get('/api/admin/audit?actor=not-an-id')).status).toBe(400);

    // Hash-chain verification remains valid across full history
    const verifyRes = await admin.get('/api/admin/audit/verify');
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);
    expect(adminUser._id).toBeDefined();
  });
});
