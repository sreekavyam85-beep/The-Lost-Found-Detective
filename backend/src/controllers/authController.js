import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';

function signToken(user) {
  const env = getEnv();
  return jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  });
}

export async function register(req, res, next) {
  try {
    const { fullName, email, password } = req.body;
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Full name (at least 2 characters) is required.' });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO users (id, full_name, email, password_hash, role)
      VALUES (?, ?, ?, ?, 'user')
    `).run(id, fullName.trim(), normalizedEmail, passwordHash);

    const user = db
      .prepare('SELECT id, full_name, email, role, notification_prefs_json, created_at FROM users WHERE id = ?')
      .get(id);

    const token = signToken(user);
    res.status(201).json({
      token,
      user: {
        ...user,
        notification_prefs: JSON.parse(user.notification_prefs_json)
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.is_active === 0) {
      return res.status(403).json({ error: 'Account is suspended. Contact an administrator.' });
    }

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        notification_prefs: JSON.parse(user.notification_prefs_json || '{}')
      }
    });
  } catch (err) {
    next(err);
  }
}

export function getMe(req, res) {
  res.json({
    user: {
      id: req.user.id,
      full_name: req.user.full_name,
      email: req.user.email,
      role: req.user.role,
      notification_prefs: JSON.parse(req.user.notification_prefs_json || '{}')
    }
  });
}

export function updatePreferences(req, res, next) {
  try {
    const db = getDb();
    const current = JSON.parse(req.user.notification_prefs_json || '{}');
    const updated = {
      in_app: req.body.in_app !== undefined ? Boolean(req.body.in_app) : current.in_app ?? true,
      email: req.body.email !== undefined ? Boolean(req.body.email) : current.email ?? false,
      min_match_score:
        req.body.min_match_score !== undefined
          ? Math.max(40, Math.min(95, Number(req.body.min_match_score) || 55))
          : current.min_match_score ?? 55
    };

    db.prepare('UPDATE users SET notification_prefs_json = ? WHERE id = ?').run(
      JSON.stringify(updated),
      req.user.id
    );

    res.json({ notification_prefs: updated });
  } catch (err) {
    next(err);
  }
}
