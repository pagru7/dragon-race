import * as THREE from 'three';
import type { ShipManager } from '../entities/ShipManager';
import type { Environment } from '../world/Environment';

export interface ProjectileUpdateResult {
  dragonHit: boolean;
  shipsHitNow: number;
  shipsDestroyedNow: number;
}

interface PlasmaBlast {
  group: THREE.Group;
  velocity: THREE.Vector3;
  age: number;
}

interface EnemyShot {
  group: THREE.Group;
  velocity: THREE.Vector3;
  age: number;
}

interface ExplosionBurst {
  group: THREE.Group;
  sparks: { mesh: THREE.Mesh; vel: THREE.Vector3 }[];
  flash: THREE.Mesh;
  age: number;
  duration: number;
}

const PLASMA_SPEED = 150;
const PLASMA_LIFETIME = 2.6;

const ENEMY_SHOT_SPEED = 62;
const ENEMY_SHOT_LIFETIME = 5.5;
const DRAGON_HIT_RADIUS = 3.2;

export class ProjectileManager {
  private readonly scene: THREE.Scene;
  private readonly plasmaBlasts: PlasmaBlast[] = [];
  private readonly enemyShots: EnemyShot[] = [];
  private readonly explosions: ExplosionBurst[] = [];

  private readonly plasmaCoreMat = new THREE.MeshBasicMaterial({ color: 0xe6d4ff });
  private readonly plasmaGlowMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.72
  });
  private readonly plasmaHaloMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.35
  });

  private readonly enemyCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe478 });
  private readonly enemyFireMat = new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0.85
  });
  private readonly enemyTailMat = new THREE.MeshBasicMaterial({
    color: 0x3a1c14,
    transparent: true,
    opacity: 0.55
  });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnDragonPlasma(origin: THREE.Vector3, direction: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.copy(origin);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), this.plasmaCoreMat);
    group.add(core);

    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 10), this.plasmaGlowMat);
    group.add(glow);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.8, 8), this.plasmaHaloMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 1.9;
    group.add(tail);

    const dir = direction.clone().normalize();
    group.lookAt(origin.clone().add(dir));

    this.scene.add(group);
    this.plasmaBlasts.push({
      group,
      velocity: dir.multiplyScalar(PLASMA_SPEED),
      age: 0
    });
  }

  public spawnEnemyShot(origin: THREE.Vector3, targetPos: THREE.Vector3, dragonVelocityDir: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.copy(origin);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 10), this.enemyCoreMat);
    group.add(core);

    const fireShell = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 10), this.enemyFireMat);
    group.add(fireShell);

    const smokeTail = new THREE.Mesh(new THREE.ConeGeometry(1.0, 4.2, 7), this.enemyTailMat);
    smokeTail.rotation.x = Math.PI / 2;
    smokeTail.position.z = 2.1;
    group.add(smokeTail);

    // Slight lead toward the dragon's path with a small fair spread so dodging feels rewarding
    const dist = origin.distanceTo(targetPos);
    const travelTime = Math.min(dist / ENEMY_SHOT_SPEED, 1.4);
    const aimedPoint = targetPos
      .clone()
      .addScaledVector(dragonVelocityDir, travelTime * 22)
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 7
        )
      );

    const dir = aimedPoint.sub(origin).normalize();
    group.lookAt(origin.clone().add(dir));

    this.scene.add(group);
    this.enemyShots.push({
      group,
      velocity: dir.multiplyScalar(ENEMY_SHOT_SPEED),
      age: 0
    });
  }

  private spawnExplosion(pos: THREE.Vector3, isBig: boolean, isPlasma: boolean): void {
    const group = new THREE.Group();
    group.position.copy(pos);

    const flashColor = isPlasma ? 0xc084fc : 0xff9233;
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(isBig ? 3.2 : 1.9, 10, 10),
      new THREE.MeshBasicMaterial({
        color: flashColor,
        transparent: true,
        opacity: 0.9
      })
    );
    group.add(flash);

    const sparkCount = isBig ? 20 : 10;
    const sparkGeo = new THREE.SphereGeometry(isBig ? 0.65 : 0.42, 6, 6);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: isBig ? 0xff7b29 : 0x7dd3fc
    });
    const sparks: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];

    for (let i = 0; i < sparkCount; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      const speed = (isBig ? 14 : 9) + Math.random() * (isBig ? 18 : 10);
      const vel = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() * 0.8 + 0.15,
        Math.random() - 0.5
      )
        .normalize()
        .multiplyScalar(speed);
      group.add(mesh);
      sparks.push({ mesh, vel });
    }

    this.scene.add(group);
    this.explosions.push({
      group,
      sparks,
      flash,
      age: 0,
      duration: isBig ? 0.95 : 0.55
    });
  }

  public update(
    dt: number,
    dragonPos: THREE.Vector3,
    ships: ShipManager,
    environment: Environment,
    checkDragonHits: boolean
  ): ProjectileUpdateResult {
    let dragonHit = false;
    let shipsHitNow = 0;
    let shipsDestroyedNow = 0;

    // 1. Update dragon plasma blasts
    for (let i = this.plasmaBlasts.length - 1; i >= 0; i--) {
      const b = this.plasmaBlasts[i];
      b.age += dt;
      b.group.position.addScaledVector(b.velocity, dt);
      b.group.rotation.z += dt * 10;

      const shipHit = ships.checkPlasmaHit(b.group.position);
      if (shipHit.hit) {
        shipsHitNow += 1;
        if (shipHit.destroyed) {
          shipsDestroyedNow += 1;
          this.spawnExplosion(shipHit.impactPos, true, true);
        } else {
          this.spawnExplosion(shipHit.impactPos, false, true);
        }
        this.scene.remove(b.group);
        this.plasmaBlasts.splice(i, 1);
        continue;
      }

      if (b.group.position.y <= 0.6) {
        environment.spawnWaterSplash(b.group.position.x, b.group.position.z);
        this.scene.remove(b.group);
        this.plasmaBlasts.splice(i, 1);
        continue;
      }

      if (b.age >= PLASMA_LIFETIME || environment.checkCollision(b.group.position, 0.8)) {
        if (b.age < PLASMA_LIFETIME) {
          this.spawnExplosion(b.group.position, false, true);
        }
        this.scene.remove(b.group);
        this.plasmaBlasts.splice(i, 1);
      }
    }

    // 2. Update incoming enemy ship projectiles
    for (let i = this.enemyShots.length - 1; i >= 0; i--) {
      const s = this.enemyShots[i];
      s.age += dt;
      // Slight gentle gravity arc on catapult fireballs
      s.velocity.y -= 5.2 * dt;
      s.group.position.addScaledVector(s.velocity, dt);
      s.group.lookAt(s.group.position.clone().add(s.velocity));

      if (checkDragonHits && s.group.position.distanceToSquared(dragonPos) <= DRAGON_HIT_RADIUS * DRAGON_HIT_RADIUS) {
        dragonHit = true;
        this.spawnExplosion(s.group.position, true, false);
        this.scene.remove(s.group);
        this.enemyShots.splice(i, 1);
        continue;
      }

      if (s.group.position.y <= 0.5) {
        environment.spawnWaterSplash(s.group.position.x, s.group.position.z);
        this.scene.remove(s.group);
        this.enemyShots.splice(i, 1);
        continue;
      }

      if (s.age >= ENEMY_SHOT_LIFETIME || environment.checkCollision(s.group.position, 0.6)) {
        this.scene.remove(s.group);
        this.enemyShots.splice(i, 1);
      }
    }

    // 3. Update explosion bursts
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.age += dt;
      const t = e.age / e.duration;
      if (t >= 1) {
        this.scene.remove(e.group);
        this.explosions.splice(i, 1);
        continue;
      }

      e.flash.scale.setScalar(1 + t * 2.8);
      (e.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;

      for (const sp of e.sparks) {
        sp.vel.y -= 24 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      }
    }

    return { dragonHit, shipsHitNow, shipsDestroyedNow };
  }

  public reset(): void {
    for (const b of this.plasmaBlasts) this.scene.remove(b.group);
    for (const s of this.enemyShots) this.scene.remove(s.group);
    for (const e of this.explosions) this.scene.remove(e.group);
    this.plasmaBlasts.length = 0;
    this.enemyShots.length = 0;
    this.explosions.length = 0;
  }
}
