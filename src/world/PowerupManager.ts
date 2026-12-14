import * as THREE from 'three';

export interface PowerupUpdateResult {
  collectedNow: number;
  nitroGained: number;
  totalCollected: number;
}

interface PowerupOrb {
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  baseY: number;
  phase: number;
  popTimer: number;
}

const POWERUP_COUNT = 28;
const PICKUP_RADIUS = 7.8;
const NITRO_PER_ORB = 35;
const MIN_ALTITUDE = 16;
const MAX_ALTITUDE = 155;
const RECYCLE_DISTANCE = 540;

export class PowerupManager {
  private readonly scene: THREE.Scene;
  private readonly orbs: PowerupOrb[] = [];
  private readonly coreGeo = new THREE.OctahedronGeometry(1.65, 0);
  private readonly ringGeo = new THREE.TorusGeometry(3.2, 0.24, 10, 28);
  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly ringMat: THREE.MeshStandardMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;

  private totalCollected = 0;
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // Night Fury plasma-inspired glowing cyan-violet energy materials
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xa9f0ff,
      emissive: 0x45b8ff,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.2
    });

    this.ringMat = new THREE.MeshStandardMaterial({
      color: 0xd0a8ff,
      emissive: 0x8b5cf6,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.4
    });

    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    // Place 3 starter orbs right ahead of spawn (and through the first stone arch) for immediate fun
    this.resetOrbs();
  }

  private resetOrbs(): void {
    const starterPositions: [number, number, number][] = [
      [0, 44, -95],
      [0, 32, -185],
      [26, 68, -265]
    ];

    for (let i = 0; i < POWERUP_COUNT; i++) {
      let orb = this.orbs[i];
      if (!orb) {
        orb = this.createOrb();
        this.orbs.push(orb);
        this.scene.add(orb.group);
      }

      if (i < starterPositions.length) {
        const [x, y, z] = starterPositions[i];
        orb.group.position.set(x, y, z);
        orb.group.scale.setScalar(1);
        orb.baseY = y;
        orb.popTimer = 0;
      } else {
        this.placeRandomlyAround(orb, new THREE.Vector3(0, 42, -80), 90, 460);
      }
    }
  }

  public reset(): void {
    this.totalCollected = 0;
    this.resetOrbs();
  }

  private createOrb(): PowerupOrb {
    const group = new THREE.Group();

    const core = new THREE.Mesh(this.coreGeo, this.coreMat);
    group.add(core);

    const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
    group.add(ring);

    const halo = new THREE.Mesh(new THREE.CircleGeometry(3.1, 20), this.haloMat);
    group.add(halo);

    return {
      group,
      core,
      ring,
      baseY: 40,
      phase: Math.random() * Math.PI * 2,
      popTimer: 0
    };
  }

  private placeRandomlyAround(
    orb: PowerupOrb,
    center: THREE.Vector3,
    minDist: number,
    maxDist: number
  ): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const x = center.x + Math.cos(angle) * dist;
    const z = center.z + Math.sin(angle) * dist;
    const y = MIN_ALTITUDE + Math.random() * (MAX_ALTITUDE - MIN_ALTITUDE);

    orb.group.position.set(x, y, z);
    orb.group.scale.setScalar(1);
    orb.baseY = y;
    orb.popTimer = 0;
  }

  public update(dt: number, dragonPos: THREE.Vector3, dragonForward: THREE.Vector3): PowerupUpdateResult {
    this.time += dt;
    let collectedNow = 0;

    for (const orb of this.orbs) {
      // Handle brief collect pop animation before respawning elsewhere
      if (orb.popTimer > 0) {
        orb.popTimer -= dt;
        const progress = 1 - Math.max(0, orb.popTimer) / 0.22;
        const scale = 1 + progress * 1.4;
        orb.group.scale.setScalar(scale * (1 - progress * 0.75));
        orb.ring.rotation.z += dt * 12;
        if (orb.popTimer <= 0) {
          // Respawn ahead/around the player at a fresh random height
          const spawnCenter = dragonPos.clone().addScaledVector(dragonForward, 180);
          this.placeRandomlyAround(orb, spawnCenter, 85, 360);
        }
        continue;
      }

      // Spin & gently bob
      orb.core.rotation.y += dt * 2.4;
      orb.core.rotation.x += dt * 1.3;
      orb.ring.rotation.y -= dt * 1.4;
      orb.ring.rotation.x = Math.sin(this.time * 1.6 + orb.phase) * 0.45;
      orb.group.position.y = orb.baseY + Math.sin(this.time * 2.2 + orb.phase) * 1.6;

      // Check pickup distance
      const distSq = orb.group.position.distanceToSquared(dragonPos);
      if (distSq <= PICKUP_RADIUS * PICKUP_RADIUS) {
        collectedNow += 1;
        this.totalCollected += 1;
        orb.popTimer = 0.22;
        continue;
      }

      // Recycle distant orbs ahead of the dragon so the sky always stays rich with targets
      if (distSq > RECYCLE_DISTANCE * RECYCLE_DISTANCE) {
        const spawnCenter = dragonPos.clone().addScaledVector(dragonForward, 220);
        this.placeRandomlyAround(orb, spawnCenter, 90, 340);
      }
    }

    return {
      collectedNow,
      nitroGained: collectedNow * NITRO_PER_ORB,
      totalCollected: this.totalCollected
    };
  }
}
