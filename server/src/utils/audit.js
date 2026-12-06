import crypto from 'crypto';
import { AuditLog } from '../models/AuditLog.js';

export const GENESIS_HASH = '0'.repeat(64);

export function computeAuditHash({ actorId, action, documentId, targetUserId, timestamp, prevHash }) {
  const payload = JSON.stringify({
    actorId: String(actorId),
    action,
    documentId: documentId ? String(documentId) : null,
    targetUserId: targetUserId ? String(targetUserId) : null,
    timestamp: new Date(timestamp).toISOString(),
    prevHash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

let auditQueue = Promise.resolve();

export function recordAudit({ actorId, action, documentId = null, targetUserId = null }) {
  const run = async () => {
    const lastEntry = await AuditLog.findOne().sort({ _id: -1 }).lean();
    const prevHash = lastEntry ? lastEntry.hash : GENESIS_HASH;
    const timestamp = new Date();

    const hash = computeAuditHash({
      actorId,
      action,
      documentId,
      targetUserId,
      timestamp,
      prevHash,
    });

    return AuditLog.create({
      actorId,
      action,
      documentId,
      targetUserId,
      timestamp,
      prevHash,
      hash,
    });
  };

  const next = auditQueue.then(run, run);
  auditQueue = next.catch(() => {});
  return next;
}

export async function verifyAuditChain() {
  const entries = await AuditLog.find().sort({ _id: 1 }).lean();
  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        count: entries.length,
        brokenIndex: i,
        brokenId: String(entry._id),
        reason: 'prevHash mismatch',
      };
    }

    const expectedHash = computeAuditHash({
      actorId: entry.actorId,
      action: entry.action,
      documentId: entry.documentId,
      targetUserId: entry.targetUserId,
      timestamp: entry.timestamp,
      prevHash: entry.prevHash,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        count: entries.length,
        brokenIndex: i,
        brokenId: String(entry._id),
        reason: 'hash mismatch (entry tampered)',
      };
    }

    expectedPrevHash = entry.hash;
  }

  return {
    valid: true,
    count: entries.length,
  };
}
