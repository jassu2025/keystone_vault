import mongoose from 'mongoose';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';

/**
 * Central server-side authorization helper for all document routes.
 * Never trusts client claims; always queries the database.
 */
export async function getAccess(user, documentId) {
  if (!user || !documentId || !mongoose.Types.ObjectId.isValid(documentId)) {
    return { allowed: false };
  }

  const doc = await Document.findById(documentId);
  if (!doc) {
    return { allowed: false };
  }

  const isOwner = String(doc.ownerId) === String(user._id);
  if (isOwner) {
    return {
      allowed: true,
      doc,
      role: 'owner',
      canView: true,
      canDownload: true,
      canShare: true,
      canRevoke: true,
      canDelete: true,
      canReadAudit: true,
      representation: 'original',
    };
  }

  const share = await Share.findOne({ documentId: doc._id, userId: user._id });

  if (user.role === 'admin') {
    return {
      allowed: true,
      doc,
      role: 'admin',
      canView: Boolean(share),
      canDownload: share?.permission === 'download',
      canShare: true,
      canRevoke: true,
      canDelete: true,
      canReadAudit: true,
      representation: share?.permission === 'download' ? 'original' : 'preview',
    };
  }

  if (!share) {
    return { allowed: false };
  }

  return {
    allowed: true,
    doc,
    role: share.permission,
    canView: true,
    canDownload: share.permission === 'download',
    canShare: false,
    canRevoke: false,
    canDelete: false,
    canReadAudit: false,
    representation: share.permission === 'download' ? 'original' : 'preview',
  };
}
