# Phase 2 — Dragon-Hunter Ships & Plasma Combat

## Goal
Introduce sea-to-air combat against Viking dragon-hunter ships sailing among the sea stacks, giving the player a tactical risk/reward loop between dodging incoming fire, blasting ships with limited plasma shots, and swooping through sky orbs to reload both Nitro and Plasma.

## Requirements
1. **Sailing Enemy Ships (`src/entities/ShipManager.ts`)**
   - Stylized Viking dragon-hunter longships (wooden hull, dragon-head prow, striped sail, mast, and deck catapult/turret) sailing across the ocean between the sea stacks.
   - Obstacle-aware steering so ships curve smoothly around sea stacks and stone arches rather than clipping through them.
   - Ships bob gently with the ocean waves and leave a subtle wake trail.
2. **Enemy Attacks & Dodging (`src/game/ProjectileManager.ts`)**
   - Ships within engagement range periodically fire glowing flaming catapult boulders / bolts upward toward the dragon's flight path.
   - Projectiles travel fast enough to demand dodging (banking, diving, or barrel-rolling) while remaining clearly visible with a fiery trail.
   - Getting hit by an enemy projectile knocks Hiccup off into the ocean and triggers the **Game Over** sequence.
3. **Dragon Plasma Blasts (`Ctrl`)**
   - Pressing `Ctrl` (`ControlLeft` / `ControlRight`) launches a bright purple-cyan Night Fury plasma blast from the dragon's mouth in the direction of flight (with gentle soft aim-assist toward ships near the aim line so aerial strikes feel crisp and rewarding).
   - **Ammo Limit**: Maximum of **3 plasma shots** (`3 / 3` at start). Once depleted (`0 / 3`), firing is disabled until refilled.
   - **Refill via Powerups**: Collecting sky powerup orbs refills **`+1` Plasma Shot** (up to 3) in addition to **`+35%` Nitro**.
4. **Two-Stage Ship Damage & Destruction**
   - **1st Hit**: Ship catches **fire** (animated flickering flames and rising dark smoke plumes on deck) and flashes on impact, but **continues sailing and firing** at the dragon.
   - **2nd Hit**: Ship erupts in a plasma-fire explosion, tilts, and **sinks** beneath the waves with a water splash. Increments the **Ships Destroyed** counter and spawns a fresh replacement ship further out on the sea.
5. **Combat HUD & Reticle (`src/ui/Hud.ts`, `src/style.css`)**
   - Plasma shot pips (`3` glowing icons) alongside the Nitro bar, flashing empty when pressing `Ctrl` with 0 shots.
   - **Ships Sunk** telemetry card in the top-right HUD.
   - Subtle forward aiming reticle so the player can line up diving plasma strikes on ships below.
   - Updated control legend showing `Ctrl` to fire Plasma Blast.
   - Full reset of ships, projectiles, plasma ammo (`3 / 3`), and score on Game Over restart.

## Architecture Changes
- **[MODIFY] `src/game/InputManager.ts`**: Add one-shot `fireTrigger` on `ControlLeft` / `ControlRight`.
- **[MODIFY] `src/world/Environment.ts`**: Expose `isBlockedAtWater(x, z, radius)` helper so ships steer around sea stacks and arch pillars.
- **[NEW] `src/entities/ShipManager.ts`**: Procedural Viking warships, obstacle-avoiding navigation, 2-HP state machine (`healthy` → `burning` → `sinking`), deck fire/smoke animation, and periodic firing triggers.
- **[NEW] `src/game/ProjectileManager.ts`**: Manages both dragon plasma blasts (with glow/trail and impact bursts) and enemy flaming projectiles (with arc/trail and dragon hit detection).
- **[MODIFY] `src/game/Game.ts`**: Wire ship updates, `Ctrl` plasma firing, projectile-vs-ship and projectile-vs-dragon collisions, ammo tracking (`0..3`), orb refill (`+1` plasma + `+35%` nitro), and full restart reset.
- **[MODIFY] `src/ui/Hud.ts` & `src/style.css`**: Add plasma ammo pips, Ships Sunk counter, subtle aiming reticle, and `Ctrl` control hint.
