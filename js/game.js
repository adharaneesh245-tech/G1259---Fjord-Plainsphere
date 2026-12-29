(function (global) {
  'use strict';

  const { CONFIG, GameState, StateManager, InputHandler, Renderer } = global.Fjord;
  const VW = CONFIG.VIRTUAL_WIDTH;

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
        this.ctx.resume().catch(() => {});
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

    jump() {
      this.playTone(250, 480, 0.14, 'triangle', 0.07);
    }

    rune() {
      this.playTone(580, 920, 0.16, 'sine', 0.08);
      setTimeout(() => this.playTone(880, 1240, 0.14, 'sine', 0.05), 55);
    }

    hit() {
      this.playTone(190, 65, 0.24, 'sawtooth', 0.09);
    }

    gameOver() {
      this.playTone(260, 120, 0.38, 'triangle', 0.09);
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

      // World & level state
      this.levels = CONFIG.LEVELS;
      this.currentLevel = this._loadSelectedLevel();
      this.menuView = 'home';
      this.time = 0;
      this.scroll = 0;
      this.scrollSpeed = this.currentLevel.scrollSpeed;
      this.score = 0;
      this.runesCollected = 0;
      this.lives = CONFIG.PLAYER.MAX_LIVES;
      this.bestScore = this._loadBestScore();
      this.showDebug = false;

      // Camera shake
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;

      // Entities
      this.player = this._createPlayer();
      this.runes = [];
      this.hazards = [];
      this.particles = [];
      this.floatingTexts = [];
      this.runeSpawnTimer = 1.1;
      this.hazardSpawnTimer = 1.8;

      this._onResize = () => this.renderer.resize();
      this._loop = this._loop.bind(this);

      this._registerStates();
      this._renderLevelCards();
      this._bindUI();
      this._syncUI();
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

    selectLevel(levelId) {
      const found = this.levels.find((lvl) => lvl.id === levelId);
      if (!found) return;
      this.currentLevel = found;
      this._saveSelectedLevel(found.id);
      if (this.stateManager.is(GameState.MENU)) {
        this.scrollSpeed = found.scrollSpeed * 0.45;
      }
      this._updateLevelCardsSelection();
      this._syncMenuMeta();
    }

    setMenuView(view) {
      this.menuView = view;
      if (this.ui.exitMessage && view === 'exit') {
        this.ui.exitMessage.textContent =
          'Your best score is safely saved locally. You can close this browser tab anytime, or return to the icy plains.';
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
        const ridgeColor = lvl.palette.plainTop;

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

    _createPlayer() {
      const startX = CONFIG.PLAYER.START_X;
      const startY = this.getTerrainY(startX) - CONFIG.PLAYER.RADIUS;
      return {
        x: startX,
        y: startY,
        vx: 0,
        vy: 0,
        radius: CONFIG.PLAYER.RADIUS,
        groundY: startY + CONFIG.PLAYER.RADIUS,
        grounded: true,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        invulnTimer: 0,
        trail: [],
      };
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
        // Ignore storage errors (e.g. private browsing restrictions)
      }
    }

    getTerrainY(screenX) {
      const wx = screenX + this.scroll;
      const amp = this.currentLevel ? this.currentLevel.hillAmp : 26;
      const ripple = this.currentLevel ? this.currentLevel.hillRipple : 11;
      return (
        CONFIG.GROUND_BASE_Y +
        Math.sin(wx * 0.0028) * amp +
        Math.cos(wx * 0.0067) * ripple
      );
    }

    _registerStates() {
      this.stateManager.register(GameState.MENU, {
        onEnter: () => {
          this.menuView = 'home';
          this.scrollSpeed = this.currentLevel.scrollSpeed * 0.45;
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
      if (ui.btnInstructionsBack) {
        ui.btnInstructionsBack.addEventListener('click', () => this.setMenuView('home'));
      }
      if (ui.btnLevelsBack) {
        ui.btnLevelsBack.addEventListener('click', () => this.setMenuView('home'));
      }
      if (ui.btnExitCancel) {
        ui.btnExitCancel.addEventListener('click', () => this.setMenuView('home'));
      }
      if (ui.btnExitConfirm) {
        ui.btnExitConfirm.addEventListener('click', () => this.handleExitConfirm());
      }

      if (ui.btnResume) {
        ui.btnResume.addEventListener('click', () => this.resumeGame());
      }
      if (ui.btnRestartPaused) {
        ui.btnRestartPaused.addEventListener('click', () => this.restartGame());
      }
      if (ui.btnMenuPaused) {
        ui.btnMenuPaused.addEventListener('click', () => this.returnToMenu());
      }
      if (ui.btnRetry) {
        ui.btnRetry.addEventListener('click', () => this.restartGame());
      }
      if (ui.btnMenuOver) {
        ui.btnMenuOver.addEventListener('click', () => this.returnToMenu());
      }
      if (ui.btnPause) {
        ui.btnPause.addEventListener('click', () => this.togglePause());
      }
      if (ui.btnDebug) {
        ui.btnDebug.addEventListener('click', () => this.toggleDebug());
      }
      if (ui.btnMute) {
        ui.btnMute.addEventListener('click', () => this.toggleMute());
      }

      this.input.bindTouchButtons(ui.touchLeft, ui.touchRight, ui.touchJump);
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
      this.scroll = 0;
      this.scrollSpeed = this.currentLevel.scrollSpeed;
      this.score = 0;
      this.runesCollected = 0;
      this.lives = CONFIG.PLAYER.MAX_LIVES;
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.runes = [];
      this.hazards = [];
      this.particles = [];
      this.floatingTexts = [];
      this.runeSpawnTimer = 0.85;
      this.hazardSpawnTimer = 1.65;
      this.player = this._createPlayer();
      this._updateLivesHUD();
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const frameDt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_FRAME_DT);
      this.lastDt = frameDt;

      // Track smoothed FPS
      this.fpsFrames += 1;
      this.fpsTimer += frameDt;
      if (this.fpsTimer >= 0.4) {
        this.fps = this.fpsFrames / this.fpsTimer;
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      // Handle global one-shot inputs
      this._handleGlobalInput();

      // Fixed-timestep simulation update
      this.accumulator += frameDt;
      while (this.accumulator >= CONFIG.FIXED_DT) {
        this._fixedUpdate(CONFIG.FIXED_DT);
        this.accumulator -= CONFIG.FIXED_DT;
      }

      // Render current frame
      this.renderer.render(this._buildRenderWorld());

      // Sync live HUD values when playing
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

      if (state === GameState.PAUSED) {
        return;
      }

      this.time += dt;

      if (state === GameState.MENU) {
        // Keep the fjord landscape gently drifting on the title screen
        this.scroll += this.scrollSpeed * dt;
        const p = this.player;
        p.groundY = this.getTerrainY(p.x);
        p.y = p.groundY - p.radius - 14 + Math.sin(this.time * 2.8) * 10;
        p.rotation += dt * 1.9;
        p.scaleX = 1;
        p.scaleY = 1;
        this._pushTrail(p);
        this._updateParticles(dt);
        return;
      }

      if (state === GameState.GAME_OVER) {
        this.scroll += this.scrollSpeed * 0.14 * dt;
        this._updateShake(dt);
        this._updateParticles(dt);
        this._updateFloatingTexts(dt);
        return;
      }

      // --- PLAYING state simulation ---
      const lvl = this.currentLevel;
      this.scrollSpeed = Math.min(
        lvl.maxScrollSpeed,
        this.scrollSpeed + lvl.scrollAccel * dt
      );
      this.scroll += this.scrollSpeed * dt;
      this.score += this.scrollSpeed * CONFIG.DISTANCE_SCORE_RATE * lvl.scoreMult * dt;

      this._updatePlayer(dt);
      this._updateSpawners(dt);
      this._updateRunes(dt);
      this._updateHazards(dt);
      this._updateParticles(dt);
      this._updateFloatingTexts(dt);
      this._updateShake(dt);
    }

    _updatePlayer(dt) {
      const p = this.player;
      const cfg = CONFIG.PLAYER;

      // Horizontal steering with smooth damping
      const axis = this.input.getHorizontalAxis();
      if (axis !== 0) {
        p.vx += axis * cfg.MOVE_ACCEL * dt;
      } else {
        p.vx *= Math.max(0, 1 - cfg.MOVE_DRAG * dt);
      }
      p.vx = Math.max(-cfg.MOVE_MAX_SPEED, Math.min(cfg.MOVE_MAX_SPEED, p.vx));
      p.x += p.vx * dt;
      p.x = Math.max(cfg.MIN_X, Math.min(cfg.MAX_X, p.x));

      // Jump buffer & coyote time for responsive feel
      if (this.input.consumeJump()) {
        p.jumpBufferTimer = cfg.JUMP_BUFFER_TIME;
      } else {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      }

      if (p.grounded) {
        p.coyoteTimer = cfg.COYOTE_TIME;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }

      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = cfg.JUMP_VELOCITY;
        p.grounded = false;
        p.jumpBufferTimer = 0;
        p.coyoteTimer = 0;
        p.scaleX = 0.84;
        p.scaleY = 1.22;
        this.sfx.jump();
        this._spawnBurst(p.x, p.y + p.radius, '#92f0e0', 10, 130);
      }

      // Gravity and terrain collision
      const wasGrounded = p.grounded;
      p.vy += cfg.GRAVITY * dt;
      p.y += p.vy * dt;

      p.groundY = this.getTerrainY(p.x);
      if (p.y + p.radius >= p.groundY) {
        p.y = p.groundY - p.radius;
        if (!wasGrounded && p.vy > 220) {
          p.scaleX = 1.22;
          p.scaleY = 0.8;
          this._spawnBurst(p.x, p.groundY, '#6fd4be', 6, 90);
        }
        p.vy = 0;
        p.grounded = true;
      } else {
        p.grounded = false;
      }

      // Relax squash-and-stretch back to neutral sphere
      p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
      p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);

      // Roll rotation tracks forward scroll speed + player steering
      p.rotation += ((this.scrollSpeed + p.vx * 0.5) / p.radius) * dt;

      if (p.invulnTimer > 0) {
        p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      }

      this._pushTrail(p);
    }

    _pushTrail(player) {
      player.trail.push({ x: player.x, y: player.y });
      if (player.trail.length > CONFIG.PLAYER.TRAIL_LENGTH) {
        player.trail.shift();
      }
      // Shift trail points backward with world scrolling
      for (let i = 0; i < player.trail.length - 1; i++) {
        player.trail[i].x -= this.scrollSpeed * CONFIG.FIXED_DT * 0.35;
      }
    }

    _updateSpawners(dt) {
      const lvl = this.currentLevel;
      const pace = 1 - Math.min(0.35, (this.scrollSpeed - lvl.scrollSpeed) / 900);

      this.runeSpawnTimer -= dt;
      if (this.runeSpawnTimer <= 0) {
        const spawnX = VW + 80;
        const groundY = this.getTerrainY(spawnX);
        const arcOffset = Math.random() < 0.55 ? 60 + Math.random() * 85 : 38;
        this.runes.push({
          x: spawnX,
          y: groundY - arcOffset,
          radius: 15,
          phase: Math.random() * Math.PI * 2,
          collected: false,
        });
        this.runeSpawnTimer =
          (lvl.runeMin + Math.random() * (lvl.runeMax - lvl.runeMin)) * pace;
      }

      this.hazardSpawnTimer -= dt;
      if (this.hazardSpawnTimer <= 0) {
        const spawnX = VW + 110;
        const height = (56 + Math.random() * 44) * lvl.hazardScale;
        const width = 34 + Math.random() * 18;
        this.hazards.push({
          x: spawnX,
          y: this.getTerrainY(spawnX),
          width,
          height,
          phase: Math.random() * Math.PI * 2,
          hit: false,
        });
        this.hazardSpawnTimer =
          (lvl.hazardMin + Math.random() * (lvl.hazardMax - lvl.hazardMin)) * pace;
      }
    }

    _updateRunes(dt) {
      const p = this.player;
      for (let i = this.runes.length - 1; i >= 0; i--) {
        const r = this.runes[i];
        r.x -= this.scrollSpeed * dt;

        // Slight magnetic pull when player gets close
        const dx = p.x - r.x;
        const dy = p.y - r.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 115 && dist > 1) {
          const pull = (1 - dist / 115) * 280 * dt;
          r.x += (dx / dist) * pull;
          r.y += (dy / dist) * pull;
        }

        if (dist < p.radius + r.radius + 6) {
          const pts = Math.round(CONFIG.RUNE_SCORE * this.currentLevel.scoreMult);
          this.score += pts;
          this.runesCollected += 1;
          this.sfx.rune();
          this._spawnBurst(r.x, r.y, '#ffd789', 14, 180);
          this._spawnFloatingText(r.x, r.y - 16, `+${pts}`, '#ffe2a3');
          this.runes.splice(i, 1);
          continue;
        }

        if (r.x < -80) {
          this.runes.splice(i, 1);
        }
      }
    }

    _updateHazards(dt) {
      const p = this.player;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.x -= this.scrollSpeed * dt;
        h.y = this.getTerrainY(h.x);

        // Forgiving triangular/narrow spire hitbox
        if (!h.hit && p.invulnTimer <= 0) {
          const hitHalfW = h.width * 0.34;
          const hitTop = h.y - h.height * 0.86;
          const closestX = Math.max(h.x - hitHalfW, Math.min(p.x, h.x + hitHalfW));
          const closestY = Math.max(hitTop, Math.min(p.y, h.y));
          const dx = p.x - closestX;
          const dy = p.y - closestY;
          if (dx * dx + dy * dy < (p.radius * 0.82) ** 2) {
            h.hit = true;
            this._damagePlayer(h.x, h.y - h.height * 0.5);
          }
        }

        if (h.x < -100) {
          this.hazards.splice(i, 1);
        }
      }
    }

    _damagePlayer(hitX, hitY) {
      this.lives -= 1;
      this.player.invulnTimer = CONFIG.PLAYER.INVULN_DURATION;
      this.shakeMag = 10;
      this.sfx.hit();
      this._spawnBurst(hitX, hitY, '#b6f0ff', 18, 230);
      this._spawnBurst(this.player.x, this.player.y, '#ff9c9c', 12, 190);
      this._updateLivesHUD();

      if (this.lives <= 0) {
        this.stateManager.setState(GameState.GAME_OVER);
      } else {
        this.player.vy = Math.min(this.player.vy, -360);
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
          vy: Math.sin(angle) * mag - 40,
          size: 2.5 + Math.random() * 3.8,
          life: 0.35 + Math.random() * 0.32,
          maxLife: 0.67,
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
        life: 0.75,
        maxLife: 0.75,
      });
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 420 * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    _updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const item = this.floatingTexts[i];
        item.y -= 52 * dt;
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
        scroll: this.scroll,
        scrollSpeed: this.scrollSpeed,
        fps: this.fps,
        lastDt: this.lastDt,
        showDebug: this.showDebug,
        shakeX: this.shakeX,
        shakeY: this.shakeY,
        player: this.player,
        runes: this.runes,
        hazards: this.hazards,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        getTerrainY: (x) => this.getTerrainY(x),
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
      if (ui.overlayGameOver) ui.overlayGameOver.hidden = state !== GameState.GAME_OVER;
      if (ui.hudOverlay) {
        ui.hudOverlay.hidden = state !== GameState.PLAYING && state !== GameState.PAUSED;
      }
      if (ui.btnPause) {
        ui.btnPause.hidden = state !== GameState.PLAYING && state !== GameState.PAUSED;
        ui.btnPause.textContent = state === GameState.PAUSED ? 'RESUME' : 'PAUSE';
      }

      const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (ui.touchControls) {
        ui.touchControls.hidden = !isTouch || state !== GameState.PLAYING;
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
      if (ui.hudBest) {
        ui.hudBest.textContent = String(Math.max(this.bestScore, Math.floor(this.score)));
      }
    }

    _updateLivesHUD() {
      const container = this.ui.hudLives;
      if (!container) return;
      if (container.children.length !== CONFIG.PLAYER.MAX_LIVES) {
        container.innerHTML = '';
        for (let i = 0; i < CONFIG.PLAYER.MAX_LIVES; i++) {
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
