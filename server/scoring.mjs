import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WEIGHTS_PATH = path.resolve(__dirname, '../config/scoring-weights.json');

export const DEFAULT_SCORING_WEIGHTS = {
  shipDestroyed: 500,
  shipHit: 120,
  shotFired: -15,
  nitroOrbCollected: 75,
  plasmaOrbCollected: 100,
  barrelRoll: 40,
  survivalSecond: 5,
  accuracyBonusMax: 250,
  accuracyMinShots: 3
};

function finiteNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function loadScoringWeights(weightsPath = process.env.SCORING_WEIGHTS_PATH || DEFAULT_WEIGHTS_PATH) {
  try {
    const raw = fs.readFileSync(weightsPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      shipDestroyed: finiteNumber(parsed.shipDestroyed, DEFAULT_SCORING_WEIGHTS.shipDestroyed),
      shipHit: finiteNumber(parsed.shipHit, DEFAULT_SCORING_WEIGHTS.shipHit),
      shotFired: finiteNumber(parsed.shotFired, DEFAULT_SCORING_WEIGHTS.shotFired),
      nitroOrbCollected: finiteNumber(parsed.nitroOrbCollected, DEFAULT_SCORING_WEIGHTS.nitroOrbCollected),
      plasmaOrbCollected: finiteNumber(parsed.plasmaOrbCollected, DEFAULT_SCORING_WEIGHTS.plasmaOrbCollected),
      barrelRoll: finiteNumber(parsed.barrelRoll, DEFAULT_SCORING_WEIGHTS.barrelRoll),
      survivalSecond: finiteNumber(parsed.survivalSecond, DEFAULT_SCORING_WEIGHTS.survivalSecond),
      accuracyBonusMax: finiteNumber(parsed.accuracyBonusMax, DEFAULT_SCORING_WEIGHTS.accuracyBonusMax),
      accuracyMinShots: Math.max(1, Math.round(finiteNumber(parsed.accuracyMinShots, DEFAULT_SCORING_WEIGHTS.accuracyMinShots)))
    };
  } catch {
    return { ...DEFAULT_SCORING_WEIGHTS };
  }
}

export function sanitizeRunStats(input) {
  const clampInt = (v, max = 100000) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(max, Math.floor(n));
  };

  const shotsFired = clampInt(input?.shotsFired, 10000);
  const shotsHit = Math.min(shotsFired, clampInt(input?.shotsHit, 10000));
  const shipsDestroyed = clampInt(input?.shipsDestroyed, 10000);

  return {
    shipsDestroyed,
    shotsHit,
    shotsFired,
    nitroOrbsCollected: clampInt(input?.nitroOrbsCollected, 10000),
    plasmaOrbsCollected: clampInt(input?.plasmaOrbsCollected, 10000),
    barrelRolls: clampInt(input?.barrelRolls, 10000),
    survivalSeconds: clampInt(input?.survivalSeconds, 86400)
  };
}

export function calculateScore(stats, weights = loadScoringWeights()) {
  const safe = sanitizeRunStats(stats);
  const accuracy = safe.shotsFired > 0 ? Math.min(1, safe.shotsHit / safe.shotsFired) : 0;

  const shipsPoints = safe.shipsDestroyed * weights.shipDestroyed;
  const hitsPoints = safe.shotsHit * weights.shipHit;
  const shotsPoints = safe.shotsFired * weights.shotFired;
  const nitroPoints = safe.nitroOrbsCollected * weights.nitroOrbCollected;
  const plasmaPoints = safe.plasmaOrbsCollected * weights.plasmaOrbCollected;
  const barrelRollPoints = safe.barrelRolls * weights.barrelRoll;
  const survivalPoints = safe.survivalSeconds * weights.survivalSecond;
  const accuracyBonus =
    safe.shotsFired >= weights.accuracyMinShots ? Math.round(accuracy * weights.accuracyBonusMax) : 0;

  const rawTotal =
    shipsPoints +
    hitsPoints +
    shotsPoints +
    nitroPoints +
    plasmaPoints +
    barrelRollPoints +
    survivalPoints +
    accuracyBonus;

  return {
    totalScore: Math.max(0, Math.round(rawTotal)),
    accuracyPercent: Math.round(accuracy * 100),
    breakdown: {
      shipsPoints,
      hitsPoints,
      shotsPoints,
      nitroPoints,
      plasmaPoints,
      barrelRollPoints,
      survivalPoints,
      accuracyBonus
    }
  };
}
