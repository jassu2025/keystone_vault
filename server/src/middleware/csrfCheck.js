const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const header = req.get('X-Requested-With');
  if (!header) {
    return res.status(403).json({ error: 'Missing CSRF header' });
  }

  return next();
}
