import type { FlightTelemetry } from '../game/FlightController';
import type { LeaderboardEntry } from '../game/LeaderboardApi';
import type { RunStats, ScoreResult } from '../game/Scoring';

export interface HudCallbacks {
  onToggleInvertPitch: (inverted: boolean) => void;
  onSubmitScore: (playerName: string) => Promise<{ savedId: number; rank: number; entries: LeaderboardEntry[] }>;
  onPlayAgain: () => void;
  onToggleLeaderboard: () => void;
}

export interface GameOverSummary {
  reason: string;
  stats: RunStats;
  scoreResult: ScoreResult;
  defaultPlayerName: string;
  entries: LeaderboardEntry[];
}

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly scoreValue: HTMLSpanElement;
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
  private readonly gameOverScore: HTMLDivElement;
  private readonly gameOverBreakdown: HTMLDivElement;
  private readonly scoreForm: HTMLFormElement;
  private readonly nameInput: HTMLInputElement;
  private readonly saveScoreBtn: HTMLButtonElement;
  private readonly skipScoreBtn: HTMLButtonElement;
  private readonly formStatus: HTMLParagraphElement;
  private readonly postSaveActions: HTMLDivElement;
  private readonly playAgainBtn: HTMLButtonElement;
  private readonly gameOverBoardBody: HTMLTableSectionElement;

  private readonly leaderboardModal: HTMLDivElement;
  private readonly modalBoardBody: HTMLTableSectionElement;
  private readonly leaderboardBtn: HTMLButtonElement;
  private readonly closeLeaderboardBtn: HTMLButtonElement;
  private readonly invertBtn: HTMLButtonElement;

  private invertPitch = true;
  private pickupToastTimer = 0;
  private plasmaEmptyTimer = 0;
  private scoreSubmittedOrSkipped = false;
  private isSubmitting = false;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="reticle" id="reticle"></div>
      <div class="roll-badge" id="roll-badge">Barrel Roll!</div>
      <div class="pickup-toast" id="pickup-toast">+35% Nitro</div>

      <div class="gameover-overlay" id="gameover-overlay">
        <div class="gameover-card">
          <div class="gameover-left">
            <h2>Game Over</h2>
            <p class="gameover-sub" id="gameover-sub">Hiccup splashed into the sea!</p>

            <div class="final-score-box">
              <span class="final-score-label">Final Score</span>
              <div class="final-score-value" id="gameover-score">0</div>
            </div>

            <div class="score-breakdown" id="gameover-breakdown"></div>

            <form class="score-form" id="score-form">
              <label class="score-form-label" for="pilot-name-input">Enter your name for the Leaderboard</label>
              <input
                type="text"
                id="pilot-name-input"
                class="pilot-name-input"
                maxlength="24"
                autocomplete="nickname"
                placeholder="Your Viking name..."
              />
              <div class="score-form-buttons">
                <button type="submit" class="primary-btn" id="save-score-btn">Save Score</button>
                <button type="button" class="secondary-btn" id="skip-score-btn">Skip</button>
              </div>
              <p class="form-status" id="form-status"></p>
            </form>

            <div class="post-save-actions hidden" id="post-save-actions">
              <button type="button" class="primary-btn play-again-btn" id="play-again-btn">Play Again (Enter / Space)</button>
            </div>
          </div>

          <div class="gameover-right">
            <div class="board-header">
              <h3>Top 10 Dragon Riders</h3>
              <span class="board-subtitle">Best Scores</span>
            </div>
            <div class="board-table-wrap">
              <table class="board-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Pilot</th>
                    <th class="num">Score</th>
                    <th class="num">Ships</th>
                  </tr>
                </thead>
                <tbody id="gameover-board-body"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="leaderboard-modal" id="leaderboard-modal">
        <div class="leaderboard-modal-card">
          <div class="board-header">
            <div>
              <h3>Top 10 Dragon Riders</h3>
              <span class="board-subtitle">Flight paused while viewing leaderboard</span>
            </div>
            <button type="button" class="secondary-btn" id="close-leaderboard-btn">Resume (L / Esc)</button>
          </div>
          <div class="board-table-wrap">
            <table class="board-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Pilot</th>
                  <th class="num">Score</th>
                  <th class="num">Ships</th>
                </tr>
              </thead>
              <tbody id="modal-board-body"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="hud-top">
        <div class="hud-title">
          <h1>Dragon Race</h1>
          <p>Phase 3 · Sky Combat &amp; Leaderboard</p>
        </div>
        <div class="hud-telemetry">
          <div class="stat-card stat-card-score">
            <div class="stat-label">Score</div>
            <div class="stat-value"><span id="hud-score">0</span></div>
          </div>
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
          <button type="button" class="hud-btn" id="leaderboard-btn">Leaderboard (L)</button>
          <button type="button" class="hud-btn active" id="invert-pitch-btn">Pitch: Flight Sim (↓ Up)</button>
        </div>
      </div>
    `;

    container.appendChild(this.root);

    this.scoreValue = this.root.querySelector('#hud-score') as HTMLSpanElement;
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
    this.gameOverScore = this.root.querySelector('#gameover-score') as HTMLDivElement;
    this.gameOverBreakdown = this.root.querySelector('#gameover-breakdown') as HTMLDivElement;
    this.scoreForm = this.root.querySelector('#score-form') as HTMLFormElement;
    this.nameInput = this.root.querySelector('#pilot-name-input') as HTMLInputElement;
    this.saveScoreBtn = this.root.querySelector('#save-score-btn') as HTMLButtonElement;
    this.skipScoreBtn = this.root.querySelector('#skip-score-btn') as HTMLButtonElement;
    this.formStatus = this.root.querySelector('#form-status') as HTMLParagraphElement;
    this.postSaveActions = this.root.querySelector('#post-save-actions') as HTMLDivElement;
    this.playAgainBtn = this.root.querySelector('#play-again-btn') as HTMLButtonElement;
    this.gameOverBoardBody = this.root.querySelector('#gameover-board-body') as HTMLTableSectionElement;

    this.leaderboardModal = this.root.querySelector('#leaderboard-modal') as HTMLDivElement;
    this.modalBoardBody = this.root.querySelector('#modal-board-body') as HTMLTableSectionElement;
    this.leaderboardBtn = this.root.querySelector('#leaderboard-btn') as HTMLButtonElement;
    this.closeLeaderboardBtn = this.root.querySelector('#close-leaderboard-btn') as HTMLButtonElement;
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

    this.leaderboardBtn.addEventListener('click', () => {
      callbacks.onToggleLeaderboard();
      this.leaderboardBtn.blur();
    });

    this.closeLeaderboardBtn.addEventListener('click', () => {
      callbacks.onToggleLeaderboard();
      this.closeLeaderboardBtn.blur();
    });

    this.skipScoreBtn.addEventListener('click', () => {
      this.scoreSubmittedOrSkipped = true;
      this.scoreForm.classList.add('hidden');
      this.postSaveActions.classList.remove('hidden');
      this.formStatus.textContent = '';
      this.playAgainBtn.focus();
    });

    this.playAgainBtn.addEventListener('click', () => {
      callbacks.onPlayAgain();
      this.playAgainBtn.blur();
    });

    this.scoreForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (this.isSubmitting || this.scoreSubmittedOrSkipped) return;

      const trimmed = this.nameInput.value.replace(/\s+/g, ' ').trim();
      if (!trimmed) {
        this.formStatus.textContent = 'Please enter your name first.';
        this.formStatus.className = 'form-status error';
        this.nameInput.focus();
        return;
      }

      this.isSubmitting = true;
      this.saveScoreBtn.disabled = true;
      this.skipScoreBtn.disabled = true;
      this.formStatus.textContent = 'Saving score...';
      this.formStatus.className = 'form-status';

      try {
        const result = await callbacks.onSubmitScore(trimmed);
        this.scoreSubmittedOrSkipped = true;
        this.renderLeaderboardRows(this.gameOverBoardBody, result.entries, result.savedId);
        this.scoreForm.classList.add('hidden');
        this.postSaveActions.classList.remove('hidden');

        const statusBanner = document.createElement('p');
        statusBanner.className = 'saved-rank-banner';
        statusBanner.textContent =
          result.rank <= 10
            ? `Saved! You ranked #${result.rank} on the Top 10!`
            : `Score saved! Overall rank: #${result.rank}`;
        const existingBanner = this.postSaveActions.querySelector('.saved-rank-banner');
        if (existingBanner) existingBanner.remove();
        this.postSaveActions.prepend(statusBanner);

        this.playAgainBtn.focus();
      } catch (err) {
        this.formStatus.textContent = err instanceof Error ? err.message : 'Could not save score.';
        this.formStatus.className = 'form-status error';
        this.saveScoreBtn.disabled = false;
        this.skipScoreBtn.disabled = false;
      } finally {
        this.isSubmitting = false;
      }
    });
  }

  public isReadyForQuickRestart(): boolean {
    return this.scoreSubmittedOrSkipped;
  }

  public showGameOver(summary: GameOverSummary): void {
    this.scoreSubmittedOrSkipped = false;
    this.isSubmitting = false;
    this.saveScoreBtn.disabled = false;
    this.skipScoreBtn.disabled = false;

    this.gameOverSub.textContent = summary.reason;
    this.gameOverScore.textContent = summary.scoreResult.totalScore.toLocaleString();
    this.renderBreakdown(summary.stats, summary.scoreResult);
    this.renderLeaderboardRows(this.gameOverBoardBody, summary.entries);

    this.nameInput.value = summary.defaultPlayerName;
    this.formStatus.textContent = '';
    this.formStatus.className = 'form-status';
    this.scoreForm.classList.remove('hidden');
    this.postSaveActions.classList.add('hidden');
    const existingBanner = this.postSaveActions.querySelector('.saved-rank-banner');
    if (existingBanner) existingBanner.remove();

    this.gameOverOverlay.classList.add('visible');
    this.rollBadge.classList.remove('visible');
    this.reticle.classList.add('hidden');

    window.setTimeout(() => {
      this.nameInput.focus();
      this.nameInput.select();
    }, 60);
  }

  public updateGameOverLeaderboard(entries: LeaderboardEntry[]): void {
    this.renderLeaderboardRows(this.gameOverBoardBody, entries);
  }

  public hideGameOver(): void {
    this.gameOverOverlay.classList.remove('visible');
    this.reticle.classList.remove('hidden');
    this.nameInput.blur();
  }

  public showLeaderboardModal(entries: LeaderboardEntry[]): void {
    this.renderLeaderboardRows(this.modalBoardBody, entries);
    this.leaderboardModal.classList.add('visible');
    this.reticle.classList.add('hidden');
  }

  public hideLeaderboardModal(): void {
    this.leaderboardModal.classList.remove('visible');
    this.reticle.classList.remove('hidden');
  }

  private renderBreakdown(stats: RunStats, result: ScoreResult): void {
    const b = result.breakdown;
    const rows: [string, string, number][] = [
      ['Ships Sunk', String(stats.shipsDestroyed), b.shipsPoints],
      ['Ship Hits', `${stats.shotsHit} / ${stats.shotsFired} (${result.accuracyPercent}%)`, b.hitsPoints + b.shotsPoints],
      ['Powerups', `${stats.nitroOrbsCollected} Nitro · ${stats.plasmaOrbsCollected} Plasma`, b.nitroPoints + b.plasmaPoints],
      ['Barrel Rolls', String(stats.barrelRolls), b.barrelRollPoints],
      ['Flight Time', `${Math.floor(stats.survivalSeconds)}s`, b.survivalPoints]
    ];

    if (b.accuracyBonus > 0) {
      rows.push(['Accuracy Bonus', `${result.accuracyPercent}%`, b.accuracyBonus]);
    }

    this.gameOverBreakdown.innerHTML = '';
    for (const [label, detail, pts] of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'breakdown-row';

      const labelEl = document.createElement('span');
      labelEl.className = 'breakdown-label';
      labelEl.textContent = label;

      const detailEl = document.createElement('span');
      detailEl.className = 'breakdown-detail';
      detailEl.textContent = detail;

      const ptsEl = document.createElement('span');
      ptsEl.className = pts >= 0 ? 'breakdown-pts positive' : 'breakdown-pts negative';
      ptsEl.textContent = `${pts >= 0 ? '+' : ''}${pts}`;

      rowEl.append(labelEl, detailEl, ptsEl);
      this.gameOverBreakdown.appendChild(rowEl);
    }
  }

  private renderLeaderboardRows(
    tbody: HTMLTableSectionElement,
    entries: LeaderboardEntry[],
    highlightId?: number
  ): void {
    tbody.innerHTML = '';

    if (entries.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'board-empty';
      td.textContent = 'No scores yet — be the first Dragon Rider on the board!';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    entries.slice(0, 10).forEach((entry, index) => {
      const rank = index + 1;
      const tr = document.createElement('tr');
      if (rank <= 3) tr.classList.add(`rank-${rank}`);
      if (highlightId !== undefined && entry.id === highlightId) {
        tr.classList.add('highlight-row');
      }

      const rankTd = document.createElement('td');
      rankTd.className = 'rank-cell';
      rankTd.textContent = `#${rank}`;

      const nameTd = document.createElement('td');
      nameTd.className = 'pilot-cell';
      nameTd.textContent = entry.playerName;

      const scoreTd = document.createElement('td');
      scoreTd.className = 'num score-cell';
      scoreTd.textContent = entry.score.toLocaleString();

      const shipsTd = document.createElement('td');
      shipsTd.className = 'num';
      shipsTd.textContent = String(entry.shipsDestroyed);

      tr.append(rankTd, nameTd, scoreTd, shipsTd);
      tbody.appendChild(tr);
    });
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
    score: number,
    orbsCollected: number,
    shipsSunk: number,
    plasmaShots: number,
    hasTargetLock: boolean
  ): void {
    this.scoreValue.textContent = score.toLocaleString();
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
