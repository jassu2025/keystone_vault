import { env } from '../config/env.js';

export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large' });
  }

  if (err?.code === 11000) {
    return res.status(409).json({ error: 'Resource already exists' });
  }

  const status = err.status || 500;
  const message = status >= 500 && env.isProd ? 'Internal server error' : err.message || 'Internal server error';
  return res.status(status).json({ error: message });
}
