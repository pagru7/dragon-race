import * as THREE from 'three';
import type { FlightInputState } from './InputManager';

export interface FlightTelemetry {
  speed: number;
  speedRatio: number;
  altitude: number;
  pitch: number;
  bankRoll: number;
  yaw: number;
  pitchInput: number;
  rollInput: number;
  isBoosting: boolean;
  isTuckDiving: boolean;
  isBarrelRolling: boolean;
  barrelRollDirection: -1 | 0 | 1;
  nitro: number;
  nitroDepletedAttempt: boolean;
}

const MIN_SPEED = 24;
const CRUISE_SPEED = 42;
const BOOST_SPEED = 66;
const TUCK_SPEED = 86;
const MAX_SPEED = 98;

const MAX_PITCH = THREE.MathUtils.degToRad(58);
const MAX_BANK_ROLL = THREE.MathUtils.degToRad(55);

const MIN_ALTITUDE = 5.5;
const MAX_ALTITUDE = 260;

const BARREL_ROLL_DURATION = 0.68;
const MAX_NITRO = 100;
const NITRO_DRAIN_PER_SEC = 26;

export class FlightController {
  public readonly position = new THREE.Vector3(0, 42, 0);
  public readonly quaternion = new THREE.Quaternion();
  public readonly forward = new THREE.Vector3(0, 0, -1);

  private yaw = 0;
  private pitch = THREE.MathUtils.degToRad(-2);
  private bankRoll = 0;
  private speed = CRUISE_SPEED;

  private barrelRollTimer = 0;
  private barrelRollDir: -1 | 0 | 1 = 0;
  private barrelRollAngle = 0;
  private nitro = MAX_NITRO;

  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  public addNitro(amount: number): void {
    this.nitro = THREE.MathUtils.clamp(this.nitro + amount, 0, MAX_NITRO);
  }

  public reset(): void {
    this.position.set(0, 42, 0);
    this.yaw = 0;
    this.pitch = THREE.MathUtils.degToRad(-2);
    this.bankRoll = 0;
    this.speed = CRUISE_SPEED;
    this.barrelRollTimer = 0;
    this.barrelRollDir = 0;
    this.barrelRollAngle = 0;
    this.nitro = MAX_NITRO;
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.quaternion.setFromEuler(this.euler);
    this.forward.set(0, 0, -1);
  }

  public update(dt: number, input: FlightInputState): FlightTelemetry {
    // Trigger 360° barrel roll if not already rolling
    if (input.barrelRollTrigger !== 0 && this.barrelRollTimer <= 0) {
      this.barrelRollTimer = BARREL_ROLL_DURATION;
      this.barrelRollDir = input.barrelRollTrigger;
    }

    // Smooth pitch response with gentle auto-leveling when neutral
    const pitchRate = 1.55;
    if (input.pitch !== 0) {
      this.pitch += input.pitch * pitchRate * dt;
    } else {
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0, 1 - Math.exp(-1.6 * dt));
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, -MAX_PITCH, MAX_PITCH);

    // Smooth bank roll
    const targetBank = input.roll * MAX_BANK_ROLL;
    const bankLerp = input.roll !== 0 ? 6.5 : 4.2;
    this.bankRoll = THREE.MathUtils.lerp(this.bankRoll, targetBank, 1 - Math.exp(-bankLerp * dt));

    // Banking turns the dragon naturally (yaw follows bankRoll)
    const turnRate = 1.35;
    this.yaw += Math.sin(this.bankRoll) * turnRate * dt;

    // Barrel roll progression (smooth cubic ease in-out over 360°)
    if (this.barrelRollTimer > 0) {
      this.barrelRollTimer = Math.max(0, this.barrelRollTimer - dt);
      const t = 1 - this.barrelRollTimer / BARREL_ROLL_DURATION;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.barrelRollAngle = this.barrelRollDir * eased * Math.PI * 2;
      if (this.barrelRollTimer === 0) {
        this.barrelRollAngle = 0;
        this.barrelRollDir = 0;
      }
    }

    // Dive-glide consumes nitro; only active while nitro > 0
    const canTuckDive = input.tuckDive && this.nitro > 0;
    const nitroDepletedAttempt = input.tuckDive && this.nitro <= 0;
    if (canTuckDive) {
      this.nitro = Math.max(0, this.nitro - NITRO_DRAIN_PER_SEC * dt);
    }

    // Airspeed responds to tuck-dive, boost, and dive/climb gravity
    const targetCruise = canTuckDive ? TUCK_SPEED : input.boost ? BOOST_SPEED : CRUISE_SPEED;
    const diveAccel = -Math.sin(this.pitch) * (canTuckDive ? 36 : 28); // diving (-pitch) accelerates even harder when tucked
    const accelResponsiveness = canTuckDive ? 4.2 : input.boost ? 3.2 : 1.5;
    const dragAccel = (targetCruise - this.speed) * accelResponsiveness;
    this.speed += (diveAccel + dragAccel) * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, MIN_SPEED, MAX_SPEED);

    // Build orientation: base flight orientation + additive barrel roll around local Z
    this.euler.set(this.pitch, this.yaw, this.bankRoll + this.barrelRollAngle, 'YXZ');
    this.quaternion.setFromEuler(this.euler);

    // Move along forward vector (-Z in local space)
    this.forward.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();
    this.position.addScaledVector(this.forward, this.speed * dt);

    // Soft ocean skim floor & sky ceiling
    if (this.position.y < MIN_ALTITUDE) {
      this.position.y = MIN_ALTITUDE;
      if (this.pitch < 0) {
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.05, 1 - Math.exp(-8 * dt));
      }
    } else if (this.position.y > MAX_ALTITUDE) {
      this.position.y = MAX_ALTITUDE;
      if (this.pitch > 0) {
        this.pitch = THREE.MathUtils.lerp(this.pitch, -0.05, 1 - Math.exp(-6 * dt));
      }
    }

    return {
      speed: this.speed,
      speedRatio: THREE.MathUtils.clamp((this.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1),
      altitude: this.position.y,
      pitch: this.pitch,
      bankRoll: this.bankRoll,
      yaw: this.yaw,
      pitchInput: input.pitch,
      rollInput: input.roll,
      isBoosting: input.boost && !canTuckDive,
      isTuckDiving: canTuckDive,
      isBarrelRolling: this.barrelRollTimer > 0,
      barrelRollDirection: this.barrelRollDir,
      nitro: this.nitro,
      nitroDepletedAttempt
    };
  }

  /** Orientation without the 360° barrel roll spin, ideal for keeping the chase camera comfortable */
  public getStabilizedQuaternion(target: THREE.Quaternion): THREE.Quaternion {
    const stableEuler = new THREE.Euler(this.pitch * 0.72, this.yaw, this.bankRoll * 0.28, 'YXZ');
    return target.setFromEuler(stableEuler);
  }
}
