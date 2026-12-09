import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

/**
 * Strips EXIF/GPS metadata, creates a normalized public image,
 * computes a 64-bit dHash perceptual fingerprint, and extracts a quantized RGB color summary.
 */
export async function processUploadedImage(originalPath, publicDir) {
  fs.mkdirSync(publicDir, { recursive: true });
  const baseName = path.basename(originalPath, path.extname(originalPath));
  const publicFileName = `${baseName}_pub.webp`;
  const publicPath = path.join(publicDir, publicFileName);

  // Rotate according to EXIF orientation, then strip all metadata (GPS, camera serial, etc.)
  await sharp(originalPath)
    .rotate()
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(publicPath);

  // Compute 64-bit dHash on 9x8 grayscale buffer
  const { data: grayData } = await sharp(originalPath)
    .rotate()
    .resize(9, 8, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const left = grayData[y * 9 + x];
      const right = grayData[y * 9 + x + 1];
      bits += left > right ? '1' : '0';
    }
  }

  let dhash = '';
  for (let i = 0; i < 64; i += 4) {
    dhash += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }

  // Compute 16x16 RGB color summary (mean RGB + coarse 8-bucket RGB histogram)
  const { data: rgbData, info } = await sharp(originalPath)
    .rotate()
    .resize(16, 16, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  const buckets = new Array(8).fill(0);
  const pixelCount = info.width * info.height;

  for (let i = 0; i < rgbData.length; i += 3) {
    const r = rgbData[i];
    const g = rgbData[i + 1];
    const b = rgbData[i + 2];
    rSum += r;
    gSum += g;
    bSum += b;
    const bucketIdx = ((r >= 128 ? 1 : 0) << 2) | ((g >= 128 ? 1 : 0) << 1) | (b >= 128 ? 1 : 0);
    buckets[bucketIdx] += 1;
  }

  const histogram = buckets.map((count) => Number((count / pixelCount).toFixed(4)));
  const colorSummary = {
    meanRgb: [Math.round(rSum / pixelCount), Math.round(gSum / pixelCount), Math.round(bSum / pixelCount)],
    octantHistogram: histogram
  };

  return {
    publicPath,
    publicFileName,
    dhash,
    colorSummary
  };
}

export function hammingDistance(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return null;
  let dist = 0;
  for (let i = 0; i < hexA.length; i += 1) {
    const xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    dist += (xor & 1) + ((xor >> 1) & 1) + ((xor >> 2) & 1) + ((xor >> 3) & 1);
  }
  return dist;
}

export function rgbToColorName([r = 0, g = 0, b = 0]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 55) return 'Black';
  if (min > 205) return 'White';
  if (max - min < 22) return max > 140 ? 'Silver / Light Gray' : 'Gray';
  if (r >= g && r >= b) {
    if (g > 150 && b < 90) return 'Yellow';
    if (g > 90 && b < 70) return 'Orange / Brown';
    return b > 140 ? 'Purple / Pink' : 'Red';
  }
  if (g >= r && g >= b) return 'Green';
  if (r > 120 && b > 140) return 'Purple';
  return r < 70 && g < 110 ? 'Navy / Dark Blue' : 'Blue';
}

export function colorHistogramSimilarity(histA, histB) {
  const a = histA?.octantHistogram;
  const b = histB?.octantHistogram;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return null;
  // Histogram intersection [0, 1]
  let overlap = 0;
  for (let i = 0; i < a.length; i += 1) {
    overlap += Math.min(a[i], b[i]);
  }
  return Number(Math.max(0, Math.min(1, overlap)).toFixed(4));
}
