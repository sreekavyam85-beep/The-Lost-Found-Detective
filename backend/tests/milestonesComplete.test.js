import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lfd-ms-'));
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'milestone_complete_test_secret_123456';
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = path.join(tmpRoot, 'uploads');
process.env.MAX_VERIFICATION_ATTEMPTS = '2';

const { initDatabase, closeDb } = await import('../src/config/db.js');
const { seedDefaultHubs } = await import('../src/db/migrate.js');
const { createApp } = await import('../src/app.js');
const { setAiClientOverride } = await import('../src/services/aiClient.js');
const { runItemInvestigation } = await import('../src/agents/orchestratorAgent.js');

test('Detective endpoint, deterministic fallback, attempt limit, and Admin RBAC', async () => {
  setAiClientOverride(null);
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  process.env.OPENAI_API_KEY = '';

  const db = initDatabase(':memory:');
  seedDefaultHubs(db);
  const app = createApp();

  const imgPath = path.join(tmpRoot, 'backpack.png');
  await sharp({
    create: { width: 48, height: 48, channels: 3, background: { r: 20, g: 22, b: 25 } }
  })
    .png()
    .toFile(imgPath);

  // Register normal user & finder, plus promote an admin directly in DB
  const ownerRes = await request(app).post('/api/auth/register').send({
    fullName: 'Normal Owner',
    email: 'owner_ms@test.local',
    password: 'Password123!'
  });
  const finderRes = await request(app).post('/api/auth/register').send({
    fullName: 'Finder MS',
    email: 'finder_ms@test.local',
    password: 'Password123!'
  });
  const adminRes = await request(app).post('/api/auth/register').send({
    fullName: 'Admin MS',
    email: 'admin_ms@test.local',
    password: 'Password123!'
  });
  db.prepare(`UPDATE users SET role = 'admin' WHERE email = 'admin_ms@test.local'`).run();

  // Create found backpack with multiple possible locations
  const foundRes = await request(app)
    .post('/api/found-items')
    .set('Authorization', `Bearer ${finderRes.body.token}`)
    .field('item_name', 'Black Backpack')
    .field('category', 'wallet_bag')
    .field('description', 'Black backpack with red keychain found between library and cafeteria.')
    .field('color', 'Black')
    .field('found_location', 'Cafeteria Patio')
    .field('possible_locations', 'Main Library, Cafeteria, Quad')
    .field('found_date', '2026-12-08')
    .field('distinctive_features', 'Red climbing carabiner keychain')
    .attach('images', imgPath);
  assert.equal(foundRes.status, 201);
  const foundId = foundRes.body.item.id;

  // Run orchestrator in deterministic fallback mode (no AI key) -> FALLBACK_COMPLETED
  const invRes = await runItemInvestigation(foundId, 'CREATED');
  assert.equal(invRes.aiStatus, 'FALLBACK_COMPLETED');

  // AI Detective natural language + image search (deterministic fallback)
  const detRes = await request(app)
    .post('/api/detective/investigate')
    .field('query', 'I lost my black backpack between the library and cafeteria with a red keychain')
    .field('location', 'Library, Cafeteria')
    .attach('image', imgPath);
  assert.equal(detRes.status, 200);
  assert.equal(detRes.body.mode, 'DETERMINISTIC_FALLBACK_NO_AI_KEY');
  assert.ok(detRes.body.matches.length >= 1);
  assert.ok(['High Potential Match', 'Possible Match', 'Weak Match'].includes(detRes.body.matches[0].classification));

  // Ownership Verification attempt limit (max 2)
  const claimRes = await request(app)
    .post('/api/claims')
    .set('Authorization', `Bearer ${ownerRes.body.token}`)
    .send({ found_item_id: foundId });
  assert.equal(claimRes.status, 201);
  const claimId = claimRes.body.claimId;

  const attempt1 = await request(app)
    .post(`/api/claims/${claimId}/verify`)
    .set('Authorization', `Bearer ${ownerRes.body.token}`)
    .send({ answers: [{ questionOrder: 1, answer: 'guess one' }] });
  assert.equal(attempt1.status, 200);

  const attempt2 = await request(app)
    .post(`/api/claims/${claimId}/verify`)
    .set('Authorization', `Bearer ${ownerRes.body.token}`)
    .send({ answers: [{ questionOrder: 1, answer: 'guess two' }] });
  assert.equal(attempt2.status, 200);

  const attempt3 = await request(app)
    .post(`/api/claims/${claimId}/verify`)
    .set('Authorization', `Bearer ${ownerRes.body.token}`)
    .send({ answers: [{ questionOrder: 1, answer: 'guess three' }] });
  assert.equal(attempt3.status, 429);

  // Admin RBAC: normal user forbidden; admin allowed
  const userAdminAttempt = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${ownerRes.body.token}`);
  assert.equal(userAdminAttempt.status, 403);

  const adminOverview = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${adminRes.body.token}`);
  assert.equal(adminOverview.status, 200);
  assert.equal(adminOverview.body.stats.total_users, 3);
  assert.equal(adminOverview.body.stats.total_found_reports, 1);

  const modReport = await request(app)
    .patch(`/api/admin/reports/${foundId}/moderate`)
    .set('Authorization', `Bearer ${adminRes.body.token}`)
    .send({ is_suspicious: true, moderation_note: 'Reviewing multiple verification attempts' });
  assert.equal(modReport.status, 200);
  assert.equal(modReport.body.is_suspicious, true);

  process.env.GEMINI_API_KEY = prevGemini;
  process.env.OPENAI_API_KEY = prevOpenAi;
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});
