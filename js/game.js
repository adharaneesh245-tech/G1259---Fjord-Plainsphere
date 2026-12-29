(function (global) {
  'use strict';

  const { CONFIG, GameState, StateManager, InputHandler, Renderer } = global.Fjord;
  const M = CONFIG.MACHINE;
  const CHANNELS = CONFIG.CHANNELS;
  const CHANNEL_ORDER = ['N', 'E', 'S', 'W'];

  function shortestAngleDelta(from, to) {
    let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => { });
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(freqStart, freqEnd, duration, type = 'sine', volume = 0.08) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    rotate() {
      this.playTone(320, 410, 0.06, 'sine', 0.035);
    }

    rune() {
      this.playTone(580, 920, 0.14, 'sine', 0.075);
      setTimeout(() => this.playTone(880, 1240, 0.12, 'sine', 0.05), 50);
    }

    block() {
      this.playTone(420, 260, 0.1, 'triangle', 0.065);
    }

    pulse() {
      this.playTone(220, 680, 0.34, 'sine', 0.09);
      setTimeout(() => this.playTone(520, 1180, 0.28, 'triangle', 0.05), 60);
    }

    hit() {
      this.playTone(185, 62, 0.24, 'sawtooth', 0.09);
    }

    gameOver() {
      this.playTone(260, 110, 0.4, 'triangle', 0.09);
    }

    pressureWarning() {
      this.playTone(640, 460, 0.09, 'sawtooth', 0.055);
    }
  }

  class Game {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ui = ui;

      this.stateManager = new StateManager(GameState.MENU);
      this.input = new InputHandler();
      this.renderer = new Renderer(canvas);
      this.sfx = new SoundFX();

      // Timing & loop control
      this.rafId = null;
      this.lastTimestamp = 0;
      this.accumulator = 0;
      this.lastDt = CONFIG.FIXED_DT;
      this.fps = 60;
      this.fpsTimer = 0;
      this.fpsFrames = 0;

      // Realm, menu, & progression state
      this.levels = CONFIG.LEVELS;
      this.currentLevel = this._loadSelectedLevel();
      this.menuView = 'home';
      this.time = 0;
      this.score = 0;
      this.runesCollected = 0;
      this.combo = 1;
      this.wave = 1;
      this.lives = M.MAX_LIVES;
      this.victory = false;
      this.constellationsMatched = 0;
      this.pressure = 0;
      this.pressureLocked = false;
      this.skyPortals = [];
      this.constellationReveal = null;
      this.bestScore = this._loadBestScore();
      this.showDebug = false;

      // Central Plainsphere machine state
      this.activeChannel = 'N';
      this.gateAngle = -Math.PI / 2;
      this.targetGateAngle = -Math.PI / 2;
      this.starWheelAngle = 0;
      this.targetStarWheelAngle = 0;
      this.wheelStep = 0;
      this.activeMachine = 0;
      this.starWheelAngle2 = 0;
      this.targetStarWheelAngle2 = 0;
      this.wheelStep2 = 0;
      this.constellationIndex = 0;
      this.constellationsMatched = 0;
      this.currentConstellation = CONFIG.CONSTELLATIONS[0];
      this.secondaryConstellation = CONFIG.CONSTELLATIONS[2];
      this.unlockedLevel = this._loadUnlockedLevel();
      this.victory = false;
      this.isConstellationAligned = false;
      this.constellationReveal = null;
      this.skyPortals = [];
      this.pressure = 0;
      this.pressureWarnTimer = 0;
      this.pressureLocked = false;
      this.rotationCooldown = 0;
      this.impactFlash = 0;
      this.invulnTimer = 0;
      this.pulseCharge = 0;
      this.pulseActive = false;
      this.pulseTimer = 0;
      this.pulseRadius = 0;
      this.pulseAlpha = 0;

      // Dynamic fjord channel simulation
      this.flowSpeed = this.currentLevel.flowSpeed;
      this.spawnTimer = 0.9;
      this.objects = [];
      this.particles = [];
      this.floatingTexts = [];
      this.channelAlerts = { N: null, E: null, S: null, W: null };

      // Camera shake
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;

      this._onResize = () => this.renderer.resize();
      this._onCanvasPointerDown = this._onCanvasPointerDown.bind(this);
      this._loop = this._loop.bind(this);

      this._registerStates();
      this._renderLevelCards();
      this._bindUI();
      this._syncUI();
    }

    _getChannelById(id) {
      return CHANNELS.find((ch) => ch.id === id) || CHANNELS[0];
    }

    _loadSelectedLevel() {
      const fallback = this.levels[0];
      try {
        const savedId = localStorage.getItem(CONFIG.LEVEL_STORAGE_KEY);
        return this.levels.find((lvl) => lvl.id === savedId) || fallback;
      } catch {
        return fallback;
      }
    }

    _saveSelectedLevel(levelId) {
      try {
        localStorage.setItem(CONFIG.LEVEL_STORAGE_KEY, levelId);
      } catch {
        // Ignore storage errors
      }
    }

    _loadUnlockedLevel() {
      try {
        const raw = localStorage.getItem('fjord_plainsphere_unlocked_v1');
        const val = parseInt(raw, 10);
        return Number.isFinite(val) && val >= 1 ? val : 1;
      } catch (_) {
        return 1;
      }
    }

    _loadBestScore() {
      try {
        const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
        const parsed = parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore(val) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY, String(val));
      } catch {
        // Ignore storage errors
      }
    }

    selectLevel(levelId) {
      const found = this.levels.find((lvl) => lvl.id === levelId);
      if (!found) return;
      this.currentLevel = found;
      this._saveSelectedLevel(found.id);
      this.flowSpeed = found.flowSpeed;
      this._updateLevelCardsSelection();
      this._syncMenuMeta();
    }

    setMenuView(view) {
      this.menuView = view;
      if (this.ui.exitMessage && view === 'exit') {
        this.ui.exitMessage.textContent =
          'Your best score is safely saved locally. You can close this browser tab anytime, or return to the central plainsphere.';
      }
      this._syncMenuViews();
    }

    _renderLevelCards() {
      const grid = this.ui.levelGrid;
      if (!grid) return;
      grid.innerHTML = '';

      for (const lvl of this.levels) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'level-card';
        card.dataset.levelId = lvl.id;
        card.setAttribute('role', 'radio');

        const skyGrad = `linear-gradient(180deg, ${lvl.palette.skyTop} 0%, ${lvl.palette.skyMid} 55%, ${lvl.palette.skyHorizon} 100%)`;
        const ridgeColor = lvl.palette.cliffTop;

        card.innerHTML = `
          <div class="level-preview" style="background: ${skyGrad};">
            <span class="level-preview-badge">${lvl.tag}</span>
            <div class="level-preview-ridge" style="background: ${ridgeColor};"></div>
          </div>
          <div class="level-card-header">
            <h3 class="level-card-title">${lvl.name}</h3>
            <span class="level-card-num">${lvl.roman}</span>
          </div>
          <p class="level-card-desc">${lvl.description}</p>
          <div class="level-card-meta">
            <span>Pace: ${lvl.difficulty}</span>
            <span class="level-card-mult">${lvl.scoreMult.toFixed(2).replace(/\.00$/, '')}x Score</span>
          </div>
        `;

        card.addEventListener('click', () => {
          this.sfx.unlock();
          this.sfx.playTone(460, 620, 0.08, 'sine', 0.04);
          this.selectLevel(lvl.id);
        });

        card.addEventListener('dblclick', () => {
          this.selectLevel(lvl.id);
          this.startGame();
        });

        grid.appendChild(card);
      }

      this._updateLevelCardsSelection();
    }

    _updateLevelCardsSelection() {
      const grid = this.ui.levelGrid;
      if (!grid) return;
      const buttons = grid.querySelectorAll('.level-card');
      for (const btn of buttons) {
        const isSelected = btn.dataset.levelId === this.currentLevel.id;
        btn.classList.toggle('selected', isSelected);
        btn.setAttribute('aria-checked', String(isSelected));
      }
    }

    _syncMenuViews() {
      const { ui } = this;
      if (ui.menuViewHome) ui.menuViewHome.hidden = this.menuView !== 'home';
      if (ui.menuViewInstructions) ui.menuViewInstructions.hidden = this.menuView !== 'instructions';
      if (ui.menuViewLevels) ui.menuViewLevels.hidden = this.menuView !== 'levels';
      if (ui.menuViewExit) ui.menuViewExit.hidden = this.menuView !== 'exit';
    }

    _syncMenuMeta() {
      const { ui } = this;
      if (ui.menuSelectedLevel) {
        ui.menuSelectedLevel.textContent = `${this.currentLevel.roman} · ${this.currentLevel.name}`;
      }
      if (ui.menuSelectedTag) {
        ui.menuSelectedTag.textContent = this.currentLevel.tag;
      }
      if (ui.hudLevel) {
        ui.hudLevel.textContent = this.currentLevel.name;
      }
    }

    handleExitConfirm() {
      window.close();
      if (this.ui.exitMessage) {
        this.ui.exitMessage.textContent =
          'Your browser prevents scripts from closing tabs automatically. You may safely close this tab now, or click Return to Menu.';
      }
    }

    _registerStates() {
      this.stateManager.register(GameState.MENU, {
        onEnter: () => {
          this.menuView = 'home';
          this.objects = [];
          this.particles = [];
          this.floatingTexts = [];
          this.pulseActive = false;
          this.channelAlerts = { N: null, E: null, S: null, W: null };
          this.input.clearOneShots();
        },
      });

      this.stateManager.register(GameState.PLAYING, {
        onEnter: (prevState) => {
          this.sfx.unlock();
          if (prevState === GameState.MENU || prevState === GameState.GAME_OVER) {
            this.resetRun();
          }
          this.input.clearOneShots();
        },
      });

      this.stateManager.register(GameState.PAUSED, {
        onEnter: () => {
          this.input.clearOneShots();
        },
      });

      this.stateManager.register(GameState.GAME_OVER, {
        onEnter: () => {
          const finalScore = Math.floor(this.score);
          if (finalScore > this.bestScore) {
            this.bestScore = finalScore;
            this._saveBestScore(this.bestScore);
          }
          this.sfx.gameOver();
          this.input.clearOneShots();
        },
      });

      this.stateManager.onChange(() => this._syncUI());
    }

    _bindUI() {
      const { ui } = this;
      const clickPlay = () => this.startGame();

      if (ui.btnPlay) ui.btnPlay.addEventListener('click', clickPlay);
      if (ui.btnInstructionsPlay) ui.btnInstructionsPlay.addEventListener('click', clickPlay);
      if (ui.btnLevelsPlay) ui.btnLevelsPlay.addEventListener('click', clickPlay);

      if (ui.btnInstructions) {
        ui.btnInstructions.addEventListener('click', () => {
          this.sfx.unlock();
          this.setMenuView('instructions');
        });
      }
      if (ui.btnLevels) {
        ui.btnLevels.addEventListener('click', () => {
          this.sfx.unlock();
          this.setMenuView('levels');
        });
      }
      if (ui.btnExit) {
        ui.btnExit.addEventListener('click', () => {
          this.sfx.unlock();
          this.setMenuView('exit');
        });
      }
      if (ui.btnInstructionsBack) ui.btnInstructionsBack.addEventListener('click', () => this.setMenuView('home'));
      if (ui.btnLevelsBack) ui.btnLevelsBack.addEventListener('click', () => this.setMenuView('home'));
      if (ui.btnExitCancel) ui.btnExitCancel.addEventListener('click', () => this.setMenuView('home'));
      if (ui.btnExitConfirm) ui.btnExitConfirm.addEventListener('click', () => this.handleExitConfirm());

      if (ui.btnResume) ui.btnResume.addEventListener('click', () => this.resumeGame());
      if (ui.btnRestartPaused) ui.btnRestartPaused.addEventListener('click', () => this.restartGame());
      if (ui.btnMenuPaused) ui.btnMenuPaused.addEventListener('click', () => this.returnToMenu());
      if (ui.btnRetry) ui.btnRetry.addEventListener('click', () => this.restartGame());
      if (ui.btnMenuOver) ui.btnMenuOver.addEventListener('click', () => this.returnToMenu());
      if (ui.btnPause) ui.btnPause.addEventListener('click', () => this.togglePause());
      if (ui.btnDebug) ui.btnDebug.addEventListener('click', () => this.toggleDebug());
      if (ui.btnMute) ui.btnMute.addEventListener('click', () => this.toggleMute());

      // On-screen Player Channel Controls
      for (const dir of CHANNEL_ORDER) {
        const btn = ui[`ctrl${dir}`];
        if (btn) {
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            this.sfx.unlock();
            this.input.requestDirection(dir);
          });
        }
      }

      if (ui.btnPulse) {
        ui.btnPulse.addEventListener('click', () => {
          this.sfx.unlock();
          this.input.requestPulse();
        });
      }

      this.canvas.addEventListener('pointerdown', this._onCanvasPointerDown);
    }

    _onCanvasPointerDown(event) {
      if (!this.stateManager.is(GameState.PLAYING)) return;
      this.sfx.unlock();

      // Clicking on the star-wheel ring rotates it anticlockwise (left half) or clockwise (right half)
      const rect = this.canvas.getBoundingClientRect();
      const vx = (event.clientX - rect.left - this.renderer.offsetX) / this.renderer.scale;
      const vy = (event.clientY - rect.top - this.renderer.offsetY) / this.renderer.scale;
      const dx = vx - M.CENTER_X;
      const dy = vy - M.CENTER_Y;
      const dist = Math.hypot(dx, dy);

      // In Level 2+, clicking the secondary Plainsphere machine selects & rotates it
      if (this.currentLevel && this.currentLevel.index >= 2) {
        const dx2 = vx - (M.CENTER_X + 270);
        const dist2 = Math.hypot(dx2, dy);
        if (dist2 <= M.BASIN_RADIUS * 0.72) {
          this.activeMachine = 1;
          this.input.stepQueue = dx2 >= 0 ? 1 : -1;
          return;
        }
      }

      if (dist >= 28 && dist <= M.BASIN_RADIUS) {
        this.activeMachine = 0;
        this.input.stepQueue = dx >= 0 ? 1 : -1;
        return;
      }

      const dir = this.renderer.screenToChannel(event.clientX, event.clientY);
      if (dir) {
        this.input.requestDirection(dir);
      } else if (this.pulseCharge >= M.PULSE_MAX_CHARGE) {
        this.input.requestPulse();
      }
    }

    start() {
      this.input.attach();
      window.addEventListener('resize', this._onResize);
      this.renderer.resize();

      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this._loop);
    }

    destroy() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.input.detach();
      this.canvas.removeEventListener('pointerdown', this._onCanvasPointerDown);
      window.removeEventListener('resize', this._onResize);
    }

    startGame() {
      this.stateManager.setState(GameState.PLAYING);
    }

    resumeGame() {
      if (this.stateManager.is(GameState.PAUSED)) {
        this.stateManager.setState(GameState.PLAYING);
      }
    }

    togglePause() {
      if (this.stateManager.is(GameState.PLAYING)) {
        this.stateManager.setState(GameState.PAUSED);
      } else if (this.stateManager.is(GameState.PAUSED)) {
        this.stateManager.setState(GameState.PLAYING);
      }
    }

    restartGame() {
      this.resetRun();
      if (this.stateManager.is(GameState.PLAYING)) {
        this._syncUI();
      } else {
        this.stateManager.setState(GameState.PLAYING);
      }
    }

    returnToMenu() {
      this.resetRun();
      this.stateManager.setState(GameState.MENU);
    }

    toggleDebug() {
      this.showDebug = !this.showDebug;
      if (this.ui.btnDebug) {
        this.ui.btnDebug.setAttribute('aria-pressed', String(this.showDebug));
      }
    }

    toggleMute() {
      const muted = this.sfx.toggleMute();
      if (this.ui.btnMute) {
        this.ui.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
        this.ui.btnMute.setAttribute('aria-pressed', String(muted));
      }
    }

    resetRun() {
      this.score = 0;
      this.runesCollected = 0;
      this.combo = 1;
      this.wave = 1;
      this.lives = M.MAX_LIVES;
      this.victory = false;
      this.constellationsMatched = 0;
      this.pressure = 0;
      this.pressureLocked = false;
      this.skyPortals = [];
      this.constellationReveal = null;
      this.activeChannel = 'N';
      this.gateAngle = -Math.PI / 2;
      this.targetGateAngle = -Math.PI / 2;
      this.invulnTimer = 0;
      this.pulseCharge = 0;
      this.pulseActive = false;
      this.pulseTimer = 0;
      this.pulseRadius = 0;
      this.pulseAlpha = 0;
      this.flowSpeed = this.currentLevel.flowSpeed;
      this.spawnTimer = 0.65;
      this.objects = [];
      this.particles = [];
      this.floatingTexts = [];
      this.channelAlerts = { N: null, E: null, S: null, W: null };
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this._updateLivesHUD();
      this._updateLiveHUD();
    }

    alignToChannel(dir) {
      if (dir === this.activeChannel) return;
      this.activeChannel = dir;
      this.targetGateAngle = this._getChannelById(dir).angle;
      this.sfx.rotate();
    }

    triggerPulse() {
      if (this.pulseCharge < M.PULSE_MAX_CHARGE || this.pulseActive) return;
      this.pulseCharge = 0;
      this.pulseActive = true;
      this.pulseTimer = 0;
      this.pulseRadius = M.CORE_RADIUS;
      this.pulseAlpha = 1;
      this.shakeMag = 9;
      this.sfx.pulse();

      // Clear every hazard and harvest every rune inside all 4 narrow fjord channels!
      for (const obj of this.objects) {
        const x = M.CENTER_X + obj.channel.dx * obj.dist;
        const y = M.CENTER_Y + obj.channel.dy * obj.dist;
        if (obj.type === 'rune') {
          this._harvestRune(obj, x, y, true);
        } else {
          const pts = Math.round(CONFIG.BLOCK_SCORE * this.currentLevel.scoreMult);
          this.score += pts;
          this._spawnBurst(x, y, '#b6f2ff', 14, 210);
          this._spawnFloatingText(x, y - 10, `+${pts}`, '#bcefff');
        }
      }
      this.objects = [];
      this._spawnBurst(M.CENTER_X, M.CENTER_Y, '#9efcff', 28, 280);
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const frameDt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_FRAME_DT);
      this.lastDt = frameDt;

      this.fpsFrames += 1;
      this.fpsTimer += frameDt;
      if (this.fpsTimer >= 0.4) {
        this.fps = this.fpsFrames / this.fpsTimer;
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      this._handleGlobalInput();

      this.accumulator += frameDt;
      while (this.accumulator >= CONFIG.FIXED_DT) {
        this._fixedUpdate(CONFIG.FIXED_DT);
        this.accumulator -= CONFIG.FIXED_DT;
      }

      this.renderer.render(this._buildRenderWorld());

      if (this.stateManager.is(GameState.PLAYING)) {
        this._updateLiveHUD();
      }

      this.rafId = requestAnimationFrame(this._loop);
    }

    _handleGlobalInput() {
      if (this.input.consumeDebugToggle()) {
        this.toggleDebug();
      }
      if (this.input.consumeMuteToggle()) {
        this.toggleMute();
      }
      if (this.input.consumePause()) {
        if (this.stateManager.is(GameState.MENU) && this.menuView !== 'home') {
          this.setMenuView('home');
        } else {
          this.togglePause();
        }
      }
      if (this.input.consumeConfirm()) {
        if (this.stateManager.is(GameState.MENU)) {
          if (this.menuView === 'home' || this.menuView === 'levels' || this.menuView === 'instructions') {
            this.startGame();
          }
        } else if (this.stateManager.is(GameState.GAME_OVER)) {
          this.startGame();
        } else if (this.stateManager.is(GameState.PAUSED)) {
          this.resumeGame();
        }
      }
    }

    _fixedUpdate(dt) {
      this.stateManager.tick(dt);
      const state = this.stateManager.getState();

      if (state === GameState.PAUSED) return;

      this.time += dt;

      if (state === GameState.MENU) {
        // Gentle idle rotation of the central plainsphere gate on the menu backdrop
        this.gateAngle += dt * 0.45;
        const idx = Math.floor(((this.gateAngle + Math.PI * 2 + Math.PI / 4) % (Math.PI * 2)) / (Math.PI / 2));
        this.activeChannel = ['E', 'S', 'W', 'N'][idx];
        return;
      }

      if (state === GameState.GAME_OVER) {
        this._updateShake(dt);
        this._updateParticles(dt);
        this._updateFloatingTexts(dt);
        return;
      }

      // --- PLAYING state ---
      // Read player direction / relative rotation / pulse inputs
      const dir = this.input.consumeDirection();
      const step = this.input.consumeStep();

      if ((dir && dir !== this.activeChannel) || step !== 0) {
        if (this.pressureLocked || this.pressure >= 98) {
          this.pressureLocked = true;
          this.sfx.pressureWarning();
          this._spawnFloatingText(M.CENTER_X, M.CENTER_Y - 95, 'OVERPRESSURE - COOLING', '#ff7b7b');
        } else {
          const isTutorial = this.currentLevel && this.currentLevel.index === 1;
          const controlledGain = isTutorial
            ? (this.rotationCooldown <= 0 ? 4 : 8)
            : (this.rotationCooldown <= 0 ? 6 : 12);
          this.rotationCooldown = 0.45;

          if (dir) {
            if (dir !== this.activeChannel) {
              this.pressure = Math.min(100, this.pressure + controlledGain);
            }
            this.alignToChannel(dir);
          }

          if (step !== 0) {
            const curIdx = CHANNEL_ORDER.indexOf(this.activeChannel);
            const nextIdx = (curIdx + step + 4) % 4;
            this.alignToChannel(CHANNEL_ORDER[nextIdx]);
            if (this.currentLevel && this.currentLevel.index >= 2 && this.activeMachine === 1) {
              this.targetStarWheelAngle2 += step * (Math.PI / 2);
              this.wheelStep2 = ((Math.round(this.targetStarWheelAngle2 / (Math.PI / 2)) % 4) + 4) % 4;
            } else {
              this.targetStarWheelAngle += step * (Math.PI / 2);
              this.wheelStep = ((Math.round(this.targetStarWheelAngle / (Math.PI / 2)) % 4) + 4) % 4;
            }
            this.isConstellationAligned = false;
            this.pressure = Math.min(100, this.pressure + controlledGain);
          }

          if (this.pressure >= 98) {
            this.pressureLocked = true;
          }
        }
      }

      if (this.input.consumePulse()) {
        this.triggerPulse();
      }

      // Smoothly interpolate the rotating Plainsphere gate and star wheels
      const delta = shortestAngleDelta(this.gateAngle, this.targetGateAngle);
      this.gateAngle += delta * Math.min(1, M.ROTATE_SMOOTH * dt);
      this.starWheelAngle += (this.targetStarWheelAngle - this.starWheelAngle) * Math.min(1, M.ROTATE_SMOOTH * dt);
      this.starWheelAngle2 += (this.targetStarWheelAngle2 - this.starWheelAngle2) * Math.min(1, M.ROTATE_SMOOTH * dt);
      this.rotationCooldown = Math.max(0, this.rotationCooldown - dt);
      const ventRate = this.currentLevel && this.currentLevel.index === 1 ? 14 : 10;
      this.pressure = Math.max(0, this.pressure - ventRate * dt);
      if (this.pressureLocked && this.pressure <= 70) {
        this.pressureLocked = false;
      }

      if (this.pressure >= 75) {
        this.pressureWarnTimer -= dt;
        if (this.pressureWarnTimer <= 0) {
          this.sfx.pressureWarning();
          this.pressureWarnTimer = this.pressure >= 90 ? 0.32 : 0.55;
        }
      } else {
        this.pressureWarnTimer = 0;
      }

      // Check whether the rotating star-wheel mask matches the required constellation position
      this._checkStarAlignment();

      if (this.constellationReveal) {
        this.constellationReveal.timer += dt;
        if (this.constellationReveal.timer >= this.constellationReveal.duration) {
          this.constellationReveal = null;
        }
      }

      if (this.skyPortals.length > 0) {
        for (const p of this.skyPortals) {
          p.timer += dt;
        }
        this.skyPortals = this.skyPortals.filter((p) => p.timer < p.duration);
      }

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
      if (this.impactFlash > 0) {
        this.impactFlash = Math.max(0, this.impactFlash - dt * 2.6);
      }

      // Expand active resonance pulse shockwave
      if (this.pulseActive) {
        this.pulseTimer += dt;
        const p = this.pulseTimer / M.PULSE_DURATION;
        this.pulseRadius = M.CORE_RADIUS + p * 560;
        this.pulseAlpha = Math.max(0, 1 - p);
        if (p >= 1) {
          this.pulseActive = false;
        }
      }

      // Spawn incoming objects along the 4 narrow fjord channels
      this._updateSpawner(dt);
      this._updateObjects(dt);
      this._updateChannelAlerts();
      this._updateParticles(dt);
      this._updateFloatingTexts(dt);
      this._updateShake(dt);
    }

    _updateSpawner(dt) {
      const lvl = this.currentLevel;
      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;

      const ch = CHANNELS[Math.floor(Math.random() * CHANNELS.length)];
      const isHazard = Math.random() < lvl.hazardChance;
      const startDist = Math.min(ch.length + M.BASIN_RADIUS - 28, ch.id === 'E' || ch.id === 'W' ? 560 : 340);

      const sizes = [
        { name: 'small', radius: 12, speedMult: 1.22 },
        { name: 'medium', radius: 18, speedMult: 1.0 },
        { name: 'large', radius: 25, speedMult: 0.8 },
      ];
      const patterns = ['steady', 'surge', 'weave'];
      const sizeSpec = sizes[Math.floor(Math.random() * sizes.length)];
      const pattern = patterns[Math.floor(Math.random() * patterns.length)];

      const isL3 = lvl.index >= 3;
      const speedBoost = isL3 ? 1.28 : 1.0;

      this.objects.push({
        type: isHazard ? 'hazard' : 'rune',
        channel: ch,
        dist: startDist,
        speed: this.flowSpeed * (isHazard ? sizeSpec.speedMult * speedBoost : 0.94),
        radius: isHazard ? sizeSpec.radius : 15,
        size: isHazard ? sizeSpec.name : 'medium',
        pattern: isHazard ? pattern : 'steady',
        lateralOffset: 0,
        phase: Math.random() * Math.PI * 2,
      });

      const interval = Math.max(
        lvl.minSpawnInterval,
        lvl.spawnInterval - (this.wave - 1) * 0.08
      );
      this.spawnTimer = interval * (0.82 + Math.random() * 0.34);
    }

    _updateObjects(dt) {
      for (let i = this.objects.length - 1; i >= 0; i--) {
        const obj = this.objects[i];
        let moveSpeed = obj.speed;
        if (obj.pattern === 'surge') {
          moveSpeed *= 1 + 0.45 * Math.sin(this.time * 4.5 + obj.phase);
        } else if (obj.pattern === 'weave') {
          obj.lateralOffset = Math.sin(this.time * 3.2 + obj.phase) * 14;
        }
        obj.dist -= moveSpeed * dt;

        // Proximity warning when an unblocked iceberg approaches the Plainsphere rig
        obj.warning =
          obj.type === 'hazard' &&
          obj.channel.id !== this.activeChannel &&
          obj.dist <= M.GATE_RADIUS + 55 &&
          obj.dist > M.GATE_RADIUS + 8;

        // Check gate interception radius
        if (obj.dist <= M.GATE_RADIUS + 8 && obj.dist >= M.GATE_RADIUS - 16) {
          const isAligned = obj.channel.id === this.activeChannel;
          if (isAligned) {
            const x = M.CENTER_X + obj.channel.dx * M.GATE_RADIUS;
            const y = M.CENTER_Y + obj.channel.dy * M.GATE_RADIUS;

            if (obj.type === 'rune') {
              this._harvestRune(obj, x, y, false);
            } else {
              const pts = Math.round(CONFIG.BLOCK_SCORE * this.currentLevel.scoreMult);
              this.score += pts;
              this.pulseCharge = Math.min(M.PULSE_MAX_CHARGE, this.pulseCharge + M.PULSE_PER_BLOCK);
              this.sfx.block();
              this._spawnBurst(x, y, '#b2f0ff', 14, 190);
              this._spawnFloatingText(x, y - 14, `+${pts}`, '#c9f3ff');
              this.shakeMag = Math.max(this.shakeMag, 3.2);
            }

            this.objects.splice(i, 1);
            continue;
          }
        }

        // Sprite-to-rig collision detection (iceberg sprite vs Plainsphere core rig)
        const lat = obj.lateralOffset || 0;
        const ix = M.CENTER_X + obj.channel.dx * obj.dist - obj.channel.dy * lat;
        const iy = M.CENTER_Y + obj.channel.dy * obj.dist + obj.channel.dx * lat;
        const distToCore = Math.hypot(ix - M.CENTER_X, iy - M.CENTER_Y);

        if (distToCore <= M.CORE_RADIUS + obj.radius) {
          if (obj.type === 'hazard') {
            if (this.invulnTimer <= 0) {
              this.impactFlash = 1.0;
              this._spawnFloatingText(ix, iy - 18, this.lives <= 1 ? 'CORE BREACHED!' : 'ICEBERG IMPACT!', '#ff6b81');
              this._damageCore(ix, iy);
            } else {
              this._spawnBurst(ix, iy, '#b6f0ff', 10, 140);
            }
          } else {
            // Missed amber rune fades gently and resets combo
            this.combo = 1;
            this._spawnBurst(ix, iy, 'rgba(247, 190, 109, 0.7)', 6, 80);
          }

          this.objects.splice(i, 1);
        }
      }
    }

    _harvestRune(obj, x, y, fromPulse) {
      const pts = Math.round(CONFIG.RUNE_SCORE * this.currentLevel.scoreMult * this.combo);
      this.score += pts;
      this.runesCollected += 1;
      if (!fromPulse) {
        this.combo = Math.min(5, this.combo + 1);
        this.pulseCharge = Math.min(M.PULSE_MAX_CHARGE, this.pulseCharge + M.PULSE_PER_RUNE);
        this.sfx.rune();
      }
      this._spawnBurst(x, y, '#ffd884', 16, 190);
      this._spawnFloatingText(x, y - 14, `+${pts}`, '#ffe5a8');

      // Advance wave every RUNES_PER_WAVE runes collected
      const newWave = 1 + Math.floor(this.runesCollected / CONFIG.RUNES_PER_WAVE);
      if (newWave > this.wave) {
        this.wave = newWave;
        this.flowSpeed = Math.min(
          this.currentLevel.maxFlowSpeed,
          this.currentLevel.flowSpeed + (this.wave - 1) * this.currentLevel.waveSpeedStep
        );
        this._spawnFloatingText(M.CENTER_X, M.CENTER_Y - 76, `WAVE ${this.wave}`, '#9efcff');
      }
    }

    _damageCore(x, y) {
      this.lives -= 1;
      this.combo = 1;
      this.invulnTimer = M.INVULN_DURATION;
      this.shakeMag = 11;
      this.sfx.hit();
      this._spawnBurst(x, y, '#ff9eb4', 20, 220);
      this._spawnBurst(M.CENTER_X, M.CENTER_Y, '#b6f0ff', 14, 180);
      this._updateLivesHUD();

      if (this.lives <= 0) {
        this.stateManager.setState(GameState.GAME_OVER);
      }
    }

    _updateChannelAlerts() {
      const alerts = { N: null, E: null, S: null, W: null };
      for (const obj of this.objects) {
        const id = obj.channel.id;
        if (obj.type === 'hazard') {
          alerts[id] = 'hazard';
        } else if (alerts[id] !== 'hazard') {
          alerts[id] = 'rune';
        }
      }
      this.channelAlerts = alerts;
    }

    _checkStarAlignment() {
      if (!this.currentConstellation || this.isConstellationAligned) return;

      const isDualMachine = this.currentLevel && this.currentLevel.index >= 2 && this.secondaryConstellation;
      const tol = this.currentLevel && this.currentLevel.index >= 3 ? 0.05 : 0.08;
      let isAligned = false;
      const matched = this.currentConstellation;

      if (isDualMachine) {
        const diff1 = Math.abs(shortestAngleDelta(this.starWheelAngle, this.currentConstellation.targetStep * (Math.PI / 2)));
        const diff2 = Math.abs(shortestAngleDelta(this.starWheelAngle2, this.secondaryConstellation.targetStep * (Math.PI / 2)));
        isAligned =
          this.wheelStep === this.currentConstellation.targetStep &&
          this.wheelStep2 === this.secondaryConstellation.targetStep &&
          diff1 < tol &&
          diff2 < tol;
      } else {
        const targetAngle = this.currentConstellation.targetStep * (Math.PI / 2);
        const angleDiff = Math.abs(shortestAngleDelta(this.starWheelAngle, targetAngle));
        isAligned = this.wheelStep === this.currentConstellation.targetStep && angleDiff < tol;
      }

      if (isAligned) {
        this.isConstellationAligned = true;
        const bonus = Math.round(CONFIG.CONSTELLATION_SCORE * this.combo * this.currentLevel.scoreMult);
        this.score += bonus;
        this.pulseCharge = Math.min(M.PULSE_MAX_CHARGE, this.pulseCharge + 15);
        this.sfx.rune();
        this._spawnFloatingText(M.CENTER_X, M.CENTER_Y - 138, `${matched.name} +${bonus}`, '#ffe89e');
        this._spawnBurst(M.CENTER_X, M.CENTER_Y, '#9cfcff', 18, 170);

        this.constellationReveal = {
          constellation: matched,
          angle: this.starWheelAngle,
          timer: 0,
          duration: 1.35,
        };

        const portalSide = this.constellationIndex % 2 === 0 ? -1 : 1;
        this.skyPortals.push({
          x: M.CENTER_X + portalSide * (240 + Math.random() * 140),
          y: 105 + Math.random() * 55,
          maxRadius: 64,
          timer: 0,
          duration: 3.2,
        });

        this.constellationIndex = (this.constellationIndex + 1) % CONFIG.CONSTELLATIONS.length;
        this.constellationsMatched += 1;
        if (matched === this.secondaryConstellation) {
          this.secondaryConstellation = CONFIG.CONSTELLATIONS[(this.constellationIndex + 2) % CONFIG.CONSTELLATIONS.length];
        } else {
          this.currentConstellation = CONFIG.CONSTELLATIONS[this.constellationIndex];
        }
        this.isConstellationAligned = false;

        if (this.currentLevel && this.currentLevel.index === 1 && this.constellationsMatched >= 3) {
          this.unlockedLevel = Math.max(this.unlockedLevel, 2);
          try {
            localStorage.setItem('fjord_plainsphere_unlocked_v1', String(this.unlockedLevel));
          } catch (_) {}
          this.victory = true;
          this.stateManager.setState(GameState.GAME_OVER);
        } else if (this.currentLevel && this.currentLevel.index === 2 && this.constellationsMatched >= 3) {
          this.unlockedLevel = Math.max(this.unlockedLevel, 3);
          try {
            localStorage.setItem('fjord_plainsphere_unlocked_v1', String(this.unlockedLevel));
          } catch (_) {}
          this.victory = true;
          this.stateManager.setState(GameState.GAME_OVER);
        } else if (this.currentLevel && this.currentLevel.index >= 3 && this.constellationsMatched >= 5) {
          this.victory = true;
          this._spawnBurst(M.CENTER_X, M.CENTER_Y, '#ffe89e', 42, 320);
          this._spawnBurst(M.CENTER_X, M.CENTER_Y, '#38d6ff', 36, 260);
          this.stateManager.setState(GameState.GAME_OVER);
        }
        this._syncUI();
      }
    }

    _spawnBurst(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.85);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          size: 2.2 + Math.random() * 3.6,
          life: 0.3 + Math.random() * 0.32,
          maxLife: 0.62,
          color,
        });
      }
    }

    _spawnFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 0.72,
        maxLife: 0.72,
      });
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.max(0, 1 - dt * 3);
        pt.vy *= Math.max(0, 1 - dt * 3);
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    _updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const item = this.floatingTexts[i];
        item.y -= 44 * dt;
        item.life -= dt;
        if (item.life <= 0) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }

    _updateShake(dt) {
      if (this.shakeMag > 0.1) {
        this.shakeX = (Math.random() * 2 - 1) * this.shakeMag;
        this.shakeY = (Math.random() * 2 - 1) * this.shakeMag;
        this.shakeMag *= Math.max(0, 1 - dt * 11);
      } else {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }

    _buildRenderWorld() {
      const lvl = this.currentLevel;
      return {
        state: this.stateManager.getState(),
        levelName: lvl.name,
        palette: lvl.palette,
        snowCount: lvl.snowCount,
        snowWind: lvl.snowWind,
        snowSpeed: lvl.snowSpeed,
        time: this.time,
        fps: this.fps,
        lastDt: this.lastDt,
        showDebug: this.showDebug,
        shakeX: this.shakeX,
        shakeY: this.shakeY,
        wave: this.wave,
        flowSpeed: this.flowSpeed,
        activeChannel: this.activeChannel,
        gateAngle: this.gateAngle,
        invulnTimer: this.invulnTimer,
        pulseCharge: this.pulseCharge,
        pulseActive: this.pulseActive,
        pulseRadius: this.pulseRadius,
        pulseAlpha: this.pulseAlpha,
        channelAlerts: this.channelAlerts,
        objects: this.objects,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
      };
    }

    _syncUI() {
      const state = this.stateManager.getState();
      const { ui } = this;

      if (ui.stateBadge) {
        ui.stateBadge.textContent = state;
        ui.stateBadge.dataset.state = state;
      }

      if (ui.overlayMenu) ui.overlayMenu.hidden = state !== GameState.MENU;
      if (state === GameState.MENU) {
        this._syncMenuViews();
      }
      this._syncMenuMeta();
      if (ui.overlayPaused) ui.overlayPaused.hidden = state !== GameState.PAUSED;
      if (ui.overlayGameOver) {
        ui.overlayGameOver.hidden = state !== GameState.GAME_OVER;
        const titleEl = ui.overlayGameOver.querySelector('h2');
        if (titleEl) {
          if (this.victory) {
            titleEl.textContent =
              this.currentLevel.index >= 3
                ? 'LEVEL 3 COMPLETE! VICTORY!'
                : `LEVEL ${this.currentLevel.index} COMPLETE! (LEVEL ${this.currentLevel.index + 1} UNLOCKED)`;
          } else {
            titleEl.textContent = 'CORE SHATTERED';
          }
        }
      }
      if (ui.hudOverlay) {
        ui.hudOverlay.hidden = state !== GameState.PLAYING && state !== GameState.PAUSED;
      }
      if (ui.btnPause) {
        ui.btnPause.hidden = state !== GameState.PLAYING && state !== GameState.PAUSED;
        ui.btnPause.textContent = state === GameState.PAUSED ? 'RESUME' : 'PAUSE';
      }

      if (ui.menuBest) ui.menuBest.textContent = String(this.bestScore);
      if (ui.finalScore) ui.finalScore.textContent = String(Math.floor(this.score));
      if (ui.finalRunes) ui.finalRunes.textContent = String(this.runesCollected);
      if (ui.finalBest) ui.finalBest.textContent = String(this.bestScore);

      this._updateLiveHUD();
      this._updateLivesHUD();
    }

    _updateLiveHUD() {
      const { ui } = this;
      if (ui.hudScore) ui.hudScore.textContent = String(Math.floor(this.score));
      if (ui.hudRunes) ui.hudRunes.textContent = String(this.runesCollected);
      if (ui.hudCombo) ui.hudCombo.textContent = `x${this.combo}`;
      if (ui.hudBest) {
        ui.hudBest.textContent = String(Math.max(this.bestScore, Math.floor(this.score)));
      }
      if (ui.hudWave) ui.hudWave.textContent = `WAVE ${this.wave}`;
      if (ui.hudFlow) ui.hudFlow.textContent = `FLOW ${Math.round(this.flowSpeed)}`;

      // Pulse meter & button
      const pct = Math.round(Math.min(100, (this.pulseCharge / M.PULSE_MAX_CHARGE) * 100));
      const ready = pct >= 100;
      if (ui.hudPulseFill) {
        ui.hudPulseFill.style.width = `${pct}%`;
        ui.hudPulseFill.classList.toggle('ready', ready);
      }
      if (ui.hudPulseBarWrap) ui.hudPulseBarWrap.setAttribute('aria-valuenow', String(pct));
      if (ui.hudPulsePct) ui.hudPulsePct.textContent = ready ? 'READY!' : `${pct}%`;
      if (ui.btnPulse) {
        ui.btnPulse.disabled = !ready;
        ui.btnPulse.classList.toggle('ready', ready);
      }

      // Highlight active gate & incoming channel warnings
      for (const dir of CHANNEL_ORDER) {
        const ind = ui[`ind${dir}`];
        if (ind) {
          const alert = this.channelAlerts[dir];
          ind.classList.toggle('active', this.activeChannel === dir);
          ind.classList.toggle('warn-hazard', alert === 'hazard');
          ind.classList.toggle('warn-rune', alert === 'rune');
        }
        const ctrl = ui[`ctrl${dir}`];
        if (ctrl) {
          ctrl.classList.toggle('active', this.activeChannel === dir);
        }
      }
    }

    _updateLivesHUD() {
      const container = this.ui.hudLives;
      if (!container) return;
      if (container.children.length !== M.MAX_LIVES) {
        container.innerHTML = '';
        for (let i = 0; i < M.MAX_LIVES; i++) {
          const pip = document.createElement('span');
          pip.className = 'life-pip';
          container.appendChild(pip);
        }
      }
      for (let i = 0; i < container.children.length; i++) {
        container.children[i].classList.toggle('lost', i >= this.lives);
      }
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.Game = Game;
})(window);
