import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { aiClient, isAiConfigured, AIConfigurationError } from '../services/aiClient.js';
import { cosineSimilarity, safeParseVector } from '../services/vectorService.js';
import { scoreGeoPair, locationTextOverlap } from '../services/geoService.js';
import { hammingDistance, colorHistogramSimilarity } from '../services/imageService.js';
import { dispatchNotification } from './notificationAgent.js';

const CROSS_ENCODER_PROMPT = `You are the Semantic Matching Agent for Lost & Found Detective.
Compare a LOST item and a FOUND item using their attributes, visual traits, location context, and timeline.
Explain clearly why they might be the same item AND list any discrepancies or uncertainties.
Never reveal private vault facts. Never claim a similarity score proves two objects are identical.

Return ONLY valid JSON:
{
  "semantic_adjustment": 0.0,
  "confidence_summary": "1-2 sentence detective assessment",
  "matched_traits": ["specific matching evidence"],
  "caveats": ["specific gap or discrepancy to verify"]
}
Note: semantic_adjustment must be a number between -0.20 and +0.20.`;

export function classifyMatchScore(overallPct) {
  if (overallPct >= 75) return 'High Potential Match';
  if (overallPct >= 55) return 'Possible Match';
  return 'Weak Match';
}

export function computeTemporalScore(lostItem, foundItem) {
  const lostMs = Date.parse(lostItem.event_time_start);
  const foundMs = Date.parse(foundItem.event_time_start);

  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 0.6, note: 'Incomplete timestamps; neutral temporal weighting applied.' };
  }

  const diffDays = (foundMs - lostMs) / (1000 * 60 * 60 * 24);

  if (diffDays >= -0.25 && diffDays <= 14) {
    const score = Math.max(0.55, 1.0 - Math.max(0, diffDays) * 0.028);
    return {
      score: Number(score.toFixed(4)),
      note:
        diffDays >= 0
          ? `Found ${diffDays.toFixed(1)} day(s) after reported loss (chronologically consistent).`
          : `Found within 6 hours of estimated loss window (consistent with clock/memory variance).`
    };
  }

  if (diffDays > 14 && diffDays <= 60) {
    const score = Math.max(0.3, 0.55 - (diffDays - 14) * 0.005);
    return {
      score: Number(score.toFixed(4)),
      note: `Found ${Math.round(diffDays)} days after loss (long gap, still plausible).`
    };
  }

  if (diffDays < -0.25 && diffDays >= -2.0) {
    return {
      score: 0.45,
      note: `Found ~${Math.abs(diffDays).toFixed(1)} day(s) before estimated loss time (possible date recall error).`
    };
  }

  return {
    score: 0.1,
    note: `Temporal mismatch: found ${Math.abs(diffDays).toFixed(1)} day(s) ${diffDays < 0 ? 'before' : 'after'} loss.`
  };
}

export function computeCharacteristicsScore(itemA, itemB) {
  let hits = 0;
  let checks = 0;

  if (itemA.category && itemB.category) {
    checks += 1;
    if (itemA.category === itemB.category) hits += 1;
  }

  if (itemA.brand && itemB.brand) {
    checks += 1;
    if (itemA.brand.trim().toLowerCase() === itemB.brand.trim().toLowerCase()) hits += 1;
  }

  const colorsA = JSON.parse(itemA.primary_colors_json || '[]').map((c) => String(c).toLowerCase());
  const colorsB = JSON.parse(itemB.primary_colors_json || '[]').map((c) => String(c).toLowerCase());
  if (colorsA.length > 0 && colorsB.length > 0) {
    checks += 1;
    if (colorsA.some((c) => colorsB.some((cb) => cb.includes(c) || c.includes(cb)))) hits += 1;
  }

  if (itemA.material && itemB.material) {
    checks += 1;
    if (itemA.material.trim().toLowerCase() === itemB.material.trim().toLowerCase()) hits += 1;
  }

  const marksA = JSON.parse(itemA.distinguishing_marks_json || '[]').join(' ');
  const marksB = JSON.parse(itemB.distinguishing_marks_json || '[]').join(' ');
  if (marksA && marksB) {
    checks += 1;
    hits += locationTextOverlap(marksA, marksB);
  }

  return checks > 0 ? Number((hits / checks).toFixed(4)) : 0.5;
}

export function computeVisualPairScore(itemA, imagesA, itemB, imagesB) {
  const visVecA = safeParseVector(itemA.visual_embedding_json);
  const visVecB = safeParseVector(itemB.visual_embedding_json);
  const visCos = cosineSimilarity(visVecA, visVecB);

  let bestColor = null;
  let bestDhashSim = null;

  for (const imgA of imagesA) {
    for (const imgB of imagesB) {
      const hd = hammingDistance(imgA.dhash, imgB.dhash);
      if (hd !== null) {
        const sim = Math.max(0, 1 - hd / 32);
        if (bestDhashSim === null || sim > bestDhashSim) bestDhashSim = sim;
      }
      try {
        const cs = colorHistogramSimilarity(
          JSON.parse(imgA.color_histogram_json || 'null'),
          JSON.parse(imgB.color_histogram_json || 'null')
        );
        if (cs !== null && (bestColor === null || cs > bestColor)) bestColor = cs;
      } catch {
        // ignore
      }
    }
  }

  const attrOverlap = computeCharacteristicsScore(itemA, itemB);

  if (visCos !== null) {
    const blended = visCos * 0.65 + (bestColor ?? attrOverlap) * 0.2 + (bestDhashSim ?? visCos) * 0.15;
    return { available: true, score: Number(Math.min(1, blended).toFixed(4)) };
  }

  if (imagesA.length > 0 && imagesB.length > 0) {
    const blended = (bestColor ?? 0.5) * 0.4 + (bestDhashSim ?? 0.4) * 0.25 + attrOverlap * 0.35;
    return { available: true, score: Number(Math.min(1, blended).toFixed(4)) };
  }

  return { available: false, score: attrOverlap };
}

function getNormalizedWeights(hasVisual) {
  const { matchWeights } = getEnv();
  const raw = hasVisual
    ? {
        image: matchWeights.image,
        description: matchWeights.description,
        characteristics: matchWeights.characteristics,
        location: matchWeights.location,
        time: matchWeights.time
      }
    : {
        image: matchWeights.image * 0.25,
        description: matchWeights.description + matchWeights.image * 0.45,
        characteristics: matchWeights.characteristics + matchWeights.image * 0.15,
        location: matchWeights.location + matchWeights.image * 0.10,
        time: matchWeights.time + matchWeights.image * 0.05
      };

  const sum = raw.image + raw.description + raw.characteristics + raw.location + raw.time || 1;
  return {
    image: raw.image / sum,
    description: raw.description / sum,
    characteristics: raw.characteristics / sum,
    location: raw.location / sum,
    time: raw.time / sum
  };
}

export async function runSemanticMatchingAgent(item) {
  const db = getDb();
  const toolCalls = [];

  const freshItem = db.prepare('SELECT * FROM items WHERE id = ?').get(item.id);
  if (!freshItem || freshItem.status === 'DUPLICATE_MERGED' || freshItem.status === 'RECOVERED') {
    return { toolCalls, summary: 'Item is merged or recovered; matching skipped.' };
  }

  const oppositeType = freshItem.report_type === 'LOST' ? 'FOUND' : 'LOST';
  const myImages = db.prepare('SELECT * FROM item_images WHERE item_id = ?').all(freshItem.id);
  const mySemVec = safeParseVector(freshItem.semantic_embedding_json);

  const candidates = db
    .prepare(`
      SELECT * FROM items
      WHERE report_type = ?
        AND reporter_id != ?
        AND status IN ('OPEN', 'INVESTIGATING', 'MATCHED', 'CLAIM_IN_PROGRESS')
      ORDER BY created_at DESC
      LIMIT 60
    `)
    .all(oppositeType, freshItem.reporter_id);

  toolCalls.push({ tool: 'db.oppositePoolQuery', oppositeType, candidateCount: candidates.length });

  const scoredCandidates = [];
  for (const cand of candidates) {
    if (
      freshItem.category &&
      cand.category &&
      freshItem.category !== 'other' &&
      cand.category !== 'other' &&
      freshItem.category !== cand.category
    ) {
      continue;
    }

    const lostItem = freshItem.report_type === 'LOST' ? freshItem : cand;
    const foundItem = freshItem.report_type === 'FOUND' ? freshItem : cand;

    const candImages = db.prepare('SELECT * FROM item_images WHERE item_id = ?').all(cand.id);
    const vis = computeVisualPairScore(freshItem, myImages, cand, candImages);
    const charScore = computeCharacteristicsScore(freshItem, cand);
    const semCos = cosineSimilarity(mySemVec, safeParseVector(cand.semantic_embedding_json));
    const tokenSim = locationTextOverlap(
      `${freshItem.raw_title} ${freshItem.public_summary || freshItem.raw_description}`,
      `${cand.raw_title} ${cand.public_summary || cand.raw_description}`
    );
    const baseDescription = semCos !== null ? semCos * 0.8 + tokenSim * 0.2 : Math.min(1, tokenSim * 0.65 + charScore * 0.35);

    const geo = scoreGeoPair(
      {
        ...freshItem,
        movement_clues: JSON.parse(freshItem.movement_clues_json || '[]'),
        possible_locations: JSON.parse(freshItem.possible_locations_json || '[]')
      },
      {
        ...cand,
        movement_clues: JSON.parse(cand.movement_clues_json || '[]'),
        possible_locations: JSON.parse(cand.possible_locations_json || '[]')
      }
    );
    const temporal = computeTemporalScore(lostItem, foundItem);
    const w = getNormalizedWeights(vis.available);

    const rawOverall =
      (vis.score * w.image +
        baseDescription * w.description +
        charScore * w.characteristics +
        geo.score * w.location +
        temporal.score * w.time) *
      100;

    scoredCandidates.push({
      cand,
      lostItem,
      foundItem,
      vis,
      charScore,
      baseDescription,
      geo,
      temporal,
      weights: w,
      rawOverall
    });
  }

  scoredCandidates.sort((a, b) => b.rawOverall - a.rawOverall);
  const topCandidates = scoredCandidates.slice(0, 6).filter((c) => c.rawOverall >= 40);
  toolCalls.push({ tool: 'matching.fiveSignalPreRank', shortlisted: topCandidates.length });

  let matchesPersisted = 0;
  let usedFallback = false;

  for (const entry of topCandidates) {
    let semanticAdj = 0;
    let explanation = {
      confidence_summary: `${entry.geo.rationale}. ${entry.temporal.note}`,
      matched_traits: [
        entry.lostItem.category === entry.foundItem.category ? `Same category (${entry.lostItem.category})` : null,
        entry.vis.available ? `Visual similarity ${(entry.vis.score * 100).toFixed(0)}%` : null,
        entry.charScore >= 0.7 ? `Characteristics overlap ${(entry.charScore * 100).toFixed(0)}%` : null
      ].filter(Boolean),
      caveats: [
        !entry.vis.available ? 'One or both reports lack photos; visual comparison limited.' : null,
        'Similarity score is an investigative aid, not proof that two items are identical.'
      ].filter(Boolean),
      location_rationale: entry.geo.rationale,
      temporal_note: entry.temporal.note,
      scoring_mode: isAiConfigured() ? 'AI_AND_DETERMINISTIC' : 'DETERMINISTIC_FALLBACK_NO_AI_KEY',
      weights_used: entry.weights
    };

    if (isAiConfigured()) {
      try {
        const llmReview = await aiClient.generateJson({
          systemPrompt: CROSS_ENCODER_PROMPT,
          userPrompt: `LOST ITEM:
Title/Summary: ${entry.lostItem.public_summary || entry.lostItem.raw_title}
Category: ${entry.lostItem.category || 'unknown'} | Brand: ${entry.lostItem.brand || 'unknown'} | Colors: ${entry.lostItem.primary_colors_json} | Marks: ${entry.lostItem.distinguishing_marks_json}
Incident Loc: ${entry.lostItem.incident_location_text} | Clues: ${entry.lostItem.movement_clues_json}

FOUND ITEM:
Title/Summary: ${entry.foundItem.public_summary || entry.foundItem.raw_title}
Category: ${entry.foundItem.category || 'unknown'} | Brand: ${entry.foundItem.brand || 'unknown'} | Colors: ${entry.foundItem.primary_colors_json} | Marks: ${entry.foundItem.distinguishing_marks_json}
Incident Loc: ${entry.foundItem.incident_location_text} | Custody Loc: ${entry.foundItem.custody_location_text || 'With finder'}

Pre-computed signals: Image=${(entry.vis.score * 100).toFixed(0)}%, Description=${(entry.baseDescription * 100).toFixed(0)}%, Characteristics=${(entry.charScore * 100).toFixed(0)}%, Location=${(entry.geo.score * 100).toFixed(0)}%, Temporal=${(entry.temporal.score * 100).toFixed(0)}%`,
          temperature: 0.1
        });
        toolCalls.push({ tool: 'aiClient.crossEncoder', targetId: entry.cand.id.slice(0, 8) });

        semanticAdj = Math.max(-0.2, Math.min(0.2, Number(llmReview.semantic_adjustment || 0)));
        explanation = {
          ...explanation,
          confidence_summary: llmReview.confidence_summary || explanation.confidence_summary,
          matched_traits: Array.isArray(llmReview.matched_traits) ? llmReview.matched_traits : explanation.matched_traits,
          caveats: [
            ...(Array.isArray(llmReview.caveats) ? llmReview.caveats : explanation.caveats),
            'Similarity score is an investigative aid, not proof that two items are identical.'
          ]
        };
      } catch (err) {
        if (err instanceof AIConfigurationError) {
          usedFallback = true;
          explanation.scoring_mode = 'DETERMINISTIC_FALLBACK_NO_AI_KEY';
        } else {
          explanation.caveats.push(`LLM cross-encoder unavailable (${err.message}); scored with vector & deterministic signals.`);
        }
      }
    } else {
      usedFallback = true;
    }

    const finalDescription = Math.max(0, Math.min(1, entry.baseDescription + semanticAdj));
    const w = entry.weights;
    const overallPct = Number(
      (
        (entry.vis.score * w.image +
          finalDescription * w.description +
          entry.charScore * w.characteristics +
          entry.geo.score * w.location +
          entry.temporal.score * w.time) *
        100
      ).toFixed(1)
    );

    if (overallPct < 40) continue;

    const classification = classifyMatchScore(overallPct);
    const visualPct = Number((entry.vis.score * 100).toFixed(1));
    const semanticPct = Number((finalDescription * 100).toFixed(1));
    const charPct = Number((entry.charScore * 100).toFixed(1));
    const locationPct = Number((entry.geo.score * 100).toFixed(1));
    const temporalPct = Number((entry.temporal.score * 100).toFixed(1));

    const existing = db
      .prepare('SELECT id, status FROM matches WHERE lost_item_id = ? AND found_item_id = ?')
      .get(entry.lostItem.id, entry.foundItem.id);

    let matchId;
    if (existing) {
      if (existing.status === 'DISMISSED') continue;
      matchId = existing.id;
      db.prepare(`
        UPDATE matches
        SET visual_score = ?, semantic_score = ?, characteristics_score = ?,
            location_score = ?, temporal_score = ?, overall_score = ?,
            classification = ?, match_score = ?, match_status = ?,
            explanation_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        visualPct,
        semanticPct,
        charPct,
        locationPct,
        temporalPct,
        overallPct,
        classification,
        overallPct,
        classification,
        JSON.stringify(explanation),
        matchId
      );
    } else {
      matchId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO matches (
          id, lost_item_id, found_item_id, visual_score, semantic_score, characteristics_score,
          location_score, temporal_score, overall_score, classification, match_score, match_status,
          explanation_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(
        matchId,
        entry.lostItem.id,
        entry.foundItem.id,
        visualPct,
        semanticPct,
        charPct,
        locationPct,
        temporalPct,
        overallPct,
        classification,
        overallPct,
        classification,
        JSON.stringify(explanation)
      );

      // Initialize recovery tracking entry at POTENTIAL_MATCH_FOUND
      if (overallPct >= 55) {
        db.prepare(`
          INSERT INTO recoveries (id, match_id, recovery_status, history_json)
          VALUES (?, ?, 'POTENTIAL_MATCH_FOUND', ?)
        `).run(
          crypto.randomUUID(),
          matchId,
          JSON.stringify([{ status: 'POTENTIAL_MATCH_FOUND', note: `${classification} (${overallPct}%)`, at: new Date().toISOString() }])
        );
      }
    }

    matchesPersisted += 1;

    if (overallPct >= 55) {
      db.prepare(`UPDATE items SET status = 'MATCHED', updated_at = datetime('now') WHERE id IN (?, ?) AND status = 'OPEN'`).run(
        entry.lostItem.id,
        entry.foundItem.id
      );
      db.prepare(`UPDATE lost_items SET status = 'MATCHED', updated_at = datetime('now') WHERE id = ? AND status = 'OPEN'`).run(
        entry.lostItem.id
      );
      db.prepare(`UPDATE found_items SET status = 'MATCHED', updated_at = datetime('now') WHERE id = ? AND status = 'OPEN'`).run(
        entry.foundItem.id
      );

      await dispatchNotification({
        userId: entry.lostItem.reporter_id,
        type: 'MATCH_FOUND',
        title: `${classification} (${overallPct}%)`,
        body: explanation.confidence_summary,
        linkUrl: `/items/${entry.lostItem.id}`,
        dedupeKey: `match:${matchId}:lost:${Math.floor(overallPct / 5)}`,
        score: overallPct
      });

      await dispatchNotification({
        userId: entry.foundItem.reporter_id,
        type: 'MATCH_FOUND',
        title: `${classification} with Lost Report (${overallPct}%)`,
        body: explanation.confidence_summary,
        linkUrl: `/items/${entry.foundItem.id}`,
        dedupeKey: `match:${matchId}:found:${Math.floor(overallPct / 5)}`,
        score: overallPct
      });
    }
  }

  return {
    fallback: usedFallback,
    toolCalls,
    matchesPersisted,
    summary: `Evaluated ${candidates.length} opposite-type report(s); persisted ${matchesPersisted} explainable match(es)${usedFallback ? ' (deterministic scoring mode)' : ''}.`
  };
}
