import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { processUploadedImage } from '../services/imageService.js';
import { redactPII } from '../services/piiRedactor.js';
import { enqueueItemInvestigation } from '../agents/orchestratorAgent.js';

function parsePossibleLocations(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean).slice(0, 6);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean).slice(0, 6) : [];
      } catch {
        // fallback to comma split
      }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
  }
  return [];
}

function collectUploadedFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  if (req.files && !Array.isArray(req.files)) {
    if (Array.isArray(req.files.image)) files.push(...req.files.image);
    if (Array.isArray(req.files.images)) files.push(...req.files.images);
  }
  return files.slice(0, 4);
}

function cleanupFiles(files) {
  for (const f of files) {
    if (f?.path && fs.existsSync(f.path)) {
      try {
        fs.unlinkSync(f.path);
      } catch {
        // ignore cleanup error
      }
    }
  }
}

async function processFirstAndAllImages(files, itemId, db, env) {
  if (files.length === 0) return null;
  const publicDir = path.join(env.uploadDir, 'public');
  let primaryPublicUrl = null;

  const insertImage = db.prepare(`
    INSERT INTO item_images (
      id, item_id, original_path, public_path, mime_type, dhash, color_histogram_json, is_primary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    const processed = await processUploadedImage(f.path, publicDir);
    const pubUrl = `/uploads/public/${path.basename(processed.publicPath)}`;
    if (i === 0) primaryPublicUrl = pubUrl;
    insertImage.run(
      crypto.randomUUID(),
      itemId,
      f.path,
      processed.publicPath,
      f.mimetype,
      processed.dhash,
      JSON.stringify(processed.colorSummary),
      i === 0 ? 1 : 0
    );
  }

  return primaryPublicUrl;
}

function serializeLostItem(row, viewer = null) {
  const isOwner = Boolean(viewer && (viewer.id === row.user_id || viewer.role === 'moderator' || viewer.role === 'admin'));
  return {
    id: row.id,
    report_type: 'LOST',
    item_name: redactPII(row.item_name).cleanText,
    category: row.category,
    description: isOwner ? row.description : redactPII(row.description).cleanText,
    color: row.color,
    brand: row.brand,
    image_path: row.image_path,
    lost_location: row.lost_location,
    possible_locations: parsePossibleLocations(row.possible_locations_json),
    lost_date: row.lost_date,
    lost_time: row.lost_time,
    distinctive_features: isOwner ? row.distinctive_features : redactPII(row.distinctive_features || '').cleanText,
    incident_lat: row.incident_lat,
    incident_lng: row.incident_lng,
    status: row.status,
    is_owner: Boolean(viewer && viewer.id === row.user_id),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function serializeFoundItem(row, viewer = null) {
  const isOwner = Boolean(viewer && (viewer.id === row.user_id || viewer.role === 'moderator' || viewer.role === 'admin'));
  return {
    id: row.id,
    report_type: 'FOUND',
    item_name: redactPII(row.item_name).cleanText,
    category: row.category,
    description: isOwner ? row.description : redactPII(row.description).cleanText,
    color: row.color,
    brand: row.brand,
    image_path: row.image_path,
    found_location: row.found_location,
    possible_locations: parsePossibleLocations(row.possible_locations_json),
    found_date: row.found_date,
    found_time: row.found_time,
    custody_location: row.custody_location,
    custody_type: row.custody_type,
    // Security: do not publicly expose sensitive distinctive features of found items
    distinctive_features: isOwner ? row.distinctive_features : null,
    sensitive_details_hidden: !isOwner && Boolean(row.distinctive_features),
    incident_lat: row.incident_lat,
    incident_lng: row.incident_lng,
    status: row.status,
    is_owner: Boolean(viewer && viewer.id === row.user_id),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateCommonReportFields(body, type) {
  const itemName = String(body.item_name || '').trim();
  const category = String(body.category || '').trim();
  const description = String(body.description || '').trim();
  const location = String(type === 'LOST' ? body.lost_location || '' : body.found_location || '').trim();
  const date = String(type === 'LOST' ? body.lost_date || '' : body.found_date || '').trim();

  if (itemName.length < 2) return 'item_name (at least 2 characters) is required.';
  if (!category) return 'category is required.';
  if (description.length < 5) return 'description (at least 5 characters) is required.';
  if (location.length < 2) return `${type === 'LOST' ? 'lost_location' : 'found_location'} is required.`;
  if (!date) return `${type === 'LOST' ? 'lost_date' : 'found_date'} is required.`;
  return null;
}

// ==========================================
// LOST ITEMS CONTROLLERS
// ==========================================

export async function createLostItem(req, res, next) {
  const files = collectUploadedFiles(req);
  try {
    const validationErr = validateCommonReportFields(req.body, 'LOST');
    if (validationErr) {
      cleanupFiles(files);
      return res.status(400).json({ error: validationErr });
    }

    const db = getDb();
    const env = getEnv();
    const id = crypto.randomUUID();
    const {
      item_name,
      category,
      description,
      color = null,
      brand = null,
      lost_location,
      possible_locations,
      lost_date,
      lost_time = null,
      distinctive_features = null,
      incident_lat,
      incident_lng,
      private_facts
    } = req.body;

    const possibleLocs = parsePossibleLocations(possible_locations);
    const eventIso = `${lost_date}T${lost_time || '12:00'}:00`;
    const publicDesc = redactPII(String(description).trim()).cleanText;

    // Maintain compatible shadow entry in items for unified matches/recoveries FK integrity
    db.prepare(`
      INSERT INTO items (
        id, reporter_id, report_type, status, raw_title, raw_description, public_summary,
        category, brand, primary_colors_json, distinguishing_marks_json,
        incident_location_text, possible_locations_json, incident_lat, incident_lng, event_time_start, ai_status
      ) VALUES (?, ?, 'LOST', 'OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `).run(
      id,
      req.user.id,
      String(item_name).trim(),
      String(description).trim(),
      publicDesc,
      String(category).trim(),
      brand ? String(brand).trim() : null,
      JSON.stringify(color ? [String(color).trim()] : []),
      JSON.stringify(distinctive_features ? [redactPII(String(distinctive_features)).cleanText] : []),
      String(lost_location).trim(),
      JSON.stringify(possibleLocs),
      incident_lat !== undefined && incident_lat !== '' ? Number(incident_lat) : null,
      incident_lng !== undefined && incident_lng !== '' ? Number(incident_lng) : null,
      eventIso
    );

    const imagePath = await processFirstAndAllImages(files, id, db, env);

    db.prepare(`
      INSERT INTO lost_items (
        id, user_id, item_name, category, description, color, brand, image_path,
        lost_location, possible_locations_json, lost_date, lost_time, distinctive_features,
        incident_lat, incident_lng, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')
    `).run(
      id,
      req.user.id,
      String(item_name).trim(),
      String(category).trim(),
      String(description).trim(),
      color ? String(color).trim() : null,
      brand ? String(brand).trim() : null,
      imagePath,
      String(lost_location).trim(),
      JSON.stringify(possibleLocs),
      String(lost_date).trim(),
      lost_time ? String(lost_time).trim() : null,
      distinctive_features ? String(distinctive_features).trim() : null,
      incident_lat !== undefined && incident_lat !== '' ? Number(incident_lat) : null,
      incident_lng !== undefined && incident_lng !== '' ? Number(incident_lng) : null
    );

    if (private_facts) {
      let parsed = [];
      try {
        parsed = typeof private_facts === 'string' ? JSON.parse(private_facts) : private_facts;
      } catch {
        parsed = [];
      }
      if (Array.isArray(parsed)) {
        const insertFact = db.prepare(`
          INSERT INTO item_private_facts (id, item_id, fact_type, question_hint, secret_value, is_public)
          VALUES (?, ?, 'USER_SECRET', ?, ?, 0)
        `);
        for (const fact of parsed.slice(0, 6)) {
          if (fact?.question_hint && fact?.secret_value) {
            insertFact.run(crypto.randomUUID(), id, String(fact.question_hint).trim(), String(fact.secret_value).trim());
          }
        }
      }
    }

    enqueueItemInvestigation(id, 'CREATED');

    const row = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(id);
    res.status(201).json({
      message: 'Lost item report created. AI investigation started.',
      item: serializeLostItem(row, req.user)
    });
  } catch (err) {
    cleanupFiles(files);
    next(err);
  }
}

export function listPublicLostItems(req, res, next) {
  try {
    const db = getDb();
    const { category, q } = req.query;
    const conditions = [`status IN ('OPEN', 'MATCHED')`];
    const params = [];

    if (category) {
      conditions.push('category = ?');
      params.push(String(category));
    }
    if (q) {
      conditions.push('(LOWER(item_name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(lost_location) LIKE ?)');
      const pat = `%${String(q).toLowerCase()}%`;
      params.push(pat, pat, pat);
    }

    const rows = db
      .prepare(`SELECT * FROM lost_items WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 50`)
      .all(...params);

    res.json({ items: rows.map((r) => serializeLostItem(r, req.user)) });
  } catch (err) {
    next(err);
  }
}

export function listMyLostItems(req, res, next) {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM lost_items WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    res.json({ items: rows.map((r) => serializeLostItem(r, req.user)) });
  } catch (err) {
    next(err);
  }
}

export function getLostItemById(req, res, next) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Lost item report not found.' });
    res.json({ item: serializeLostItem(row, req.user) });
  } catch (err) {
    next(err);
  }
}

export async function updateLostItem(req, res, next) {
  const files = collectUploadedFiles(req);
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(req.params.id);
    if (!existing) {
      cleanupFiles(files);
      return res.status(404).json({ error: 'Lost item report not found.' });
    }
    if (existing.user_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      cleanupFiles(files);
      return res.status(403).json({ error: 'You are not authorized to modify this lost item report.' });
    }

    const env = getEnv();
    const newImagePath = await processFirstAndAllImages(files, existing.id, db, env);

    const allowedStatuses = new Set(['OPEN', 'MATCHED', 'RECOVERED', 'CLOSED']);
    const nextStatus = req.body.status && allowedStatuses.has(req.body.status) ? req.body.status : existing.status;

    const itemName = req.body.item_name !== undefined ? String(req.body.item_name).trim() : existing.item_name;
    const category = req.body.category !== undefined ? String(req.body.category).trim() : existing.category;
    const description = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
    const color = req.body.color !== undefined ? String(req.body.color).trim() : existing.color;
    const brand = req.body.brand !== undefined ? String(req.body.brand).trim() : existing.brand;
    const lostLocation = req.body.lost_location !== undefined ? String(req.body.lost_location).trim() : existing.lost_location;
    const lostDate = req.body.lost_date !== undefined ? String(req.body.lost_date).trim() : existing.lost_date;
    const lostTime = req.body.lost_time !== undefined ? String(req.body.lost_time).trim() : existing.lost_time;
    const distinctiveFeatures =
      req.body.distinctive_features !== undefined
        ? String(req.body.distinctive_features).trim()
        : existing.distinctive_features;

    if (itemName.length < 2 || description.length < 5 || lostLocation.length < 2) {
      return res.status(400).json({ error: 'Updated title, description, or location is invalid.' });
    }

    db.prepare(`
      UPDATE lost_items
      SET item_name = ?, category = ?, description = ?, color = ?, brand = ?,
          image_path = COALESCE(?, image_path),
          lost_location = ?, lost_date = ?, lost_time = ?, distinctive_features = ?,
          status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      itemName,
      category,
      description,
      color,
      brand,
      newImagePath,
      lostLocation,
      lostDate,
      lostTime,
      distinctiveFeatures,
      nextStatus,
      existing.id
    );

    db.prepare(`
      UPDATE items
      SET raw_title = ?, raw_description = ?, public_summary = ?, category = ?, brand = ?,
          incident_location_text = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      itemName,
      description,
      redactPII(description).cleanText,
      category,
      brand,
      lostLocation,
      nextStatus,
      existing.id
    );

    enqueueItemInvestigation(existing.id, 'UPDATED');

    const updated = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(existing.id);
    res.json({ message: 'Lost item report updated.', item: serializeLostItem(updated, req.user) });
  } catch (err) {
    cleanupFiles(files);
    next(err);
  }
}

export function deleteLostItem(req, res, next) {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Lost item report not found.' });
    if (existing.user_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You are not authorized to delete this lost item report.' });
    }

    db.prepare('DELETE FROM lost_items WHERE id = ?').run(existing.id);
    db.prepare('DELETE FROM items WHERE id = ?').run(existing.id);
    res.json({ message: 'Lost item report deleted.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// FOUND ITEMS CONTROLLERS
// ==========================================

export async function createFoundItem(req, res, next) {
  const files = collectUploadedFiles(req);
  try {
    const validationErr = validateCommonReportFields(req.body, 'FOUND');
    if (validationErr) {
      cleanupFiles(files);
      return res.status(400).json({ error: validationErr });
    }

    const db = getDb();
    const env = getEnv();
    const id = crypto.randomUUID();
    const {
      item_name,
      category,
      description,
      color = null,
      brand = null,
      found_location,
      possible_locations,
      found_date,
      found_time = null,
      distinctive_features = null,
      custody_location = null,
      custody_type = 'FINDER_HAND',
      incident_lat,
      incident_lng,
      private_facts
    } = req.body;

    const possibleLocs = parsePossibleLocations(possible_locations);
    const eventIso = `${found_date}T${found_time || '12:00'}:00`;
    const publicDesc = redactPII(String(description).trim()).cleanText;
    const validCustody = new Set(['N_A', 'FINDER_HAND', 'DESK', 'SECURITY']);
    const resolvedCustody = validCustody.has(custody_type) ? custody_type : 'FINDER_HAND';

    db.prepare(`
      INSERT INTO items (
        id, reporter_id, report_type, status, raw_title, raw_description, public_summary,
        category, brand, primary_colors_json,
        incident_location_text, possible_locations_json, incident_lat, incident_lng,
        custody_location_text, custody_type, event_time_start, ai_status
      ) VALUES (?, ?, 'FOUND', 'OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `).run(
      id,
      req.user.id,
      String(item_name).trim(),
      String(description).trim(),
      publicDesc,
      String(category).trim(),
      brand ? String(brand).trim() : null,
      JSON.stringify(color ? [String(color).trim()] : []),
      String(found_location).trim(),
      JSON.stringify(possibleLocs),
      incident_lat !== undefined && incident_lat !== '' ? Number(incident_lat) : null,
      incident_lng !== undefined && incident_lng !== '' ? Number(incident_lng) : null,
      custody_location ? String(custody_location).trim() : null,
      resolvedCustody,
      eventIso
    );

    const imagePath = await processFirstAndAllImages(files, id, db, env);

    db.prepare(`
      INSERT INTO found_items (
        id, user_id, item_name, category, description, color, brand, image_path,
        found_location, possible_locations_json, found_date, found_time, distinctive_features,
        custody_location, custody_type, incident_lat, incident_lng, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')
    `).run(
      id,
      req.user.id,
      String(item_name).trim(),
      String(category).trim(),
      String(description).trim(),
      color ? String(color).trim() : null,
      brand ? String(brand).trim() : null,
      imagePath,
      String(found_location).trim(),
      JSON.stringify(possibleLocs),
      String(found_date).trim(),
      found_time ? String(found_time).trim() : null,
      distinctive_features ? String(distinctive_features).trim() : null,
      custody_location ? String(custody_location).trim() : null,
      resolvedCustody,
      incident_lat !== undefined && incident_lat !== '' ? Number(incident_lat) : null,
      incident_lng !== undefined && incident_lng !== '' ? Number(incident_lng) : null
    );

    // Store distinctive features as hidden private fact as well for future verification
    if (distinctive_features && String(distinctive_features).trim()) {
      db.prepare(`
        INSERT INTO item_private_facts (id, item_id, fact_type, question_hint, secret_value, is_public)
        VALUES (?, ?, 'USER_SECRET', 'Distinctive characteristic', ?, 0)
      `).run(crypto.randomUUID(), id, String(distinctive_features).trim());
    }

    if (private_facts) {
      let parsed = [];
      try {
        parsed = typeof private_facts === 'string' ? JSON.parse(private_facts) : private_facts;
      } catch {
        parsed = [];
      }
      if (Array.isArray(parsed)) {
        const insertFact = db.prepare(`
          INSERT INTO item_private_facts (id, item_id, fact_type, question_hint, secret_value, is_public)
          VALUES (?, ?, 'USER_SECRET', ?, ?, 0)
        `);
        for (const fact of parsed.slice(0, 6)) {
          if (fact?.question_hint && fact?.secret_value) {
            insertFact.run(crypto.randomUUID(), id, String(fact.question_hint).trim(), String(fact.secret_value).trim());
          }
        }
      }
    }

    enqueueItemInvestigation(id, 'CREATED');

    const row = db.prepare('SELECT * FROM found_items WHERE id = ?').get(id);
    res.status(201).json({
      message: 'Found item report created. AI investigation started.',
      item: serializeFoundItem(row, req.user)
    });
  } catch (err) {
    cleanupFiles(files);
    next(err);
  }
}

export function listPublicFoundItems(req, res, next) {
  try {
    const db = getDb();
    const { category, q } = req.query;
    const conditions = [`status IN ('OPEN', 'MATCHED')`];
    const params = [];

    if (category) {
      conditions.push('category = ?');
      params.push(String(category));
    }
    if (q) {
      conditions.push('(LOWER(item_name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(found_location) LIKE ?)');
      const pat = `%${String(q).toLowerCase()}%`;
      params.push(pat, pat, pat);
    }

    const rows = db
      .prepare(`SELECT * FROM found_items WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 50`)
      .all(...params);

    res.json({ items: rows.map((r) => serializeFoundItem(r, req.user)) });
  } catch (err) {
    next(err);
  }
}

export function listMyFoundItems(req, res, next) {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM found_items WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    res.json({ items: rows.map((r) => serializeFoundItem(r, req.user)) });
  } catch (err) {
    next(err);
  }
}

export function getFoundItemById(req, res, next) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM found_items WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Found item report not found.' });
    res.json({ item: serializeFoundItem(row, req.user) });
  } catch (err) {
    next(err);
  }
}

export async function updateFoundItem(req, res, next) {
  const files = collectUploadedFiles(req);
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM found_items WHERE id = ?').get(req.params.id);
    if (!existing) {
      cleanupFiles(files);
      return res.status(404).json({ error: 'Found item report not found.' });
    }
    if (existing.user_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      cleanupFiles(files);
      return res.status(403).json({ error: 'You are not authorized to modify this found item report.' });
    }

    const env = getEnv();
    const newImagePath = await processFirstAndAllImages(files, existing.id, db, env);

    const allowedStatuses = new Set(['OPEN', 'MATCHED', 'RECOVERED', 'CLOSED']);
    const nextStatus = req.body.status && allowedStatuses.has(req.body.status) ? req.body.status : existing.status;

    const itemName = req.body.item_name !== undefined ? String(req.body.item_name).trim() : existing.item_name;
    const category = req.body.category !== undefined ? String(req.body.category).trim() : existing.category;
    const description = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
    const color = req.body.color !== undefined ? String(req.body.color).trim() : existing.color;
    const brand = req.body.brand !== undefined ? String(req.body.brand).trim() : existing.brand;
    const foundLocation = req.body.found_location !== undefined ? String(req.body.found_location).trim() : existing.found_location;
    const foundDate = req.body.found_date !== undefined ? String(req.body.found_date).trim() : existing.found_date;
    const foundTime = req.body.found_time !== undefined ? String(req.body.found_time).trim() : existing.found_time;
    const distinctiveFeatures =
      req.body.distinctive_features !== undefined
        ? String(req.body.distinctive_features).trim()
        : existing.distinctive_features;

    if (itemName.length < 2 || description.length < 5 || foundLocation.length < 2) {
      return res.status(400).json({ error: 'Updated title, description, or location is invalid.' });
    }

    db.prepare(`
      UPDATE found_items
      SET item_name = ?, category = ?, description = ?, color = ?, brand = ?,
          image_path = COALESCE(?, image_path),
          found_location = ?, found_date = ?, found_time = ?, distinctive_features = ?,
          status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      itemName,
      category,
      description,
      color,
      brand,
      newImagePath,
      foundLocation,
      foundDate,
      foundTime,
      distinctiveFeatures,
      nextStatus,
      existing.id
    );

    db.prepare(`
      UPDATE items
      SET raw_title = ?, raw_description = ?, public_summary = ?, category = ?, brand = ?,
          incident_location_text = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      itemName,
      description,
      redactPII(description).cleanText,
      category,
      brand,
      foundLocation,
      nextStatus,
      existing.id
    );

    enqueueItemInvestigation(existing.id, 'UPDATED');

    const updated = db.prepare('SELECT * FROM found_items WHERE id = ?').get(existing.id);
    res.json({ message: 'Found item report updated.', item: serializeFoundItem(updated, req.user) });
  } catch (err) {
    cleanupFiles(files);
    next(err);
  }
}

export function deleteFoundItem(req, res, next) {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM found_items WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Found item report not found.' });
    if (existing.user_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You are not authorized to delete this found item report.' });
    }

    db.prepare('DELETE FROM found_items WHERE id = ?').run(existing.id);
    db.prepare('DELETE FROM items WHERE id = ?').run(existing.id);
    res.json({ message: 'Found item report deleted.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// DASHBOARD SUMMARY API
// ==========================================

export function getDashboardSummary(req, res, next) {
  try {
    const db = getDb();
    const userId = req.user.id;

    const totalLost = db.prepare('SELECT COUNT(*) AS cnt FROM lost_items WHERE user_id = ?').get(userId).cnt;
    const totalFound = db.prepare('SELECT COUNT(*) AS cnt FROM found_items WHERE user_id = ?').get(userId).cnt;

    const potentialMatches = db
      .prepare(`
        SELECT COUNT(DISTINCT m.id) AS cnt
        FROM matches m
        LEFT JOIN lost_items li ON li.id = m.lost_item_id
        LEFT JOIN found_items fi ON fi.id = m.found_item_id
        LEFT JOIN items i1 ON i1.id = m.lost_item_id
        LEFT JOIN items i2 ON i2.id = m.found_item_id
        WHERE m.status != 'DISMISSED'
          AND (li.user_id = ? OR fi.user_id = ? OR i1.reporter_id = ? OR i2.reporter_id = ?)
      `)
      .get(userId, userId, userId, userId).cnt;

    const recoveredLost = db
      .prepare(`SELECT COUNT(*) AS cnt FROM lost_items WHERE user_id = ? AND status = 'RECOVERED'`)
      .get(userId).cnt;
    const recoveredFound = db
      .prepare(`SELECT COUNT(*) AS cnt FROM found_items WHERE user_id = ? AND status = 'RECOVERED'`)
      .get(userId).cnt;
    const recoveredItems = recoveredLost + recoveredFound;

    const recentLost = db
      .prepare(`SELECT id, item_name, lost_location AS location, status, created_at, 'LOST' AS report_type FROM lost_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
      .all(userId);
    const recentFound = db
      .prepare(`SELECT id, item_name, found_location AS location, status, created_at, 'FOUND' AS report_type FROM found_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
      .all(userId);

    const recentActivity = [...recentLost, ...recentFound]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 8);

    res.json({
      stats: {
        total_lost: totalLost,
        total_found: totalFound,
        potential_matches: potentialMatches,
        recovered_items: recoveredItems
      },
      recent_activity: recentActivity
    });
  } catch (err) {
    next(err);
  }
}
