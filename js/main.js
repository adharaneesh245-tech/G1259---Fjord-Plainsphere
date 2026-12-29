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
      hudOverlay: document.getElementById('hud-overlay'),
      hudScore: document.getElementById('hud-score'),
      hudRunes: document.getElementById('hud-runes'),
      hudBest: document.getElementById('hud-best'),
      hudLevel: document.getElementById('hud-level'),
      hudLives: document.getElementById('hud-lives'),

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

      // Touch controls
      touchControls: document.getElementById('touch-controls'),
      touchLeft: document.getElementById('touch-left'),
      touchRight: document.getElementById('touch-right'),
      touchJump: document.getElementById('touch-jump'),
    };

    const game = new window.Fjord.Game(canvas, ui);
    game.start();

    // Expose handle for quick inspection in DevTools
    window.fjordGame = game;
  });
})();
