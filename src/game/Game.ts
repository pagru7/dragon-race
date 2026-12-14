import * as THREE from 'three';
import { DragonModel } from '../entities/DragonModel';
import { Environment } from '../world/Environment';
import { WindParticles } from '../world/WindParticles';
import { PowerupManager } from '../world/PowerupManager';
import { Hud } from '../ui/Hud';
import { InputManager } from './InputManager';
import { FlightController, type FlightTelemetry } from './FlightController';
import { ChaseCamera } from './ChaseCamera';

type GameState = 'playing' | 'crashing' | 'gameover';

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
  private readonly hud: Hud;

  private gameState: GameState = 'playing';
  private fallingRider: THREE.Group | null = null;
  private readonly riderVelocity = new THREE.Vector3();
  private readonly riderSpin = new THREE.Vector3();
  private readonly dragonRecoilVel = new THREE.Vector3();
  private totalOrbs = 0;
  private gameOverReadyAt = 0;
  private lastTelemetry: FlightTelemetry | null = null;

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

    this.dragon = new DragonModel();
    this.dragon.root.position.copy(this.flight.position);
    this.scene.add(this.dragon.root);

    this.hud = new Hud(container, {
      onToggleInvertPitch: (inverted) => {
        this.input.invertPitch = inverted;
      }
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onAnyKeyDown);
  }

  public start(): void {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onAnyKeyDown);
    this.input.dispose();
    this.renderer.dispose();
  }

  private triggerCrash(): void {
    this.gameState = 'crashing';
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

  private restartGame(): void {
    this.gameState = 'playing';
    this.fallingRider = null;
    this.totalOrbs = 0;

    this.dragon.reattachRider();
    this.flight.reset();
    this.chaseCamera.reset();
    this.powerups.reset();
    this.hud.hideGameOver();

    this.dragon.root.position.copy(this.flight.position);
    this.dragon.root.quaternion.copy(this.flight.quaternion);
  }

  private readonly onAnyKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (this.gameState === 'gameover' && performance.now() >= this.gameOverReadyAt) {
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

      const powerupResult = this.powerups.update(dt, this.flight.position, this.flight.forward);
      this.totalOrbs = powerupResult.totalCollected;
      if (powerupResult.nitroGained > 0) {
        this.flight.addNitro(powerupResult.nitroGained);
        telemetry.nitro = Math.min(100, telemetry.nitro + powerupResult.nitroGained);
        this.hud.notifyPickup(powerupResult.nitroGained);
      }

      this.dragon.root.position.copy(this.flight.position);
      this.dragon.root.quaternion.copy(this.flight.quaternion);
      this.dragon.update(dt, telemetry);

      this.chaseCamera.update(dt, this.flight, telemetry);
      this.environment.update(dt, this.flight.position);
      this.wind.update(this.flight.position, telemetry);
      this.hud.update(telemetry, this.totalOrbs);

      if (this.environment.checkCollision(this.flight.position)) {
        this.triggerCrash();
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

      this.chaseCamera.focusOnFallingRider(dt, this.fallingRider.position);
      this.environment.update(dt, this.fallingRider.position);

      if (this.fallingRider.position.y <= 0.45) {
        this.fallingRider.position.y = 0.2;
        this.environment.spawnWaterSplash(this.fallingRider.position.x, this.fallingRider.position.z);
        this.gameState = 'gameover';
        this.gameOverReadyAt = performance.now() + 400;
        this.hud.showGameOver(this.totalOrbs);
      }
    } else if (this.gameState === 'gameover' && this.fallingRider) {
      // Gentle bobbing in the waves while waiting for any key to restart
      this.fallingRider.position.y = 0.15 + Math.sin(now * 0.004) * 0.22;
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
