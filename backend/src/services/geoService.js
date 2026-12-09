import { getEnv } from '../config/env.js';

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== 'number' || typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' || typeof lng2 !== 'number' ||
    Number.isNaN(lat1) || Number.isNaN(lng1) ||
    Number.isNaN(lat2) || Number.isNaN(lng2)
  ) {
    return null;
  }

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getScaleSigmaKm() {
  const { locationScale } = getEnv();
  return locationScale === 'CITY' ? 8.0 : 2.0;
}

/**
 * Computes text token overlap when exact coordinates are missing or supplementary.
 */
export function locationTextOverlap(textA = '', textB = '') {
  const stopWords = new Set(['near', 'the', 'at', 'in', 'on', 'by', 'to', 'from', 'area', 'desk', 'lost', 'found']);
  const tokenize = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !stopWords.has(t));

  const setA = new Set(tokenize(textA));
  const setB = new Set(tokenize(textB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }
  return overlap / Math.max(setA.size, setB.size);
}

/**
 * Evaluates spatial plausibility considering:
 * - Incident-to-incident proximity
 * - Incident-to-custody proximity (e.g., item turned in elsewhere)
 * - Movement clue / corridor overlaps
 */
export function scoreGeoPair(itemA, itemB) {
  const sigmaKm = getScaleSigmaKm();

  const pointsA = [];
  if (itemA.incident_lat != null && itemA.incident_lng != null) {
    pointsA.push({ label: 'lost/found incident', lat: Number(itemA.incident_lat), lng: Number(itemA.incident_lng) });
  }
  if (itemA.custody_lat != null && itemA.custody_lng != null) {
    pointsA.push({ label: 'custody drop-off', lat: Number(itemA.custody_lat), lng: Number(itemA.custody_lng) });
  }

  const pointsB = [];
  if (itemB.incident_lat != null && itemB.incident_lng != null) {
    pointsB.push({ label: 'opposite incident', lat: Number(itemB.incident_lat), lng: Number(itemB.incident_lng) });
  }
  if (itemB.custody_lat != null && itemB.custody_lng != null) {
    pointsB.push({ label: 'opposite custody hub', lat: Number(itemB.custody_lat), lng: Number(itemB.custody_lng) });
  }

  let bestDistanceKm = null;
  let bestPairLabel = null;
  for (const pA of pointsA) {
    for (const pB of pointsB) {
      const d = haversineKm(pA.lat, pA.lng, pB.lat, pB.lng);
      if (d !== null && (bestDistanceKm === null || d < bestDistanceKm)) {
        bestDistanceKm = d;
        bestPairLabel = `${pA.label} <-> ${pB.label}`;
      }
    }
  }

  const cluesA = Array.isArray(itemA.movement_clues) ? itemA.movement_clues.join(' ') : '';
  const cluesB = Array.isArray(itemB.movement_clues) ? itemB.movement_clues.join(' ') : '';
  const possA = Array.isArray(itemA.possible_locations) ? itemA.possible_locations.join(' ') : '';
  const possB = Array.isArray(itemB.possible_locations) ? itemB.possible_locations.join(' ') : '';

  const textA = `${itemA.incident_location_text || ''} ${itemA.custody_location_text || ''} ${itemA.incident_zone || ''} ${cluesA} ${possA}`;
  const textB = `${itemB.incident_location_text || ''} ${itemB.custody_location_text || ''} ${itemB.incident_zone || ''} ${cluesB} ${possB}`;
  const textSim = locationTextOverlap(textA, textB);

  const sameZone =
    itemA.incident_zone &&
    itemB.incident_zone &&
    itemA.incident_zone.trim().toLowerCase() === itemB.incident_zone.trim().toLowerCase();

  let score = 0;
  let rationale = '';

  if (bestDistanceKm !== null) {
    const geoDecay = Math.exp(-bestDistanceKm / sigmaKm);
    score = Math.min(1, geoDecay * 0.8 + textSim * 0.15 + (sameZone ? 0.1 : 0));
    rationale = `Closest spatial link (${bestPairLabel}) is ${bestDistanceKm.toFixed(2)} km apart`;
    if (textSim > 0.2) rationale += ` with corridor/landmark clue overlap`;
  } else {
    score = Math.min(1, 0.25 + textSim * 0.6 + (sameZone ? 0.2 : 0));
    rationale = textSim > 0
      ? `No GPS pin on one/both items; location text & corridor overlap score ${(textSim * 100).toFixed(0)}%`
      : `Location coordinates missing; neutral baseline applied`;
  }

  return {
    score: Number(score.toFixed(4)),
    distanceKm: bestDistanceKm !== null ? Number(bestDistanceKm.toFixed(3)) : null,
    rationale
  };
}
