import type { FlightTelemetry } from '../game/FlightController';

export interface HudCallbacks {
  onToggleInvertPitch: (inverted: boolean) => void;
}

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly altitudeValue: HTMLSpanElement;
  private readonly orbsValue: HTMLSpanElement;
  private readonly shipsValue: HTMLSpanElement;
  private readonly nitroFill: HTMLDivElement;
  private readonly nitroPercent: HTMLSpanElement;
  private readonly nitroContainer: HTMLDivElement;
  private readonly plasmaContainer: HTMLDivElement;
  private readonly plasmaPips: HTMLDivElement[];
  private readonly plasmaCountLabel: HTMLSpanElement;
  private readonly pickupToast: HTMLDivElement;
  private readonly rollBadge: HTMLDivElement;
  private readonly reticle: HTMLDivElement;
  private readonly gameOverOverlay: HTMLDivElement;
  private readonly gameOverSub: HTMLParagraphElement;
  private readonly gameOverStats: HTMLParagraphElement;
  private readonly invertBtn: HTMLButtonElement;
  private invertPitch = true;
  private pickupToastTimer = 0;
  private plasmaEmptyTimer = 0;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="reticle" id="reticle"></div>
      <div class="roll-badge" id="roll-badge">Barrel Roll!</div>
      <div class="pickup-toast" id="pickup-toast">+35% Nitro</div>
      <div class="gameover-overlay" id="gameover-overlay">
        <div class="gameover-card">
          <h2>Game Over</h2>
          <p class="gameover-sub" id="gameover-sub">Hiccup splashed into the sea!</p>
          <p class="gameover-stats" id="gameover-stats">Ships Sunk: 0 · Orbs Collected: 0</p>
          <div class="gameover-prompt">Press any key to fly again</div>
        </div>
      </div>
      <div class="hud-top">
        <div class="hud-title">
          <h1>Dragon Race</h1>
          <p>Phase 2 · Sky &amp; Sea Combat</p>
        </div>
        <div class="hud-telemetry">
          <div class="stat-card">
            <div class="stat-label">Ships Sunk</div>
            <div class="stat-value"><span id="hud-ships">0</span></div>
          </div>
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

      <div class="meters-dock">
        <div class="plasma-wrapper" id="plasma-wrapper">
          <div class="nitro-header">
            <span class="nitro-label"><span class="orb-dot plasma-dot"></span>Fire / Plasma <span class="key">Ctrl</span></span>
            <span class="plasma-count" id="plasma-count">3 / 3</span>
          </div>
          <div class="plasma-pips">
            <div class="plasma-pip filled"></div>
            <div class="plasma-pip filled"></div>
            <div class="plasma-pip filled"></div>
          </div>
        </div>

        <div class="nitro-wrapper" id="nitro-wrapper">
          <div class="nitro-header">
            <span class="nitro-label"><span class="orb-dot nitro-dot"></span>Dive-Glide Nitro <span class="key">Shift</span></span>
            <span class="nitro-pct" id="nitro-pct">100%</span>
          </div>
          <div class="nitro-track">
            <div class="nitro-fill" id="nitro-fill"></div>
          </div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="controls-panel">
          <div class="control-item"><span class="key">↓</span> Climb / <span class="key">↑</span> Dive</div>
          <div class="control-item"><span class="key">←</span><span class="key">→</span> Bank &amp; Turn</div>
          <div class="control-item"><span class="key">Q</span><span class="key">E</span> Flip</div>
          <div class="control-item"><span class="key">Space</span> Boost</div>
          <div class="control-item"><span class="key">Shift</span> Dive-Glide</div>
          <div class="control-item"><span class="key">Ctrl</span> Fire Plasma</div>
        </div>
        <div class="hud-actions">
          <button type="button" class="hud-btn active" id="invert-pitch-btn">Pitch: Flight Sim (↓ Up)</button>
        </div>
      </div>
    `;

    container.appendChild(this.root);

    this.speedValue = this.root.querySelector('#hud-speed') as HTMLSpanElement;
    this.altitudeValue = this.root.querySelector('#hud-alt') as HTMLSpanElement;
    this.orbsValue = this.root.querySelector('#hud-orbs') as HTMLSpanElement;
    this.shipsValue = this.root.querySelector('#hud-ships') as HTMLSpanElement;
    this.nitroFill = this.root.querySelector('#nitro-fill') as HTMLDivElement;
    this.nitroPercent = this.root.querySelector('#nitro-pct') as HTMLSpanElement;
    this.nitroContainer = this.root.querySelector('#nitro-wrapper') as HTMLDivElement;
    this.plasmaContainer = this.root.querySelector('#plasma-wrapper') as HTMLDivElement;
    this.plasmaPips = Array.from(this.root.querySelectorAll('.plasma-pip')) as HTMLDivElement[];
    this.plasmaCountLabel = this.root.querySelector('#plasma-count') as HTMLSpanElement;
    this.pickupToast = this.root.querySelector('#pickup-toast') as HTMLDivElement;
    this.rollBadge = this.root.querySelector('#roll-badge') as HTMLDivElement;
    this.reticle = this.root.querySelector('#reticle') as HTMLDivElement;
    this.gameOverOverlay = this.root.querySelector('#gameover-overlay') as HTMLDivElement;
    this.gameOverSub = this.root.querySelector('#gameover-sub') as HTMLParagraphElement;
    this.gameOverStats = this.root.querySelector('#gameover-stats') as HTMLParagraphElement;
    this.invertBtn = this.root.querySelector('#invert-pitch-btn') as HTMLButtonElement;

    this.invertBtn.addEventListener('click', () => {
      this.invertPitch = !this.invertPitch;
      this.invertBtn.classList.toggle('active', this.invertPitch);
      this.invertBtn.textContent = this.invertPitch
        ? 'Pitch: Flight Sim (↓ Up)'
        : 'Pitch: Arcade (↑ Up)';
      callbacks.onToggleInvertPitch(this.invertPitch);
      this.invertBtn.blur();
    });
  }

  public showGameOver(orbsCollected: number, shipsSunk: number, reason: string): void {
    this.gameOverSub.textContent = reason;
    this.gameOverStats.textContent = `Ships Sunk: ${shipsSunk} · Orbs Collected: ${orbsCollected}`;
    this.gameOverOverlay.classList.add('visible');
    this.rollBadge.classList.remove('visible');
    this.reticle.classList.add('hidden');
  }

  public hideGameOver(): void {
    this.gameOverOverlay.classList.remove('visible');
    this.reticle.classList.remove('hidden');
  }

  public notifyEvent(text: string, variant: 'nitro' | 'plasma' | 'combat' = 'combat'): void {
    this.pickupToast.textContent = text;
    this.pickupToast.classList.remove('toast-nitro', 'toast-plasma');
    if (variant === 'nitro') this.pickupToast.classList.add('toast-nitro');
    if (variant === 'plasma') this.pickupToast.classList.add('toast-plasma');
    this.pickupToast.classList.add('visible');
    if (this.pickupToastTimer) {
      window.clearTimeout(this.pickupToastTimer);
    }
    this.pickupToastTimer = window.setTimeout(() => {
      this.pickupToast.classList.remove('visible');
    }, 950);
  }

  public flashPlasmaEmpty(): void {
    this.plasmaContainer.classList.add('empty-flash');
    if (this.plasmaEmptyTimer) {
      window.clearTimeout(this.plasmaEmptyTimer);
    }
    this.plasmaEmptyTimer = window.setTimeout(() => {
      this.plasmaContainer.classList.remove('empty-flash');
    }, 500);
  }

  public update(
    telemetry: FlightTelemetry,
    orbsCollected: number,
    shipsSunk: number,
    plasmaShots: number,
    hasTargetLock: boolean
  ): void {
    this.speedValue.textContent = String(Math.round(telemetry.speed * 2.2));
    this.altitudeValue.textContent = String(Math.round(telemetry.altitude));
    this.orbsValue.textContent = String(orbsCollected);
    this.shipsValue.textContent = String(shipsSunk);

    const pct = Math.round(telemetry.nitro);
    this.nitroFill.style.width = `${pct}%`;
    this.nitroPercent.textContent = pct > 0 ? `${pct}%` : 'EMPTY — Catch Orbs!';
    this.nitroContainer.classList.toggle('active', telemetry.isTuckDiving);
    this.nitroContainer.classList.toggle('empty', telemetry.nitro <= 0 || telemetry.nitroDepletedAttempt);

    this.plasmaCountLabel.textContent = plasmaShots > 0 ? `${plasmaShots} / 3` : 'EMPTY — Catch Orbs!';
    this.plasmaContainer.classList.toggle('empty', plasmaShots <= 0);
    for (let i = 0; i < this.plasmaPips.length; i++) {
      this.plasmaPips[i].classList.toggle('filled', i < plasmaShots);
    }

    this.reticle.classList.toggle('locked', hasTargetLock && plasmaShots > 0);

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
