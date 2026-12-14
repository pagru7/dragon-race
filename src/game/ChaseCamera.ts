import * as THREE from 'three';
import type { FlightController, FlightTelemetry } from './FlightController';

export class ChaseCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly currentPos = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly stableQuat = new THREE.Quaternion();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.25, 2200);
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public reset(): void {
    this.initialized = false;
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();
  }

  public focusOnFallingRider(dt: number, riderPos: THREE.Vector3): void {
    // Keep camera elevated and smoothly track Hiccup as he tumbles into the ocean
    const targetCamPos = new THREE.Vector3(
      this.currentPos.x,
      Math.max(8, riderPos.y + 7),
      this.currentPos.z
    );
    const smooth = 1 - Math.exp(-2.8 * dt);
    this.currentPos.lerp(targetCamPos, smooth);
    this.currentLookAt.lerp(riderPos, 1 - Math.exp(-8 * dt));
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }

  public update(dt: number, flight: FlightController, telemetry: FlightTelemetry): void {
    flight.getStabilizedQuaternion(this.stableQuat);

    // Position behind the dragon & rider's back, slightly elevated
    const pullBack =
      10.8 +
      telemetry.speedRatio * 2.4 +
      (telemetry.isBoosting ? 1.2 : 0) +
      (telemetry.isTuckDiving ? 1.9 : 0);
    const heightOffset = 3.2 - telemetry.pitch * 1.4;
    const localOffset = new THREE.Vector3(0, heightOffset, pullBack);
    localOffset.applyQuaternion(this.stableQuat);

    this.desiredPos.copy(flight.position).add(localOffset);

    // Keep camera safely above the ocean surface
    if (this.desiredPos.y < 2.2) {
      this.desiredPos.y = 2.2;
    }

    // Look slightly ahead of the dragon's head/shoulders so both rider & dragon frame nicely
    const lookAhead = new THREE.Vector3(0, 0.85, -14).applyQuaternion(this.stableQuat);
    this.desiredLookAt.copy(flight.position).add(lookAhead);

    if (!this.initialized) {
      this.currentPos.copy(this.desiredPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.initialized = true;
    } else {
      const posSmooth = 1 - Math.exp(-7.5 * dt);
      const lookSmooth = 1 - Math.exp(-11.0 * dt);
      this.currentPos.lerp(this.desiredPos, posSmooth);
      this.currentLookAt.lerp(this.desiredLookAt, lookSmooth);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);

    // Subtle horizon roll follow (keeps barrel rolls exciting without causing dizziness)
    const subtleRoll = telemetry.bankRoll * 0.16;
    this.camera.rotation.z += subtleRoll;

    // Dynamic FOV kick on speed/boost/tuck-dive
    const targetFov =
      58 +
      telemetry.speedRatio * 14 +
      (telemetry.isBoosting ? 5 : 0) +
      (telemetry.isTuckDiving ? 9 : 0);
    const nextFov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-4.5 * dt));
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
