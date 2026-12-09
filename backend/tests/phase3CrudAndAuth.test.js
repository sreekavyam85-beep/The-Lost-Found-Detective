import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lfd-p3-'));
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'phase3_integration_test_secret_12345678';
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = path.join(tmpRoot, 'uploads');

const { initDatabase, closeDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');

test('Phase 3 Complete Workflow: Auth, Lost/Found CRUD, Multer security, Authorization, Dashboard stats', async () => {
  initDatabase(':memory:');
  const app = createApp();

  const imgPath = path.join(tmpRoot, 'sample.png');
  await sharp({
    create: { width: 48, height: 48, channels: 3, background: { r: 30, g: 80, b: 200 } }
  })
    .png()
    .toFile(imgPath);

  const exePath = path.join(tmpRoot, 'malicious.exe');
  fs.writeFileSync(exePath, 'MZ-not-an-image');

  // 1. Register a new user
  const regRes = await request(app).post('/api/auth/register').send({
    fullName: 'Phase Three User',
    email: 'p3user@test.local',
    password: 'StrongPassword1!'
  });
  assert.equal(regRes.status, 201);
  assert.ok(regRes.body.token);
  assert.equal(regRes.body.user.password_hash, undefined);

  // 2. Attempt duplicate registration
  const dupReg = await request(app).post('/api/auth/register').send({
    fullName: 'Duplicate User',
    email: 'p3user@test.local',
    password: 'StrongPassword1!'
  });
  assert.equal(dupReg.status, 409);

  // Register second user for authorization checks
  const otherUserRes = await request(app).post('/api/auth/register').send({
    fullName: 'Other User',
    email: 'other@test.local',
    password: 'StrongPassword1!'
  });
  assert.equal(otherUserRes.status, 201);
  const otherToken = otherUserRes.body.token;

  // 3. Log in with valid password
  const loginOk = await request(app).post('/api/auth/login').send({
    email: 'p3user@test.local',
    password: 'StrongPassword1!'
  });
  assert.equal(loginOk.status, 200);
  const token = loginOk.body.token;
  assert.equal(loginOk.body.user.password_hash, undefined);

  // 4. Attempt login with incorrect password
  const loginBad = await request(app).post('/api/auth/login').send({
    email: 'p3user@test.local',
    password: 'WrongPassword!'
  });
  assert.equal(loginBad.status, 401);

  // 5. Access protected route (/api/auth/profile)
  const unauthProfile = await request(app).get('/api/auth/profile');
  assert.equal(unauthProfile.status, 401);

  const authProfile = await request(app)
    .get('/api/auth/profile')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(authProfile.status, 200);
  assert.equal(authProfile.body.user.email, 'p3user@test.local');
  assert.equal(authProfile.body.user.password_hash, undefined);

  // 8a. Reject non-image / executable upload
  const badUpload = await request(app)
    .post('/api/lost-items')
    .set('Authorization', `Bearer ${token}`)
    .field('item_name', 'Suspicious file')
    .field('category', 'other')
    .field('description', 'Attempting executable file upload')
    .field('lost_location', 'Test Hall')
    .field('lost_date', '2026-12-08')
    .attach('images', exePath);
  assert.equal(badUpload.status, 400);

  // 6 & 8b. Submit a lost-item report with valid image
  const lostCreate = await request(app)
    .post('/api/lost-items')
    .set('Authorization', `Bearer ${token}`)
    .field('item_name', 'Blue Sony Headphones')
    .field('category', 'electronics')
    .field('description', 'Left wireless headphones near library study pods.')
    .field('color', 'Navy Blue')
    .field('brand', 'Sony')
    .field('lost_location', 'Main Library 2nd Floor')
    .field('lost_date', '2026-12-08')
    .field('lost_time', '14:30')
    .field('distinctive_features', 'Small scratch on left earcup')
    .attach('images', imgPath);
  assert.equal(lostCreate.status, 201);
  const lostId = lostCreate.body.item.id;
  assert.match(lostCreate.body.item.image_path, /^\/uploads\/public\/.+_pub\.webp$/);

  // 7. Submit a found-item report with image & sensitive distinctive_features
  const foundCreate = await request(app)
    .post('/api/found-items')
    .set('Authorization', `Bearer ${token}`)
    .field('item_name', 'Silver Smartwatch')
    .field('category', 'accessories')
    .field('description', 'Found smartwatch on bench outside cafeteria.')
    .field('color', 'Silver')
    .field('brand', 'Garmin')
    .field('found_location', 'Cafeteria Patio')
    .field('found_date', '2026-12-08')
    .field('found_time', '16:00')
    .field('distinctive_features', 'Engraved initials R.K. on backplate')
    .attach('images', imgPath);
  assert.equal(foundCreate.status, 201);
  const foundId = foundCreate.body.item.id;

  // Security check: public GET /api/found-items/:id by other user hides sensitive distinctive_features
  const foundPublicView = await request(app)
    .get(`/api/found-items/${foundId}`)
    .set('Authorization', `Bearer ${otherToken}`);
  assert.equal(foundPublicView.status, 200);
  assert.equal(foundPublicView.body.item.distinctive_features, null);
  assert.equal(foundPublicView.body.item.sensitive_details_hidden, true);

  // 9. Retrieve personal reports
  const myLost = await request(app)
    .get('/api/lost-items/my-reports')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(myLost.status, 200);
  assert.equal(myLost.body.items.length, 1);

  const myFound = await request(app)
    .get('/api/found-items/my-reports')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(myFound.status, 200);
  assert.equal(myFound.body.items.length, 1);

  // 10. Update existing report
  const updateLost = await request(app)
    .put(`/api/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ item_name: 'Sony WH-1000XM5 Headphones', lost_location: 'Main Library Room 204' });
  assert.equal(updateLost.status, 200);
  assert.equal(updateLost.body.item.item_name, 'Sony WH-1000XM5 Headphones');

  // 11. Attempt unauthorized modifications & deletions by otherUser
  const unauthPut = await request(app)
    .put(`/api/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${otherToken}`)
    .send({ item_name: 'Hijacked Title' });
  assert.equal(unauthPut.status, 403);

  const unauthDel = await request(app)
    .delete(`/api/found-items/${foundId}`)
    .set('Authorization', `Bearer ${otherToken}`);
  assert.equal(unauthDel.status, 403);

  // 13a. Verify dashboard statistics before delete
  const dashBefore = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(dashBefore.status, 200);
  assert.equal(dashBefore.body.stats.total_lost, 1);
  assert.equal(dashBefore.body.stats.total_found, 1);
  assert.equal(dashBefore.body.recent_activity.length, 2);

  // 12. Delete report
  const delLost = await request(app)
    .delete(`/api/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(delLost.status, 200);

  // 13b. Verify dashboard statistics reflect deletion
  const dashAfter = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(dashAfter.status, 200);
  assert.equal(dashAfter.body.stats.total_lost, 0);
  assert.equal(dashAfter.body.stats.total_found, 1);

  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});
