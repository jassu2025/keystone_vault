import express from 'express';
import { authRequired } from '../middleware/authRequired.js';
import { verifyAuditChain } from '../utils/audit.js';

const router = express.Router();

router.get('/audit/verify', authRequired, async (req, res, next) => {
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
