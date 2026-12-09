import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { generateVerificationChallenges, evaluateVerificationSubmission } from '../agents/ownershipAgent.js';
import {
  recommendSafeHubs,
  postMaskedRelayMessage,
  scheduleRecoveryHandover,
  confirmHandoverWithOtp
} from '../agents/recoveryAgent.js';
import { dispatchNotification } from '../agents/notificationAgent.js';
import { serializeItem } from './itemController.js';

function isClaimParticipant(claim, foundItem, user) {
  return (
    user.id === claim.claimant_id ||
    user.id === foundItem.reporter_id ||
    user.role === 'moderator' ||
    user.role === 'admin'
  );
}

export async function createClaim(req, res, next) {
  try {
    const db = getDb();
    const { found_item_id, match_id } = req.body;
    if (!found_item_id) {
      return res.status(400).json({ error: 'found_item_id is required.' });
    }

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ? AND report_type = ?').get(found_item_id, 'FOUND');
    if (!foundItem) {
      return res.status(404).json({ error: 'Found item report not found.' });
    }
    if (foundItem.reporter_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot file an ownership claim on your own found report.' });
    }
    if (foundItem.status === 'RECOVERED') {
      return res.status(409).json({ error: 'This item has already been recovered.' });
    }

    const existing = db
      .prepare(`SELECT id FROM claims WHERE found_item_id = ? AND claimant_id = ? AND status NOT IN ('REJECTED')`)
      .get(found_item_id, req.user.id);
    if (existing) {
      return res.status(200).json({ message: 'Existing claim loaded.', claimId: existing.id });
    }

    const claimId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO claims (id, match_id, found_item_id, claimant_id, status)
      VALUES (?, ?, ?, ?, 'CHALLENGE_PENDING')
    `).run(claimId, match_id || null, found_item_id, req.user.id);

    try {
      const challenges = await generateVerificationChallenges(claimId, foundItem);
      if (match_id) {
        db.prepare(`UPDATE matches SET status = 'CLAIMED', updated_at = datetime('now') WHERE id = ?`).run(match_id);
      }
      db.prepare(`UPDATE items SET status = 'CLAIM_IN_PROGRESS', updated_at = datetime('now') WHERE id = ?`).run(
        found_item_id
      );

      res.status(201).json({
        claimId,
        status: 'CHALLENGE_PENDING',
        challenges
      });
    } catch (aiErr) {
      // Clean up unfinished claim so user isn't stuck with empty challenges
      db.prepare('DELETE FROM claims WHERE id = ?').run(claimId);
      throw aiErr;
    }
  } catch (err) {
    next(err);
  }
}

export function listMyClaims(req, res, next) {
  try {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT c.*, i.raw_title, i.public_summary, i.reporter_id AS finder_id, i.incident_location_text
        FROM claims c
        JOIN items i ON i.id = c.found_item_id
        WHERE c.claimant_id = ? OR i.reporter_id = ?
        ORDER BY c.updated_at DESC
      `)
      .all(req.user.id, req.user.id);

    const formatted = rows.map((r) => ({
      id: r.id,
      found_item_id: r.found_item_id,
      match_id: r.match_id,
      status: r.status,
      ai_verification_score: r.ai_verification_score,
      role_in_claim: r.claimant_id === req.user.id ? 'CLAIMANT' : 'FINDER',
      item_title: r.public_summary || r.raw_title,
      incident_location_text: r.incident_location_text,
      created_at: r.created_at,
      updated_at: r.updated_at
    }));

    res.json({ claims: formatted });
  } catch (err) {
    next(err);
  }
}

export function getClaimById(req, res, next) {
  try {
    const db = getDb();
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    if (!foundItem || !isClaimParticipant(claim, foundItem, req.user)) {
      return res.status(403).json({ error: 'Not authorized to view this claim.' });
    }

    const isReviewer =
      req.user.id === foundItem.reporter_id || req.user.role === 'moderator' || req.user.role === 'admin';
    const isClaimant = req.user.id === claim.claimant_id;

    const rawChallenges = db
      .prepare('SELECT * FROM verification_challenges WHERE claim_id = ? ORDER BY question_order ASC')
      .all(claim.id);

    // STRICT PRIVACY: Claimants never see expected_criteria or private vault hints!
    const challenges = rawChallenges.map((ch) => ({
      id: ch.id,
      question_order: ch.question_order,
      question_text: ch.question_text,
      claimant_answer: ch.claimant_answer,
      ...(isReviewer
        ? {
            expected_criteria: ch.expected_criteria,
            ai_match_score: ch.ai_match_score,
            ai_grading_note: ch.ai_grading_note
          }
        : {})
    }));

    const images = db.prepare('SELECT * FROM item_images WHERE item_id = ? ORDER BY is_primary DESC').all(foundItem.id);
    const messages = db
      .prepare('SELECT id, claim_id, sender_alias, message_body, created_at FROM claim_messages WHERE claim_id = ? ORDER BY created_at ASC')
      .all(claim.id);

    const handover = db
      .prepare('SELECT id, claim_id, hub_id, hub_name, hub_address, scheduled_time, status, confirmed_by_finder_at, confirmed_by_claimant_at FROM recovery_handovers WHERE claim_id = ?')
      .get(claim.id);

    let aiRecommendation = null;
    try {
      aiRecommendation = claim.ai_recommendation_json ? JSON.parse(claim.ai_recommendation_json) : null;
    } catch {
      aiRecommendation = null;
    }

    const env = getEnv();
    let verificationHistory = [];
    try {
      verificationHistory = JSON.parse(claim.verification_history_json || '[]');
    } catch {
      verificationHistory = [];
    }

    const recovery = claim.match_id
      ? db.prepare('SELECT id, recovery_status, history_json, recovered_at FROM recoveries WHERE match_id = ?').get(claim.match_id)
      : null;

    res.json({
      claim: {
        id: claim.id,
        match_id: claim.match_id,
        found_item_id: claim.found_item_id,
        status: claim.status,
        ai_verification_score: claim.ai_verification_score,
        ai_recommendation: aiRecommendation,
        verification_attempts: claim.verification_attempts || 0,
        max_attempts: env.maxVerificationAttempts,
        verification_history: isReviewer ? verificationHistory : verificationHistory.map((h) => ({ attempt: h.attempt, submitted_at: h.submitted_at })),
        claimant_statement: claim.claimant_statement,
        proof_uploaded: Boolean(claim.proof_file_path),
        human_decision_notes: claim.human_decision_notes,
        decided_at: claim.decided_at,
        viewer_role: isClaimant ? 'CLAIMANT' : isReviewer ? 'REVIEWER' : 'OTHER',
        created_at: claim.created_at,
        updated_at: claim.updated_at
      },
      found_item: serializeItem(foundItem, images, null),
      challenges,
      messages,
      handover: handover || null,
      recovery: recovery
        ? { ...recovery, history: JSON.parse(recovery.history_json || '[]') }
        : null,
      recommended_hubs: ['APPROVED', 'HANDOVER_SCHEDULED'].includes(claim.status) ? recommendSafeHubs(foundItem) : []
    });
  } catch (err) {
    next(err);
  }
}

export async function submitVerification(req, res, next) {
  try {
    const db = getDb();
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    if (claim.claimant_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the claimant can submit verification answers.' });
    }
    if (!['CHALLENGE_PENDING', 'REVIEW_NEEDED', 'HIGH_RISK_REJECT_REC'].includes(claim.status)) {
      return res.status(409).json({ error: `Cannot submit answers when claim status is ${claim.status}.` });
    }

    const env = getEnv();
    if (Number(claim.verification_attempts || 0) >= env.maxVerificationAttempts) {
      db.prepare(`UPDATE claims SET status = 'DISPUTED', updated_at = datetime('now') WHERE id = ?`).run(claim.id);
      return res.status(429).json({
        error: `Maximum verification attempts (${env.maxVerificationAttempts}) exceeded. Claim escalated for administrator review.`
      });
    }

    let answers = req.body.answers;
    if (typeof answers === 'string') {
      try {
        answers = JSON.parse(answers);
      } catch {
        return res.status(400).json({ error: 'answers must be valid JSON array.' });
      }
    }
    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ error: 'At least one verification answer is required.' });
    }

    if (req.file) {
      db.prepare('UPDATE claims SET proof_file_path = ? WHERE id = ?').run(req.file.path, claim.id);
    }

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    const result = await evaluateVerificationSubmission(
      claim.id,
      foundItem,
      answers,
      req.body.claimant_statement || ''
    );

    res.json({
      message: 'Verification evaluated. Pending human confirmation by finder/custodian.',
      recommendation: result
    });
  } catch (err) {
    next(err);
  }
}

export async function decideClaim(req, res, next) {
  try {
    const db = getDb();
    const { decision, notes } = req.body;
    if (!['APPROVE', 'REJECT', 'DISPUTE'].includes(decision)) {
      return res.status(400).json({ error: 'decision must be APPROVE, REJECT, or DISPUTE.' });
    }

    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    const isReviewer =
      req.user.id === foundItem.reporter_id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isReviewer) {
      return res.status(403).json({ error: 'Only the finder or a moderator can make the final ownership decision.' });
    }

    const nextStatus = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'DISPUTED';

    db.prepare(`
      UPDATE claims
      SET status = ?,
          reviewed_by_user_id = ?,
          human_decision_notes = ?,
          decided_at = datetime('now'),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, req.user.id, notes ? String(notes).trim() : null, claim.id);

    if (decision === 'REJECT') {
      db.prepare(`UPDATE items SET status = 'OPEN', updated_at = datetime('now') WHERE id = ? AND status = 'CLAIM_IN_PROGRESS'`).run(
        foundItem.id
      );
    }

    if (claim.match_id) {
      const rec = db.prepare('SELECT id, history_json FROM recoveries WHERE match_id = ?').get(claim.match_id);
      const nextRecStatus = decision === 'APPROVE' ? 'VERIFICATION_APPROVED' : decision === 'REJECT' ? 'CLOSED' : 'VERIFICATION_PENDING';
      if (rec) {
        let hist = [];
        try { hist = JSON.parse(rec.history_json || '[]'); } catch { hist = []; }
        hist.push({ status: nextRecStatus, note: notes || `Human decision: ${nextStatus}`, at: new Date().toISOString() });
        db.prepare(`UPDATE recoveries SET claim_id = ?, recovery_status = ?, history_json = ?, updated_at = datetime('now') WHERE id = ?`)
          .run(claim.id, nextRecStatus, JSON.stringify(hist), rec.id);
      }
    }

    await dispatchNotification({
      userId: claim.claimant_id,
      type: 'CLAIM_DECISION',
      title: `Claim ${nextStatus}`,
      body:
        decision === 'APPROVE'
          ? 'Human confirmation approved! You can now schedule a safe hub handover.'
          : notes || `Your claim status was updated to ${nextStatus}.`,
      linkUrl: `/claims/${claim.id}`,
      dedupeKey: `claim-decision:${claim.id}:${nextStatus}`
    });

    res.json({ message: `Claim marked ${nextStatus}.`, status: nextStatus });
  } catch (err) {
    next(err);
  }
}

export function postClaimMessage(req, res, next) {
  try {
    const db = getDb();
    const { message } = req.body;
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    if (!isClaimParticipant(claim, foundItem, req.user)) {
      return res.status(403).json({ error: 'Not authorized to message in this claim.' });
    }

    const result = postMaskedRelayMessage({
      claim,
      senderId: req.user.id,
      rawMessage: String(message).trim()
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function scheduleHandover(req, res, next) {
  try {
    const db = getDb();
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    if (!isClaimParticipant(claim, foundItem, req.user)) {
      return res.status(403).json({ error: 'Not authorized to schedule handover.' });
    }

    if (!['APPROVED', 'HANDOVER_SCHEDULED'].includes(claim.status)) {
      return res.status(409).json({ error: 'Human approval is required before scheduling handover.' });
    }

    const result = await scheduleRecoveryHandover({
      claim,
      foundItem,
      hubId: req.body.hub_id,
      customHubName: req.body.custom_hub_name,
      customHubAddress: req.body.custom_hub_address,
      scheduledTime: req.body.scheduled_time
    });

    // Only expose the 6-digit OTP to the claimant (or moderator); finder verifies it from claimant at meetup!
    const isClaimant = req.user.id === claim.claimant_id || req.user.role === 'moderator' || req.user.role === 'admin';
    res.json({
      message: 'Safe handover scheduled.',
      hubName: result.hubName,
      hubAddress: result.hubAddress,
      scheduledTime: result.scheduledTime,
      expiresAt: result.expiresAt,
      ...(isClaimant ? { otpCode: result.otpPlainForClaimant } : {})
    });
  } catch (err) {
    next(err);
  }
}

export async function confirmHandover(req, res, next) {
  try {
    const db = getDb();
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    const isConfirmer =
      req.user.id === foundItem.reporter_id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isConfirmer) {
      return res.status(403).json({ error: 'Only the finder/custodian or moderator confirms physical handover with the claimant OTP.' });
    }

    const result = await confirmHandoverWithOtp({
      claim,
      foundItem,
      otpCode: req.body.otp_code
    });

    res.json({ message: 'Recovery verified and completed!', ...result });
  } catch (err) {
    if (err.message.includes('Invalid 6-digit') || err.message.includes('expired') || err.message.includes('No active')) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
}

export function updateRecoveryStatus(req, res, next) {
  try {
    const db = getDb();
    const { recovery_status, note } = req.body;
    const allowed = new Set([
      'REPORTED',
      'POTENTIAL_MATCH_FOUND',
      'VERIFICATION_PENDING',
      'VERIFICATION_APPROVED',
      'AWAITING_HANDOVER',
      'RECOVERED',
      'CLOSED'
    ]);
    if (!allowed.has(recovery_status)) {
      return res.status(400).json({ error: 'Invalid recovery_status.' });
    }

    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const foundItem = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.found_item_id);
    const isAuthorized =
      req.user.id === foundItem.reporter_id || req.user.role === 'moderator' || req.user.role === 'admin';
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Only the finder/custodian or moderator can update recovery status.' });
    }

    if (recovery_status === 'RECOVERED' && claim.status !== 'RECOVERED' && claim.status !== 'HANDOVER_SCHEDULED' && req.user.role === 'user') {
      return res.status(409).json({ error: 'Complete OTP handover or moderator review before marking RECOVERED.' });
    }

    if (claim.match_id) {
      const rec = db.prepare('SELECT id, history_json FROM recoveries WHERE match_id = ?').get(claim.match_id);
      if (rec) {
        let hist = [];
        try { hist = JSON.parse(rec.history_json || '[]'); } catch { hist = []; }
        hist.push({ status: recovery_status, note: note || 'Status updated', actor: req.user.role, at: new Date().toISOString() });
        db.prepare(`
          UPDATE recoveries
          SET recovery_status = ?, history_json = ?,
              recovered_at = CASE WHEN ? = 'RECOVERED' THEN datetime('now') ELSE recovered_at END,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(recovery_status, JSON.stringify(hist), recovery_status, rec.id);
      }
    }

    if (recovery_status === 'CLOSED') {
      db.prepare(`UPDATE items SET status = 'CLOSED', updated_at = datetime('now') WHERE id = ?`).run(foundItem.id);
      db.prepare(`UPDATE found_items SET status = 'CLOSED', updated_at = datetime('now') WHERE id = ?`).run(foundItem.id);
    }

    res.json({ message: `Recovery status updated to ${recovery_status}.`, recovery_status });
  } catch (err) {
    next(err);
  }
}
