import crypto from 'node:crypto';
import path from 'node:path';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { processUploadedImage } from '../services/imageService.js';
import { redactPII } from '../services/piiRedactor.js';
import { enqueueItemInvestigation } from '../agents/orchestratorAgent.js';

function safeJson(str, fallback = []) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function serializeImagePublic(img) {
  return {
    id: img.id,
    public_url: `/uploads/public/${path.basename(img.public_path)}`,
    is_primary: Boolean(img.is_primary),
    vision_traits: safeJson(img.vision_traits_json, null)
  };
}

export function serializeItem(item, images = [], viewer = null) {
  const isOwnerOrMod = Boolean(
    viewer && (viewer.id === item.reporter_id || viewer.role === 'moderator' || viewer.role === 'admin')
  );

  const publicSummary = item.public_summary || redactPII(item.raw_description).cleanText;

  const base = {
    id: item.id,
    report_type: item.report_type,
    status: item.status,
    ai_status: item.ai_status,
    title: redactPII(item.raw_title).cleanText,
    public_summary: publicSummary,
    category: item.category,
    sub_category: item.sub_category,
    brand: item.brand,
    model: item.model,
    primary_colors: safeJson(item.primary_colors_json, []),
    material: item.material,
    size_estimate: item.size_estimate,
    distinguishing_marks: safeJson(item.distinguishing_marks_json, []),
    incident_location_text: item.incident_location_text,
    possible_locations: safeJson(item.possible_locations_json, []),
    incident_lat: item.incident_lat,
    incident_lng: item.incident_lng,
    incident_zone: item.incident_zone,
    movement_clues: safeJson(item.movement_clues_json, []),
    custody_location_text: item.custody_location_text,
    custody_lat: item.custody_lat,
    custody_lng: item.custody_lng,
    custody_type: item.custody_type,
    event_time_start: item.event_time_start,
    event_time_end: item.event_time_end,
    images: images.map(serializeImagePublic),
    is_owner: Boolean(viewer && viewer.id === item.reporter_id),
    created_at: item.created_at,
    updated_at: item.updated_at
  };

  if (isOwnerOrMod) {
    base.raw_title = item.raw_title;
    base.raw_description = item.raw_description;
    base.missing_info = safeJson(item.missing_info_json, []);
  }

  return base;
}

export async function createItem(req, res, next) {
  try {
    const {
      report_type,
      raw_title,
      raw_description,
      category,
      brand,
      color,
      distinctive_characteristics,
      incident_location_text,
      incident_lat,
      incident_lng,
      incident_zone,
      custody_location_text,
      custody_lat,
      custody_lng,
      custody_type,
      event_time_start,
      event_time_end,
      private_facts
    } = req.body;

    if (!['LOST', 'FOUND'].includes(report_type)) {
      return res.status(400).json({ error: 'report_type must be LOST or FOUND.' });
    }
    if (!raw_title || String(raw_title).trim().length < 3) {
      return res.status(400).json({ error: 'Title (at least 3 characters) is required.' });
    }
    if (!raw_description || String(raw_description).trim().length < 10) {
      return res.status(400).json({ error: 'Description (at least 10 characters) is required.' });
    }
    if (!incident_location_text || String(incident_location_text).trim().length < 2) {
      return res.status(400).json({ error: 'Incident location text is required.' });
    }
    if (!event_time_start) {
      return res.status(400).json({ error: 'Approximate event date/time is required.' });
    }

    const db = getDb();
    const env = getEnv();
    const itemId = crypto.randomUUID();
    const validCustodyTypes = new Set(['N_A', 'FINDER_HAND', 'DESK', 'SECURITY']);
    const resolvedCustodyType = validCustodyTypes.has(custody_type)
      ? custody_type
      : report_type === 'FOUND'
      ? 'FINDER_HAND'
      : 'N_A';

    const initialColors = color
      ? String(color)
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : [];
    const initialMarks = distinctive_characteristics
      ? [redactPII(String(distinctive_characteristics)).cleanText].filter(Boolean)
      : [];

    db.prepare(`
      INSERT INTO items (
        id, reporter_id, report_type, status, raw_title, raw_description,
        public_summary, category, brand, primary_colors_json, distinguishing_marks_json,
        incident_location_text, incident_lat, incident_lng, incident_zone,
        custody_location_text, custody_lat, custody_lng, custody_type,
        event_time_start, event_time_end, ai_status
      ) VALUES (?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `).run(
      itemId,
      req.user.id,
      report_type,
      String(raw_title).trim(),
      String(raw_description).trim(),
      redactPII(String(raw_description)).cleanText,
      category ? String(category).trim() : null,
      brand ? String(brand).trim() : null,
      JSON.stringify(initialColors),
      JSON.stringify(initialMarks),
      String(incident_location_text).trim(),
      incident_lat !== undefined && incident_lat !== '' ? Number(incident_lat) : null,
      incident_lng !== undefined && incident_lng !== '' ? Number(incident_lng) : null,
      incident_zone ? String(incident_zone).trim() : null,
      custody_location_text ? String(custody_location_text).trim() : null,
      custody_lat !== undefined && custody_lat !== '' ? Number(custody_lat) : null,
      custody_lng !== undefined && custody_lng !== '' ? Number(custody_lng) : null,
      resolvedCustodyType,
      String(event_time_start),
      event_time_end ? String(event_time_end) : null
    );

    // Save private ownership verification facts (strictly hidden from public APIs)
    let parsedFacts = [];
    if (private_facts) {
      try {
        parsedFacts = typeof private_facts === 'string' ? JSON.parse(private_facts) : private_facts;
      } catch {
        return res.status(400).json({ error: 'private_facts must be valid JSON.' });
      }
    }
    if (Array.isArray(parsedFacts)) {
      const insertFact = db.prepare(`
        INSERT INTO item_private_facts (id, item_id, fact_type, question_hint, secret_value, is_public)
        VALUES (?, ?, 'USER_SECRET', ?, ?, 0)
      `);
      for (const fact of parsedFacts.slice(0, 6)) {
        if (fact?.question_hint && fact?.secret_value) {
          insertFact.run(
            crypto.randomUUID(),
            itemId,
            String(fact.question_hint).trim(),
            String(fact.secret_value).trim()
          );
        }
      }
    }

    // Process uploaded Multer images (EXIF strip + dHash + color signature)
    const files = Array.isArray(req.files) ? req.files : [];
    const publicDir = path.join(env.uploadDir, 'public');
    const insertImage = db.prepare(`
      INSERT INTO item_images (
        id, item_id, original_path, public_path, mime_type, dhash, color_histogram_json, is_primary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const savedImages = [];
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      const processed = await processUploadedImage(f.path, publicDir);
      const imgId = crypto.randomUUID();
      insertImage.run(
        imgId,
        itemId,
        f.path,
        processed.publicPath,
        f.mimetype,
        processed.dhash,
        JSON.stringify(processed.colorSummary),
        i === 0 ? 1 : 0
      );
      savedImages.push(db.prepare('SELECT * FROM item_images WHERE id = ?').get(imgId));
    }

    // Enqueue autonomous multi-agent investigation
    enqueueItemInvestigation(itemId, 'CREATED');

    const createdItem = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    res.status(202).json({
      message: 'Report received. AI Detective investigation started.',
      item: serializeItem(createdItem, savedImages, req.user)
    });
  } catch (err) {
    next(err);
  }
}

export function listPublicItems(req, res, next) {
  try {
    const db = getDb();
    const { type, category, zone, q } = req.query;
    const conditions = [`status IN ('OPEN', 'INVESTIGATING', 'MATCHED', 'CLAIM_IN_PROGRESS')`];
    const params = [];

    if (type && ['LOST', 'FOUND'].includes(type)) {
      conditions.push('report_type = ?');
      params.push(type);
    }
    if (category) {
      conditions.push('category = ?');
      params.push(category);
    }
    if (zone) {
      conditions.push('LOWER(incident_zone) LIKE ?');
      params.push(`%${String(zone).toLowerCase()}%`);
    }
    if (q) {
      conditions.push('(LOWER(raw_title) LIKE ? OR LOWER(public_summary) LIKE ? OR LOWER(incident_location_text) LIKE ?)');
      const pat = `%${String(q).toLowerCase()}%`;
      params.push(pat, pat, pat);
    }

    const items = db
      .prepare(`SELECT * FROM items WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 50`)
      .all(...params);

    const getImgs = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC');
    const results = items.map((it) => serializeItem(it, getImgs.all(it.id), req.user));
    res.json({ items: results });
  } catch (err) {
    next(err);
  }
}

export function listMyItems(req, res, next) {
  try {
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM items WHERE reporter_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    const getImgs = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC');
    const countMatches = db.prepare(
      `SELECT COUNT(*) AS cnt FROM matches WHERE (lost_item_id = ? OR found_item_id = ?) AND status != 'DISMISSED' AND overall_score >= 55`
    );

    const results = items.map((it) => ({
      ...serializeItem(it, getImgs.all(it.id), req.user),
      match_count: countMatches.get(it.id, it.id)?.cnt || 0
    }));

    res.json({ items: results });
  } catch (err) {
    next(err);
  }
}

export function getItemById(req, res, next) {
  try {
    const db = getDb();
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const images = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC').all(item.id);
    const serialized = serializeItem(item, images, req.user);

    const isOwnerOrMod = Boolean(
      req.user && (req.user.id === item.reporter_id || req.user.role === 'moderator' || req.user.role === 'admin')
    );

    if (!isOwnerOrMod) {
      return res.json({ item: serialized });
    }

    const privateFacts = db
      .prepare('SELECT id, fact_type, question_hint, secret_value, created_at FROM item_private_facts WHERE item_id = ?')
      .all(item.id);

    const runs = db
      .prepare('SELECT * FROM investigation_runs WHERE item_id = ? ORDER BY started_at DESC LIMIT 5')
      .all(item.id);

    const getLogs = db.prepare('SELECT * FROM agent_logs WHERE run_id = ? ORDER BY step_order ASC');
    const investigationRuns = runs.map((r) => ({
      ...r,
      logs: getLogs.all(r.id).map((l) => ({
        ...l,
        tool_calls: safeJson(l.tool_calls_json, [])
      }))
    }));

    const duplicates = db
      .prepare(`
        SELECT dc.id AS cluster_id, dc.canonical_item_id, dc.status, dc.reason,
               dcm.item_id, dcm.similarity_score, dcm.adjudication_notes,
               i.raw_title, i.incident_location_text, i.created_at
        FROM duplicate_cluster_members dcm_self
        JOIN duplicate_clusters dc ON dc.id = dcm_self.cluster_id
        JOIN duplicate_cluster_members dcm ON dcm.cluster_id = dc.id
        JOIN items i ON i.id = dcm.item_id
        WHERE dcm_self.item_id = ? AND dcm.item_id != ?
      `)
      .all(item.id, item.id);

    res.json({
      item: serialized,
      private_facts: privateFacts,
      investigation_runs: investigationRuns,
      duplicates
    });
  } catch (err) {
    next(err);
  }
}

export function updateItemAndReinvestigate(req, res, next) {
  try {
    const db = getDb();
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const isAllowed = item.reporter_id === req.user.id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isAllowed) return res.status(403).json({ error: 'Not authorized to update this report.' });

    const { raw_title, raw_description, incident_location_text, custody_location_text } = req.body;
    db.prepare(`
      UPDATE items
      SET raw_title = COALESCE(?, raw_title),
          raw_description = COALESCE(?, raw_description),
          incident_location_text = COALESCE(?, incident_location_text),
          custody_location_text = COALESCE(?, custody_location_text),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      raw_title ? String(raw_title).trim() : null,
      raw_description ? String(raw_description).trim() : null,
      incident_location_text ? String(incident_location_text).trim() : null,
      custody_location_text !== undefined ? (custody_location_text ? String(custody_location_text).trim() : null) : null,
      item.id
    );

    enqueueItemInvestigation(item.id, 'UPDATED');
    const updated = db.prepare('SELECT * FROM items WHERE id = ?').get(item.id);
    const images = db.prepare('SELECT * FROM item_images WHERE item_id = ?').all(item.id);
    res.json({
      message: 'Report updated. Re-investigation queued.',
      item: serializeItem(updated, images, req.user)
    });
  } catch (err) {
    next(err);
  }
}

export function reinvestigateItem(req, res, next) {
  try {
    const db = getDb();
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found.' });

    const isAllowed = item.reporter_id === req.user.id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isAllowed) return res.status(403).json({ error: 'Not authorized.' });

    enqueueItemInvestigation(item.id, 'MANUAL');
    res.status(202).json({ message: 'Manual AI re-investigation started.' });
  } catch (err) {
    next(err);
  }
}

export function listSafeHubs(_req, res, next) {
  try {
    const db = getDb();
    const hubs = db.prepare('SELECT * FROM safe_hubs WHERE is_active = 1 ORDER BY name ASC').all();
    res.json({ hubs });
  } catch (err) {
    next(err);
  }
}
