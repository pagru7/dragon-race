import * as THREE from 'three';
import type { FlightTelemetry } from '../game/FlightController';
import { RiderModel } from './RiderModel';

export class DragonModel {
  public readonly root = new THREE.Group();
  public readonly riderAnchor = new THREE.Group();

  private readonly bodyGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftInnerWing = new THREE.Group();
  private readonly leftOuterWing = new THREE.Group();
  private readonly rightInnerWing = new THREE.Group();
  private readonly rightOuterWing = new THREE.Group();
  private readonly tailSegments: THREE.Group[] = [];
  private readonly earFins: THREE.Mesh[] = [];
  public readonly rider: RiderModel;
  private riderDetached = false;

  private flapPhase = 0;
  private glideBlend = 0;
  private tuckBlend = 0;

  constructor() {
    this.root.add(this.bodyGroup);

    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x161922,
      roughness: 0.42,
      metalness: 0.28
    });

    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0x1f2431,
      roughness: 0.55,
      metalness: 0.18
    });

    const wingMembraneMat = new THREE.MeshStandardMaterial({
      color: 0x131722,
      roughness: 0.58,
      metalness: 0.14,
      side: THREE.DoubleSide
    });

    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x7dff59,
      emissive: 0x3bd624,
      emissiveIntensity: 1.4,
      roughness: 0.15
    });

    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050806 });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x4d2d18,
      roughness: 0.72,
      metalness: 0.12
    });

    const buckleMat = new THREE.MeshStandardMaterial({
      color: 0xb7bec8,
      roughness: 0.35,
      metalness: 0.85
    });

    const prostheticRedMat = new THREE.MeshStandardMaterial({
      color: 0xb8221c,
      roughness: 0.52,
      metalness: 0.15,
      side: THREE.DoubleSide
    });

    const emblemCreamMat = new THREE.MeshStandardMaterial({
      color: 0xf1e1c4,
      roughness: 0.6,
      side: THREE.DoubleSide
    });

    // --- TORSO ---
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 14), scaleMat);
    chest.scale.set(0.95, 0.78, 1.85);
    chest.position.set(0, 0, -0.35);
    chest.castShadow = true;
    chest.receiveShadow = true;
    this.bodyGroup.add(chest);

    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.84, 1.9, 14), bellyMat);
    abdomen.rotation.x = Math.PI / 2;
    abdomen.scale.set(0.95, 1, 0.76);
    abdomen.position.set(0, -0.04, 1.05);
    abdomen.castShadow = true;
    this.bodyGroup.add(abdomen);

    // Dorsal spine nubs along back
    for (let i = 0; i < 6; i++) {
      const nub = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), scaleMat);
      nub.position.set(0, 0.68 - i * 0.03, -1.1 + i * 0.55);
      nub.rotation.x = -0.55;
      this.bodyGroup.add(nub);
    }

    // --- NECK & HEAD (-Z is forward) ---
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.66, 1.45, 12), scaleMat);
    neck.rotation.x = Math.PI / 2 - 0.22;
    neck.position.set(0, 0.24, -2.05);
    neck.castShadow = true;
    this.bodyGroup.add(neck);

    this.headGroup.position.set(0, 0.44, -2.85);
    this.bodyGroup.add(this.headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), scaleMat);
    skull.scale.set(1.12, 0.76, 1.18);
    skull.castShadow = true;
    this.headGroup.add(skull);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), scaleMat);
    snout.scale.set(1.18, 0.66, 1.05);
    snout.position.set(0, -0.06, -0.56);
    snout.castShadow = true;
    this.headGroup.add(snout);

    // Glowing emerald eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), eyeMat);
      eye.scale.set(0.95, 1.05, 0.7);
      eye.position.set(side * 0.42, 0.14, -0.46);
      this.headGroup.add(eye);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), pupilMat);
      pupil.position.set(side * 0.44, 0.14, -0.56);
      this.headGroup.add(pupil);

      // Iconic Night Fury ear-fins (large primary + secondary pair)
      const mainEar = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.08, 6), scaleMat);
      mainEar.scale.set(1.1, 1, 0.42);
      mainEar.position.set(side * 0.56, 0.32, 0.34);
      mainEar.rotation.set(1.08, side * 0.28, -side * 0.48);
      mainEar.castShadow = true;
      this.headGroup.add(mainEar);
      this.earFins.push(mainEar);

      const sideEar = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.68, 6), scaleMat);
      sideEar.scale.set(1, 1, 0.4);
      sideEar.position.set(side * 0.64, 0.08, 0.28);
      sideEar.rotation.set(1.22, side * 0.42, -side * 0.78);
      this.headGroup.add(sideEar);
    }

    // --- TUCKED LEGS (streamlined for flight) ---
    for (const side of [-1, 1]) {
      const foreLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.85, 6, 8), scaleMat);
      foreLeg.position.set(side * 0.78, -0.48, -0.65);
      foreLeg.rotation.set(1.25, 0, side * 0.15);
      this.bodyGroup.add(foreLeg);

      const hindLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.98, 6, 8), scaleMat);
      hindLeg.position.set(side * 0.72, -0.42, 1.25);
      hindLeg.rotation.set(1.38, 0, side * 0.12);
      this.bodyGroup.add(hindLeg);
    }

    // --- LEATHER SADDLE & RIDER ANCHOR ---
    const saddleSeat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.12), leatherMat);
    saddleSeat.position.set(0, 0.74, -0.35);
    saddleSeat.castShadow = true;
    this.bodyGroup.add(saddleSeat);

    const saddlePommel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.36, 8), leatherMat);
    saddlePommel.position.set(0, 0.9, -0.85);
    saddlePommel.rotation.x = 0.35;
    this.bodyGroup.add(saddlePommel);

    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.06, 8, 18), leatherMat);
    strap.position.set(0, 0.02, -0.35);
    strap.scale.set(1.12, 0.92, 1);
    this.bodyGroup.add(strap);

    for (const side of [-1, 1]) {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.14), buckleMat);
      buckle.position.set(side * 0.62, 0.68, -0.35);
      this.bodyGroup.add(buckle);
    }

    this.riderAnchor.position.set(0, 0.84, -0.32);
    this.bodyGroup.add(this.riderAnchor);

    this.rider = new RiderModel();
    this.riderAnchor.add(this.rider.group);

    // --- ARTICULATED WINGS ---
    this.buildWing(this.leftInnerWing, this.leftOuterWing, -1, scaleMat, wingMembraneMat);
    this.buildWing(this.rightInnerWing, this.rightOuterWing, 1, scaleMat, wingMembraneMat);

    this.leftInnerWing.position.set(-0.78, 0.28, -0.62);
    this.rightInnerWing.position.set(0.78, 0.28, -0.62);
    this.bodyGroup.add(this.leftInnerWing, this.rightInnerWing);

    // --- SEGMENTED FLEXIBLE TAIL + RED PROSTHETIC FIN ---
    let parent: THREE.Group = this.bodyGroup;
    const segRadii: [number, number][] = [
      [0.44, 0.56],
      [0.34, 0.44],
      [0.24, 0.34],
      [0.14, 0.24]
    ];

    for (let i = 0; i < segRadii.length; i++) {
      const segPivot = new THREE.Group();
      segPivot.position.set(0, i === 0 ? -0.02 : 0, i === 0 ? 1.95 : 1.32);

      const [rTip, rBase] = segRadii[i];
      const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(rBase, rTip, 1.42, 10), scaleMat);
      segMesh.rotation.x = Math.PI / 2;
      segMesh.position.z = 0.68;
      segMesh.castShadow = true;
      segPivot.add(segMesh);

      const finRidge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22 - i * 0.03, 0.85), scaleMat);
      finRidge.position.set(0, rBase * 0.85, 0.65);
      segPivot.add(finRidge);

      parent.add(segPivot);
      this.tailSegments.push(segPivot);
      parent = segPivot;
    }

    // Tail tip fins on the last segment
    const tailTip = this.tailSegments[this.tailSegments.length - 1];
    const finGeo = this.createTailFinGeometry();

    // Left organic black tail fin
    const leftTailFin = new THREE.Mesh(finGeo, wingMembraneMat);
    leftTailFin.rotation.x = -Math.PI / 2;
    leftTailFin.scale.set(-1, 1, 1);
    leftTailFin.position.set(-0.08, 0.02, 0.85);
    leftTailFin.castShadow = true;
    tailTip.add(leftTailFin);

    // Right crimson-red prosthetic tail fin!
    const rightTailFin = new THREE.Mesh(finGeo, prostheticRedMat);
    rightTailFin.rotation.x = -Math.PI / 2;
    rightTailFin.position.set(0.08, 0.02, 0.85);
    rightTailFin.castShadow = true;
    tailTip.add(rightTailFin);

    // Pale Viking emblem stripe on the red prosthetic fin
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.24, 12), emblemCreamMat);
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.set(0.68, 0.045, 1.38);
    tailTip.add(emblem);
  }

  private buildWing(
    innerGroup: THREE.Group,
    outerGroup: THREE.Group,
    side: -1 | 1,
    boneMat: THREE.Material,
    membraneMat: THREE.Material
  ): void {
    const innerSpan = 3.2;
    const outerSpan = 3.6;

    // Inner leading-edge wing bone
    const innerBone = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, innerSpan, 8), boneMat);
    innerBone.rotation.z = -side * (Math.PI / 2);
    innerBone.position.set(side * (innerSpan / 2), 0, -0.18);
    innerBone.castShadow = true;
    innerGroup.add(innerBone);

    // Inner wing membrane shape (in X-Z plane via rotation)
    const innerShape = new THREE.Shape();
    innerShape.moveTo(0, -0.2);
    innerShape.lineTo(innerSpan, -0.25);
    innerShape.lineTo(innerSpan, 1.85);
    innerShape.quadraticCurveTo(innerSpan * 0.55, 1.35, 0, 2.25);
    innerShape.closePath();

    const innerMembrane = new THREE.Mesh(new THREE.ShapeGeometry(innerShape), membraneMat);
    innerMembrane.rotation.x = Math.PI / 2;
    if (side === -1) {
      innerMembrane.scale.x = -1;
    }
    innerMembrane.castShadow = true;
    innerGroup.add(innerMembrane);

    // Outer wing group attached at the elbow/wrist joint
    outerGroup.position.set(side * innerSpan, 0, -0.22);
    innerGroup.add(outerGroup);

    const outerBone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, outerSpan, 8), boneMat);
    outerBone.rotation.z = -side * (Math.PI / 2);
    outerBone.rotation.y = side * 0.14;
    outerBone.position.set(side * (outerSpan / 2), 0, 0.24);
    outerBone.castShadow = true;
    outerGroup.add(outerBone);

    const outerShape = new THREE.Shape();
    outerShape.moveTo(0, 0);
    outerShape.lineTo(outerSpan, 0.52);
    outerShape.quadraticCurveTo(outerSpan * 0.65, 1.95, outerSpan * 0.42, 1.6);
    outerShape.quadraticCurveTo(outerSpan * 0.22, 2.15, 0, 2.08);
    outerShape.closePath();

    const outerMembrane = new THREE.Mesh(new THREE.ShapeGeometry(outerShape), membraneMat);
    outerMembrane.rotation.x = Math.PI / 2;
    if (side === -1) {
      outerMembrane.scale.x = -1;
    }
    outerMembrane.castShadow = true;
    outerGroup.add(outerMembrane);
  }

  private createTailFinGeometry(): THREE.ShapeGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.95, 0.15, 1.35, -0.78);
    shape.quadraticCurveTo(0.75, -1.12, 0.05, -0.82);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }

  public update(dt: number, telemetry: FlightTelemetry): void {
    // Transition into sleek glide when diving fast, or full aerodynamic wing-tuck on Shift
    const wantsTuck = telemetry.isTuckDiving;
    const wantsGlide = (telemetry.pitch < -0.18 && !telemetry.isBoosting) || wantsTuck;

    this.tuckBlend = THREE.MathUtils.lerp(this.tuckBlend, wantsTuck ? 1 : 0, 1 - Math.exp(-7.5 * dt));
    this.glideBlend = THREE.MathUtils.lerp(this.glideBlend, wantsGlide ? 1 : 0, 1 - Math.exp(-5.5 * dt));

    const stillBlend = Math.max(this.glideBlend, this.tuckBlend);
    const flapSpeed = telemetry.isBoosting ? 9.2 : 5.4 + Math.max(0, telemetry.pitch) * 3.8;
    // Completely stop wing waving during tuck-dive
    this.flapPhase += dt * flapSpeed * (1 - stillBlend);

    const flapWave = Math.sin(this.flapPhase);
    const outerLagWave = Math.sin(this.flapPhase - 0.72);

    // Base cruise/flap -> dive-glide -> tight supersonic wing-tuck
    const glideInnerZ = THREE.MathUtils.lerp(flapWave * 0.56 + 0.06, -0.12, this.glideBlend);
    const glideOuterZ = THREE.MathUtils.lerp(outerLagWave * 0.44 - 0.06, -0.22, this.glideBlend);
    const innerAngle = THREE.MathUtils.lerp(glideInnerZ, -0.26, this.tuckBlend);
    const outerAngle = THREE.MathUtils.lerp(glideOuterZ, -0.34, this.tuckBlend);

    // Sweep wings cleanly backward (+Z) into an arrowhead posture when diving/tucking
    const baseSweep = THREE.MathUtils.lerp(0.08 + telemetry.speedRatio * 0.14, 0.42, this.glideBlend);
    const innerSweepBack = THREE.MathUtils.lerp(baseSweep, 0.88, this.tuckBlend);
    const outerSweepBack = THREE.MathUtils.lerp(0.0, 0.46, this.tuckBlend);

    // Symmetric wing articulation (+Y sweeps left wing backward, -Y sweeps right wing backward)
    this.leftInnerWing.rotation.z = -innerAngle;
    this.leftInnerWing.rotation.y = innerSweepBack;
    this.leftOuterWing.rotation.z = -outerAngle;
    this.leftOuterWing.rotation.y = outerSweepBack;

    this.rightInnerWing.rotation.z = innerAngle;
    this.rightInnerWing.rotation.y = -innerSweepBack;
    this.rightOuterWing.rotation.z = outerAngle;
    this.rightOuterWing.rotation.y = -outerSweepBack;

    // Subtle body heave synced with wing downstroke (zero when tucked/gliding)
    this.bodyGroup.position.y = -flapWave * 0.18 * (1 - stillBlend);

    // Head looks slightly into turns and pitches subtly
    const headSmooth = 1 - Math.exp(-8 * dt);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, telemetry.rollInput * 0.24, headSmooth);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, telemetry.pitchInput * 0.16, headSmooth);

    // Ear-fins flatten tightly back during high speed & tuck-dive
    for (const ear of this.earFins) {
      ear.rotation.x = 1.04 + telemetry.speedRatio * 0.24 + this.tuckBlend * 0.28;
    }

    // Flexible tail straightens aerodynamically during tuck-dive and bends into turns
    for (let i = 0; i < this.tailSegments.length; i++) {
      const seg = this.tailSegments[i];
      const waveY = Math.sin(this.flapPhase - i * 0.65) * 0.065 * (1 - stillBlend * 0.9);
      const turnBend = -telemetry.bankRoll * 0.13;
      seg.rotation.x = THREE.MathUtils.lerp(seg.rotation.x, waveY - telemetry.pitchInput * 0.07, headSmooth);
      seg.rotation.y = THREE.MathUtils.lerp(seg.rotation.y, turnBend, headSmooth);
    }

    // Update rider posture & fluttering cape only while seated on the dragon
    if (!this.riderDetached) {
      this.rider.update(dt, telemetry);
    }
  }

  public detachRider(scene: THREE.Scene): THREE.Group {
    if (!this.riderDetached) {
      this.riderDetached = true;
      scene.attach(this.rider.group);
    }
    return this.rider.group;
  }

  public reattachRider(): void {
    if (this.riderDetached) {
      this.riderDetached = false;
      this.riderAnchor.add(this.rider.group);
      this.rider.group.position.set(0, 0, 0);
      this.rider.group.rotation.set(0, 0, 0);
      this.rider.group.scale.set(1, 1, 1);
    }
  }
}
