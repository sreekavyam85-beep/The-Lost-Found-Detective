import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { getDb } from '../config/db.js';

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const env = getEnv();
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, full_name, email, role, is_active, notification_prefs_json FROM users WHERE id = ?')
      .get(payload.sub);

    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }
    if (user.is_active === 0) {
      return res.status(403).json({ error: 'Account has been suspended by an administrator.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return next();

  try {
    const env = getEnv();
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, full_name, email, role FROM users WHERE id = ?')
      .get(payload.sub);
    if (user) req.user = user;
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}
