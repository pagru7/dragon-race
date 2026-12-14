import * as THREE from 'three';
import { DragonModel } from '../entities/DragonModel';
import { ShipManager } from '../entities/ShipManager';
import { Environment } from '../world/Environment';
import { WindParticles } from '../world/WindParticles';
import { PowerupManager } from '../world/PowerupManager';
import { Hud } from '../ui/Hud';
import { InputManager } from './InputManager';
import { FlightController, type FlightTelemetry } from './FlightController';
import { ChaseCamera } from './ChaseCamera';
import { ProjectileManager } from './ProjectileManager';
import {
  DEFAULT_SCORING_WEIGHTS,
  calculateScore,
  createEmptyRunStats,
  type RunStats,
  type ScoringWeights
} from './Scoring';
import {
  fetchLeaderboard,
  fetchScoringWeights,
  getSavedPlayerName,
  submitScore,
  type LeaderboardEntry
} from './LeaderboardApi';

type GameState = 'playing' | 'paused' | 'crashing' | 'gameover';

const MAX_PLASMA_SHOTS = 3;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly input: InputManager;
  private readonly flight: FlightController;
  private readonly chaseCamera: ChaseCamera;
  private readonly dragon: DragonModel;
  private readonly environment: Environment;
  private readonly wind: WindParticles;
  private readonly powerups: PowerupManager;
  private readonly ships: ShipManager;
  private readonly projectiles: ProjectileManager;
  private readonly hud: Hud;

  private gameState: GameState = 'playing';
  private fallingRider: THREE.Group | null = null;
  private readonly riderVelocity = new THREE.Vector3();
  private readonly riderSpin = new THREE.Vector3();
  private readonly dragonRecoilVel = new THREE.Vector3();
  private totalOrbs = 0;
  private plasmaShots = MAX_PLASMA_SHOTS;
  private crashReason = 'Hiccup splashed into the sea!';
  private lastTelemetry: FlightTelemetry | null = null;
  private wasBarrelRolling = false;

  private scoringWeights: ScoringWeights = { ...DEFAULT_SCORING_WEIGHTS };
  private runStats: RunStats = createEmptyRunStats();
  private cachedLeaderboard: LeaderboardEntry[] = [];

  private lastTime = performance.now();
  private rafId = 0;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.input = new InputManager();
    this.flight = new FlightController();
    this.chaseCamera = new ChaseCamera(container.clientWidth / Math.max(container.clientHeight, 1));

    this.environment = new Environment(this.scene);
    this.wind = new WindParticles(this.scene);
    this.powerups = new PowerupManager(this.scene);
    this.ships = new ShipManager(this.scene, this.environment);
    this.projectiles = new ProjectileManager(this.scene);

    this.dragon = new DragonModel();
    this.dragon.root.position.copy(this.flight.position);
    this.scene.add(this.dragon.root);

    this.hud = new Hud(container, {
      onToggleInvertPitch: (inverted) => {
        this.input.invertPitch = inverted;
      },
      onSubmitScore: async (playerName) => {
        const res = await submitScore(playerName, this.runStats);
        this.cachedLeaderboard = res.entries;
        return {
          savedId: res.saved.id,
          rank: res.rank,
          entries: res.entries
        };
      },
      onPlayAgain: () => {
        this.restartGame();
      },
      onToggleLeaderboard: () => {
        this.toggleLeaderboardModal();
      }
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalKeyDown);

    // Load live scoring weights & initial leaderboard from backend
    this.refreshServerConfig();
  }

  private async refreshServerConfig(): Promise<void> {
    const [weights, entries] = await Promise.all([fetchScoringWeights(), fetchLeaderboard()]);
    this.scoringWeights = weights;
    this.cachedLeaderboard = entries;
  }

  public start(): void {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    this.input.dispose();
    this.renderer.dispose();
  }

  private toggleLeaderboardModal(): void {
    if (this.gameState === 'playing') {
      this.gameState = 'paused';
      this.input.clear();
      this.hud.showLeaderboardModal(this.cachedLeaderboard);
      fetchLeaderboard().then((entries) => {
        this.cachedLeaderboard = entries;
        if (this.gameState === 'paused') {
          this.hud.showLeaderboardModal(entries);
        }
      });
    } else if (this.gameState === 'paused') {
      this.gameState = 'playing';
      this.hud.hideLeaderboardModal();
      this.lastTime = performance.now();
    }
  }

  private triggerCrash(reason: string): void {
    this.gameState = 'crashing';
    this.crashReason = reason;
    this.input.clear();
    this.fallingRider = this.dragon.detachRider(this.scene);

    // Launch Hiccup upward and outward from the impact so he tumbles dramatically into the ocean
    const side = Math.random() < 0.5 ? -1 : 1;
    const rightVec = new THREE.Vector3(1, 0, 0).applyQuaternion(this.flight.quaternion);
    this.riderVelocity
      .copy(this.flight.forward)
      .multiplyScalar(-10)
      .addScaledVector(rightVec, side * 9)
      .add(new THREE.Vector3(0, 12, 0));

    this.riderSpin.set(3.8, 2.4 * side, 4.6 * side);

    // Dragon recoils back slightly and banks away safely
    this.dragonRecoilVel
      .copy(this.flight.forward)
      .multiplyScalar(-16)
      .add(new THREE.Vector3(0, 7, 0));
  }

  private enterGameOver(): void {
    this.gameState = 'gameover';
    this.runStats.shipsDestroyed = this.ships.getDestroyedCount();
    const scoreResult = calculateScore(this.runStats, this.scoringWeights);

    this.hud.showGameOver({
      reason: this.crashReason,
      stats: { ...this.runStats },
      scoreResult,
      defaultPlayerName: getSavedPlayerName(),
      entries: this.cachedLeaderboard
    });

    // Refresh leaderboard + weights from server so Top 10 reflects other LAN players too
    Promise.all([fetchScoringWeights(), fetchLeaderboard()]).then(([weights, entries]) => {
      this.scoringWeights = weights;
      this.cachedLeaderboard = entries;
      if (this.gameState === 'gameover') {
        this.hud.updateGameOverLeaderboard(entries);
      }
    });
  }

  private restartGame(): void {
    this.gameState = 'playing';
    this.fallingRider = null;
    this.totalOrbs = 0;
    this.plasmaShots = MAX_PLASMA_SHOTS;
    this.wasBarrelRolling = false;
    this.runStats = createEmptyRunStats();
    this.input.clear();

    this.dragon.reattachRider();
    this.flight.reset();
    this.chaseCamera.reset();
    this.powerups.reset();
    this.ships.reset();
    this.projectiles.reset();
    this.hud.hideGameOver();
    this.hud.hideLeaderboardModal();

    this.dragon.root.position.copy(this.flight.position);
    this.dragon.root.quaternion.copy(this.flight.quaternion);
    this.lastTime = performance.now();

    // Pick up any live scoring-weights.json edits for the new run
    fetchScoringWeights().then((w) => {
      this.scoringWeights = w;
    });
  }

  private readonly onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;

    const target = event.target;
    const isTyping =
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if (isTyping) {
      return;
    }

    if (event.code === 'KeyL' && (this.gameState === 'playing' || this.gameState === 'paused')) {
      event.preventDefault();
      this.toggleLeaderboardModal();
      return;
    }

    if (event.code === 'Escape' && this.gameState === 'paused') {
      event.preventDefault();
      this.toggleLeaderboardModal();
      return;
    }

    if (
      this.gameState === 'gameover' &&
      this.hud.isReadyForQuickRestart() &&
      (event.code === 'Space' || event.code === 'Enter')
    ) {
      event.preventDefault();
      this.restartGame();
    }
  };

  private readonly loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.gameState === 'playing') {
      const inputState = this.input.getState();
      const telemetry = this.flight.update(dt, inputState);
      this.lastTelemetry = telemetry;

      // Track survival time & completed barrel roll starts
      this.runStats.survivalSeconds += dt;
      if (telemetry.isBarrelRolling && !this.wasBarrelRolling) {
        this.runStats.barrelRolls += 1;
      }
      this.wasBarrelRolling = telemetry.isBarrelRolling;

      // Collect powerups: cyan orbs refill Nitro (+35%), fiery magenta-orange orbs refill Plasma (+1 shot)
      const powerupResult = this.powerups.update(dt, this.flight.position, this.flight.forward);
      this.totalOrbs = powerupResult.totalCollected;
      this.runStats.nitroOrbsCollected += powerupResult.nitroOrbsNow;
      this.runStats.plasmaOrbsCollected += powerupResult.plasmaOrbsNow;

      if (powerupResult.nitroGained > 0) {
        this.flight.addNitro(powerupResult.nitroGained);
        telemetry.nitro = Math.min(100, telemetry.nitro + powerupResult.nitroGained);
        this.hud.notifyEvent(`+${Math.round(powerupResult.nitroGained)}% Nitro!`, 'nitro');
      }
      if (powerupResult.plasmaGained > 0) {
        const beforePlasma = this.plasmaShots;
        this.plasmaShots = Math.min(MAX_PLASMA_SHOTS, this.plasmaShots + powerupResult.plasmaGained);
        const plasmaAdded = this.plasmaShots - beforePlasma;
        this.hud.notifyEvent(
          plasmaAdded > 0 ? `+${plasmaAdded} Fire / Plasma Shot!` : 'Plasma Full (3 / 3)!',
          'plasma'
        );
      }

      // Check aim-assist lock and handle Ctrl plasma firing
      const mouthOrigin = this.flight.position.clone().addScaledVector(this.flight.forward, 3.6);
      const aimTarget = this.ships.findAimAssistTarget(mouthOrigin, this.flight.forward);

      if (inputState.fireTrigger) {
        if (this.plasmaShots > 0) {
          this.plasmaShots -= 1;
          this.runStats.shotsFired += 1;
          const fireDir = aimTarget
            ? aimTarget.clone().sub(mouthOrigin).normalize()
            : this.flight.forward.clone();
          this.projectiles.spawnDragonPlasma(mouthOrigin, fireDir);
        } else {
          this.hud.flashPlasmaEmpty();
        }
      }

      // Update enemy ships & spawn incoming ship shots
      const shotRequests = this.ships.update(dt, this.flight.position, true);
      for (const req of shotRequests) {
        this.projectiles.spawnEnemyShot(req.origin, req.targetPos, this.flight.forward);
      }

      // Update plasma blasts & enemy fireballs
      const projResult = this.projectiles.update(dt, this.flight.position, this.ships, this.environment, true);
      this.runStats.shotsHit += projResult.shipsHitNow;
      this.runStats.shipsDestroyed = this.ships.getDestroyedCount();

      if (projResult.shipsDestroyedNow > 0) {
        this.hud.notifyEvent('Ship Destroyed!');
      } else if (projResult.shipsHitNow > 0) {
        this.hud.notifyEvent('Ship On Fire! Hit Again to Sink!');
      }

      this.dragon.root.position.copy(this.flight.position);
      this.dragon.root.quaternion.copy(this.flight.quaternion);
      this.dragon.update(dt, telemetry);

      this.chaseCamera.update(dt, this.flight, telemetry);
      this.environment.update(dt, this.flight.position);
      this.wind.update(this.flight.position, telemetry);

      const liveScore = calculateScore(this.runStats, this.scoringWeights).totalScore;
      this.hud.update(
        telemetry,
        liveScore,
        this.totalOrbs,
        this.runStats.shipsDestroyed,
        this.plasmaShots,
        aimTarget !== null
      );

      if (projResult.dragonHit) {
        this.triggerCrash('Shot down by a Viking warship!');
      } else if (this.environment.checkCollision(this.flight.position)) {
        this.triggerCrash('Crashed into the sea stacks!');
      }
    } else if (this.gameState === 'crashing' && this.fallingRider) {
      // Gravity & tumble on Hiccup until splashdown in the ocean
      this.riderVelocity.y -= 28 * dt;
      this.fallingRider.position.addScaledVector(this.riderVelocity, dt);
      this.fallingRider.rotation.x += this.riderSpin.x * dt;
      this.fallingRider.rotation.y += this.riderSpin.y * dt;
      this.fallingRider.rotation.z += this.riderSpin.z * dt;

      // Dragon recoils and hovers/flaps nearby in alarm
      this.dragonRecoilVel.multiplyScalar(Math.exp(-2.2 * dt));
      this.dragon.root.position.addScaledVector(this.dragonRecoilVel, dt);
      if (this.lastTelemetry) {
        this.dragon.update(dt, {
          ...this.lastTelemetry,
          isTuckDiving: false,
          isBoosting: true,
          pitch: 0.25,
          speedRatio: 0.2
        });
      }

      this.ships.update(dt, this.fallingRider.position, false);
      this.projectiles.update(dt, this.fallingRider.position, this.ships, this.environment, false);
      this.chaseCamera.focusOnFallingRider(dt, this.fallingRider.position);
      this.environment.update(dt, this.fallingRider.position);

      if (this.fallingRider.position.y <= 0.45) {
        this.fallingRider.position.y = 0.2;
        this.environment.spawnWaterSplash(this.fallingRider.position.x, this.fallingRider.position.z);
        this.enterGameOver();
      }
    } else if (this.gameState === 'gameover' && this.fallingRider) {
      // Gentle bobbing in the waves while waiting for score entry / play again
      this.fallingRider.position.y = 0.15 + Math.sin(now * 0.004) * 0.22;
      this.ships.update(dt, this.fallingRider.position, false);
      this.projectiles.update(dt, this.fallingRider.position, this.ships, this.environment, false);
      this.chaseCamera.focusOnFallingRider(dt, this.fallingRider.position);
      this.environment.update(dt, this.fallingRider.position);
    }

    this.renderer.render(this.scene, this.chaseCamera.camera);
  };

  private readonly onResize = (): void => {
    const width = window.innerWidth;
    const height = Math.max(window.innerHeight, 1);
    this.renderer.setSize(width, height);
    this.chaseCamera.resize(width / height);
  };
}
