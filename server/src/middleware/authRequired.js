import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export const SESSION_COOKIE_NAME = 'kv_session';

export async function authRequired(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }

  if (!decoded || typeof decoded.userId !== 'string') {
    return res.status(401).json({ error: 'Invalid session payload' });
  }

  const user = await User.findById(decoded.userId).select('-passwordHash');
  if (!user) {
    return res.status(401).json({ error: 'User no longer exists' });
  }

  if (user.passwordChangedAt && typeof decoded.iat === 'number') {
    const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      return res.status(401).json({ error: 'Session expired due to password change' });
    }
  }

  req.user = user;
  return next();
}
