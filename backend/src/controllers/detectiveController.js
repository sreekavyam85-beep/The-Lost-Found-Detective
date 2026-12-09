import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { aiClient, isAiConfigured, AIConfigurationError } from '../services/aiClient.js';
import { processUploadedImage, hammingDistance, colorHistogramSimilarity, rgbToColorName } from '../services/imageService.js';
import { cosineSimilarity } from '../services/vectorService.js';
import { locationTextOverlap, scoreGeoPair } from '../services/geoService.js';
import { classifyMatchScore, computeTemporalScore } from '../agents/semanticMatchingAgent.js';

const DETECTIVE_QUERY_PROMPT = `You are the AI Detective Query Analyzer.
Extract structured investigation clues from the user's natural language search query (any language).
Never invent database records.

Return ONLY valid JSON:
{
  "object_type": "string or null",
  "category": "electronics|wallet_bag|keys|documents_id|accessories|clothing|pets|other|null",
  "colors": ["string"],
  "brand": "string or null",
  "distinctive_features": ["string"],
  "possible_locations": ["string"],
  "keywords": ["important search keywords"],
  "time_hint": "string or null"
}`;

function parseDeterministicQuery(rawQuery, locationHint) {
  const text = `${rawQuery} ${locationHint || ''}`.toLowerCase();
  const stop = new Set(['lost', 'found', 'yesterday', 'today', 'near', 'around', 'with', 'have', 'somewhere', 'between', 'afternoon', 'morning', 'evening', 'the', 'and', 'my', 'was', 'has']);
  const keywords = [...new Set(text.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !stop.has(w)))];

  let category = null;
  if (/(phone|laptop|earbud|airpod|headphone|tablet|watch|charger)/.test(text)) category = 'electronics';
  else if (/(wallet|backpack|bag|purse|tote)/.test(text)) category = 'wallet_bag';
  else if (/(key|keychain)/.test(text)) category = 'keys';
  else if (/(passport|id|license|card)/.test(text)) category = 'documents_id';
  else if (/(glasses|ring|umbrella|bottle)/.test(text)) category = 'accessories';

  const colorWords = ['black', 'white', 'blue', 'navy', 'red', 'green', 'silver', 'gray', 'grey', 'brown', 'yellow', 'purple', 'pink', 'orange'];
  const colors = colorWords.filter((c) => text.includes(c));
  const possibleLocations = locationHint
    ? locationHint.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    object_type: keywords[0] || null,
    category,
    colors,
    brand: null,
    distinctive_features: [],
    possible_locations: possibleLocations,
    keywords,
    time_hint: null
  };
}

export async function investigateQuery(req, res, next) {
  const uploadedFile = req.file;
  const tmpPublicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfd-detective-'));

  try {
    const {
      query = '',
      search_type = 'ALL', // 'LOST' | 'FOUND' | 'ALL'
      location = '',
      date_from = '',
      date_to = ''
    } = req.body;

    if (!String(query).trim() && !String(location).trim() && !uploadedFile) {
      return res.status(400).json({ error: 'Provide a description, location clue, or photo to investigate.' });
    }

    const db = getDb();
    const env = getEnv();
    const agentTrace = [];
    let aiMode = isAiConfigured() ? 'AI_POWERED' : 'DETERMINISTIC_FALLBACK_NO_AI_KEY';

    // Step 1: Item & Query Analysis Agent
    const t1 = Date.now();
    let extractedQuery = parseDeterministicQuery(query, location);
    let queryEmbedding = null;
    if (isAiConfigured() && String(query).trim()) {
      try {
        const aiParsed = await aiClient.generateJson({
          systemPrompt: DETECTIVE_QUERY_PROMPT,
          userPrompt: `User query: "${query}"\nExtra location input: "${location}"`,
          temperature: 0.1
        });
        extractedQuery = {
          ...extractedQuery,
          ...aiParsed,
          possible_locations: [
            ...new Set([
              ...(Array.isArray(aiParsed.possible_locations) ? aiParsed.possible_locations : []),
              ...extractedQuery.possible_locations
            ])
          ]
        };
        queryEmbedding = await aiClient.embedText(`${query} ${location}`);
        agentTrace.push({
          agent_name: 'ItemAnalysisAgent',
          task: 'Parse natural language query & generate semantic embedding',
          status: 'SUCCESS',
          summary: `Extracted category=${extractedQuery.category || 'any'}, colors=${(extractedQuery.colors || []).join(', ') || 'none'}.`,
          duration_ms: Date.now() - t1
        });
      } catch (err) {
        if (err instanceof AIConfigurationError) {
          aiMode = 'DETERMINISTIC_FALLBACK_NO_AI_KEY';
        }
        agentTrace.push({
          agent_name: 'ItemAnalysisAgent',
          task: 'Parse natural language query',
          status: 'FALLBACK',
          summary: `Deterministic keyword parser used (${err.message}).`,
          duration_ms: Date.now() - t1
        });
      }
    } else {
      agentTrace.push({
        agent_name: 'ItemAnalysisAgent',
        task: 'Parse natural language query',
        status: 'FALLBACK',
        summary: isAiConfigured()
          ? 'Query text empty; image/location signals prioritized.'
          : 'AI API key not configured; deterministic keyword & attribute extractor executed.',
        duration_ms: Date.now() - t1
      });
    }

    // Step 2: Visual Fingerprint Analysis (if photo attached)
    const t2 = Date.now();
    let probeVisual = null;
    if (uploadedFile) {
      const processed = await processUploadedImage(uploadedFile.path, tmpPublicDir);
      const pixelColor = rgbToColorName(processed.colorSummary.meanRgb);
      probeVisual = {
        dhash: processed.dhash,
        colorSummary: processed.colorSummary,
        dominant_color: pixelColor,
        vision_traits: null,
        visual_embedding: null
      };

      if (isAiConfigured()) {
        try {
          const vision = await aiClient.generateJson({
            systemPrompt: `Identify object, category, colors, and visible features from this search image. Never invent unseen details. Return JSON {"object":string,"category":string,"color":string,"features":[string],"visual_description":string}`,
            userPrompt: 'Analyze this reference photo for lost & found search.',
            images: [{ path: processed.publicPath, mimeType: 'image/webp' }],
            temperature: 0.1
          });
          probeVisual.vision_traits = vision;
          probeVisual.visual_embedding = await aiClient.embedText(
            `${vision.object || ''} ${vision.color || ''} ${(vision.features || []).join(' ')} ${vision.visual_description || ''}`
          );
          agentTrace.push({
            agent_name: 'VisualFingerprintAgent',
            task: 'Compute dHash, color signature, and Vision AI traits',
            status: 'SUCCESS',
            summary: `Identified ${vision.object || 'object'} (${vision.color || pixelColor}), dHash ${processed.dhash.slice(0, 8)}.`,
            duration_ms: Date.now() - t2
          });
        } catch (err) {
          agentTrace.push({
            agent_name: 'VisualFingerprintAgent',
            task: 'Compute perceptual hash & color signature',
            status: 'FALLBACK',
            summary: `Vision AI unavailable (${err.message}); using dHash ${processed.dhash.slice(0, 8)} and pixel color ${pixelColor}.`,
            duration_ms: Date.now() - t2
          });
        }
      } else {
        agentTrace.push({
          agent_name: 'VisualFingerprintAgent',
          task: 'Compute deterministic perceptual hash & pixel color',
          status: 'FALLBACK',
          summary: `Computed dHash ${processed.dhash.slice(0, 8)} and pixel tone ${pixelColor} (Vision AI key not configured).`,
          duration_ms: Date.now() - t2
        });
      }
    } else {
      agentTrace.push({
        agent_name: 'VisualFingerprintAgent',
        task: 'Visual inspection',
        status: 'SKIPPED',
        summary: 'No reference image attached to search.',
        duration_ms: 0
      });
    }

    // Step 3: Location Investigation Agent
    const t3 = Date.now();
    const searchLocations = [...new Set([location, ...(extractedQuery.possible_locations || [])].filter(Boolean))];
    agentTrace.push({
      agent_name: 'LocationInvestigationAgent',
      task: 'Resolve candidate search zones & corridor text',
      status: isAiConfigured() ? 'SUCCESS' : 'FALLBACK',
      summary: searchLocations.length > 0
        ? `Comparing records against ${searchLocations.length} location clue(s): ${searchLocations.join(', ')}.`
        : 'No location filter specified; scanning across all active zones.',
      duration_ms: Date.now() - t3
    });

    // Step 4: Deterministic SQLite Candidate Search & Multi-Signal Ranking
    const t4 = Date.now();
    const typeFilter = ['LOST', 'FOUND'].includes(search_type)
      ? `report_type = '${search_type}'`
      : `report_type IN ('LOST', 'FOUND')`;

    const candidates = db
      .prepare(`
        SELECT * FROM items
        WHERE ${typeFilter}
          AND status IN ('OPEN', 'INVESTIGATING', 'MATCHED', 'CLAIM_IN_PROGRESS')
        ORDER BY created_at DESC
        LIMIT 80
      `)
      .all();

    const getImgs = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC');
    const w = env.matchWeights;
    const wSum = w.image + w.description + w.characteristics + w.location + w.time || 1;

    const ranked = [];
    for (const cand of candidates) {
      // Optional date range gate
      if (date_from && cand.event_time_start < date_from) continue;
      if (date_to && cand.event_time_start > `${date_to}T23:59:59`) continue;

      const candImgs = getImgs.all(cand.id);
      const candColors = JSON.parse(cand.primary_colors_json || '[]').map((c) => String(c).toLowerCase());
      const candMarks = JSON.parse(cand.distinguishing_marks_json || '[]').join(' ');

      // 1. Visual Score
      let visualScore = 0.5;
      if (probeVisual && candImgs.length > 0) {
        let bestDhash = 0;
        let bestColor = 0;
        for (const ci of candImgs) {
          const hd = hammingDistance(probeVisual.dhash, ci.dhash);
          if (hd !== null) bestDhash = Math.max(bestDhash, Math.max(0, 1 - hd / 32));
          try {
            const cs = colorHistogramSimilarity(probeVisual.colorSummary, JSON.parse(ci.color_histogram_json || 'null'));
            if (cs !== null) bestColor = Math.max(bestColor, cs);
          } catch {
            // ignore
          }
        }
        const visCos = cosineSimilarity(
          probeVisual.visual_embedding,
          cand.visual_embedding_json ? JSON.parse(cand.visual_embedding_json) : null
        );
        visualScore = visCos !== null ? visCos * 0.6 + bestColor * 0.25 + bestDhash * 0.15 : bestColor * 0.55 + bestDhash * 0.45;
      } else if (!probeVisual) {
        visualScore = 0.5;
      } else {
        visualScore = 0.25;
      }

      // 2. Semantic Description Score
      let semScore = locationTextOverlap(
        `${query} ${extractedQuery.keywords.join(' ')}`,
        `${cand.raw_title} ${cand.public_summary || cand.raw_description}`
      );
      if (queryEmbedding && cand.semantic_embedding_json) {
        const cos = cosineSimilarity(queryEmbedding, JSON.parse(cand.semantic_embedding_json));
        if (cos !== null) semScore = cos * 0.75 + semScore * 0.25;
      }

      // 3. Characteristics Score
      let charHits = 0;
      let charChecks = 0;
      const targetCat = probeVisual?.vision_traits?.category || extractedQuery.category;
      if (targetCat && cand.category) {
        charChecks += 1;
        if (targetCat === cand.category) charHits += 1;
      }
      const targetColors = [
        ...(extractedQuery.colors || []),
        ...(probeVisual?.dominant_color ? [probeVisual.dominant_color.toLowerCase()] : [])
      ];
      if (targetColors.length > 0 && candColors.length > 0) {
        charChecks += 1;
        if (targetColors.some((tc) => candColors.some((cc) => cc.includes(tc) || tc.includes(cc)))) charHits += 1;
      }
      if (extractedQuery.brand && cand.brand) {
        charChecks += 1;
        if (extractedQuery.brand.toLowerCase() === cand.brand.toLowerCase()) charHits += 1;
      }
      if (candMarks) {
        charChecks += 1;
        charHits += locationTextOverlap(query, candMarks);
      }
      const charScore = charChecks > 0 ? charHits / charChecks : 0.4;

      // 4. Location Score
      const geo = scoreGeoPair(
        {
          incident_location_text: searchLocations.join(' '),
          possible_locations: searchLocations
        },
        {
          ...cand,
          movement_clues: JSON.parse(cand.movement_clues_json || '[]'),
          possible_locations: JSON.parse(cand.possible_locations_json || '[]')
        }
      );

      // 5. Temporal Score
      const temporal = date_from
        ? computeTemporalScore({ event_time_start: date_from }, cand)
        : { score: 0.75, note: 'No strict date window; recent reports prioritized.' };

      const overallPct = Number(
        (
          ((visualScore * w.image +
            semScore * w.description +
            charScore * w.characteristics +
            geo.score * w.location +
            temporal.score * w.time) /
            wSum) *
          100
        ).toFixed(1)
      );

      if (overallPct < 25) continue;

      const reasons = [];
      if (semScore >= 0.4) reasons.push(`Description/keyword overlap (${Math.round(semScore * 100)}%)`);
      if (charScore >= 0.5) reasons.push(`Category/color/attribute alignment (${Math.round(charScore * 100)}%)`);
      if (geo.score >= 0.4) reasons.push(geo.rationale);
      if (probeVisual && visualScore >= 0.55) reasons.push(`Visual similarity (${Math.round(visualScore * 100)}%)`);
      if (reasons.length === 0) reasons.push('Partial keyword/timeframe relevance in active database records.');

      ranked.push({
        id: cand.id,
        report_type: cand.report_type,
        title: cand.raw_title,
        public_summary: cand.public_summary,
        category: cand.category,
        brand: cand.brand,
        colors: candColors,
        location: cand.incident_location_text,
        custody_location: cand.custody_location_text,
        event_time: cand.event_time_start,
        image_url: candImgs[0]?.public_path ? `/uploads/public/${path.basename(candImgs[0].public_path)}` : null,
        overall_score: overallPct,
        classification: classifyMatchScore(overallPct),
        signals: {
          image: Math.round(visualScore * 100),
          description: Math.round(semScore * 100),
          characteristics: Math.round(charScore * 100),
          location: Math.round(geo.score * 100),
          time: Math.round(temporal.score * 100)
        },
        reasons,
        disclaimer: 'Similarity score is an investigative aid, not proof of identity.'
      });
    }

    ranked.sort((a, b) => b.overall_score - a.overall_score);
    const topMatches = ranked.slice(0, 12);

    agentTrace.push({
      agent_name: 'SemanticMatchingAgent',
      task: 'Search real SQLite records & compute 5-signal weighted ranking',
      status: aiMode === 'AI_POWERED' ? 'SUCCESS' : 'FALLBACK',
      summary: `Scanned ${candidates.length} active database record(s); ranked ${topMatches.length} match(es).`,
      duration_ms: Date.now() - t4
    });

    res.json({
      mode: aiMode,
      extracted_query: extractedQuery,
      visual_fingerprint: probeVisual
        ? {
            dhash: probeVisual.dhash,
            dominant_color: probeVisual.dominant_color,
            vision_traits: probeVisual.vision_traits
          }
        : null,
      agent_trace: agentTrace,
      total_records_scanned: candidates.length,
      matches: topMatches
    });
  } catch (err) {
    next(err);
  } finally {
    if (uploadedFile?.path && fs.existsSync(uploadedFile.path)) {
      try {
        fs.unlinkSync(uploadedFile.path);
      } catch {
        // ignore cleanup error
      }
    }
    fs.rmSync(tmpPublicDir, { recursive: true, force: true });
  }
}
