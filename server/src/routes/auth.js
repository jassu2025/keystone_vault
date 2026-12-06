import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { validate } from '../middleware/validate.js';
import { authRequired, SESSION_COOKIE_NAME } from '../middleware/authRequired.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

const BCRYPT_COST = 12;
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 hours
// Precomputed dummy hash for constant-time comparison when user does not exist
const DUMMY_PASSWORD_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6Q6';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: { error: 'Too many attempts, please try again later' },
});

const signupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(1, 'Password is required').max(128),
});

function setSessionCookie(res, userId) {
  const token = jwt.sign({ userId: String(userId) }, env.jwtSecret, {
    expiresIn: '8h',
  });

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.isProd,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

router.post('/signup', authLimiter, validate(signupSchema), async (req, res, next) => {
  try {
    const { name, email, password } = req.validatedBody;

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    // Explicitly construct user fields; never pass req.body directly (prevents mass assignment of role)
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'user',
    });

    setSessionCookie(res, user._id);
    return res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;

    const user = await User.findOne({ email });
    const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(password, hashToCompare);

    if (!user || !isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    setSessionCookie(res, user._id);
    await recordAudit({ actorId: user._id, action: 'login' });
    return res.status(200).json({ user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.isProd,
    path: '/',
  });
  return res.status(200).json({ message: 'Logged out' });
});

router.get('/me', authRequired, (req, res) => {
  return res.status(200).json({ user: sanitizeUser(req.user) });
});

export default router;
