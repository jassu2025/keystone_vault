import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authRequired } from '../middleware/authRequired.js';
import { validate } from '../middleware/validate.js';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { getAccess } from '../utils/access.js';
import { renderWatermarkedPreview, streamToBuffer } from '../utils/preview.js';
import { recordAudit, verifyAuditChain } from '../utils/audit.js';
import { deleteFromGridFS, openGridFSDownloadStream, uploadBufferToGridFS } from '../utils/gridfs.js';
import { hasValidMagicBytes } from '../utils/magicBytes.js';

const router = express.Router();

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Unsupported file type. Allowed: pdf, png, jpg, txt');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const shareSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  permission: z.enum(['view', 'download']),
});

function sanitizeDoc(doc) {
  return {
    id: String(doc._id),
    title: doc.title,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    size: doc.size,
    ownerId: String(doc.ownerId),
    createdAt: doc.createdAt,
  };
}

function safeFilename(name) {
  return name.replace(/["\\\r\n]/g, '_');
}

router.post('/', authRequired, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file || req.file.size === 0) {
      return res.status(400).json({ error: 'File is required and cannot be empty' });
    }

    if (!hasValidMagicBytes(req.file.buffer, req.file.mimetype)) {
      return res.status(400).json({ error: 'File content does not match declared file type' });
    }

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle || req.file.originalname;
    if (!title || title.length > 200) {
      return res.status(400).json({ error: 'Title must be between 1 and 200 characters' });
    }

    const gridFsId = await uploadBufferToGridFS(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    const doc = await Document.create({
      title,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      gridFsId,
      ownerId: req.user._id,
    });

    await recordAudit({
      actorId: req.user._id,
      action: 'upload',
      documentId: doc._id,
    });

    return res.status(201).json({ document: sanitizeDoc(doc) });
  } catch (err) {
    return next(err);
  }
});

router.get('/', authRequired, async (req, res, next) => {
  try {
    const docs = await Document.find({ ownerId: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json({ documents: docs.map(sanitizeDoc) });
  } catch (err) {
    return next(err);
  }
});

router.get('/shared', authRequired, async (req, res, next) => {
  try {
    const shares = await Share.find({ userId: req.user._id }).sort({ createdAt: -1 });
    const docIds = shares.map((s) => s.documentId);
    const docs = await Document.find({ _id: { $in: docIds } });
    const docMap = new Map(docs.map((d) => [String(d._id), d]));

    const result = shares
      .map((s) => {
        const doc = docMap.get(String(s.documentId));
        if (!doc) return null;
        return {
          ...sanitizeDoc(doc),
          permission: s.permission,
        };
      })
      .filter(Boolean);

    return res.status(200).json({ documents: result });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', authRequired, async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed) {
      return res.status(404).json({ error: 'Document not found' });
    }

    let shares = [];
    if (access.canShare) {
      const shareDocs = await Share.find({ documentId: access.doc._id })
        .populate('userId', 'name email')
        .sort({ createdAt: -1 });
      shares = shareDocs
        .filter((s) => s.userId)
        .map((s) => ({
          userId: String(s.userId._id),
          name: s.userId.name,
          email: s.userId.email,
          permission: s.permission,
          createdAt: s.createdAt,
        }));
    }

    return res.status(200).json({
      document: sanitizeDoc(access.doc),
      access: {
        role: access.role,
        canView: access.canView,
        canDownload: access.canDownload,
        canShare: access.canShare,
        canRevoke: access.canRevoke,
        canDelete: access.canDelete,
        canReadAudit: access.canReadAudit,
      },
      shares,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/view', authRequired, async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, private');
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canView) {
      return res.status(404).json({ error: 'Document not found' });
    }

    await recordAudit({
      actorId: req.user._id,
      action: 'view',
      documentId: access.doc._id,
    });

    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (access.representation === 'preview') {
      if (req.headers.range) {
        return res.status(416).json({ error: 'Range requests are not supported for previews' });
      }
      const stream = openGridFSDownloadStream(access.doc.gridFsId);
      const buffer = await streamToBuffer(stream);
      const preview = await renderWatermarkedPreview({
        buffer,
        mimeType: access.doc.mimeType,
        viewerEmail: req.user.email,
        title: access.doc.title,
      });
      res.setHeader(
        'Content-Security-Policy',
        preview.contentType.startsWith('text/html')
          ? "default-src 'none'; style-src 'unsafe-inline'; sandbox"
          : "default-src 'none'; sandbox"
      );
      res.setHeader('Content-Type', preview.contentType);
      res.setHeader('Content-Disposition', 'inline');
      return res.status(200).send(preview.body);
    }

    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', access.doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFilename(access.doc.originalName)}"`
    );

    const stream = openGridFSDownloadStream(access.doc.gridFsId);
    stream.on('error', next);
    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/download', authRequired, async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canDownload) {
      return res.status(404).json({ error: 'Document not found' });
    }

    await recordAudit({
      actorId: req.user._id,
      action: 'download',
      documentId: access.doc._id,
    });

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', access.doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFilename(access.doc.originalName)}"`
    );

    const stream = openGridFSDownloadStream(access.doc.gridFsId);
    stream.on('error', next);
    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/share', authRequired, validate(shareSchema), async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canShare) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const { email, permission } = req.validatedBody;
    const targetUser = await User.findOne({ email }).select('_id name email');
    if (!targetUser) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    if (String(targetUser._id) === String(access.doc.ownerId)) {
      return res.status(400).json({ error: 'Cannot share a document with its owner' });
    }

    await Share.findOneAndUpdate(
      { documentId: access.doc._id, userId: targetUser._id },
      { permission, createdBy: req.user._id },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await recordAudit({
      actorId: req.user._id,
      action: 'share',
      documentId: access.doc._id,
      targetUserId: targetUser._id,
    });

    return res.status(200).json({
      share: {
        userId: String(targetUser._id),
        name: targetUser.name,
        email: targetUser.email,
        permission,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/share/:userId', authRequired, async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canRevoke) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(404).json({ error: 'Share not found' });
    }

    const deleted = await Share.findOneAndDelete({
      documentId: access.doc._id,
      userId: req.params.userId,
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Share not found' });
    }

    await recordAudit({
      actorId: req.user._id,
      action: 'revoke',
      documentId: access.doc._id,
      targetUserId: deleted.userId,
    });

    return res.status(200).json({ message: 'Access revoked' });
  } catch (err) {
    return next(err);
  }
});

const docVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification requests, please try again later.' },
});

router.get('/:id/audit/verify', docVerifyLimiter, authRequired, async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canReadAudit) {
      return res.status(404).json({ error: 'Document not found' });
    }
    const result = await verifyAuditChain({ documentId: access.doc._id });
    return res.status(200).json({
      valid: result.valid,
      entriesForThisDocument: result.entriesForThisDocument,
      checkedThroughSeq: result.checkedThroughSeq,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', authRequired, async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canDelete) {
      return res.status(404).json({ error: 'Document not found' });
    }

    await Share.deleteMany({ documentId: access.doc._id });
    await deleteFromGridFS(access.doc.gridFsId);
    await Document.deleteOne({ _id: access.doc._id });

    await recordAudit({
      actorId: req.user._id,
      action: 'delete',
      documentId: access.doc._id,
    });

    return res.status(200).json({ message: 'Document deleted' });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/audit', authRequired, async (req, res, next) => {
  try {
    const access = await getAccess(req.user, req.params.id);
    if (!access.allowed || !access.canReadAudit) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const rawPage = req.query.page ?? '1';
    const rawLimit = req.query.limit ?? '10';
    const page = Number(rawPage);
    const parsedLimit = Number(rawLimit);

    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(parsedLimit) || parsedLimit < 1) {
      return res.status(400).json({ error: 'Invalid pagination parameters' });
    }

    const limit = Math.min(parsedLimit, 100);
    const filter = { documentId: access.doc._id };

    const [total, entries] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .populate('actorId', 'name email')
        .populate('targetUserId', 'name email')
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return res.status(200).json({
      audit: entries.map((e) => ({
        id: String(e._id),
        action: e.action,
        actor: e.actorId ? { name: e.actorId.name, email: e.actorId.email } : null,
        targetUser: e.targetUserId ? { name: e.targetUserId.name, email: e.targetUserId.email } : null,
        timestamp: e.timestamp,
        prevHash: e.prevHash,
        hash: e.hash,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
