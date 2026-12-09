import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lfd-e2e-'));
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_integration_suite_12345';
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = path.join(tmpRoot, 'uploads');

const { initDatabase, closeDb } = await import('../src/config/db.js');
const { seedDefaultHubs } = await import('../src/db/migrate.js');
const { createApp } = await import('../src/app.js');
const { setAiClientOverride } = await import('../src/services/aiClient.js');
const { runItemInvestigation } = await import('../src/agents/orchestratorAgent.js');

// Inject deterministic AI test double strictly for automated integration testing
setAiClientOverride({
  async generateJson({ systemPrompt, userPrompt }) {
    if (systemPrompt.includes('Item Analysis Agent')) {
      return {
        category: 'wallet_bag',
        sub_category: 'bifold wallet',
        brand: 'Bellroy',
        model: 'Hide & Seek',
        primary_colors: ['black'],
        material: 'leather',
        size_estimate: 'small',
        distinguishing_marks: ['scuffed corner', 'gold zipper pull'],
        public_summary: 'Black leather bifold wallet with minor corner wear.',
        missing_info_gaps: ['Any engraved initials inside?'],
        extracted_private_clues: [
          { question_hint: 'card inside pocket', secret_value: 'Green campus transit pass' }
        ]
      };
    }
    if (systemPrompt.includes('Visual Fingerprint Analysis Agent')) {
      return {
        visual_summary: 'Black matte leather bifold wallet with subtle corner scuff.',
        visible_colors: ['black'],
        visible_brand_or_ocr: ['Bellroy'],
        wear_and_damage: ['bottom-right corner scuff'],
        attachments_or_stickers: [],
        material_appearance: 'pebbled leather',
        verification_detail_candidates: [
          { question_hint: 'lining color', secret_value: 'orange fabric lining' }
        ]
      };
    }
    if (systemPrompt.includes('Duplicate Detection Agent')) {
      return {
        verdict: 'CONFIRMED_EXACT',
        confidence: 0.96,
        reason: 'Same black leather wallet reported at the same kiosk.'
      };
    }
    if (systemPrompt.includes('Location Investigation Agent')) {
      return {
        normalized_zone: 'Central Plaza',
        movement_clues: ['Green Library', 'Main Quad'],
        plausible_dropoff_note: 'Likely turned in at Central Security Desk.'
      };
    }
    if (systemPrompt.includes('Semantic Matching Agent')) {
      return {
        semantic_adjustment: 0.12,
        confidence_summary: 'Strong match on black leather wallet, Central Plaza zone, and timeline.',
        matched_traits: ['Black leather bifold', 'Bellroy brand', 'Central Plaza proximity'],
        caveats: ['Verify internal lining and transit card']
      };
    }
    if (systemPrompt.includes('Generate 3 to 4 dynamic')) {
      return {
        questions: [
          {
            source_fact_id: null,
            question_text: 'What specific card or pass is tucked inside the main slot?',
            expected_criteria: 'Must mention green campus transit pass or library card'
          },
          {
            source_fact_id: null,
            question_text: 'What color is the interior fabric lining?',
            expected_criteria: 'Must mention orange lining'
          }
        ]
      };
    }
    if (systemPrompt.includes('evaluating a claimant')) {
      const qaSection = userPrompt.split('QA Submissions:')[1] || '';
      const isValidOwner =
        qaSection.includes('"claimant_answer":"There is a green') ||
        qaSection.includes('"claimant_answer":"Orange');
      return {
        overall_score: isValidOwner ? 92 : 18,
        recommendation: isValidOwner ? 'AI_RECOMMENDED_PASS' : 'HIGH_RISK_REJECT_REC',
        rationale: isValidOwner
          ? 'Claimant accurately identified private lining and card details.'
          : 'Answers did not match private vault evidence.',
        question_grades: [
          { question_order: 1, score: isValidOwner ? 95 : 15, note: 'Checked card detail' },
          { question_order: 2, score: isValidOwner ? 90 : 20, note: 'Checked lining color' }
        ]
      };
    }
    return {};
  },

  async embedText(text) {
    // Deterministic unit vector so matching items align cleanly
    if (text.toLowerCase().includes('wallet') || text.toLowerCase().includes('leather')) {
      return [0.9, 0.4, 0.1, 0.0];
    }
    return [0.1, 0.1, 0.9, 0.1];
  }
});

test('Full end-to-end flow: intake, privacy, duplicates, matching, verification, human gate, OTP handover', async () => {
  const db = initDatabase(':memory:');
  seedDefaultHubs(db);
  const app = createApp();

  // Create test image
  const imgPath = path.join(tmpRoot, 'wallet.png');
  await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 25, g: 25, b: 28 } }
  })
    .png()
    .toFile(imgPath);

  // 1. Register Alice (loser), Bob (finder), Charlie (duplicate finder)
  const aliceRes = await request(app).post('/api/auth/register').send({
    fullName: 'Alice Loser',
    email: 'alice@test.local',
    password: 'Password123!'
  });
  assert.equal(aliceRes.status, 201);
  const aliceToken = aliceRes.body.token;

  const bobRes = await request(app).post('/api/auth/register').send({
    fullName: 'Bob Finder',
    email: 'bob@test.local',
    password: 'Password123!'
  });
  assert.equal(bobRes.status, 201);
  const bobToken = bobRes.body.token;

  const charlieRes = await request(app).post('/api/auth/register').send({
    fullName: 'Charlie Duplicate',
    email: 'charlie@test.local',
    password: 'Password123!'
  });
  assert.equal(charlieRes.status, 201);
  const charlieToken = charlieRes.body.token;

  // 2. Alice submits LOST report containing accidental PII + private fact
  const lostRes = await request(app)
    .post('/api/items')
    .set('Authorization', `Bearer ${aliceToken}`)
    .field('report_type', 'LOST')
    .field('raw_title', 'Lost black leather wallet')
    .field('raw_description', 'Dropped near Green Library. Call 555-888-9999 if found.')
    .field('incident_location_text', 'Green Library entrance')
    .field('incident_lat', '37.4265')
    .field('incident_lng', '-122.1672')
    .field('event_time_start', '2026-12-05T10:00:00Z')
    .field('private_facts', JSON.stringify([{ question_hint: 'inside card', secret_value: 'Green campus transit pass' }]))
    .attach('images', imgPath);

  assert.equal(lostRes.status, 202);
  const lostId = lostRes.body.item.id;

  // Run investigation synchronously for deterministic test assertion
  const runLost = await runItemInvestigation(lostId, 'CREATED');
  assert.equal(runLost.status, 'COMPLETED');

  // 3. Privacy check: unauthenticated viewer must NOT see PII, raw_description, or private_facts
  const publicView = await request(app).get(`/api/items/${lostId}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.private_facts, undefined);
  assert.equal(publicView.body.item.raw_description, undefined);
  assert.equal(JSON.stringify(publicView.body).includes('555-888-9999'), false);

  // 4. Bob submits FOUND report at different custody desk
  const foundRes = await request(app)
    .post('/api/items')
    .set('Authorization', `Bearer ${bobToken}`)
    .field('report_type', 'FOUND')
    .field('raw_title', 'Found dark bifold wallet')
    .field('raw_description', 'Picked up outside quad and handed to Central Security Desk.')
    .field('incident_location_text', 'Main Quad bench')
    .field('incident_lat', '37.4270')
    .field('incident_lng', '-122.1680')
    .field('custody_location_text', 'Central Security Desk')
    .field('custody_lat', '37.4275')
    .field('custody_lng', '-122.1697')
    .field('custody_type', 'SECURITY')
    .field('event_time_start', '2026-12-06T12:00:00Z')
    .attach('images', imgPath);

  assert.equal(foundRes.status, 202);
  const foundId = foundRes.body.item.id;
  const runFound = await runItemInvestigation(foundId, 'CREATED');
  assert.equal(runFound.status, 'COMPLETED');

  // 5. Charlie submits exact duplicate FOUND report -> DuplicateDetectionAgent merges it
  const dupRes = await request(app)
    .post('/api/items')
    .set('Authorization', `Bearer ${charlieToken}`)
    .field('report_type', 'FOUND')
    .field('raw_title', 'Same black wallet seen at desk')
    .field('raw_description', 'Saw a black leather wallet turned in at Central Security Desk.')
    .field('incident_location_text', 'Central Security Desk')
    .field('incident_lat', '37.4275')
    .field('incident_lng', '-122.1697')
    .field('event_time_start', '2026-12-06T13:00:00Z')
    .attach('images', imgPath);

  assert.equal(dupRes.status, 202);
  await runItemInvestigation(dupRes.body.item.id, 'CREATED');
  const dupDetail = await request(app)
    .get(`/api/items/${dupRes.body.item.id}`)
    .set('Authorization', `Bearer ${charlieToken}`);
  assert.equal(dupDetail.body.item.status, 'DUPLICATE_MERGED');

  // 6. Alice checks explainable matches
  const matchesRes = await request(app)
    .get(`/api/matches/item/${lostId}`)
    .set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(matchesRes.status, 200);
  assert.ok(matchesRes.body.matches.length >= 1);
  const topMatch = matchesRes.body.matches[0];
  assert.ok(topMatch.overall_score >= 75);
  assert.ok(topMatch.visual_score > 0);
  assert.ok(topMatch.location_score > 0);

  // 7. Alice initiates Ownership Claim
  const claimCreate = await request(app)
    .post('/api/claims')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ found_item_id: foundId, match_id: topMatch.id });
  assert.equal(claimCreate.status, 201);
  const claimId = claimCreate.body.claimId;

  // Claimant view must NOT include expected_criteria
  const claimantClaimView = await request(app)
    .get(`/api/claims/${claimId}`)
    .set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(claimantClaimView.body.challenges[0].expected_criteria, undefined);

  // 8. Alice submits verification answers -> AI recommends pass, does NOT auto-approve
  const verifyRes = await request(app)
    .post(`/api/claims/${claimId}/verify`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({
      answers: [
        { questionOrder: 1, answer: 'There is a green campus transit pass inside.' },
        { questionOrder: 2, answer: 'Orange fabric lining.' }
      ],
      claimant_statement: 'Lost it heading out of the library.'
    });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.recommendation.advisory_status, 'AI_RECOMMENDED_PASS');
  assert.equal(verifyRes.body.recommendation.requires_human_confirmation, true);

  // Guardrail: Claimant CANNOT approve their own claim
  const selfApprove = await request(app)
    .post(`/api/claims/${claimId}/decision`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ decision: 'APPROVE' });
  assert.equal(selfApprove.status, 403);

  // 9. Bob (Finder) performs mandatory human confirmation
  const bobApprove = await request(app)
    .post(`/api/claims/${claimId}/decision`)
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ decision: 'APPROVE', notes: 'Matches wallet contents accurately.' });
  assert.equal(bobApprove.status, 200);
  assert.equal(bobApprove.body.status, 'APPROVED');

  // 10. Masked relay message redacts PII
  const relayRes = await request(app)
    .post(`/api/claims/${claimId}/messages`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ message: 'Meet at 5pm! My number is 555-123-4567' });
  assert.equal(relayRes.status, 201);
  assert.equal(relayRes.body.message.message_body.includes('555-123-4567'), false);
  assert.equal(relayRes.body.piiRedactedCount, 1);

  // 11. Schedule handover -> Claimant gets 6-digit OTP; wrong OTP fails; right OTP completes recovery
  const schedRes = await request(app)
    .post(`/api/claims/${claimId}/handover/schedule`)
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ hub_id: 'hub-central-security', scheduled_time: '2026-12-07 17:00' });
  assert.equal(schedRes.status, 200);
  assert.match(schedRes.body.otpCode, /^\d{6}$/);

  const badOtpRes = await request(app)
    .post(`/api/claims/${claimId}/handover/confirm`)
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ otp_code: '000000' });
  if (schedRes.body.otpCode !== '000000') {
    assert.equal(badOtpRes.status, 400);
  }

  const goodOtpRes = await request(app)
    .post(`/api/claims/${claimId}/handover/confirm`)
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ otp_code: schedRes.body.otpCode });
  assert.equal(goodOtpRes.status, 200);
  assert.equal(goodOtpRes.body.status, 'RECOVERED');

  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('Imposter claim triggers HIGH_RISK_REJECT_REC and aiClient fails honestly without API key', async () => {
  const { aiClient, AIConfigurationError } = await import('../src/services/aiClient.js');

  const db = initDatabase(':memory:');
  seedDefaultHubs(db);
  const app = createApp();

  const finderRes = await request(app).post('/api/auth/register').send({
    fullName: 'Finder Two',
    email: 'finder2@test.local',
    password: 'Password123!'
  });
  const imposterRes = await request(app).post('/api/auth/register').send({
    fullName: 'Imposter User',
    email: 'imposter@test.local',
    password: 'Password123!'
  });

  const foundRes = await request(app)
    .post('/api/items')
    .set('Authorization', `Bearer ${finderRes.body.token}`)
    .field('report_type', 'FOUND')
    .field('raw_title', 'Found silver watch')
    .field('raw_description', 'Found silver watch near student union courtyard bench.')
    .field('incident_location_text', 'Student Union Courtyard')
    .field('event_time_start', '2026-12-06T12:00:00Z');
  assert.equal(foundRes.status, 202);
  const foundId = foundRes.body.item.id;

  const claimRes = await request(app)
    .post('/api/claims')
    .set('Authorization', `Bearer ${imposterRes.body.token}`)
    .send({ found_item_id: foundId });
  assert.equal(claimRes.status, 201);

  const verifyBad = await request(app)
    .post(`/api/claims/${claimRes.body.claimId}/verify`)
    .set('Authorization', `Bearer ${imposterRes.body.token}`)
    .send({
      answers: [
        { questionOrder: 1, answer: 'Not sure, maybe blue?' },
        { questionOrder: 2, answer: 'No idea' }
      ]
    });
  assert.equal(verifyBad.status, 200);
  assert.equal(verifyBad.body.recommendation.advisory_status, 'HIGH_RISK_REJECT_REC');

  const rejectRes = await request(app)
    .post(`/api/claims/${claimRes.body.claimId}/decision`)
    .set('Authorization', `Bearer ${finderRes.body.token}`)
    .send({ decision: 'REJECT', notes: 'Failed secret questions.' });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.body.status, 'REJECTED');

  // Verify unconfigured AI client throws AIConfigurationError instead of returning fake responses
  setAiClientOverride(null);
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  await assert.rejects(
    () => aiClient.generateJson({ systemPrompt: 'test', userPrompt: 'test' }),
    AIConfigurationError
  );
  process.env.GEMINI_API_KEY = prevKey;

  closeDb();
});
