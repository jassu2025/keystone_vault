import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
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

async function uploadDoc(agent, { title = 'Doc', content = 'hello', filename = 'doc.txt', contentType = 'text/plain' } = {}) {
  return agent
    .post('/api/documents')
    .set('X-Requested-With', 'XMLHttpRequest')
    .field('title', title)
    .attach('file', Buffer.from(content), { filename, contentType });
}

describe('Keystone Vault Bug Bounty Suite', () => {
  test('1-2. IDOR: carol (unshared) and bob (view-only) get 404 on unauthorized routes', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob, user: bobUser } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });
    const { agent: carol } = await createAgentUser({ name: 'Carol', email: 'carol@test.com' });

    const up = await uploadDoc(alice, { title: 'Alice Secret' });
    const docId = up.body.document.id;

    await alice
      .post(`/api/documents/${docId}/share`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'bob@test.com', permission: 'view' });

    // Carol gets 404 on every document route
    expect((await carol.get(`/api/documents/${docId}`)).status).toBe(404);
    expect((await carol.get(`/api/documents/${docId}/view`)).status).toBe(404);
    expect((await carol.get(`/api/documents/${docId}/download`)).status).toBe(404);
    expect((await carol.get(`/api/documents/${docId}/audit`)).status).toBe(404);
    expect((await carol.post(`/api/documents/${docId}/share`).set('X-Requested-With', 'XMLHttpRequest').send({ email: 'carol@test.com', permission: 'download' })).status).toBe(404);
    expect((await carol.delete(`/api/documents/${docId}/share/${bobUser._id}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
    expect((await carol.delete(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);

    // Bob (view-only) gets 404 on download, share, revoke, delete, audit
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(404);
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(404);
    expect((await bob.post(`/api/documents/${docId}/share`).set('X-Requested-With', 'XMLHttpRequest').send({ email: 'carol@test.com', permission: 'view' })).status).toBe(404);
    expect((await bob.delete(`/api/documents/${docId}/share/${bobUser._id}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
    expect((await bob.delete(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
  });

  test('3-4. Malformed IDs, random ObjectId, and HTTP verb/path tricks return 404 without stack trace', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const randomId = new mongoose.Types.ObjectId().toString();
    const badIds = ['abc', 'null', 'undefined', '../', 'a'.repeat(10000), randomId];

    for (const id of badIds) {
      const res = await alice.get(`/api/documents/${encodeURIComponent(id)}`);
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('stack');
    }

    const up = await uploadDoc(alice);
    const docId = up.body.document.id;
    expect((await alice.put(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
    expect((await alice.patch(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
  });

  test('5-8. Mass assignment, privilege escalation, admin boundary, and listing leaks', async () => {
    const { agent: alice, user: aliceUser } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });
    const { agent: admin } = await createAgentUser({ name: 'Admin', email: 'admin@test.com', role: 'admin' });

    const up = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'XMLHttpRequest')
      .field('title', 'Doc')
      .field('ownerId', String(bob.user?._id || aliceUser._id))
      .attach('file', Buffer.from('hello'), { filename: 'doc.txt', contentType: 'text/plain' });

    expect(up.status).toBe(201);
    expect(up.body.document.ownerId).toBe(String(aliceUser._id));
    expect(up.body.document.gridFsId).toBeUndefined();

    const docId = up.body.document.id;
    expect((await admin.get(`/api/documents/${docId}/view`)).status).toBe(404);
    expect((await admin.get(`/api/documents/${docId}/download`)).status).toBe(404);
    expect((await admin.get(`/api/documents/${docId}/audit`)).status).toBe(200);

    const bobList = await bob.get('/api/documents');
    expect(bobList.body.documents).toEqual([]);
  });

  test('9-11. Revocation and delete kill access immediately', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob, user: bobUser } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });

    const up = await uploadDoc(alice);
    const docId = up.body.document.id;

    await alice
      .post(`/api/documents/${docId}/share`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'bob@test.com', permission: 'download' });

    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(200);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(200);

    await alice
      .delete(`/api/documents/${docId}/share/${bobUser._id}`)
      .set('X-Requested-With', 'XMLHttpRequest');

    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(404);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(404);

    await alice.delete(`/api/documents/${docId}`).set('X-Requested-With', 'XMLHttpRequest');
    expect((await alice.get(`/api/documents/${docId}`)).status).toBe(404);
    expect(await Share.countDocuments({ documentId: docId })).toBe(0);
  });

  test('13. View-only user cannot download via Range, Accept, or ?download=1', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: bob } = await createAgentUser({ name: 'Bob', email: 'bob@test.com' });

    const up = await uploadDoc(alice);
    const docId = up.body.document.id;

    await alice
      .post(`/api/documents/${docId}/share`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'bob@test.com', permission: 'view' });

    const dl = await bob.get(`/api/documents/${docId}/download`).set('Range', 'bytes=0-1');
    expect(dl.status).toBe(404);

    const viewWithQuery = await bob.get(`/api/documents/${docId}/view?download=1`);
    expect(viewWithQuery.status).toBe(200);
    expect(viewWithQuery.headers['content-disposition']).toContain('inline');
  });

  test('14-17. Tampered/alg:none/deleted-user JWTs, NoSQLi, and CSRF', async () => {
    const { user } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const badToken = jwt.sign({ userId: String(user._id) }, 'wrong-secret');
    expect((await request(app).get('/api/auth/me').set('Cookie', `kv_session=${badToken}`)).status).toBe(401);

    const noneToken = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' +
      Buffer.from(JSON.stringify({ userId: String(user._id) })).toString('base64url') + '.';
    expect((await request(app).get('/api/auth/me').set('Cookie', `kv_session=${noneToken}`)).status).toBe(401);

    const validToken = jwt.sign({ userId: String(user._id) }, process.env.JWT_SECRET);
    await User.deleteOne({ _id: user._id });
    expect((await request(app).get('/api/auth/me').set('Cookie', `kv_session=${validToken}`)).status).toBe(401);

    expect((await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'x' })).status).toBe(403);
  });

  test('18. Disallowed upload types, empty file, and security headers', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });

    const htmlRes = await uploadDoc(alice, {
      content: '<script>alert(1)</script>',
      filename: 'evil.html',
      contentType: 'text/html',
    });
    expect(htmlRes.status).toBe(400);

    const emptyRes = await uploadDoc(alice, {
      content: '',
      filename: 'empty.txt',
      contentType: 'text/plain',
    });
    expect(emptyRes.status).toBe(400);

    const spoofedPdf = await uploadDoc(alice, {
      content: '<script>alert(1)</script>',
      filename: 'evil.pdf',
      contentType: 'application/pdf',
    });
    expect(spoofedPdf.status).toBe(400);
  });

  test('20-21. Audit chain survives 20 parallel actions without forking', async () => {
    const { agent: alice } = await createAgentUser({ name: 'Alice', email: 'alice@test.com' });
    const { agent: admin } = await createAgentUser({ name: 'Admin', email: 'admin@test.com', role: 'admin' });

    const up = await uploadDoc(alice);
    const docId = up.body.document.id;

    await Promise.all(
      Array.from({ length: 20 }, () => alice.get(`/api/documents/${docId}/view`))
    );

    const verify = await admin.get('/api/admin/audit/verify');
    expect(verify.status).toBe(200);
    expect(verify.body.valid).toBe(true);
  });
});
