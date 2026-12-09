import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { eventBus } from '../services/eventBus.js';

// Short-lived in-memory SSE stream tickets so JWT never sits in URL query logs
const streamTickets = new Map();

export function listNotifications(req, res, next) {
  try {
    const db = getDb();
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(req.user.id);
    const unreadCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user.id)?.cnt || 0;

    res.json({ notifications, unread_count: unreadCount });
  } catch (err) {
    next(err);
  }
}

export function markNotificationRead(req, res, next) {
  try {
    const db = getDb();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user.id
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export function markAllRead(req, res, next) {
  try {
    const db = getDb();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export function createStreamTicket(req, res) {
  const ticket = crypto.randomBytes(24).toString('hex');
  streamTickets.set(ticket, {
    userId: req.user.id,
    expiresAt: Date.now() + 30_000
  });
  res.json({ ticket });
}

export function streamEvents(req, res) {
  const ticket = String(req.query.ticket || '');
  const entry = streamTickets.get(ticket);
  streamTickets.delete(ticket);

  if (!entry || entry.expiresAt < Date.now()) {
    return res.status(401).json({ error: 'Invalid or expired stream ticket.' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const handler = (evt) => {
    res.write(`event: ${evt.event}\ndata: ${JSON.stringify(evt.payload)}\n\n`);
  };

  const channel = `user:${entry.userId}`;
  eventBus.on(channel, handler);

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    eventBus.off(channel, handler);
  });
}
