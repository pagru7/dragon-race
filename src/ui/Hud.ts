import type { FlightTelemetry } from '../game/FlightController';

export interface HudCallbacks {
  onToggleInvertPitch: (inverted: boolean) => void;
}

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly altitudeValue: HTMLSpanElement;
  private readonly orbsValue: HTMLSpanElement;
  private readonly nitroFill: HTMLDivElement;
  private readonly nitroPercent: HTMLSpanElement;
  private readonly nitroContainer: HTMLDivElement;
  private readonly pickupToast: HTMLDivElement;
  private readonly rollBadge: HTMLDivElement;
  private readonly gameOverOverlay: HTMLDivElement;
  private readonly gameOverStats: HTMLParagraphElement;
  private readonly invertBtn: HTMLButtonElement;
  private invertPitch = false;
  private pickupToastTimer = 0;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="roll-badge" id="roll-badge">Barrel Roll!</div>
      <div class="pickup-toast" id="pickup-toast">+35% Nitro</div>
      <div class="gameover-overlay" id="gameover-overlay">
        <div class="gameover-card">
          <h2>Game Over</h2>
          <p class="gameover-sub">Hiccup splashed into the sea!</p>
          <p class="gameover-stats" id="gameover-stats">Orbs Collected: 0</p>
          <div class="gameover-prompt">Press any key to fly again</div>
        </div>
      </div>
      <div class="hud-top">
        <div class="hud-title">
          <h1>Dragon Race</h1>
          <p>Phase 1 · Night Fury Flight Prototype</p>
        </div>
        <div class="hud-telemetry">
          <div class="stat-card">
            <div class="stat-label">Orbs</div>
            <div class="stat-value"><span id="hud-orbs">0</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Airspeed</div>
            <div class="stat-value"><span id="hud-speed">42</span><span class="stat-unit">kn</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Altitude</div>
            <div class="stat-value"><span id="hud-alt">42</span><span class="stat-unit">m</span></div>
          </div>
        </div>
      </div>

      <div class="nitro-wrapper" id="nitro-wrapper">
        <div class="nitro-header">
          <span class="nitro-label">Dive-Glide Nitro <span class="key">Shift</span></span>
          <span class="nitro-pct" id="nitro-pct">100%</span>
        </div>
        <div class="nitro-track">
          <div class="nitro-fill" id="nitro-fill"></div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="controls-panel">
          <div class="control-item"><span class="key">↑</span><span class="key">↓</span> Climb / Dive</div>
          <div class="control-item"><span class="key">←</span><span class="key">→</span> Bank &amp; Turn</div>
          <div class="control-item"><span class="key">Q</span><span class="key">E</span> or Double-tap <span class="key">←</span><span class="key">→</span> Flip</div>
          <div class="control-item"><span class="key">Space</span> Wing Boost</div>
          <div class="control-item"><span class="key">Shift</span> Dive-Glide (Uses Nitro)</div>
        </div>
        <div class="hud-actions">
          <button type="button" class="hud-btn" id="invert-pitch-btn">Pitch: Standard (↑ Up)</button>
        </div>
      </div>
    `;

    container.appendChild(this.root);

    this.speedValue = this.root.querySelector('#hud-speed') as HTMLSpanElement;
    this.altitudeValue = this.root.querySelector('#hud-alt') as HTMLSpanElement;
    this.orbsValue = this.root.querySelector('#hud-orbs') as HTMLSpanElement;
    this.nitroFill = this.root.querySelector('#nitro-fill') as HTMLDivElement;
    this.nitroPercent = this.root.querySelector('#nitro-pct') as HTMLSpanElement;
    this.nitroContainer = this.root.querySelector('#nitro-wrapper') as HTMLDivElement;
    this.pickupToast = this.root.querySelector('#pickup-toast') as HTMLDivElement;
    this.rollBadge = this.root.querySelector('#roll-badge') as HTMLDivElement;
    this.gameOverOverlay = this.root.querySelector('#gameover-overlay') as HTMLDivElement;
    this.gameOverStats = this.root.querySelector('#gameover-stats') as HTMLParagraphElement;
    this.invertBtn = this.root.querySelector('#invert-pitch-btn') as HTMLButtonElement;

    this.invertBtn.addEventListener('click', () => {
      this.invertPitch = !this.invertPitch;
      this.invertBtn.classList.toggle('active', this.invertPitch);
      this.invertBtn.textContent = this.invertPitch
        ? 'Pitch: Inverted (↑ Dive)'
        : 'Pitch: Standard (↑ Up)';
      callbacks.onToggleInvertPitch(this.invertPitch);
      this.invertBtn.blur();
    });
  }

  public showGameOver(orbsCollected: number): void {
    this.gameOverStats.textContent = `Orbs Collected: ${orbsCollected}`;
    this.gameOverOverlay.classList.add('visible');
    this.rollBadge.classList.remove('visible');
  }

  public hideGameOver(): void {
    this.gameOverOverlay.classList.remove('visible');
  }

  public notifyPickup(amount: number): void {
    this.pickupToast.textContent = `+${Math.round(amount)}% Nitro!`;
    this.pickupToast.classList.add('visible');
    if (this.pickupToastTimer) {
      window.clearTimeout(this.pickupToastTimer);
    }
    this.pickupToastTimer = window.setTimeout(() => {
      this.pickupToast.classList.remove('visible');
    }, 900);
  }

  public update(telemetry: FlightTelemetry, orbsCollected: number): void {
    this.speedValue.textContent = String(Math.round(telemetry.speed * 2.2));
    this.altitudeValue.textContent = String(Math.round(telemetry.altitude));
    this.orbsValue.textContent = String(orbsCollected);

    const pct = Math.round(telemetry.nitro);
    this.nitroFill.style.width = `${pct}%`;
    this.nitroPercent.textContent = pct > 0 ? `${pct}%` : 'EMPTY — Fly into Orbs!';
    this.nitroContainer.classList.toggle('active', telemetry.isTuckDiving);
    this.nitroContainer.classList.toggle('empty', telemetry.nitro <= 0 || telemetry.nitroDepletedAttempt);

    if (telemetry.isBarrelRolling) {
      this.rollBadge.textContent = 'Barrel Roll!';
      this.rollBadge.classList.add('visible');
    } else if (telemetry.isTuckDiving) {
      this.rollBadge.textContent = 'Supersonic Dive-Glide';
      this.rollBadge.classList.add('visible');
    } else {
      this.rollBadge.classList.remove('visible');
    }
  }
}
