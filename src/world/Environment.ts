import * as THREE from 'three';

interface SeaStackCollider {
  x: number;
  z: number;
  baseRadius: number;
  topRadius: number;
  topY: number;
}

interface ArchCollider {
  x: number;
  z: number;
  rotY: number;
  majorRadius: number;
  tubeRadius: number;
  centerY: number;
  pillarRadius: number;
  pillarTopY: number;
}

interface SplashEffect {
  group: THREE.Group;
  ring: THREE.Mesh;
  droplets: { mesh: THREE.Mesh; vel: THREE.Vector3 }[];
  age: number;
}

export class Environment {
  public readonly sunLight: THREE.DirectionalLight;

  private readonly scene: THREE.Scene;
  private readonly ocean: THREE.Mesh;
  private readonly oceanGeo: THREE.PlaneGeometry;
  private readonly oceanBaseZ: Float32Array;
  private readonly skyDome: THREE.Mesh;
  private readonly clouds: THREE.Group[] = [];
  private readonly seaStackColliders: SeaStackCollider[] = [];
  private readonly archColliders: ArchCollider[] = [];
  private readonly splashes: SplashEffect[] = [];
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // Atmospheric horizon fog matching the golden-hour sky
    scene.fog = new THREE.FogExp2(0xd8a882, 0.00115);

    // --- GOLDEN-HOUR SKY DOME ---
    const skyGeo = new THREE.SphereGeometry(1400, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f3c68) },
        midColor: { value: new THREE.Color(0x5c7ea0) },
        horizonColor: { value: new THREE.Color(0xf0ad74) },
        sunDir: { value: new THREE.Vector3(-0.45, 0.24, -0.86).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, topColor, smoothstep(0.24, 0.85, h));

          // Warm golden sun disc + soft halo
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.45;
          float disc = smoothstep(0.9965, 0.999, sunDot) * 1.4;
          sky += vec3(1.0, 0.82, 0.56) * (halo + disc);

          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.skyDome);

    // --- LIGHTING ---
    const hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x26445c, 0.95);
    scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd7a3, 2.3);
    this.sunLight.position.set(-90, 62, -160);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const shadowBound = 35;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Subtle cool rim light from behind-above so the matte-black dragon pops crisply
    const rimLight = new THREE.DirectionalLight(0x88b8ff, 0.65);
    rimLight.position.set(45, 50, 90);
    scene.add(rimLight);

    // --- ANIMATED OCEAN ---
    this.oceanGeo = new THREE.PlaneGeometry(2400, 2400, 64, 64);
    const posAttr = this.oceanGeo.attributes.position as THREE.BufferAttribute;
    this.oceanBaseZ = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      this.oceanBaseZ[i] = posAttr.getZ(i);
    }

    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x154360,
      roughness: 0.24,
      metalness: 0.42,
      flatShading: true
    });

    this.ocean = new THREE.Mesh(this.oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = 0;
    this.ocean.receiveShadow = true;
    scene.add(this.ocean);

    // --- BERK-INSPIRED SEA STACKS & PINE ISLANDS ---
    this.buildSeaStacks(scene);

    // --- DRIFTING CLOUD CLUSTERS ---
    this.buildClouds(scene);
  }

  private buildSeaStacks(scene: THREE.Scene): void {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x4b535c,
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true
    });

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x3b6340,
      roughness: 0.88,
      flatShading: true
    });

    const pineMat = new THREE.MeshStandardMaterial({
      color: 0x204029,
      roughness: 0.9,
      flatShading: true
    });

    // Deterministic pseudo-random generator for scenic placement
    let seed = 4219;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Place 44 dramatic sea stacks across a wide archipelago around origin
    for (let i = 0; i < 44; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 110 + rand() * 720;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Keep the immediate spawn flight corridor clear
      if (Math.abs(x) < 42 && z < 40 && z > -240) continue;

      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const height = 28 + rand() * 88;
      const baseRadius = 12 + rand() * 24;
      const topRadius = baseRadius * (0.32 + rand() * 0.35);

      const rock = new THREE.Mesh(
        new THREE.CylinderGeometry(topRadius, baseRadius, height, 7, 2),
        rockMat
      );
      rock.position.y = height * 0.44;
      rock.rotation.y = rand() * Math.PI;
      rock.castShadow = false;
      rock.receiveShadow = true;
      group.add(rock);

      // Green mossy cap on top of wider sea stacks
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(topRadius * 0.92, topRadius * 1.05, 4.5, 7), grassMat);
      cap.position.y = height * 0.88;
      cap.rotation.y = rock.rotation.y;
      group.add(cap);

      // A few stylized Nordic pine trees on top
      const treeCount = 2 + Math.floor(rand() * 4);
      for (let t = 0; t < treeCount; t++) {
        const treeAngle = rand() * Math.PI * 2;
        const treeRad = rand() * topRadius * 0.65;
        const treeH = 7 + rand() * 7;
        const tree = new THREE.Mesh(new THREE.ConeGeometry(2.6, treeH, 6), pineMat);
        tree.position.set(
          Math.cos(treeAngle) * treeRad,
          height * 0.88 + 2 + treeH * 0.48,
          Math.sin(treeAngle) * treeRad
        );
        group.add(tree);
      }

      scene.add(group);

      this.seaStackColliders.push({
        x,
        z,
        baseRadius: baseRadius * 0.96,
        topRadius: topRadius * 0.96,
        topY: height * 0.92
      });
    }

    // Add 3 iconic stone sea-arches you can fly through!
    const archPositions: [number, number, number][] = [
      [0, -185, 0],
      [165, -310, 0.65],
      [-190, -260, -0.5]
    ];

    for (const [ax, az, rotY] of archPositions) {
      const arch = new THREE.Group();
      arch.position.set(ax, 0, az);
      arch.rotation.y = rotY;

      const archRing = new THREE.Mesh(new THREE.TorusGeometry(38, 7.5, 7, 14, Math.PI), rockMat);
      archRing.position.y = 8;
      arch.add(archRing);

      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 13, 24, 7), rockMat);
        pillar.position.set(side * 38, 6, 0);
        arch.add(pillar);
      }

      scene.add(arch);

      this.archColliders.push({
        x: ax,
        z: az,
        rotY,
        majorRadius: 38,
        tubeRadius: 7.4,
        centerY: 8,
        pillarRadius: 11.2,
        pillarTopY: 18
      });
    }
  }

  private buildClouds(scene: THREE.Scene): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff0dc,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0.88
    });

    let seed = 9187;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 34; i++) {
      const cluster = new THREE.Group();
      const puffCount = 4 + Math.floor(rand() * 4);
      for (let p = 0; p < puffCount; p++) {
        const r = 8 + rand() * 12;
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
        puff.position.set((rand() - 0.5) * 28, (rand() - 0.5) * 7, (rand() - 0.5) * 18);
        puff.scale.set(1.25, 0.72, 1.0);
        cluster.add(puff);
      }

      const angle = rand() * Math.PI * 2;
      const dist = 80 + rand() * 680;
      cluster.position.set(Math.cos(angle) * dist, 75 + rand() * 115, Math.sin(angle) * dist);
      scene.add(cluster);
      this.clouds.push(cluster);
    }
  }

  public update(dt: number, focusPosition: THREE.Vector3): void {
    this.time += dt;

    // Keep sky dome & ocean centered around the dragon so you never run out of sky or water
    this.skyDome.position.copy(focusPosition);
    this.ocean.position.x = Math.round(focusPosition.x / 40) * 40;
    this.ocean.position.z = Math.round(focusPosition.z / 40) * 40;

    // Keep directional shadow frustum centered on the dragon
    this.sunLight.position.set(focusPosition.x - 90, focusPosition.y + 62, focusPosition.z - 160);
    this.sunLight.target.position.copy(focusPosition);

    // Gentle animated ocean swells
    const pos = this.oceanGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const wave =
        Math.sin(vx * 0.015 + this.time * 1.1) * 1.1 +
        Math.cos(vy * 0.018 + this.time * 0.85) * 0.9;
      pos.setZ(i, this.oceanBaseZ[i] + wave);
    }
    pos.needsUpdate = true;

    // Slow cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (1.2 + (i % 3) * 0.45);
    }

    // Animate water splashes
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];
      s.age += dt;
      const t = s.age / 1.4;
      if (t >= 1) {
        this.scene.remove(s.group);
        this.splashes.splice(i, 1);
        continue;
      }
      const ringScale = 1 + t * 5.2;
      s.ring.scale.set(ringScale, ringScale, 1);
      (s.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;

      for (const d of s.droplets) {
        d.vel.y -= 28 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      }
    }
  }

  public checkCollision(pos: THREE.Vector3, dragonRadius = 1.6): boolean {
    // 1. Check tapered sea stacks
    for (const stack of this.seaStackColliders) {
      if (pos.y > stack.topY + dragonRadius) continue;
      const dx = pos.x - stack.x;
      const dz = pos.z - stack.z;
      const maxR = stack.baseRadius + dragonRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxR * maxR) continue;

      const hRatio = THREE.MathUtils.clamp(pos.y / stack.topY, 0, 1);
      const radiusAtY = THREE.MathUtils.lerp(stack.baseRadius, stack.topRadius, hRatio) + dragonRadius;
      if (distSq <= radiusAtY * radiusAtY) {
        return true;
      }
    }

    // 2. Check stone sea-arches (pillars + semicircular top ring, leaving center open to fly through!)
    for (const arch of this.archColliders) {
      const dx = pos.x - arch.x;
      const dz = pos.z - arch.z;
      const bound = arch.majorRadius + arch.tubeRadius + dragonRadius + 6;
      if (dx * dx + dz * dz > bound * bound) continue;

      const cos = Math.cos(-arch.rotY);
      const sin = Math.sin(-arch.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      // Side pillars
      if (pos.y <= arch.pillarTopY + dragonRadius) {
        for (const side of [-1, 1]) {
          const pdx = lx - side * arch.majorRadius;
          const pR = arch.pillarRadius + dragonRadius;
          if (pdx * pdx + lz * lz <= pR * pR) {
            return true;
          }
        }
      }

      // Upper semicircular arch tube
      if (pos.y >= arch.centerY - arch.tubeRadius) {
        const ly = pos.y - arch.centerY;
        const radial = Math.hypot(lx, ly);
        const tubeDist = Math.hypot(radial - arch.majorRadius, lz);
        if (tubeDist <= arch.tubeRadius + dragonRadius) {
          return true;
        }
      }
    }

    return false;
  }

  public isBlockedAtWater(x: number, z: number, margin = 12): boolean {
    for (const stack of this.seaStackColliders) {
      const dx = x - stack.x;
      const dz = z - stack.z;
      const r = stack.baseRadius + margin;
      if (dx * dx + dz * dz <= r * r) {
        return true;
      }
    }

    for (const arch of this.archColliders) {
      const dx = x - arch.x;
      const dz = z - arch.z;
      const cos = Math.cos(-arch.rotY);
      const sin = Math.sin(-arch.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      for (const side of [-1, 1]) {
        const pdx = lx - side * arch.majorRadius;
        const r = arch.pillarRadius + margin;
        if (pdx * pdx + lz * lz <= r * r) {
          return true;
        }
      }
    }

    return false;
  }

  public spawnWaterSplash(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0.5, z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6f7ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.2, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const dropletGeo = new THREE.SphereGeometry(0.45, 6, 6);
    const dropletMat = new THREE.MeshBasicMaterial({ color: 0xf0faff });
    const droplets: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];

    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(dropletGeo, dropletMat);
      const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
      const outSpeed = 4 + Math.random() * 8;
      const upSpeed = 10 + Math.random() * 11;
      const vel = new THREE.Vector3(Math.cos(angle) * outSpeed, upSpeed, Math.sin(angle) * outSpeed);
      group.add(mesh);
      droplets.push({ mesh, vel });
    }

    this.scene.add(group);
    this.splashes.push({ group, ring, droplets, age: 0 });
  }
}
