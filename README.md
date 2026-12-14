# Dragon Race

A 3D *How to Train Your Dragon*–inspired browser flight and sea-combat game built with **Three.js**, **TypeScript**, **Vite**, and **Node 22 built-in SQLite**.

Fly a Night Fury–style dragon with its rider through a golden-hour Nordic archipelago of sea stacks and stone arches, weave past incoming fire from Viking warships, blast ships with plasma bolts, swoop through floating sky orbs to refuel Nitro and Plasma ammo, and compete for the **Top 10 Leaderboard**.

## Features
- **Phase 1 — Flight, Nitro & Collisions** ([docs/phase-1.md](docs/phase-1.md))
  - Procedural articulated 3D dragon (flapping wings, ear-fins, saddle, red prosthetic tail fin) and leaning Viking rider with fluttering cape.
  - Behind-the-back chase camera with smooth damping and dynamic FOV.
  - Supersonic **Dive-Glide** wing-tuck mode powered by a limited Nitro tank.
  - Accurate sea-stack and fly-through stone-arch collisions with splashdown crash sequence and instant restart.
- **Phase 2 — Dragon-Hunter Ships & Plasma Combat** ([docs/phase-2.md](docs/phase-2.md))
  - Sailing Viking longships that steer around sea stacks and launch fiery projectiles at your flight path.
  - Limited **3-shot Plasma Blasts** (`Ctrl`) with gentle aerial aim-assist reticle.
  - Two-stage ship destruction: 1st hit sets the ship on fire (still attacking); 2nd hit explodes and sinks it.
  - Distinct sky powerups: **Cyan Orbs** refill `+35%` Nitro; **Fiery Orange-Magenta Double-Ring Orbs** refill `+1` Plasma Shot.
- **Phase 3 — Scoring, Configurable Weights & Top-10 Leaderboard** ([docs/phase-3.md](docs/phase-3.md))
  - Live score tracking and per-category Game Over breakdown (ships sunk, accuracy, Nitro/Plasma orbs, barrel rolls, survival time).
  - Editable **`config/scoring-weights.json`** file to tune point weights without rebuilding.
  - Built-in **SQLite** leaderboard (`data/leaderboard.db`) storing the Top 10 pilots across your local network.
  - Game Over name-entry dialog plus an in-flight pauseable Leaderboard viewer (`L`).

## Controls
| Key | Action |
| --- | --- |
| `↓` / `↑` (or `S` / `W`) | Climb / Dive (flight-sim pitch by default; toggleable in HUD) |
| `←` / `→` (or `A` / `D`) | Bank & Turn Left / Right |
| `Q` / `E` or double-tap `←` / `→` | 360° Barrel Roll (Flip) |
| `Space` | Wing-Beat Speed Boost |
| `Shift` | Supersonic Dive-Glide (Tuck Wings — uses Nitro) |
| `Ctrl` | Fire Plasma Blast (3 shots max) |
| `L` | Toggle Top-10 Leaderboard (pauses flight) |

## Tuning Score Weights
Edit `config/scoring-weights.json` anytime to adjust how points are calculated:

```json
{
  "shipDestroyed": 500,
  "shipHit": 120,
  "shotFired": -15,
  "nitroOrbCollected": 75,
  "plasmaOrbCollected": 100,
  "barrelRoll": 40,
  "survivalSecond": 5,
  "accuracyBonusMax": 250,
  "accuracyMinShots": 3
}
```

Changes take effect immediately on the next run (even inside Docker, since `config/scoring-weights.json` is mounted into the container).

## Local Development
Requires **Node.js 22+** (for built-in `node:sqlite`) and **npm**.

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser (Vite automatically mounts the `/api/leaderboard` and `/api/scoring-weights` SQLite backend in dev mode).

To build and run the production server locally:
```bash
npm run build
npm start
```

## Deploy with Docker (Local Network / Server)
A multi-stage `Dockerfile` (`node:22-alpine`) and `docker-compose.yml` serve both the compiled 3D game and the SQLite leaderboard API from a single container:

```bash
docker compose up -d --build
```

Then open `http://<your-server-ip>:8080` from any device on your network.

- Persistent leaderboard database is stored on the host in `./data/leaderboard.db`.
- Scoring weights are mounted from `./config/scoring-weights.json`.
- To run on a custom port (e.g. `3000`):
  ```bash
  PORT=3000 docker compose up -d --build
  ```
