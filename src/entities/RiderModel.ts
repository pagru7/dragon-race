import * as THREE from 'three';
import type { FlightTelemetry } from '../game/FlightController';

export class RiderModel {
  public readonly group = new THREE.Group();

  private readonly torsoPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly capeSegments: THREE.Mesh[] = [];
  private time = 0;

  constructor() {
    const tunicMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d3b,
      roughness: 0.82,
      metalness: 0.08
    });

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x4b3222,
      roughness: 0.65,
      metalness: 0.2
    });

    const furMat = new THREE.MeshStandardMaterial({
      color: 0x7a6552,
      roughness: 0.95,
      metalness: 0.0
    });

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xe6bfa0,
      roughness: 0.7
    });

    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x5c301c,
      roughness: 0.85
    });

    const capeMat = new THREE.MeshStandardMaterial({
      color: 0x7b231d,
      roughness: 0.78,
      side: THREE.DoubleSide
    });

    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x261a12,
      roughness: 0.72
    });

    // Pelvis / seated base
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.36), armorMat);
    hips.position.set(0, 0.12, 0);
    hips.castShadow = true;
    this.group.add(hips);

    // Legs straddling the saddle
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 6, 8), tunicMat);
      thigh.position.set(side * 0.29, 0.02, -0.14);
      thigh.rotation.set(0.65, 0, side * 0.34);
      thigh.castShadow = true;
      this.group.add(thigh);

      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 6, 8), bootMat);
      boot.position.set(side * 0.39, -0.22, -0.02);
      boot.rotation.set(-0.25, 0, side * 0.08);
      boot.castShadow = true;
      this.group.add(boot);
    }

    // Upper body pivot (leans forward during dives/boosts and banks into turns)
    this.torsoPivot.position.set(0, 0.22, 0.02);
    this.group.add(this.torsoPivot);

    // Armored torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 10), armorMat);
    torso.position.set(0, 0.32, 0);
    torso.scale.set(1.08, 1, 0.78);
    torso.castShadow = true;
    this.torsoPivot.add(torso);

    // Fur shoulder collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.075, 8, 14), furMat);
    collar.position.set(0, 0.59, 0);
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(1.12, 0.88, 1);
    collar.castShadow = true;
    this.torsoPivot.add(collar);

    // Arms reaching forward toward the saddle/reins
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), armorMat);
      shoulder.position.set(side * 0.28, 0.56, -0.02);
      this.torsoPivot.add(shoulder);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.44, 6, 8), tunicMat);
      arm.position.set(side * 0.26, 0.42, -0.24);
      arm.rotation.set(1.12, 0, -side * 0.16);
      arm.castShadow = true;
      this.torsoPivot.add(arm);

      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bootMat);
      glove.position.set(side * 0.18, 0.26, -0.48);
      this.torsoPivot.add(glove);
    }

    // Head + windswept auburn hair
    this.headGroup.position.set(0, 0.78, -0.03);
    this.torsoPivot.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 0.02, 0.02);
    hairCap.rotation.x = -0.22;
    hairCap.castShadow = true;
    this.headGroup.add(hairCap);

    // Messy hair tufts visible from behind
    for (let i = 0; i < 5; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), hairMat);
      const angle = (i - 2) * 0.35;
      tuft.position.set(Math.sin(angle) * 0.12, 0.04 + (i % 2) * 0.05, 0.14);
      tuft.rotation.set(1.15, angle * 0.5, -angle * 0.3);
      this.headGroup.add(tuft);
    }

    // Fluttering scarf / short cape segments behind the rider's back
    const segCount = 4;
    for (let i = 0; i < segCount; i++) {
      const width = 0.34 - i * 0.03;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.24), capeMat);
      seg.position.set(0, 0.56 - i * 0.06, 0.2 + i * 0.22);
      seg.rotation.x = -Math.PI / 2 + 0.22;
      seg.castShadow = true;
      this.torsoPivot.add(seg);
      this.capeSegments.push(seg);
    }
  }

  public update(dt: number, telemetry: FlightTelemetry): void {
    this.time += dt * (8 + telemetry.speedRatio * 12);

    // Lean forward in dives/boosts, crouch low against the saddle during tuck-dive
    const targetForwardLean =
      -0.32 -
      telemetry.speedRatio * 0.36 -
      (telemetry.isBoosting ? 0.16 : 0) -
      (telemetry.isTuckDiving ? 0.34 : 0) +
      telemetry.pitch * 0.22;
    const targetSideLean = telemetry.bankRoll * 0.28;

    const smooth = 1 - Math.exp(-8 * dt);
    this.torsoPivot.rotation.x = THREE.MathUtils.lerp(this.torsoPivot.rotation.x, targetForwardLean, smooth);
    this.torsoPivot.rotation.z = THREE.MathUtils.lerp(this.torsoPivot.rotation.z, targetSideLean, smooth);

    // Rider looks slightly into the turn
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, telemetry.rollInput * 0.25, smooth);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -targetForwardLean * 0.55, smooth);

    // Animate fluttering cape segments in the wind
    const flutterAmp = 0.08 + telemetry.speedRatio * 0.14;
    for (let i = 0; i < this.capeSegments.length; i++) {
      const seg = this.capeSegments[i];
      const wave = Math.sin(this.time - i * 1.15) * flutterAmp * (i + 1) * 0.45;
      seg.position.y = 0.54 - i * 0.04 + wave;
      seg.rotation.x = -Math.PI / 2 + 0.18 + Math.cos(this.time - i * 1.15) * flutterAmp * 0.6;
      seg.rotation.z = -telemetry.bankRoll * 0.15;
    }
  }
}
