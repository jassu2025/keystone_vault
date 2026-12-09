import crypto from 'crypto';
import { env } from '../config/env.js';
import { AuditLog } from '../models/AuditLog.js';
import { AuditChainHead } from '../models/AuditChainHead.js';
import { getAuditAnchor } from './auditAnchor.js';

export const GENESIS_HASH = '0'.repeat(64);

export function serializeAuditEntry({
  seq,
  actorId,
  action,
  outcome = 'allow',
  documentId = null,
  attemptedDocumentId = null,
  targetUserId = null,
  ts,
  prevHash,
}) {
  return JSON.stringify([
    1,
    seq,
    actorId ? String(actorId) : null,
    action,
    outcome,
    documentId ? String(documentId) : null,
    attemptedDocumentId ? String(attemptedDocumentId) : null,
    targetUserId ? String(targetUserId) : null,
    new Date(ts).toISOString(),
    prevHash,
  ]);
}

export function computeAuditHash(fields) {
  const payload = serializeAuditEntry(fields);
  return crypto.createHmac('sha256', env.auditHmacSecret).update(payload).digest('hex');
}

let auditQueue = Promise.resolve();

export function recordAudit({
  actorId = null,
  action,
  outcome = 'allow',
  documentId = null,
  attemptedDocumentId = null,
  targetUserId = null,
  session = null,
  anchor = getAuditAnchor(),
}) {
  const run = async () => {
    const head = await AuditChainHead.findOneAndUpdate(
      { _id: 'audit' },
      { $inc: { seq: 1 } },
      { upsert: true, new: true, session }
    );
    const seq = head.seq;

    let prevHash = GENESIS_HASH;
    if (seq > 1) {
      const prevEntry = await AuditLog.findOne({ seq: seq - 1 }).session(session).lean();
      if (!prevEntry) {
        throw new Error(`Audit chain broken: missing seq ${seq - 1}`);
      }
      prevHash = prevEntry.hash;
    }

    const ts = new Date();
    const hash = computeAuditHash({
      seq,
      actorId,
      action,
      outcome,
      documentId,
      attemptedDocumentId,
      targetUserId,
      ts,
      prevHash,
    });

    const created = await AuditLog.append(
      {
        seq,
        actorId,
        action,
        outcome,
        documentId,
        attemptedDocumentId,
        targetUserId,
        ts,
        prevHash,
        hash,
      },
      session
    );

    if (anchor && seq % env.auditAnchorInterval === 0) {
      await anchor.writeCheckpoint({ seq, rowHash: hash, ts: ts.toISOString() });
    }

    return created;
  };

  const next = auditQueue.then(run, run);
  auditQueue = next.catch(() => {});
  return next;
}

export async function verifyAuditChain({ documentId = null, anchor = getAuditAnchor() } = {}) {
  const cursor = AuditLog.find().sort({ seq: 1 }).lean().cursor();

  let expectedSeq = 1;
  let expectedPrevHash = GENESIS_HASH;
  let count = 0;
  let entriesForThisDocument = 0;
  let checkedThroughSeq = 0;
  let lastHash = GENESIS_HASH;

  const checkpoint = anchor ? await anchor.readLatestCheckpoint() : null;
  let anchoredHashAtSeq = null;

  for await (const entry of cursor) {
    count += 1;
    if (documentId && entry.documentId && String(entry.documentId) === String(documentId)) {
      entriesForThisDocument += 1;
    }

    if (entry.seq !== expectedSeq) {
      return {
        valid: false,
        count,
        entriesForThisDocument,
        checkedThroughSeq,
        brokenSeq: entry.seq,
        brokenId: String(entry._id),
        reason: 'gap',
        anchorStatus: checkpoint ? 'unchecked' : 'none',
      };
    }

    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        count,
        entriesForThisDocument,
        checkedThroughSeq,
        brokenSeq: entry.seq,
        brokenId: String(entry._id),
        reason: 'prevHash',
        anchorStatus: checkpoint ? 'unchecked' : 'none',
      };
    }

    const expectedHash = computeAuditHash({
      seq: entry.seq,
      actorId: entry.actorId,
      action: entry.action,
      outcome: entry.outcome,
      documentId: entry.documentId,
      attemptedDocumentId: entry.attemptedDocumentId,
      targetUserId: entry.targetUserId,
      ts: entry.ts,
      prevHash: entry.prevHash,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        count,
        entriesForThisDocument,
        checkedThroughSeq,
        brokenSeq: entry.seq,
        brokenId: String(entry._id),
        reason: 'rowHash',
        anchorStatus: checkpoint ? 'unchecked' : 'none',
      };
    }

    if (checkpoint && entry.seq === checkpoint.seq) {
      anchoredHashAtSeq = entry.hash;
    }

    checkedThroughSeq = entry.seq;
    lastHash = entry.hash;
    expectedPrevHash = entry.hash;
    expectedSeq += 1;
  }

  if (checkpoint) {
    if (checkedThroughSeq < checkpoint.seq || anchoredHashAtSeq !== checkpoint.rowHash) {
      return {
        valid: false,
        count,
        entriesForThisDocument,
        checkedThroughSeq,
        brokenSeq: checkpoint.seq,
        reason: 'anchor mismatch',
        anchorStatus: 'mismatch',
      };
    }
  }

  return {
    valid: true,
    count,
    entriesForThisDocument,
    checkedThroughSeq,
    lastHash,
    anchorStatus: checkpoint ? 'ok' : 'none',
  };
}
