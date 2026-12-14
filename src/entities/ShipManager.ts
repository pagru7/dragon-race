import * as THREE from 'three';
import type { Environment } from '../world/Environment';

export type ShipState = 'healthy' | 'burning' | 'sinking';

export interface ShipShotRequest {
  origin: THREE.Vector3;
  targetPos: THREE.Vector3;
}

export interface ShipHitResult {
  hit: boolean;
  destroyed: boolean;
  impactPos: THREE.Vector3;
}

interface FireParticle {
  mesh: THREE.Mesh;
  baseOffset: THREE.Vector3;
  phase: number;
  speed: number;
  isSmoke: boolean;
}

interface EnemyShip {
  group: THREE.Group;
  hullMesh: THREE.Mesh;
  fireGroup: THREE.Group;
  fireParticles: FireParticle[];
  state: ShipState;
  hp: number;
  heading: number;
  speed: number;
  turnBias: number;
  fireCooldown: number;
  hitFlashTimer: number;
  sinkProgress: number;
  bobPhase: number;
}

const SHIP_COUNT = 8;
const SHIP_HIT_RADIUS = 10.5;
const ENGAGE_RANGE = 250;
const MIN_ENGAGE_RANGE = 22;

export class ShipManager {
  private readonly scene: THREE.Scene;
  private readonly environment: Environment;
  private readonly ships: EnemyShip[] = [];
  private destroyedCount = 0;
  private time = 0;

  private readonly hullMat = new THREE.MeshStandardMaterial({
    color: 0x54331d,
    roughness: 0.85,
    metalness: 0.08,
    flatShading: true
  });

  private readonly darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x382012,
    roughness: 0.9,
    flatShading: true
  });

  private readonly sailMat = new THREE.MeshStandardMaterial({
    color: 0xd94336,
    roughness: 0.78,
    side: THREE.DoubleSide
  });

  private readonly sailStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf4e7cc,
    roughness: 0.8,
    side: THREE.DoubleSide
  });

  private readonly shieldMat = new THREE.MeshStandardMaterial({
    color: 0xb88b4a,
    roughness: 0.5,
    metalness: 0.45
  });

  private readonly flameMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1c
  });

  private readonly innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xffe066
  });

  private readonly smokeMat = new THREE.MeshBasicMaterial({
    color: 0x26262b,
    transparent: true,
    opacity: 0.65
  });

  constructor(scene: THREE.Scene, environment: Environment) {
    this.scene = scene;
    this.environment = environment;
    this.spawnInitialFleet();
  }

  public getDestroyedCount(): number {
    return this.destroyedCount;
  }

  public reset(): void {
    this.destroyedCount = 0;
    for (const ship of this.ships) {
      this.scene.remove(ship.group);
    }
    this.ships.length = 0;
    this.spawnInitialFleet();
  }

  private spawnInitialFleet(): void {
    // Place 2 ships visibly ahead in the sea-stack waters right away, and the rest around the archipelago
    const starterCoords: [number, number][] = [
      [-65, -160],
      [75, -220]
    ];

    for (let i = 0; i < SHIP_COUNT; i++) {
      const ship = this.createShip();
      if (i < starterCoords.length && !this.environment.isBlockedAtWater(starterCoords[i][0], starterCoords[i][1], 14)) {
        ship.group.position.set(starterCoords[i][0], 0.4, starterCoords[i][1]);
      } else {
        this.placeShipInOpenWater(ship, new THREE.Vector3(0, 0, -80), 110, 380);
      }
      ship.heading = Math.random() * Math.PI * 2;
      ship.group.rotation.y = ship.heading;
      this.scene.add(ship.group);
      this.ships.push(ship);
    }
  }

  private createShip(): EnemyShip {
    const group = new THREE.Group();

    // Viking longship hull (pointing along -Z in local space)
    const hullMatInstance = this.hullMat.clone();
    const hullMesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 16.5), hullMatInstance);
    hullMesh.position.set(0, 1.35, 0);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    group.add(hullMesh);

    // Tapered bow & stern
    const bow = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.2, 4), this.darkWoodMat);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 1.5, -10.6);
    group.add(bow);

    const prowNeck = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.6, 1.2), this.darkWoodMat);
    prowNeck.position.set(0, 3.3, -10.8);
    prowNeck.rotation.x = -0.35;
    group.add(prowNeck);

    const stern = new THREE.Mesh(new THREE.ConeGeometry(3.1, 4.2, 4), this.darkWoodMat);
    stern.rotation.x = Math.PI / 2;
    stern.rotation.y = Math.PI / 4;
    stern.position.set(0, 1.5, 10.1);
    group.add(stern);

    // Side shields along the gunwales
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.18, 10), this.shieldMat);
        shield.rotation.z = Math.PI / 2;
        shield.position.set(side * 2.9, 2.2, i * 2.5);
        group.add(shield);
      }
    }

    // Central mast & billowing striped Viking sail
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 13.5, 8), this.darkWoodMat);
    mast.position.set(0, 8.2, -0.5);
    mast.castShadow = true;
    group.add(mast);

    const yardarm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 9.8, 8), this.darkWoodMat);
    yardarm.rotation.z = Math.PI / 2;
    yardarm.position.set(0, 12.2, -0.9);
    group.add(yardarm);

    const sail = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 7.6), this.sailMat);
    sail.position.set(0, 8.5, -1.25);
    sail.castShadow = true;
    group.add(sail);

    // Vertical cream stripes on the sail
    for (const sx of [-2.4, 0, 2.4]) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 7.55), this.sailStripeMat);
      stripe.position.set(sx, 8.5, -1.3);
      group.add(stripe);
    }

    // Rear deck catapult / ballista turret
    const turretBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2.8), this.darkWoodMat);
    turretBase.position.set(0, 3.2, 4.4);
    group.add(turretBase);

    const turretArm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), this.shieldMat);
    turretArm.position.set(0, 4.5, 4.4);
    turretArm.rotation.x = 0.5;
    group.add(turretArm);

    // Fire & smoke group (hidden until first hit!)
    const fireGroup = new THREE.Group();
    fireGroup.visible = false;
    group.add(fireGroup);

    const fireParticles: FireParticle[] = [];
    const fireSpots: [number, number, number][] = [
      [0, 3.2, -3.5],
      [-1.3, 3.0, 0.8],
      [1.4, 3.1, 2.2],
      [0, 5.4, -1.0]
    ];

    for (let i = 0; i < fireSpots.length; i++) {
      const [fx, fy, fz] = fireSpots[i];
      // Outer orange flame cone
      const flame = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.4, 6), this.flameMat);
      flame.position.set(fx, fy, fz);
      fireGroup.add(flame);
      fireParticles.push({
        mesh: flame,
        baseOffset: new THREE.Vector3(fx, fy, fz),
        phase: i * 1.7,
        speed: 7 + i * 1.1,
        isSmoke: false
      });

      // Inner bright yellow flame
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.1, 5), this.innerFlameMat);
      inner.position.set(fx, fy - 0.3, fz);
      fireGroup.add(inner);
      fireParticles.push({
        mesh: inner,
        baseOffset: new THREE.Vector3(fx, fy - 0.3, fz),
        phase: i * 2.3 + 0.8,
        speed: 9 + i,
        isSmoke: false
      });

      // Rising dark smoke puffs
      for (let s = 0; s < 2; s++) {
        const smoke = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), this.smokeMat);
        smoke.position.set(fx, fy + 2.5 + s * 2.6, fz);
        fireGroup.add(smoke);
        fireParticles.push({
          mesh: smoke,
          baseOffset: new THREE.Vector3(fx, fy + 1.8, fz),
          phase: i * 1.3 + s * 3.1,
          speed: 1.4 + s * 0.35,
          isSmoke: true
        });
      }
    }

    return {
      group,
      hullMesh,
      fireGroup,
      fireParticles,
      state: 'healthy',
      hp: 2,
      heading: 0,
      speed: 8 + Math.random() * 4.5,
      turnBias: (Math.random() - 0.5) * 0.2,
      fireCooldown: 2.2 + Math.random() * 2.5,
      hitFlashTimer: 0,
      sinkProgress: 0,
      bobPhase: Math.random() * Math.PI * 2
    };
  }

  private placeShipInOpenWater(
    ship: EnemyShip,
    center: THREE.Vector3,
    minDist: number,
    maxDist: number
  ): void {
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const x = center.x + Math.cos(angle) * dist;
      const z = center.z + Math.sin(angle) * dist;
      if (!this.environment.isBlockedAtWater(x, z, 18)) {
        ship.group.position.set(x, 0.4, z);
        return;
      }
    }
    ship.group.position.set(center.x + minDist, 0.4, center.z - minDist);
  }

  private respawnShip(ship: EnemyShip, dragonPos: THREE.Vector3): void {
    ship.state = 'healthy';
    ship.hp = 2;
    ship.sinkProgress = 0;
    ship.fireGroup.visible = false;
    ship.group.rotation.set(0, Math.random() * Math.PI * 2, 0);
    ship.heading = ship.group.rotation.y;
    ship.fireCooldown = 2.5 + Math.random() * 2.0;
    this.placeShipInOpenWater(ship, dragonPos, 175, 340);
  }

  public update(
    dt: number,
    dragonPos: THREE.Vector3,
    allowFiring: boolean
  ): ShipShotRequest[] {
    this.time += dt;
    const shotRequests: ShipShotRequest[] = [];

    for (const ship of this.ships) {
      // Hit flash decay
      if (ship.hitFlashTimer > 0) {
        ship.hitFlashTimer = Math.max(0, ship.hitFlashTimer - dt);
        const mat = ship.hullMesh.material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(ship.hitFlashTimer > 0 ? 0x6b2f99 : 0x000000);
        mat.emissiveIntensity = ship.hitFlashTimer > 0 ? 1.4 : 0;
      }

      // Sinking animation
      if (ship.state === 'sinking') {
        ship.sinkProgress += dt * 0.42;
        ship.group.position.y = 0.4 - ship.sinkProgress * 15;
        ship.group.rotation.z = ship.sinkProgress * 0.72;
        ship.group.rotation.x = -ship.sinkProgress * 0.45;
        this.animateFire(ship);
        if (ship.sinkProgress >= 1.15) {
          this.respawnShip(ship, dragonPos);
        }
        continue;
      }

      // Obstacle-aware sailing among the rocks
      const forwardX = -Math.sin(ship.heading);
      const forwardZ = -Math.cos(ship.heading);
      const lookAheadDist = 28;
      const aheadX = ship.group.position.x + forwardX * lookAheadDist;
      const aheadZ = ship.group.position.z + forwardZ * lookAheadDist;

      if (this.environment.isBlockedAtWater(aheadX, aheadZ, 15)) {
        // Test left vs right turn to steer smoothly around the sea stack
        const leftHeading = ship.heading + 0.65;
        const leftBlocked = this.environment.isBlockedAtWater(
          ship.group.position.x - Math.sin(leftHeading) * lookAheadDist,
          ship.group.position.z - Math.cos(leftHeading) * lookAheadDist,
          14
        );
        ship.heading += (leftBlocked ? -1.45 : 1.45) * dt;
      } else {
        // Gentle wandering curve; softly steer back if too far from the dragon
        const dx = dragonPos.x - ship.group.position.x;
        const dz = dragonPos.z - ship.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 340) {
          const desiredHeading = Math.atan2(-dx, -dz);
          let diff = desiredHeading - ship.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ship.heading += THREE.MathUtils.clamp(diff, -0.9, 0.9) * dt;
        } else {
          ship.heading += ship.turnBias * dt;
        }
      }

      // Move forward along the water
      const stepX = -Math.sin(ship.heading) * ship.speed * dt;
      const stepZ = -Math.cos(ship.heading) * ship.speed * dt;
      const nextX = ship.group.position.x + stepX;
      const nextZ = ship.group.position.z + stepZ;

      if (!this.environment.isBlockedAtWater(nextX, nextZ, 9.5)) {
        ship.group.position.x = nextX;
        ship.group.position.z = nextZ;
      } else {
        ship.heading += 1.6 * dt;
      }

      // Gentle ocean wave bob & roll
      ship.group.position.y = 0.35 + Math.sin(this.time * 1.8 + ship.bobPhase) * 0.38;
      ship.group.rotation.y = ship.heading;
      ship.group.rotation.z = Math.sin(this.time * 1.4 + ship.bobPhase) * 0.065;
      ship.group.rotation.x = Math.cos(this.time * 1.2 + ship.bobPhase) * 0.035;

      // Animate deck fire if damaged (first hit)
      if (ship.state === 'burning') {
        this.animateFire(ship);
      }

      // Periodic firing at the dragon (both healthy and burning ships attack!)
      if (allowFiring) {
        ship.fireCooldown -= dt;
        const distToDragon = ship.group.position.distanceTo(dragonPos);
        if (ship.fireCooldown <= 0 && distToDragon <= ENGAGE_RANGE && distToDragon >= MIN_ENGAGE_RANGE) {
          ship.fireCooldown = (ship.state === 'burning' ? 3.8 : 3.2) + Math.random() * 1.8;
          const origin = ship.group.position.clone().add(new THREE.Vector3(0, 5.6, 0));
          shotRequests.push({
            origin,
            targetPos: dragonPos.clone()
          });
        }
      }
    }

    return shotRequests;
  }

  private animateFire(ship: EnemyShip): void {
    for (const p of ship.fireParticles) {
      if (p.isSmoke) {
        const cycle = (this.time * p.speed + p.phase) % 1;
        p.mesh.position.set(
          p.baseOffset.x + Math.sin(this.time * 2 + p.phase) * 0.9,
          p.baseOffset.y + cycle * 9.5,
          p.baseOffset.z + Math.cos(this.time * 1.7 + p.phase) * 0.7
        );
        const s = 0.7 + cycle * 1.7;
        p.mesh.scale.setScalar(s);
      } else {
        const flicker = 0.78 + Math.sin(this.time * p.speed + p.phase) * 0.28;
        p.mesh.scale.set(1, flicker, 1);
        p.mesh.position.y = p.baseOffset.y + (flicker - 1) * 0.8;
      }
    }
  }

  /** Find the best ship near the dragon's forward aim cone for subtle aerial aim-assist */
  public findAimAssistTarget(origin: THREE.Vector3, forward: THREE.Vector3): THREE.Vector3 | null {
    let bestTarget: THREE.Vector3 | null = null;
    let bestDot = 0.945; // ~19-degree gentle cone

    for (const ship of this.ships) {
      if (ship.state === 'sinking') continue;
      const shipCenter = ship.group.position.clone().add(new THREE.Vector3(0, 4.0, 0));
      const toShip = shipCenter.clone().sub(origin);
      const dist = toShip.length();
      if (dist < 10 || dist > 260) continue;
      toShip.divideScalar(dist);
      const dot = toShip.dot(forward);
      if (dot > bestDot) {
        bestDot = dot;
        bestTarget = shipCenter;
      }
    }

    return bestTarget;
  }

  /** Check if a dragon plasma blast hit any active ship */
  public checkPlasmaHit(blastPos: THREE.Vector3, blastRadius = 3.0): ShipHitResult {
    for (const ship of this.ships) {
      if (ship.state === 'sinking') continue;

      const shipCenter = ship.group.position.clone().add(new THREE.Vector3(0, 4.2, 0));
      const maxDist = SHIP_HIT_RADIUS + blastRadius;
      if (shipCenter.distanceToSquared(blastPos) <= maxDist * maxDist) {
        ship.hp -= 1;
        ship.hitFlashTimer = 0.22;

        if (ship.hp <= 0) {
          ship.state = 'sinking';
          ship.fireGroup.visible = true;
          this.destroyedCount += 1;
          this.environment.spawnWaterSplash(ship.group.position.x, ship.group.position.z);
          return { hit: true, destroyed: true, impactPos: shipCenter };
        } else {
          // First hit: catches fire, keeps sailing & firing!
          ship.state = 'burning';
          ship.fireGroup.visible = true;
          return { hit: true, destroyed: false, impactPos: shipCenter };
        }
      }
    }

    return { hit: false, destroyed: false, impactPos: blastPos };
  }
}
