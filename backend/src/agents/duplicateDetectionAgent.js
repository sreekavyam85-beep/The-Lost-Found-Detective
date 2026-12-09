import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { aiClient, isAiConfigured, AIConfigurationError } from '../services/aiClient.js';
import { hammingDistance, colorHistogramSimilarity } from '../services/imageService.js';
import { cosineSimilarity, safeParseVector } from '../services/vectorService.js';
import { haversineKm, locationTextOverlap } from '../services/geoService.js';
import { dispatchNotification } from './notificationAgent.js';

const DUPLICATE_JUDGE_PROMPT = `You are the Duplicate Detection Agent for Lost & Found Detective.
Multiple users sometimes report the SAME found item (or a user accidentally double-posts).
Given Item A and Item B of the same report_type, determine whether they describe the exact same physical report/sighting.
Never recommend deleting reports automatically; flag for clustering/administrator review.

Return ONLY valid JSON:
{
  "verdict": "CONFIRMED_EXACT|SUSPECTED|DISTINCT",
  "confidence": 0.0,
  "reason": "short concrete explanation"
}`;

export async function runDuplicateDetectionAgent(item) {
  const db = getDb();
  const toolCalls = [];

  const freshItem = db.prepare('SELECT * FROM items WHERE id = ?').get(item.id);
  const myImages = db.prepare('SELECT * FROM item_images WHERE item_id = ?').all(item.id);
  const mySemVec = safeParseVector(freshItem.semantic_embedding_json);
  const myVisVec = safeParseVector(freshItem.visual_embedding_json);

  const candidates = db
    .prepare(`
      SELECT * FROM items
      WHERE id != ?
        AND report_type = ?
        AND status IN ('OPEN', 'INVESTIGATING', 'MATCHED')
      ORDER BY created_at DESC
      LIMIT 40
    `)
    .all(item.id, item.report_type);

  toolCalls.push({ tool: 'db.candidatePreFilter', candidateCount: candidates.length });

  const suspicious = [];
  for (const cand of candidates) {
    const candImages = db.prepare('SELECT * FROM item_images WHERE item_id = ?').all(cand.id);
    let minHamming = null;
    let maxColorSim = null;

    for (const imgA of myImages) {
      for (const imgB of candImages) {
        const hd = hammingDistance(imgA.dhash, imgB.dhash);
        if (hd !== null && (minHamming === null || hd < minHamming)) minHamming = hd;
        try {
          const histA = JSON.parse(imgA.color_histogram_json || 'null');
          const histB = JSON.parse(imgB.color_histogram_json || 'null');
          const cs = colorHistogramSimilarity(histA, histB);
          if (cs !== null && (maxColorSim === null || cs > maxColorSim)) maxColorSim = cs;
        } catch {
          // ignore
        }
      }
    }

    const semSim = cosineSimilarity(mySemVec, safeParseVector(cand.semantic_embedding_json));
    const visSim = cosineSimilarity(myVisVec, safeParseVector(cand.visual_embedding_json));
    const textSim = locationTextOverlap(
      `${freshItem.raw_title} ${freshItem.raw_description} ${freshItem.incident_location_text}`,
      `${cand.raw_title} ${cand.raw_description} ${cand.incident_location_text}`
    );
    const distKm = haversineKm(freshItem.incident_lat, freshItem.incident_lng, cand.incident_lat, cand.incident_lng);
    const hoursApart = Math.abs(Date.parse(freshItem.created_at) - Date.parse(cand.created_at)) / 36e5;

    const strongDhash = minHamming !== null && minHamming <= 10;
    const strongSemantic = (semSim ?? 0) >= 0.84;
    const strongVisual = (visSim ?? 0) >= 0.85 && (maxColorSim ?? 0) >= 0.75;
    const strongTextFallback = semSim === null && textSim >= 0.65 && hoursApart <= 72;
    const closeGeo = distKm === null || distKm <= 2.5;

    if (strongDhash || (closeGeo && (strongSemantic || strongVisual || strongTextFallback))) {
      const heuristicScore = Math.max(
        minHamming !== null ? Math.max(0, 1 - minHamming / 32) : 0,
        semSim ?? 0,
        visSim ?? 0,
        textSim
      );
      suspicious.push({ cand, minHamming, semSim, visSim, distKm, textSim, heuristicScore });
    }
  }

  suspicious.sort((a, b) => b.heuristicScore - a.heuristicScore);
  const topPairs = suspicious.slice(0, 3);
  toolCalls.push({ tool: 'imageService.dHash_and_similarityCompare', flaggedPairs: topPairs.length });

  let exactMergedInto = null;
  let clustersCreated = 0;
  let usedFallback = false;

  for (const pair of topPairs) {
    let verdict = 'SUSPECTED';
    let reason = `High similarity (dHash dist=${pair.minHamming ?? 'n/a'}, semantic=${pair.semSim?.toFixed(2) ?? 'n/a'}, textOverlap=${pair.textSim.toFixed(2)})`;

    if (pair.minHamming !== null && pair.minHamming <= 4 && (pair.semSim ?? 0.9) >= 0.85) {
      verdict = 'CONFIRMED_EXACT';
      reason = `Near-identical image fingerprint (dHash Hamming distance ${pair.minHamming}) and matching report context.`;
    } else if (isAiConfigured()) {
      try {
        const judged = await aiClient.generateJson({
          systemPrompt: DUPLICATE_JUDGE_PROMPT,
          userPrompt: `Item A (${freshItem.created_at}): ${freshItem.public_summary || freshItem.raw_title} | Loc: ${freshItem.incident_location_text}
Item B (${pair.cand.created_at}): ${pair.cand.public_summary || pair.cand.raw_title} | Loc: ${pair.cand.incident_location_text}
Signals: dHash Hamming=${pair.minHamming ?? 'none'}, semantic=${pair.semSim?.toFixed(3) ?? 'n/a'}, visual=${pair.visSim?.toFixed(3) ?? 'n/a'}, distanceKm=${pair.distKm?.toFixed(2) ?? 'unknown'}`,
          temperature: 0.1
        });
        toolCalls.push({ tool: 'aiClient.duplicateJudge', verdict: judged.verdict });
        verdict = judged.verdict || 'DISTINCT';
        reason = judged.reason || reason;
      } catch (err) {
        if (err instanceof AIConfigurationError) {
          usedFallback = true;
          verdict = 'SUSPECTED';
          reason += ' (Flagged deterministically for admin review; AI judge unavailable)';
        } else {
          throw err;
        }
      }
    } else {
      usedFallback = true;
      verdict = 'SUSPECTED';
      reason += ' (Flagged deterministically for admin review; AI key not configured)';
    }

    if (verdict === 'DISTINCT') continue;

    const existingMember = db
      .prepare('SELECT cluster_id FROM duplicate_cluster_members WHERE item_id = ?')
      .get(pair.cand.id);

    let clusterId = existingMember?.cluster_id;
    const clusterStatus = verdict === 'CONFIRMED_EXACT' ? 'CONFIRMED' : 'SUSPECTED';

    if (!clusterId) {
      clusterId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO duplicate_clusters (id, canonical_item_id, report_type, status, reason)
        VALUES (?, ?, ?, ?, ?)
      `).run(clusterId, pair.cand.id, freshItem.report_type, clusterStatus, reason);

      db.prepare(`
        INSERT OR IGNORE INTO duplicate_cluster_members (id, cluster_id, item_id, similarity_score, adjudication_notes)
        VALUES (?, ?, ?, 1.0, 'Canonical original report')
      `).run(crypto.randomUUID(), clusterId, pair.cand.id);
    } else if (clusterStatus === 'CONFIRMED') {
      db.prepare(`UPDATE duplicate_clusters SET status = 'CONFIRMED', updated_at = datetime('now') WHERE id = ?`).run(
        clusterId
      );
    }

    db.prepare(`
      INSERT OR IGNORE INTO duplicate_cluster_members (id, cluster_id, item_id, similarity_score, adjudication_notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), clusterId, freshItem.id, Number(pair.heuristicScore.toFixed(3)), reason);

    clustersCreated += 1;

    if (verdict === 'CONFIRMED_EXACT') {
      // Never delete reports; mark status as DUPLICATE_MERGED while preserving records for admin audit
      db.prepare(`UPDATE items SET status = 'DUPLICATE_MERGED', updated_at = datetime('now') WHERE id = ?`).run(
        freshItem.id
      );
      exactMergedInto = pair.cand.id;
    }

    await dispatchNotification({
      userId: freshItem.reporter_id,
      type: 'DUPLICATE_DETECTED',
      title: verdict === 'CONFIRMED_EXACT' ? 'Duplicate Report Linked' : 'Possible Duplicate Sighting Flagged',
      body: reason,
      linkUrl: `/items/${pair.cand.id}`,
      dedupeKey: `dup:${clusterId}:${freshItem.id}`
    });

    if (exactMergedInto) break;
  }

  return {
    fallback: usedFallback && clustersCreated > 0,
    toolCalls,
    exactMergedInto,
    summary: exactMergedInto
      ? `Confirmed exact duplicate of item ${exactMergedInto.slice(0, 8)}; linked into canonical cluster (no data deleted).`
      : clustersCreated > 0
      ? `Flagged ${clustersCreated} suspected duplicate sighting(s) for administrator review.`
      : 'No duplicate sightings detected.'
  };
}
