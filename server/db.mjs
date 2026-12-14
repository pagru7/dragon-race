import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, '../data/leaderboard.db');

let dbInstance = null;
let currentDbPath = null;

function mapRow(row) {
  return {
    id: Number(row.id),
    playerName: String(row.player_name),
    score: Number(row.score),
    shipsDestroyed: Number(row.ships_destroyed),
    shotsFired: Number(row.shots_fired),
    shotsHit: Number(row.shots_hit),
    nitroOrbs: Number(row.nitro_orbs),
    plasmaOrbs: Number(row.plasma_orbs),
    barrelRolls: Number(row.barrel_rolls),
    survivalSeconds: Number(row.survival_seconds),
    createdAt: String(row.created_at)
  };
}

export function getDb(dbPath = process.env.LEADERBOARD_DB_PATH || DEFAULT_DB_PATH) {
  if (dbInstance && currentDbPath === dbPath) {
    return dbInstance;
  }

  if (dbInstance) {
    dbInstance.close();
  }

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_name TEXT NOT NULL,
      score INTEGER NOT NULL,
      ships_destroyed INTEGER NOT NULL DEFAULT 0,
      shots_fired INTEGER NOT NULL DEFAULT 0,
      shots_hit INTEGER NOT NULL DEFAULT 0,
      nitro_orbs INTEGER NOT NULL DEFAULT 0,
      plasma_orbs INTEGER NOT NULL DEFAULT 0,
      barrel_rolls INTEGER NOT NULL DEFAULT 0,
      survival_seconds INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, id ASC);
  `);

  dbInstance = db;
  currentDbPath = dbPath;
  return db;
}

export function getTopScores(limit = 10, dbPath) {
  const db = getDb(dbPath);
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const stmt = db.prepare(`
    SELECT id, player_name, score, ships_destroyed, shots_fired, shots_hit,
           nitro_orbs, plasma_orbs, barrel_rolls, survival_seconds, created_at
    FROM scores
    ORDER BY score DESC, id ASC
    LIMIT ?
  `);
  return stmt.all(safeLimit).map(mapRow);
}

export function insertScore({ playerName, score, stats }, dbPath) {
  const db = getDb(dbPath);
  const insertStmt = db.prepare(`
    INSERT INTO scores (
      player_name, score, ships_destroyed, shots_fired, shots_hit,
      nitro_orbs, plasma_orbs, barrel_rolls, survival_seconds
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = insertStmt.run(
    playerName,
    score,
    stats.shipsDestroyed,
    stats.shotsFired,
    stats.shotsHit,
    stats.nitroOrbsCollected,
    stats.plasmaOrbsCollected,
    stats.barrelRolls,
    stats.survivalSeconds
  );

  const insertedId = Number(result.lastInsertRowid);

  const savedRow = db
    .prepare(
      `SELECT id, player_name, score, ships_destroyed, shots_fired, shots_hit,
              nitro_orbs, plasma_orbs, barrel_rolls, survival_seconds, created_at
       FROM scores WHERE id = ?`
    )
    .get(insertedId);

  const rankRow = db
    .prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM scores
       WHERE score > ? OR (score = ? AND id < ?)`
    )
    .get(score, score, insertedId);

  return {
    saved: mapRow(savedRow),
    rank: Number(rankRow.rank),
    entries: getTopScores(10, dbPath)
  };
}
