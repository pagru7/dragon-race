# Dragon Race

A 3D *How to Train Your Dragon*–inspired browser flight and sea-combat game built with **Three.js**, **TypeScript**, and **Vite**.

Fly a Night Fury–style dragon with its rider through a golden-hour Nordic archipelago of sea stacks and stone arches, weave past incoming fire from Viking warships, blast ships with plasma bolts, and swoop through floating sky orbs to refuel Nitro and Plasma ammo.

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

## Controls
| Key | Action |
| --- | --- |
| `↓` / `↑` (or `S` / `W`) | Climb / Dive (flight-sim pitch by default; toggleable in HUD) |
| `←` / `→` (or `A` / `D`) | Bank & Turn Left / Right |
| `Q` / `E` or double-tap `←` / `→` | 360° Barrel Roll (Flip) |
| `Space` | Wing-Beat Speed Boost |
| `Shift` | Supersonic Dive-Glide (Tuck Wings — uses Nitro) |
| `Ctrl` | Fire Plasma Blast (3 shots max) |
| Any key (on Game Over) | Instant Restart |

## Local Development
Requires **Node.js 20+** and **npm**.

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

To build for production:
```bash
npm run build
```

## Deploy with Docker (Local Network / Server)
A multi-stage `Dockerfile` (Node 22 → Nginx Alpine) and `docker-compose.yml` are included:

```bash
docker compose up -d --build
```

Then open `http://<your-server-ip>:8080` from any device on your network.

To run on a custom port (e.g. `3000`):
```bash
PORT=3000 docker compose up -d --build
```
