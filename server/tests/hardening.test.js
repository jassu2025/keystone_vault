import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-secret-key-for-keystone-vault-unit-tests';
process.env.AUDIT_HMAC_SECRET = 'test-audit-hmac-secret-key-at-least-32-chars';

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { AuditLog } = await import('../src/models/AuditLog.js');
const { recordAudit, verifyAuditChain } = await import('../src/utils/audit.js');
const { FileAuditAnchor } = await import('../src/utils/auditAnchor.js');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
});

describe('G3 & G5 Hardening', () => {
  test('G3: view-level grantee receives watermarked preview, never original bytes or Range 206', async () => {
    const alice = request.agent(app);
    await alice.post('/api/auth/signup').set('X-Requested-With', 'keystone').send({
      name: 'Alice',
      email: 'alice-g3@example.com',
      password: 'Password123!',
    });

    const bob = request.agent(app);
    await bob.post('/api/auth/signup').set('X-Requested-With', 'keystone').send({
      name: 'Bob',
      email: 'bob-g3@example.com',
      password: 'Password123!',
    });

    // Upload a PNG image
    const pngBuf = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 0, g: 229, b: 160 } },
    })
      .png()
      .toBuffer();

    const upImg = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'keystone')
      .field('title', 'Secret Image')
      .attach('file', pngBuf, 'secret.png');
    expect(upImg.status).toBe(201);
    const imgId = upImg.body.document.id;

    await alice
      .post(`/api/documents/${imgId}/share`)
      .set('X-Requested-With', 'keystone')
      .send({ email: 'bob-g3@example.com', permission: 'view' });

    const viewImg = await bob.get(`/api/documents/${imgId}/view`);
    expect(viewImg.status).toBe(200);
    expect(viewImg.headers['content-type']).toBe('image/jpeg');
    expect(viewImg.headers['cache-control']).toBe('no-store, private');
    expect(viewImg.headers['content-disposition']).toBe('inline');
    expect(Buffer.compare(viewImg.body, pngBuf)).not.toBe(0);

    // Range request rejected for preview
    const rangeRes = await bob
      .get(`/api/documents/${imgId}/view`)
      .set('Range', 'bytes=0-10');
    expect(rangeRes.status).toBe(416);

    // Owner still gets original PNG
    const ownerView = await alice.get(`/api/documents/${imgId}/view`);
    expect(ownerView.status).toBe(200);
    expect(ownerView.headers['content-type']).toBe('image/png');
  });

  test('G5: ts tampering, tail truncation against anchor, 50-way concurrency, and immutability hooks', async () => {
    const anchorPath = path.join(os.tmpdir(), `kv-anchor-${Date.now()}.jsonl`);
    const anchor = new FileAuditAnchor(anchorPath);

    try {
      // 50 parallel recordAudit calls
      await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          recordAudit({
            actorId: new mongoose.Types.ObjectId(),
            action: 'view',
            attemptedDocumentId: `doc-${i}`,
            anchor,
          })
        )
      );

      const entries = await AuditLog.find().sort({ seq: 1 }).lean();
      expect(entries).toHaveLength(50);
      expect(entries.map((e) => e.seq)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));

      const ok = await verifyAuditChain({ anchor });
      expect(ok.valid).toBe(true);
      expect(ok.checkedThroughSeq).toBe(50);
      expect(ok.anchorStatus).toBe('ok');

      // Immutability hooks block mutations
      await expect(AuditLog.updateOne({ seq: 1 }, { $set: { action: 'delete' } })).rejects.toThrow();
      await expect(AuditLog.deleteOne({ seq: 1 })).rejects.toThrow();
      await expect(AuditLog.findOneAndUpdate({ seq: 1 }, { $set: { action: 'delete' } })).rejects.toThrow();
      await expect(AuditLog.findOneAndDelete({ seq: 1 })).rejects.toThrow();
      await expect(AuditLog.insertMany([{ seq: 99 }])).rejects.toThrow();

      // Tail truncation detected by anchor
      await AuditLog.collection.deleteOne({ seq: 50 });
      const truncated = await verifyAuditChain({ anchor });
      expect(truncated.valid).toBe(false);
      expect(truncated.reason).toBe('anchor mismatch');

      // Tampering with ts detected by rowHash
      await AuditLog.collection.updateOne({ seq: 1 }, { $set: { ts: new Date(0) } });
      const tampered = await verifyAuditChain({ anchor });
      expect(tampered.valid).toBe(false);
      expect(tampered.brokenSeq).toBe(1);
      expect(tampered.reason).toBe('rowHash');
    } finally {
      if (fs.existsSync(anchorPath)) fs.unlinkSync(anchorPath);
    }
  });

  test('G5: per-document /audit/verify returns scoped summary for owner and 404 for stranger', async () => {
    const alice = request.agent(app);
    await alice.post('/api/auth/signup').set('X-Requested-With', 'keystone').send({
      name: 'Alice',
      email: 'alice-verify@example.com',
      password: 'Password123!',
    });
    const bob = request.agent(app);
    await bob.post('/api/auth/signup').set('X-Requested-With', 'keystone').send({
      name: 'Bob',
      email: 'bob-verify@example.com',
      password: 'Password123!',
    });

    const up = await alice
      .post('/api/documents')
      .set('X-Requested-With', 'keystone')
      .field('title', 'Verify Doc')
      .attach('file', Buffer.from('hello'), 'hello.txt');
    const docId = up.body.document.id;

    const ownerRes = await alice.get(`/api/documents/${docId}/audit/verify`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body).toEqual({
      valid: true,
      entriesForThisDocument: 1,
      checkedThroughSeq: expect.any(Number),
    });

    const strangerRes = await bob.get(`/api/documents/${docId}/audit/verify`);
    expect(strangerRes.status).toBe(404);
  });
});
