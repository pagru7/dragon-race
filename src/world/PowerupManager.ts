import * as THREE from 'three';

export type PowerupType = 'nitro' | 'plasma';

export interface PowerupUpdateResult {
  collectedNow: number;
  nitroOrbsNow: number;
  plasmaOrbsNow: number;
  nitroGained: number;
  plasmaGained: number;
  totalCollected: number;
}

interface PowerupOrb {
  type: PowerupType;
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  ring2?: THREE.Mesh;
  baseY: number;
  phase: number;
  popTimer: number;
}

const NITRO_ORB_COUNT = 16;
const PLASMA_ORB_COUNT = 14;
const PICKUP_RADIUS = 8.0;
const NITRO_PER_ORB = 35;
const PLASMA_PER_ORB = 1;
const MIN_ALTITUDE = 16;
const MAX_ALTITUDE = 155;
const RECYCLE_DISTANCE = 540;

export class PowerupManager {
  private readonly scene: THREE.Scene;
  private readonly orbs: PowerupOrb[] = [];

  // Shared geometries
  private readonly nitroCoreGeo = new THREE.OctahedronGeometry(1.65, 0);
  private readonly nitroRingGeo = new THREE.TorusGeometry(3.2, 0.24, 10, 28);

  private readonly plasmaCoreGeo = new THREE.IcosahedronGeometry(1.85, 0);
  private readonly plasmaRingGeo = new THREE.TorusGeometry(3.45, 0.28, 10, 28);

  // Cyan/blue materials for Nitro orbs
  private readonly nitroCoreMat = new THREE.MeshStandardMaterial({
    color: 0xa9f0ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.2
  });

  private readonly nitroRingMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.4
  });

  private readonly nitroHaloMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  // Fiery orange-magenta materials for Fire/Plasma ammo orbs
  private readonly plasmaCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff5a1f,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.15
  });

  private readonly plasmaRingMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xd946ef,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.35
  });

  private readonly plasmaHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff6b35,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  private totalCollected = 0;
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.resetOrbs();
  }

  private resetOrbs(): void {
    const starterOrbs: { type: PowerupType; pos: [number, number, number] }[] = [
      { type: 'nitro', pos: [0, 44, -95] },
      { type: 'plasma', pos: [-26, 38, -140] },
      { type: 'plasma', pos: [0, 32, -185] },
      { type: 'nitro', pos: [28, 66, -245] },
      { type: 'plasma', pos: [42, 46, -295] }
    ];

    const totalCount = NITRO_ORB_COUNT + PLASMA_ORB_COUNT;
    let nitroCreated = 0;
    let plasmaCreated = 0;

    for (let i = 0; i < totalCount; i++) {
      let desiredType: PowerupType;
      if (i < starterOrbs.length) {
        desiredType = starterOrbs[i].type;
      } else if (plasmaCreated < PLASMA_ORB_COUNT && (nitroCreated >= NITRO_ORB_COUNT || i % 2 === 1)) {
        desiredType = 'plasma';
      } else {
        desiredType = 'nitro';
      }

      if (desiredType === 'nitro') nitroCreated++;
      else plasmaCreated++;

      let orb = this.orbs[i];
      if (!orb) {
        orb = this.createOrb(desiredType);
        this.orbs.push(orb);
        this.scene.add(orb.group);
      }

      if (i < starterOrbs.length) {
        const [x, y, z] = starterOrbs[i].pos;
        orb.group.position.set(x, y, z);
        orb.group.scale.setScalar(1);
        orb.baseY = y;
        orb.popTimer = 0;
      } else {
        this.placeRandomlyAround(orb, new THREE.Vector3(0, 42, -80), 85, 450);
      }
    }
  }

  public reset(): void {
    this.totalCollected = 0;
    this.resetOrbs();
  }

  private createOrb(type: PowerupType): PowerupOrb {
    const group = new THREE.Group();

    if (type === 'nitro') {
      const core = new THREE.Mesh(this.nitroCoreGeo, this.nitroCoreMat);
      group.add(core);

      const ring = new THREE.Mesh(this.nitroRingGeo, this.nitroRingMat);
      group.add(ring);

      const halo = new THREE.Mesh(new THREE.CircleGeometry(3.1, 20), this.nitroHaloMat);
      group.add(halo);

      return {
        type,
        group,
        core,
        ring,
        baseY: 40,
        phase: Math.random() * Math.PI * 2,
        popTimer: 0
      };
    }

    // Fiery Plasma / Fire ammo orb with dual crossed glowing rings
    const core = new THREE.Mesh(this.plasmaCoreGeo, this.plasmaCoreMat);
    group.add(core);

    const ring = new THREE.Mesh(this.plasmaRingGeo, this.plasmaRingMat);
    group.add(ring);

    const ring2 = new THREE.Mesh(this.plasmaRingGeo, this.plasmaRingMat);
    ring2.rotation.x = Math.PI / 2;
    group.add(ring2);

    const halo = new THREE.Mesh(new THREE.CircleGeometry(3.5, 20), this.plasmaHaloMat);
    group.add(halo);

    return {
      type,
      group,
      core,
      ring,
      ring2,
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
    let nitroOrbsNow = 0;
    let plasmaOrbsNow = 0;
    let nitroGained = 0;
    let plasmaGained = 0;

    for (const orb of this.orbs) {
      // Handle brief collect pop animation before respawning elsewhere
      if (orb.popTimer > 0) {
        orb.popTimer -= dt;
        const progress = 1 - Math.max(0, orb.popTimer) / 0.22;
        const scale = 1 + progress * 1.4;
        orb.group.scale.setScalar(scale * (1 - progress * 0.75));
        orb.ring.rotation.z += dt * 12;
        if (orb.popTimer <= 0) {
          const spawnCenter = dragonPos.clone().addScaledVector(dragonForward, 180);
          this.placeRandomlyAround(orb, spawnCenter, 85, 360);
        }
        continue;
      }

      // Spin & gently bob
      orb.core.rotation.y += dt * (orb.type === 'plasma' ? 3.2 : 2.4);
      orb.core.rotation.x += dt * 1.5;
      orb.ring.rotation.y -= dt * 1.6;
      orb.ring.rotation.x = Math.sin(this.time * 1.6 + orb.phase) * 0.45;
      if (orb.ring2) {
        orb.ring2.rotation.z += dt * 2.1;
        orb.ring2.rotation.y += dt * 1.4;
        const pulse = 1 + Math.sin(this.time * 4.5 + orb.phase) * 0.1;
        orb.core.scale.setScalar(pulse);
      }
      orb.group.position.y = orb.baseY + Math.sin(this.time * 2.2 + orb.phase) * 1.6;

      // Check pickup distance
      const distSq = orb.group.position.distanceToSquared(dragonPos);
      if (distSq <= PICKUP_RADIUS * PICKUP_RADIUS) {
        collectedNow += 1;
        this.totalCollected += 1;
        if (orb.type === 'nitro') {
          nitroOrbsNow += 1;
          nitroGained += NITRO_PER_ORB;
        } else {
          plasmaOrbsNow += 1;
          plasmaGained += PLASMA_PER_ORB;
        }
        orb.popTimer = 0.22;
        continue;
      }

      // Recycle distant orbs ahead of the dragon so both types stay plentiful
      if (distSq > RECYCLE_DISTANCE * RECYCLE_DISTANCE) {
        const spawnCenter = dragonPos.clone().addScaledVector(dragonForward, 220);
        this.placeRandomlyAround(orb, spawnCenter, 90, 340);
      }
    }

    return {
      collectedNow,
      nitroOrbsNow,
      plasmaOrbsNow,
      nitroGained,
      plasmaGained,
      totalCollected: this.totalCollected
    };
  }
}
