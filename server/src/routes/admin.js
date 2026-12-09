import express from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { authRequired } from '../middleware/authRequired.js';
import { AuditLog } from '../models/AuditLog.js';
import { verifyAuditChain } from '../utils/audit.js';

const router = express.Router();

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification requests, please try again later.' },
});

const ALLOWED_ACTIONS = new Set([
  'login',
  'upload',
  'share',
  'revoke',
  'view',
  'download',
  'delete',
  'password_reset',
  'request_denied',
]);

router.get('/audit', authRequired, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const pageRaw = req.query.page ?? '1';
    const limitRaw = req.query.limit ?? '10';
    const page = Number(pageRaw);
    const limit = Number(limitRaw);

    if (!Number.isInteger(page) || page < 1) {
      return res.status(400).json({ error: 'Invalid page parameter' });
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ error: 'Invalid limit parameter (1-100)' });
    }

    const filter = {};

    if (req.query.action !== undefined && req.query.action !== '') {
      if (typeof req.query.action !== 'string' || !ALLOWED_ACTIONS.has(req.query.action)) {
        return res.status(400).json({ error: 'Invalid action filter' });
      }
      filter.action = req.query.action;
    }

    if (req.query.actor !== undefined && req.query.actor !== '') {
      if (typeof req.query.actor !== 'string' || !mongoose.isValidObjectId(req.query.actor)) {
        return res.status(400).json({ error: 'Invalid actor filter' });
      }
      filter.actorId = req.query.actor;
    }

    if (req.query.from !== undefined && req.query.from !== '' || req.query.to !== undefined && req.query.to !== '') {
      filter.ts = {};
      if (req.query.from !== undefined && req.query.from !== '') {
        const fromDate = new Date(req.query.from);
        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({ error: 'Invalid from date' });
        }
        filter.ts.$gte = fromDate;
      }
      if (req.query.to !== undefined && req.query.to !== '') {
        const toDate = new Date(req.query.to);
        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({ error: 'Invalid to date' });
        }
        filter.ts.$lte = toDate;
      }
    }

    const total = await AuditLog.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const skip = (page - 1) * limit;

    const audit = await AuditLog.find(filter)
      .sort({ _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'email role')
      .select('seq actorId action outcome documentId attemptedDocumentId targetUserId ts prevHash hash')
      .lean();

    return res.status(200).json({
      audit,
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

router.get('/audit/verify', verifyLimiter, authRequired, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(404).json({ error: 'Not found' });
    }
    const result = await verifyAuditChain();
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
