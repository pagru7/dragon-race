import * as THREE from 'three';
import type { FlightTelemetry } from '../game/FlightController';

const PARTICLE_COUNT = 140;
const FIELD_RADIUS = 44;

export class WindParticles {
  private readonly points: THREE.Points;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(PARTICLE_COUNT * 3);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * FIELD_RADIUS * 2;
      this.positions[i * 3 + 1] = (Math.random() - 0.5) * FIELD_RADIUS * 2;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * FIELD_RADIUS * 2;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.PointsMaterial({
      color: 0xfff5e6,
      size: 0.24,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });

    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public update(focusPosition: THREE.Vector3, telemetry: FlightTelemetry): void {
    const attr = this.points.geometry.attributes.position as THREE.BufferAttribute;

    // Wrap particles inside a cube centered around the dragon so wind flows past continuously
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const idx = i * 3;
      let dx = this.positions[idx] - focusPosition.x;
      let dy = this.positions[idx + 1] - focusPosition.y;
      let dz = this.positions[idx + 2] - focusPosition.z;

      if (dx > FIELD_RADIUS) dx -= FIELD_RADIUS * 2;
      if (dx < -FIELD_RADIUS) dx += FIELD_RADIUS * 2;
      if (dy > FIELD_RADIUS) dy -= FIELD_RADIUS * 2;
      if (dy < -FIELD_RADIUS) dy += FIELD_RADIUS * 2;
      if (dz > FIELD_RADIUS) dz -= FIELD_RADIUS * 2;
      if (dz < -FIELD_RADIUS) dz += FIELD_RADIUS * 2;

      this.positions[idx] = focusPosition.x + dx;
      this.positions[idx + 1] = focusPosition.y + dy;
      this.positions[idx + 2] = focusPosition.z + dz;
    }

    attr.needsUpdate = true;

    this.material.opacity =
      0.16 +
      telemetry.speedRatio * 0.42 +
      (telemetry.isBoosting ? 0.16 : 0) +
      (telemetry.isTuckDiving ? 0.28 : 0);
  }
}
