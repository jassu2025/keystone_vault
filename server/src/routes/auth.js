import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { validate } from '../middleware/validate.js';
import { authRequired, SESSION_COOKIE_NAME } from '../middleware/authRequired.js';
import { recordAudit } from '../utils/audit.js';
import { sendPasswordChangedEmail, sendPasswordResetEmail } from '../services/mailer.js';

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

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
});

const resetSchema = z.object({
  token: z.string().min(1, 'Reset token is required').max(256),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
});

const forgotIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== '1',
  message: { code: 'RATE_LIMITED', error: 'Too many attempts. Please try again later.' },
});

const forgotDailyIpLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== '1',
  message: { code: 'RATE_LIMITED', error: 'Too many attempts. Please try again later.' },
});

const resetIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== '1',
  message: { error: 'Too many attempts, try again later' },
});

const emailResetHits = new Map();
function allowEmailReset(email) {
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const recent = (emailResetHits.get(email) || []).filter((ts) => ts > hourAgo);
  if (recent.length >= 3) {
    emailResetHits.set(email, recent);
    return false;
  }
  recent.push(now);
  emailResetHits.set(email, recent);
  return true;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function resetSecurityHeaders(_req, res, next) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  return next();
}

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

const INVALID_RESET_MSG = 'This reset link is invalid or has expired.';

router.post(
  '/forgot-password',
  resetSecurityHeaders,
  forgotIpLimiter,
  forgotDailyIpLimiter,
  validate(forgotSchema),
  async (req, res, next) => {
    try {
      const { email } = req.validatedBody;
      const user = await User.findOne({ email }).select('_id email');

      if (!user) {
        return res.status(404).json({
          code: 'EMAIL_NOT_FOUND',
          error: 'No account found with this email address.',
        });
      }

      if (!allowEmailReset(email)) {
        return res.status(429).json({
          code: 'RATE_LIMITED',
          error: 'Too many attempts. Please try again later.',
        });
      }

      await PasswordReset.deleteMany({ userId: user._id, usedAt: null });

      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await PasswordReset.create({
        userId: user._id,
        tokenHash,
        expiresAt,
        requestIp: req.ip || '',
      });

      const resetUrl = `${env.clientOrigin}/reset-password?token=${rawToken}`;
      void sendPasswordResetEmail(user.email, resetUrl);

      return res.status(200).json({
        message: `A reset link has been sent to ${email}. Check your inbox and spam folder.`,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/reset-password', resetSecurityHeaders, resetIpLimiter, validate(resetSchema), async (req, res, next) => {
  try {
    const { token, password } = req.validatedBody;
    const tokenHash = sha256Hex(token);
    const now = new Date();

    const candidate = await PasswordReset.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: now },
    });

    if (!candidate) {
      return res.status(400).json({ error: INVALID_RESET_MSG });
    }

    const a = Buffer.from(candidate.tokenHash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(400).json({ error: INVALID_RESET_MSG });
    }

    const user = await User.findById(candidate.userId);
    if (!user) {
      return res.status(400).json({ error: INVALID_RESET_MSG });
    }

    const sameAsOld = await bcrypt.compare(password, user.passwordHash);
    if (sameAsOld) {
      return res.status(400).json({ error: 'New password must differ from your current password.' });
    }

    const claimed = await PasswordReset.findOneAndUpdate(
      { _id: candidate._id, usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { new: true }
    );

    if (!claimed) {
      return res.status(400).json({ error: INVALID_RESET_MSG });
    }

    user.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    user.passwordChangedAt = new Date();
    await user.save();

    await PasswordReset.deleteMany({ userId: user._id, _id: { $ne: claimed._id } });

    await recordAudit({
      actorId: user._id,
      action: 'password_reset',
    });

    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'strict',
      secure: env.isProd,
      path: '/',
    });

    void sendPasswordChangedEmail(user.email);

    return res.status(200).json({ message: 'Password updated. Please sign in.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
