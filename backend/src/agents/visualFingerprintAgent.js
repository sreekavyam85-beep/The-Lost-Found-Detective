import crypto from 'node:crypto';
import fs from 'node:fs';
import { getDb } from '../config/db.js';
import { aiClient, isAiConfigured, AIConfigurationError } from '../services/aiClient.js';
import { rgbToColorName } from '../services/imageService.js';

const VISION_PROMPT = `You are the Visual Fingerprint Analysis Agent for Lost & Found Detective.
Inspect the uploaded image(s) carefully and produce an accurate visual fingerprint.
CRITICAL RULE: Do NOT invent objects, logos, scratches, or features that are NOT clearly visible in the image. If something is unclear, use null or [].

Return ONLY valid JSON:
{
  "object": "specific object name e.g. Backpack, Wallet, Headphones",
  "category": "electronics|wallet_bag|keys|documents_id|accessories|clothing|pets|other",
  "color": "primary visible color name",
  "dominant_colors": ["string"],
  "shape_structure": "e.g. rectangular bifold, rounded over-ear, structured daypack",
  "features": ["visible structural features e.g. Two front compartments, Red zipper"],
  "visible_marks": ["visible stickers, tags, badges"],
  "scratches": ["visible scuffs, scratches, wear if any"],
  "logos": ["clearly readable brand logos or OCR text if any"],
  "visual_description": "concise factual description strictly of what is visible",
  "verification_detail_candidates": [
    { "question_hint": "short topic", "secret_value": "specific visual detail visible in photo" }
  ]
}`;

export async function runVisualFingerprintAgent(item) {
  const db = getDb();
  const images = db
    .prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC, created_at ASC')
    .all(item.id);

  if (images.length === 0) {
    return {
      skipped: true,
      toolCalls: [{ tool: 'db.item_images', count: 0 }],
      summary: 'No images uploaded; visual fingerprint skipped (text/location matching remains active).'
    };
  }

  const primary = images[0];
  let colorSummary = null;
  try {
    colorSummary = JSON.parse(primary.color_histogram_json || 'null');
  } catch {
    colorSummary = null;
  }
  const pixelColorName = colorSummary?.meanRgb ? rgbToColorName(colorSummary.meanRgb) : null;
  const toolCalls = [{ tool: 'imageService.dHash_and_color', imageCount: images.length, dhash: primary.dhash }];

  const buildDeterministicFingerprint = (reason) => {
    const fallbackTraits = {
      analysis_mode: 'DETERMINISTIC_FALLBACK_NO_AI_KEY',
      fallback_reason: reason,
      object: item.raw_title,
      category: item.category || 'other',
      color: pixelColorName || 'Unknown',
      dominant_colors: pixelColorName ? [pixelColorName] : [],
      shape_structure: null,
      features: [],
      visible_marks: [],
      scratches: [],
      logos: [],
      visual_description: `Deterministic pixel signature extracted (dHash ${primary.dhash || 'n/a'}, dominant pixel tone: ${pixelColorName || 'unknown'}). Vision AI model not executed.`,
      dhash: primary.dhash
    };
    db.prepare('UPDATE item_images SET vision_traits_json = ? WHERE id = ?').run(
      JSON.stringify(fallbackTraits),
      primary.id
    );
    return {
      fallback: true,
      toolCalls,
      summary: `Vision AI unavailable (${reason}); stored deterministic dHash (${primary.dhash?.slice(0, 8)}) & pixel color (${pixelColorName || 'n/a'}).`
    };
  };

  if (!isAiConfigured()) {
    return buildDeterministicFingerprint('AI API key not configured');
  }

  const usableImages = images
    .slice(0, 3)
    .filter((img) => fs.existsSync(img.public_path || img.original_path))
    .map((img) => ({
      path: img.public_path || img.original_path,
      mimeType: img.public_path ? 'image/webp' : img.mime_type
    }));

  if (usableImages.length === 0) {
    return buildDeterministicFingerprint('Image files unavailable on disk');
  }

  try {
    const visionResult = await aiClient.generateJson({
      systemPrompt: VISION_PROMPT,
      userPrompt: `Analyze these ${usableImages.length} photo(s) for a ${item.report_type} report titled "${item.raw_title}".`,
      images: usableImages,
      temperature: 0.1
    });
    toolCalls.push({ tool: 'aiClient.visionJson', imageCount: usableImages.length });

    const normalizedFingerprint = {
      analysis_mode: 'VISION_AI',
      object: visionResult.object || item.raw_title,
      category: visionResult.category || item.category || 'other',
      color: visionResult.color || visionResult.dominant_colors?.[0] || visionResult.visible_colors?.[0] || pixelColorName,
      dominant_colors:
        visionResult.dominant_colors ||
        visionResult.visible_colors ||
        (pixelColorName ? [pixelColorName] : []),
      shape_structure: visionResult.shape_structure || visionResult.material_appearance || null,
      features: visionResult.features || visionResult.attachments_or_stickers || [],
      visible_marks: visionResult.visible_marks || visionResult.attachments_or_stickers || [],
      scratches: visionResult.scratches || visionResult.wear_and_damage || [],
      logos: visionResult.logos || visionResult.visible_brand_or_ocr || [],
      visual_description: visionResult.visual_description || visionResult.visual_summary || '',
      dhash: primary.dhash
    };

    const visualTraitText = [
      normalizedFingerprint.object,
      normalizedFingerprint.category,
      normalizedFingerprint.dominant_colors.join(' '),
      normalizedFingerprint.shape_structure,
      normalizedFingerprint.features.join(', '),
      normalizedFingerprint.visible_marks.join(', '),
      normalizedFingerprint.scratches.join(', '),
      normalizedFingerprint.logos.join(', '),
      normalizedFingerprint.visual_description
    ]
      .filter(Boolean)
      .join(' | ');

    const visualEmbedding = await aiClient.embedText(visualTraitText);
    toolCalls.push({
      tool: 'aiClient.embedText(visual)',
      dimensions: Array.isArray(visualEmbedding) ? visualEmbedding.length : 0
    });

    db.prepare('UPDATE item_images SET vision_traits_json = ? WHERE id = ?').run(
      JSON.stringify(normalizedFingerprint),
      primary.id
    );

    db.prepare(`
      UPDATE items
      SET visual_embedding_json = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(visualEmbedding ? JSON.stringify(visualEmbedding) : null, item.id);

    if (Array.isArray(visionResult.verification_detail_candidates)) {
      const insertFact = db.prepare(`
        INSERT INTO item_private_facts (id, item_id, fact_type, question_hint, secret_value, is_public)
        VALUES (?, ?, 'AI_HIDDEN_DETAIL', ?, ?, 0)
      `);
      for (const detail of visionResult.verification_detail_candidates.slice(0, 3)) {
        if (detail?.question_hint && detail?.secret_value) {
          insertFact.run(crypto.randomUUID(), item.id, String(detail.question_hint), String(detail.secret_value));
        }
      }
    }

    return {
      toolCalls,
      summary: `Extracted Vision AI fingerprint (${normalizedFingerprint.object}, ${normalizedFingerprint.color || 'color noted'}, ${normalizedFingerprint.scratches.length} wear marks, dHash ${primary.dhash?.slice(0, 8)}).`
    };
  } catch (err) {
    if (err instanceof AIConfigurationError) {
      return buildDeterministicFingerprint(err.message);
    }
    throw err;
  }
}
