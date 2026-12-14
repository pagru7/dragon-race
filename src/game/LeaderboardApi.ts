import { DEFAULT_SCORING_WEIGHTS, type RunStats, type ScoringWeights } from './Scoring';

export interface LeaderboardEntry {
  id: number;
  playerName: string;
  score: number;
  shipsDestroyed: number;
  shotsFired: number;
  shotsHit: number;
  nitroOrbs: number;
  plasmaOrbs: number;
  barrelRolls: number;
  survivalSeconds: number;
  createdAt: string;
}

export interface SubmitScoreResponse {
  saved: LeaderboardEntry;
  rank: number;
  entries: LeaderboardEntry[];
}

const LAST_NAME_STORAGE_KEY = 'dragon-race:last-player-name';

export function getSavedPlayerName(): string {
  try {
    return window.localStorage.getItem(LAST_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function rememberPlayerName(name: string): void {
  try {
    window.localStorage.setItem(LAST_NAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export async function fetchScoringWeights(): Promise<ScoringWeights> {
  try {
    const res = await fetch('/api/scoring-weights', { cache: 'no-store' });
    if (!res.ok) return { ...DEFAULT_SCORING_WEIGHTS };
    const data = (await res.json()) as Partial<ScoringWeights>;
    return {
      ...DEFAULT_SCORING_WEIGHTS,
      ...data
    };
  } catch {
    return { ...DEFAULT_SCORING_WEIGHTS };
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch('/api/leaderboard', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export async function submitScore(playerName: string, stats: RunStats): Promise<SubmitScoreResponse> {
  const res = await fetch('/api/leaderboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      playerName,
      stats: {
        ...stats,
        survivalSeconds: Math.floor(stats.survivalSeconds)
      }
    })
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errPayload.error || `Failed to save score (${res.status})`);
  }

  rememberPlayerName(playerName);
  return (await res.json()) as SubmitScoreResponse;
}
