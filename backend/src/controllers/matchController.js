import { getDb } from '../config/db.js';
import { serializeItem } from './itemController.js';

export function getMatchesForItem(req, res, next) {
  try {
    const db = getDb();
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const isAllowed = item.reporter_id === req.user.id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isAllowed) return res.status(403).json({ error: 'Only the reporter or a moderator can view matches.' });

    const column = item.report_type === 'LOST' ? 'lost_item_id' : 'found_item_id';
    const otherColumn = item.report_type === 'LOST' ? 'found_item_id' : 'lost_item_id';

    const matchRows = db
      .prepare(`SELECT * FROM matches WHERE ${column} = ? AND status != 'DISMISSED' ORDER BY overall_score DESC`)
      .all(item.id);

    const getImgs = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC');
    const getItem = db.prepare('SELECT * FROM items WHERE id = ?');
    const getClaim = db.prepare('SELECT id, status, claimant_id FROM claims WHERE match_id = ? ORDER BY created_at DESC LIMIT 1');

    const matches = matchRows.map((m) => {
      const otherItem = getItem.get(m[otherColumn]);
      const otherImages = otherItem ? getImgs.all(otherItem.id) : [];
      const existingClaim = getClaim.get(m.id);
      let explanation = {};
      try {
        explanation = JSON.parse(m.explanation_json || '{}');
      } catch {
        // ignore
      }
      return {
        id: m.id,
        lost_item_id: m.lost_item_id,
        found_item_id: m.found_item_id,
        visual_score: m.visual_score,
        semantic_score: m.semantic_score,
        characteristics_score: m.characteristics_score || 0,
        location_score: m.location_score,
        temporal_score: m.temporal_score,
        overall_score: m.overall_score,
        classification: m.classification || (m.overall_score >= 75 ? 'High Potential Match' : m.overall_score >= 55 ? 'Possible Match' : 'Weak Match'),
        explanation,
        status: m.status,
        existing_claim: existingClaim || null,
        candidate_item: otherItem ? serializeItem(otherItem, otherImages, null) : null,
        created_at: m.created_at
      };
    });

    res.json({ matches });
  } catch (err) {
    next(err);
  }
}

export function dismissMatch(req, res, next) {
  try {
    const db = getDb();
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(req.params.matchId);
    if (!match) return res.status(404).json({ error: 'Match not found.' });

    const lostItem = db.prepare('SELECT reporter_id FROM items WHERE id = ?').get(match.lost_item_id);
    const foundItem = db.prepare('SELECT reporter_id FROM items WHERE id = ?').get(match.found_item_id);

    const isAllowed =
      req.user.id === lostItem?.reporter_id ||
      req.user.id === foundItem?.reporter_id ||
      req.user.role === 'moderator' ||
      req.user.role === 'admin';

    if (!isAllowed) return res.status(403).json({ error: 'Not authorized to dismiss this match.' });

    db.prepare(`UPDATE matches SET status = 'DISMISSED', updated_at = datetime('now') WHERE id = ?`).run(match.id);
    res.json({ message: 'Match dismissed.' });
  } catch (err) {
    next(err);
  }
}

export function resolveDuplicateCluster(req, res, next) {
  try {
    const db = getDb();
    const { action } = req.body; // 'CONFIRM_MERGE' | 'DISMISS'
    if (!['CONFIRM_MERGE', 'DISMISS'].includes(action)) {
      return res.status(400).json({ error: 'action must be CONFIRM_MERGE or DISMISS.' });
    }

    const cluster = db.prepare('SELECT * FROM duplicate_clusters WHERE id = ?').get(req.params.clusterId);
    if (!cluster) return res.status(404).json({ error: 'Duplicate cluster not found.' });

    const members = db
      .prepare('SELECT item_id FROM duplicate_cluster_members WHERE cluster_id = ?')
      .all(cluster.id);

    const isMemberOwner = members.some((m) => {
      const it = db.prepare('SELECT reporter_id FROM items WHERE id = ?').get(m.item_id);
      return it?.reporter_id === req.user.id;
    });

    if (!isMemberOwner && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to resolve this duplicate cluster.' });
    }

    if (action === 'CONFIRM_MERGE') {
      db.prepare(`UPDATE duplicate_clusters SET status = 'CONFIRMED', updated_at = datetime('now') WHERE id = ?`).run(
        cluster.id
      );
      for (const m of members) {
        if (m.item_id !== cluster.canonical_item_id) {
          db.prepare(`UPDATE items SET status = 'DUPLICATE_MERGED', updated_at = datetime('now') WHERE id = ?`).run(
            m.item_id
          );
        }
      }
    } else {
      db.prepare(`UPDATE duplicate_clusters SET status = 'DISMISSED', updated_at = datetime('now') WHERE id = ?`).run(
        cluster.id
      );
      for (const m of members) {
        db.prepare(
          `UPDATE items SET status = 'OPEN', updated_at = datetime('now') WHERE id = ? AND status = 'DUPLICATE_MERGED'`
        ).run(m.item_id);
      }
    }

    res.json({ message: `Duplicate cluster ${action === 'CONFIRM_MERGE' ? 'merged' : 'dismissed'}.` });
  } catch (err) {
    next(err);
  }
}
