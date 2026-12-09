import { getDb } from '../config/db.js';

export function listModeratorQueue(_req, res, next) {
  try {
    const db = getDb();
    const claims = db
      .prepare(`
        SELECT c.*, i.raw_title, i.public_summary, i.incident_location_text,
               u.full_name AS claimant_name
        FROM claims c
        JOIN items i ON i.id = c.found_item_id
        JOIN users u ON u.id = c.claimant_id
        WHERE c.status IN ('CHALLENGE_PENDING', 'REVIEW_NEEDED', 'DISPUTED', 'HIGH_RISK_REJECT_REC', 'AI_RECOMMENDED_PASS')
        ORDER BY c.updated_at DESC
        LIMIT 50
      `)
      .all();

    const duplicateClusters = db
      .prepare(`
        SELECT dc.*, i.raw_title AS canonical_title
        FROM duplicate_clusters dc
        JOIN items i ON i.id = dc.canonical_item_id
        WHERE dc.status IN ('SUSPECTED', 'CONFIRMED')
        ORDER BY dc.created_at DESC
        LIMIT 30
      `)
      .all();

    const suspiciousReports = db
      .prepare(`
        SELECT id, report_type, raw_title, incident_location_text, status, is_suspicious, moderation_note, created_at
        FROM items
        WHERE is_suspicious = 1
        ORDER BY updated_at DESC
        LIMIT 30
      `)
      .all();

    const recoveries = db
      .prepare(`
        SELECT r.*, m.lost_item_id, m.found_item_id, m.overall_score, m.classification
        FROM recoveries r
        JOIN matches m ON m.id = r.match_id
        ORDER BY r.updated_at DESC
        LIMIT 30
      `)
      .all()
      .map((r) => ({ ...r, history: JSON.parse(r.history_json || '[]') }));

    const unclaimedAging = db
      .prepare(`
        SELECT id, raw_title, incident_location_text, custody_location_text, status, created_at
        FROM items
        WHERE report_type = 'FOUND'
          AND status IN ('OPEN', 'MATCHED')
          AND julianday('now') - julianday(created_at) >= 14
        ORDER BY created_at ASC
        LIMIT 30
      `)
      .all();

    const stats = {
      total_users: db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt,
      total_lost_reports: db.prepare('SELECT COUNT(*) AS cnt FROM lost_items').get().cnt,
      total_found_reports: db.prepare('SELECT COUNT(*) AS cnt FROM found_items').get().cnt,
      total_items: db.prepare('SELECT COUNT(*) AS cnt FROM items').get().cnt,
      potential_matches: db.prepare(`SELECT COUNT(*) AS cnt FROM matches WHERE status != 'DISMISSED'`).get().cnt,
      completed_recoveries: db.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE status = 'RECOVERED'`).get().cnt,
      pending_verifications: db
        .prepare(`SELECT COUNT(*) AS cnt FROM claims WHERE status IN ('CHALLENGE_PENDING', 'REVIEW_NEEDED', 'AI_RECOMMENDED_PASS', 'DISPUTED')`)
        .get().cnt,
      suspicious_count: db
        .prepare(`SELECT COUNT(*) AS cnt FROM items WHERE is_suspicious = 1`)
        .get().cnt +
        db.prepare(`SELECT COUNT(*) AS cnt FROM claims WHERE status IN ('HIGH_RISK_REJECT_REC', 'DISPUTED')`).get().cnt,
      duplicate_count: db.prepare(`SELECT COUNT(*) AS cnt FROM duplicate_clusters WHERE status != 'DISMISSED'`).get().cnt
    };

    res.json({
      stats,
      claims,
      duplicate_clusters: duplicateClusters,
      suspicious_reports: suspiciousReports,
      recoveries,
      unclaimed_aging: unclaimedAging
    });
  } catch (err) {
    next(err);
  }
}

export function listUsers(_req, res, next) {
  try {
    const db = getDb();
    const users = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY created_at DESC')
      .all();
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export function updateUserAdmin(req, res, next) {
  try {
    const db = getDb();
    const target = db.prepare('SELECT id, role, is_active FROM users WHERE id = ?').get(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.id === req.user.id && (req.body.is_active === false || req.body.is_active === 0)) {
      return res.status(400).json({ error: 'You cannot suspend your own account.' });
    }

    const validRoles = new Set(['user', 'moderator', 'admin']);
    const nextRole = req.body.role && validRoles.has(req.body.role) ? req.body.role : target.role;
    const nextActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : target.is_active;

    db.prepare('UPDATE users SET role = ?, is_active = ? WHERE id = ?').run(nextRole, nextActive, target.id);
    const updated = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(target.id);
    res.json({ message: 'User updated.', user: updated });
  } catch (err) {
    next(err);
  }
}

export function listAllReportsAdmin(_req, res, next) {
  try {
    const db = getDb();
    const reports = db
      .prepare(`
        SELECT i.id, i.report_type, i.raw_title, i.category, i.incident_location_text,
               i.status, i.ai_status, i.is_suspicious, i.moderation_note, i.created_at,
               u.full_name AS reporter_name, u.email AS reporter_email
        FROM items i
        JOIN users u ON u.id = i.reporter_id
        ORDER BY i.created_at DESC
        LIMIT 100
      `)
      .all();
    res.json({ reports });
  } catch (err) {
    next(err);
  }
}

export function moderateReport(req, res, next) {
  try {
    const db = getDb();
    const item = db.prepare('SELECT id, report_type, status, is_suspicious FROM items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Report not found.' });

    const { is_suspicious, status, moderation_note } = req.body;
    const allowedStatuses = new Set(['OPEN', 'MATCHED', 'RECOVERED', 'CLOSED', 'DUPLICATE_MERGED']);
    const nextStatus = status && allowedStatuses.has(status) ? status : item.status;
    const nextSusp = is_suspicious !== undefined ? (is_suspicious ? 1 : 0) : item.is_suspicious;

    db.prepare(`
      UPDATE items
      SET is_suspicious = ?, status = ?, moderation_note = COALESCE(?, moderation_note), updated_at = datetime('now')
      WHERE id = ?
    `).run(nextSusp, nextStatus, moderation_note ?? null, item.id);

    const table = item.report_type === 'LOST' ? 'lost_items' : 'found_items';
    if (['OPEN', 'MATCHED', 'RECOVERED', 'CLOSED'].includes(nextStatus)) {
      db.prepare(`UPDATE ${table} SET is_suspicious = ?, status = ?, moderation_note = COALESCE(?, moderation_note), updated_at = datetime('now') WHERE id = ?`)
        .run(nextSusp, nextStatus, moderation_note ?? null, item.id);
    }

    res.json({ message: 'Report moderation updated.', id: item.id, status: nextStatus, is_suspicious: Boolean(nextSusp) });
  } catch (err) {
    next(err);
  }
}

export function getInvestigationRun(req, res, next) {
  try {
    const db = getDb();
    const run = db.prepare('SELECT * FROM investigation_runs WHERE id = ?').get(req.params.runId);
    if (!run) return res.status(404).json({ error: 'Investigation run not found.' });
    const logs = db
      .prepare('SELECT * FROM agent_logs WHERE run_id = ? ORDER BY step_order ASC')
      .all(run.id);

    res.json({ run, logs });
  } catch (err) {
    next(err);
  }
}
