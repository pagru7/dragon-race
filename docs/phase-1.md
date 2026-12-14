# Phase 1 — Dragon Flight Prototype

## Goal
Build a playable 3D *How to Train Your Dragon*–inspired browser flight prototype using **Three.js + TypeScript + Vite** with zero external software dependencies.

## Implemented Requirements
1. **3D Night Fury Dragon & Rider**
   - Procedural articulated matte-black dragon (`src/entities/DragonModel.ts`) with glowing emerald eyes, ear-fins, two-segment flapping wings, leather saddle, flexible tail, and crimson-red prosthetic tail fin.
   - Viking rider (`src/entities/RiderModel.ts`) seated in the saddle with dynamic dive/turn lean and wind-fluttering cape.
2. **Behind-the-Back Chase Camera**
   - Smooth third-person camera (`src/game/ChaseCamera.ts`) positioned behind the dragon and rider with frame-rate-independent damping, subtle roll follow, and dynamic FOV.
3. **Flight Controls & Physics**
   - `↑` / `↓` (or `W` / `S`): Climb and dive (with optional inverted-pitch toggle).
   - `←` / `→` (or `A` / `D`): Bank and turn left/right.
   - `Q` / `E` or double-tap `←` / `→`: Full 360° barrel-roll flip.
   - `Space`: Wing-beat speed boost.
   - `Shift`: Supersonic **Dive-Glide** mode — stops wing flapping, folds wings tightly back into an arrowhead, flattens ear-fins, and surges airspeed.
4. **Limited Nitro & Sky Powerups**
   - Dive-Glide (`Shift`) consumes a 0–100% Nitro tank (`src/game/FlightController.ts`).
   - Glowing plasma powerup orbs (`src/world/PowerupManager.ts`) spawn at random positions and altitudes (`16m`–`155m`) and refill `+35%` Nitro when flown through.
5. **Nordic Archipelago & Obstacle Collisions**
   - Golden-hour sky dome, animated infinite ocean, Berk-inspired pine-topped sea stacks, fly-through stone sea-arches, drifting clouds, and wind streaks (`src/world/Environment.ts`, `src/world/WindParticles.ts`).
   - Accurate sea-stack and stone-arch collision detection; crashing knocks the rider off the saddle into the ocean with a water splash and triggers a **Game Over** screen that resets on any key press.
