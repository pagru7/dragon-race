export interface ScoringWeights {
  shipDestroyed: number;
  shipHit: number;
  shotFired: number;
  nitroOrbCollected: number;
  plasmaOrbCollected: number;
  barrelRoll: number;
  survivalSecond: number;
  accuracyBonusMax: number;
  accuracyMinShots: number;
}

export interface RunStats {
  shipsDestroyed: number;
  shotsHit: number;
  shotsFired: number;
  nitroOrbsCollected: number;
  plasmaOrbsCollected: number;
  barrelRolls: number;
  survivalSeconds: number;
}

export interface ScoreResult {
  totalScore: number;
  accuracyPercent: number;
  breakdown: {
    shipsPoints: number;
    hitsPoints: number;
    shotsPoints: number;
    nitroPoints: number;
    plasmaPoints: number;
    barrelRollPoints: number;
    survivalPoints: number;
    accuracyBonus: number;
  };
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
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

export function createEmptyRunStats(): RunStats {
  return {
    shipsDestroyed: 0,
    shotsHit: 0,
    shotsFired: 0,
    nitroOrbsCollected: 0,
    plasmaOrbsCollected: 0,
    barrelRolls: 0,
    survivalSeconds: 0
  };
}

export function calculateScore(stats: RunStats, weights: ScoringWeights): ScoreResult {
  const survivalSeconds = Math.max(0, Math.floor(stats.survivalSeconds));
  const shotsHit = Math.min(stats.shotsFired, Math.max(0, stats.shotsHit));
  const accuracy = stats.shotsFired > 0 ? Math.min(1, shotsHit / stats.shotsFired) : 0;

  const shipsPoints = stats.shipsDestroyed * weights.shipDestroyed;
  const hitsPoints = shotsHit * weights.shipHit;
  const shotsPoints = stats.shotsFired * weights.shotFired;
  const nitroPoints = stats.nitroOrbsCollected * weights.nitroOrbCollected;
  const plasmaPoints = stats.plasmaOrbsCollected * weights.plasmaOrbCollected;
  const barrelRollPoints = stats.barrelRolls * weights.barrelRoll;
  const survivalPoints = survivalSeconds * weights.survivalSecond;
  const accuracyBonus =
    stats.shotsFired >= weights.accuracyMinShots ? Math.round(accuracy * weights.accuracyBonusMax) : 0;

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
