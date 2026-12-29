(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      throw new Error('Could not find #game-canvas element.');
    }

    const ui = {
      stateBadge: document.getElementById('state-badge'),
      btnDebug: document.getElementById('btn-debug'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),

      // Single-screen HUD
      hudOverlay: document.getElementById('hud-overlay'),
      hudScore: document.getElementById('hud-score'),
      hudRunes: document.getElementById('hud-runes'),
      hudCombo: document.getElementById('hud-combo'),
      hudBest: document.getElementById('hud-best'),
      hudLevel: document.getElementById('hud-level'),
      hudWave: document.getElementById('hud-wave'),
      hudLives: document.getElementById('hud-lives'),
      hudFlow: document.getElementById('hud-flow'),
      hudPulseBarWrap: document.getElementById('hud-pulse-bar-wrap'),
      hudPulseFill: document.getElementById('hud-pulse-fill'),
      hudPulsePct: document.getElementById('hud-pulse-pct'),
      btnPulse: document.getElementById('btn-pulse'),

      // Directional channel indicators & control deck
      indN: document.getElementById('ind-N'),
      indE: document.getElementById('ind-E'),
      indS: document.getElementById('ind-S'),
      indW: document.getElementById('ind-W'),
      ctrlN: document.getElementById('ctrl-N'),
      ctrlE: document.getElementById('ctrl-E'),
      ctrlS: document.getElementById('ctrl-S'),
      ctrlW: document.getElementById('ctrl-W'),

      // Overlays & menu sub-views
      overlayMenu: document.getElementById('overlay-menu'),
      menuViewHome: document.getElementById('menu-view-home'),
      menuViewInstructions: document.getElementById('menu-view-instructions'),
      menuViewLevels: document.getElementById('menu-view-levels'),
      menuViewExit: document.getElementById('menu-view-exit'),
      menuSelectedLevel: document.getElementById('menu-selected-level'),
      menuSelectedTag: document.getElementById('menu-selected-tag'),
      levelGrid: document.getElementById('level-grid'),
      exitMessage: document.getElementById('exit-message'),

      // Menu buttons
      btnPlay: document.getElementById('btn-play'),
      btnLevels: document.getElementById('btn-levels'),
      btnInstructions: document.getElementById('btn-instructions'),
      btnExit: document.getElementById('btn-exit'),
      btnInstructionsPlay: document.getElementById('btn-instructions-play'),
      btnInstructionsBack: document.getElementById('btn-instructions-back'),
      btnLevelsPlay: document.getElementById('btn-levels-play'),
      btnLevelsBack: document.getElementById('btn-levels-back'),
      btnExitConfirm: document.getElementById('btn-exit-confirm'),
      btnExitCancel: document.getElementById('btn-exit-cancel'),

      // Pause & Game Over
      overlayPaused: document.getElementById('overlay-paused'),
      overlayGameOver: document.getElementById('overlay-gameover'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPaused: document.getElementById('btn-restart-paused'),
      btnMenuPaused: document.getElementById('btn-menu-paused'),
      btnRetry: document.getElementById('btn-retry'),
      btnMenuOver: document.getElementById('btn-menu-over'),
      menuBest: document.getElementById('menu-best'),
      finalScore: document.getElementById('final-score'),
      finalRunes: document.getElementById('final-runes'),
      finalBest: document.getElementById('final-best'),
    };

    const game = new window.Fjord.Game(canvas, ui);
    game.start();

    // Expose handle for quick inspection in DevTools
    window.fjordGame = game;
  });
})();
