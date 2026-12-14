# Phase 3 — Scoring System, Configurable Weights & Top-10 Leaderboard

## Goal
Add a persistent, configurable scoring and leaderboard system so players on the same machine or local network can compete for the Top 10 scores.

## Implemented Requirements
1. **Configurable Scoring Weights (`config/scoring-weights.json`)**
   - Stores all scoring multipliers in a plain JSON file (`shipDestroyed`, `shipHit`, `shotFired`, `nitroOrbCollected`, `plasmaOrbCollected`, `barrelRoll`, `survivalSecond`, `accuracyBonusMax`, `accuracyMinShots`).
   - Loaded dynamically via `GET /api/scoring-weights` and used authoritatively on score submission (`server/scoring.mjs`), so editing the JSON file takes effect immediately without rebuilding.
2. **Run Stats & Live Score (`src/game/Scoring.ts`, `src/game/Game.ts`)**
   - Tracks ships sunk, ship hits, shots fired (accuracy %), Nitro orbs collected, Plasma orbs collected, barrel rolls performed, and survival duration.
   - Displays live score in the top-right HUD and a full per-category point breakdown on Game Over.
3. **Built-in Node 22 SQLite Persistence (`server/db.mjs`, `server/api.mjs`, `server/index.mjs`)**
   - Uses Node 22's built-in `node:sqlite` (`DatabaseSync`) storing records in `data/leaderboard.db` with WAL journaling and zero external runtime dependencies.
   - Mounted as Vite dev middleware in `vite.config.ts` so `npm run dev` runs both the game and API in one process, and served by `server/index.mjs` in Docker production.
4. **Game Over Name Dialog & Top-10 Leaderboard (`src/ui/Hud.ts`, `src/style.css`)**
   - Prompts for the pilot's name on Game Over (pre-filling the last used name via `localStorage`), validates input, saves the score to SQLite, highlights the player's rank in the Top-10 table, and supports skipping or playing again cleanly.
   - Press `L` (or click **Leaderboard**) anytime during flight to pause and view the live Top 10.
5. **Docker Volume Persistence (`Dockerfile`, `docker-compose.yml`)**
   - Single `node:22-alpine` container serves both the built game and the SQLite leaderboard API, persisting `./data:/app/data` and mounting `./config/scoring-weights.json` read-only for easy live tuning.
