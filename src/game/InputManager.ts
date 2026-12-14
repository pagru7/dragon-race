export interface FlightInputState {
  /** +1 = pitch up, -1 = pitch down */
  pitch: number;
  /** +1 = roll/turn left, -1 = roll/turn right */
  roll: number;
  /** Spacebar wing-beat speed boost */
  boost: boolean;
  /** Shift key aerodynamic wing-tuck high-speed dive/glide mode */
  tuckDive: boolean;
  /** One-shot trigger: +1 = barrel roll left, -1 = barrel roll right, 0 = none */
  barrelRollTrigger: -1 | 0 | 1;
  /** One-shot trigger: Ctrl pressed to fire a dragon plasma blast */
  fireTrigger: boolean;
}

const DOUBLE_TAP_WINDOW_MS = 280;

export class InputManager {
  private readonly pressed = new Set<string>();
  private lastLeftTap = 0;
  private lastRightTap = 0;
  private pendingBarrelRoll: -1 | 0 | 1 = 0;
  private pendingFire = false;
  public invertPitch = true;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  public getState(): FlightInputState {
    const up = this.isDown('ArrowUp') || this.isDown('KeyW');
    const down = this.isDown('ArrowDown') || this.isDown('KeyS');
    const left = this.isDown('ArrowLeft') || this.isDown('KeyA');
    const right = this.isDown('ArrowRight') || this.isDown('KeyD');
    const boost = this.isDown('Space');
    const tuckDive = this.isDown('ShiftLeft') || this.isDown('ShiftRight');

    let pitch = (up ? 1 : 0) - (down ? 1 : 0);
    if (this.invertPitch) {
      pitch = -pitch;
    }

    const roll = (left ? 1 : 0) - (right ? 1 : 0);

    const barrelRollTrigger = this.pendingBarrelRoll;
    this.pendingBarrelRoll = 0;
    const fireTrigger = this.pendingFire;
    this.pendingFire = false;

    return {
      pitch,
      roll,
      boost,
      tuckDive,
      barrelRollTrigger,
      fireTrigger
    };
  }

  private isDown(code: string): boolean {
    return this.pressed.has(code);
  }

  public clear(): void {
    this.pressed.clear();
    this.pendingBarrelRoll = 0;
    this.pendingFire = false;
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingTarget(event.target)) {
      return;
    }

    const code = event.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'ControlLeft' ||
      code === 'ControlRight'
    ) {
      event.preventDefault();
    }

    if (event.repeat) return;

    const now = performance.now();

    if (code === 'ControlLeft' || code === 'ControlRight') {
      this.pendingFire = true;
    } else if (code === 'KeyQ') {
      this.pendingBarrelRoll = 1;
    } else if (code === 'KeyE') {
      this.pendingBarrelRoll = -1;
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      if (now - this.lastLeftTap <= DOUBLE_TAP_WINDOW_MS) {
        this.pendingBarrelRoll = 1;
        this.lastLeftTap = 0;
      } else {
        this.lastLeftTap = now;
      }
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      if (now - this.lastRightTap <= DOUBLE_TAP_WINDOW_MS) {
        this.pendingBarrelRoll = -1;
        this.lastRightTap = 0;
      } else {
        this.lastRightTap = now;
      }
    }

    this.pressed.add(code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.pressed.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.pressed.clear();
  };
}
