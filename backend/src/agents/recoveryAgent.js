import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { getDb } from '../config/db.js';
import { haversineKm } from '../services/geoService.js';
import { redactPII } from '../services/piiRedactor.js';
import { dispatchNotification } from './notificationAgent.js';

/**
 * Recovery Management Agent:
 * Suggests verified public handover hubs, enforces PII-filtered relay messaging,
 * issues 6-digit OTPs for physical handover confirmation, and closes the recovery loop.
 */
export function recommendSafeHubs(foundItem) {
  const db = getDb();
  const hubs = db.prepare('SELECT * FROM safe_hubs WHERE is_active = 1').all();
  const refLat = foundItem.custody_lat ?? foundItem.incident_lat;
  const refLng = foundItem.custody_lng ?? foundItem.incident_lng;

  return hubs
    .map((hub) => {
      const dist = haversineKm(refLat, refLng, hub.lat, hub.lng);
      return {
        ...hub,
        distanceKm: dist !== null ? Number(dist.toFixed(2)) : null
      };
    })
    .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
}

export function postMaskedRelayMessage({ claim, senderId, rawMessage }) {
  const db = getDb();
  const foundItem = db.prepare('SELECT reporter_id FROM items WHERE id = ?').get(claim.found_item_id);
  const senderAlias = senderId === claim.claimant_id
    ? 'Claimant'
    : senderId === foundItem?.reporter_id
    ? 'Finder / Custodian'
    : 'Moderator';

  const { cleanText, redactions } = redactPII(rawMessage);
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO claim_messages (id, claim_id, sender_id, sender_alias, message_body)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, claim.id, senderId, senderAlias, cleanText);

  return {
    message: db.prepare('SELECT id, claim_id, sender_alias, message_body, created_at FROM claim_messages WHERE id = ?').get(id),
    piiRedactedCount: redactions.length
  };
}

export async function scheduleRecoveryHandover({ claim, foundItem, hubId, customHubName, customHubAddress, scheduledTime }) {
  const db = getDb();
  let hubName = customHubName;
  let hubAddress = customHubAddress;
  let resolvedHubId = null;

  if (hubId) {
    const hub = db.prepare('SELECT * FROM safe_hubs WHERE id = ? AND is_active = 1').get(hubId);
    if (!hub) {
      throw new Error('Selected safe handover hub not found.');
    }
    resolvedHubId = hub.id;
    hubName = hub.name;
    hubAddress = `${hub.address} (${hub.hours})`;
  }

  if (!hubName || !hubAddress || !scheduledTime) {
    throw new Error('Handover hub name, address, and scheduled time are required.');
  }

  const otpPlain = String(crypto.randomInt(100000, 1000000));
  const otpHash = await bcrypt.hash(otpPlain, 10);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

  const existing = db.prepare('SELECT id FROM recovery_handovers WHERE claim_id = ?').get(claim.id);
  if (existing) {
    db.prepare(`
      UPDATE recovery_handovers
      SET hub_id = ?, hub_name = ?, hub_address = ?, scheduled_time = ?,
          otp_hash = ?, otp_expires_at = ?, status = 'SCHEDULED'
      WHERE claim_id = ?
    `).run(resolvedHubId, hubName, hubAddress, scheduledTime, otpHash, expiresAt, claim.id);
  } else {
    db.prepare(`
      INSERT INTO recovery_handovers (
        id, claim_id, hub_id, hub_name, hub_address, scheduled_time, otp_hash, otp_expires_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED')
    `).run(crypto.randomUUID(), claim.id, resolvedHubId, hubName, hubAddress, scheduledTime, otpHash, expiresAt);
  }

  db.prepare(`UPDATE claims SET status = 'HANDOVER_SCHEDULED', updated_at = datetime('now') WHERE id = ?`).run(
    claim.id
  );

  if (claim.match_id) {
    const rec = db.prepare('SELECT id, history_json FROM recoveries WHERE match_id = ?').get(claim.match_id);
    if (rec) {
      let hist = [];
      try { hist = JSON.parse(rec.history_json || '[]'); } catch { hist = []; }
      hist.push({ status: 'AWAITING_HANDOVER', note: `Scheduled at ${hubName} (${scheduledTime})`, at: new Date().toISOString() });
      db.prepare(`
        UPDATE recoveries SET claim_id = ?, recovery_status = 'AWAITING_HANDOVER', history_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(claim.id, JSON.stringify(hist), rec.id);
    }
  }

  await dispatchNotification({
    userId: claim.claimant_id,
    type: 'HANDOVER_SCHEDULED',
    title: 'Safe Handover Scheduled',
    body: `Meet at ${hubName} (${scheduledTime}). Present your 6-digit Handover OTP on arrival.`,
    linkUrl: `/claims/${claim.id}`,
    dedupeKey: `handover:${claim.id}:claimant:${scheduledTime}`
  });

  await dispatchNotification({
    userId: foundItem.reporter_id,
    type: 'HANDOVER_SCHEDULED',
    title: 'Handover Scheduled at Safe Hub',
    body: `Meet at ${hubName} (${scheduledTime}). Ask the claimant for their 6-digit OTP to confirm recovery.`,
    linkUrl: `/claims/${claim.id}`,
    dedupeKey: `handover:${claim.id}:finder:${scheduledTime}`
  });

  return {
    hubName,
    hubAddress,
    scheduledTime,
    otpPlainForClaimant: otpPlain,
    expiresAt
  };
}

export async function confirmHandoverWithOtp({ claim, foundItem, otpCode }) {
  const db = getDb();
  const handover = db.prepare('SELECT * FROM recovery_handovers WHERE claim_id = ?').get(claim.id);
  if (!handover || handover.status !== 'SCHEDULED') {
    throw new Error('No active scheduled handover found for this claim.');
  }

  if (Date.parse(handover.otp_expires_at) < Date.now()) {
    throw new Error('Handover OTP has expired. Please reschedule handover to generate a new code.');
  }

  const valid = await bcrypt.compare(String(otpCode || '').trim(), handover.otp_hash);
  if (!valid) {
    throw new Error('Invalid 6-digit handover verification code.');
  }

  db.prepare(`
    UPDATE recovery_handovers
    SET status = 'COMPLETED',
        confirmed_by_finder_at = datetime('now'),
        confirmed_by_claimant_at = datetime('now')
    WHERE id = ?
  `).run(handover.id);

  db.prepare(`UPDATE claims SET status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(claim.id);
  db.prepare(`UPDATE items SET status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(foundItem.id);
  db.prepare(`UPDATE found_items SET status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(foundItem.id);

  if (claim.match_id) {
    const match = db.prepare('SELECT lost_item_id FROM matches WHERE id = ?').get(claim.match_id);
    db.prepare(`UPDATE matches SET status = 'RESOLVED', match_status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(claim.match_id);
    if (match?.lost_item_id) {
      db.prepare(`UPDATE items SET status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(
        match.lost_item_id
      );
      db.prepare(`UPDATE lost_items SET status = 'RECOVERED', updated_at = datetime('now') WHERE id = ?`).run(
        match.lost_item_id
      );
    }
    const rec = db.prepare('SELECT id, history_json FROM recoveries WHERE match_id = ?').get(claim.match_id);
    if (rec) {
      let hist = [];
      try { hist = JSON.parse(rec.history_json || '[]'); } catch { hist = []; }
      hist.push({ status: 'RECOVERED', note: 'OTP handover verified', at: new Date().toISOString() });
      db.prepare(`
        UPDATE recoveries SET recovery_status = 'RECOVERED', history_json = ?, recovered_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(JSON.stringify(hist), rec.id);
    }
  }

  await dispatchNotification({
    userId: claim.claimant_id,
    type: 'ITEM_RECOVERED',
    title: 'Recovery Confirmed!',
    body: `Your recovery of "${foundItem.public_summary || foundItem.raw_title}" is complete.`,
    linkUrl: `/claims/${claim.id}`,
    dedupeKey: `recovered:${claim.id}:claimant`
  });

  await dispatchNotification({
    userId: foundItem.reporter_id,
    type: 'ITEM_RECOVERED',
    title: 'Item Returned to Owner',
    body: `Thank you! Handover of "${foundItem.public_summary || foundItem.raw_title}" has been verified.`,
    linkUrl: `/claims/${claim.id}`,
    dedupeKey: `recovered:${claim.id}:finder`
  });

  return { status: 'RECOVERED', completedAt: new Date().toISOString() };
}
