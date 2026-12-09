import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { eventBus } from '../services/eventBus.js';
import { sendEmailNotification, isEmailConfigured } from '../services/emailService.js';

/**
 * Notification Agent:
 * Enforces user preferences, deduplication keys, priority thresholds,
 * and dispatches in-app SSE + optional SMTP email alerts.
 */
export async function dispatchNotification({
  userId,
  type,
  title,
  body,
  linkUrl = null,
  dedupeKey = null,
  score = null
}) {
  const db = getDb();
  const user = db.prepare('SELECT id, email, notification_prefs_json FROM users WHERE id = ?').get(userId);
  if (!user) return { dispatched: false, reason: 'User not found' };

  let prefs = { in_app: true, email: false, min_match_score: 55 };
  try {
    prefs = { ...prefs, ...JSON.parse(user.notification_prefs_json || '{}') };
  } catch {
    // Use safe defaults
  }

  if (type === 'MATCH_FOUND' && typeof score === 'number' && score < Number(prefs.min_match_score || 55)) {
    return { dispatched: false, reason: `Score ${score} below user threshold ${prefs.min_match_score}` };
  }

  const effectiveDedupe = dedupeKey || `${type}:${userId}:${crypto.randomUUID()}`;
  const existing = db
    .prepare('SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?')
    .get(userId, effectiveDedupe);

  if (existing) {
    return { dispatched: false, reason: 'Deduplicated' };
  }

  const notifId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, body, message, link_url, dedupe_key, is_read)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(notifId, userId, type, title, body, body, linkUrl, effectiveDedupe);

  const created = db.prepare('SELECT * FROM notifications WHERE id = ?').get(notifId);

  if (prefs.in_app !== false) {
    eventBus.emitUserEvent(userId, 'notification:new', created);
  }

  let emailResult = { sent: false, reason: 'Disabled by user prefs' };
  if (prefs.email && isEmailConfigured()) {
    try {
      emailResult = await sendEmailNotification({
        to: user.email,
        subject: `[Lost & Found Detective] ${title}`,
        text: `${body}\n\nOpen in app: ${linkUrl || '/'}`
      });
    } catch (err) {
      emailResult = { sent: false, reason: err.message };
    }
  }

  return {
    dispatched: true,
    notificationId: notifId,
    email: emailResult
  };
}
