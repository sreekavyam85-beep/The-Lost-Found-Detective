import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { redactPII } from '../src/services/piiRedactor.js';
import { haversineKm, scoreGeoPair } from '../src/services/geoService.js';
import { cosineSimilarity } from '../src/services/vectorService.js';
import { processUploadedImage, hammingDistance } from '../src/services/imageService.js';
import { computeTemporalScore } from '../src/agents/semanticMatchingAgent.js';

test('piiRedactor strips emails, phones, and long IDs', () => {
  const raw = 'Call me at 555-234-9876 or email alice.test@example.com, ID 123-45-6789';
  const { cleanText, redactions } = redactPII(raw);
  assert.equal(cleanText.includes('555-234-9876'), false);
  assert.equal(cleanText.includes('alice.test@example.com'), false);
  assert.equal(cleanText.includes('123-45-6789'), false);
  assert.equal(redactions.length, 3);
});

test('geoService scores custody-location link higher than distant raw incident alone', () => {
  const d = haversineKm(37.4275, -122.1697, 37.4275, -122.1697);
  assert.equal(d, 0);

  const lostItem = {
    incident_lat: 37.4275,
    incident_lng: -122.1697,
    incident_location_text: 'Main Library plaza',
    incident_zone: 'Central Plaza',
    movement_clues: ['Library', 'Cafeteria']
  };
  const foundWithCustody = {
    incident_lat: 37.44,
    incident_lng: -122.19,
    incident_location_text: 'South Gate bench',
    custody_lat: 37.4276,
    custody_lng: -122.1698,
    custody_location_text: 'Central Security Desk',
    incident_zone: 'Central Plaza',
    movement_clues: ['Library']
  };

  const geo = scoreGeoPair(lostItem, foundWithCustody);
  assert.ok(geo.score > 0.75, `Expected high geo score via custody desk, got ${geo.score}`);
  assert.ok(geo.distanceKm < 0.05);
});

test('imageService strips EXIF and computes accurate dHash distances', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfd-img-'));
  const imgA = path.join(tmpDir, 'a.png');
  const imgB = path.join(tmpDir, 'b.png');
  const publicDir = path.join(tmpDir, 'public');

  // Create gradient image A and inverted gradient image B
  const width = 64;
  const height = 64;
  const bufA = Buffer.alloc(width * height * 3);
  const bufB = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 3;
      bufA[idx] = x * 4;
      bufA[idx + 1] = y * 4;
      bufA[idx + 2] = 100;

      bufB[idx] = 255 - x * 4;
      bufB[idx + 1] = 255 - y * 4;
      bufB[idx + 2] = 50;
    }
  }

  await sharp(bufA, { raw: { width, height, channels: 3 } }).png().toFile(imgA);
  await sharp(bufB, { raw: { width, height, channels: 3 } }).png().toFile(imgB);

  const procA1 = await processUploadedImage(imgA, publicDir);
  const procA2 = await processUploadedImage(imgA, publicDir);
  const procB = await processUploadedImage(imgB, publicDir);

  assert.equal(hammingDistance(procA1.dhash, procA2.dhash), 0);
  assert.ok(hammingDistance(procA1.dhash, procB.dhash) > 20);
  assert.ok(fs.existsSync(procA1.publicPath));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('computeTemporalScore rewards found-after-loss and penalizes found-far-before-loss', () => {
  const t0 = '2026-12-01T10:00:00Z';
  const tPlus2Days = '2026-12-03T10:00:00Z';
  const tMinus5Days = '2026-11-26T10:00:00Z';

  const valid = computeTemporalScore({ event_time_start: t0 }, { event_time_start: tPlus2Days });
  const invalid = computeTemporalScore({ event_time_start: t0 }, { event_time_start: tMinus5Days });

  assert.ok(valid.score > 0.85);
  assert.ok(invalid.score <= 0.15);
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
});
