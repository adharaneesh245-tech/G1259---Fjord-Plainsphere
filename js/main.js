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
      hudLives: document.getElementById('hud-lives'),
      overlayMenu: document.getElementById('overlay-menu'),
      overlayPaused: document.getElementById('overlay-paused'),
      overlayGameOver: document.getElementById('overlay-gameover'),
      btnPlay: document.getElementById('btn-play'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPaused: document.getElementById('btn-restart-paused'),
      btnMenuPaused: document.getElementById('btn-menu-paused'),
      btnRetry: document.getElementById('btn-retry'),
      btnMenuOver: document.getElementById('btn-menu-over'),
      menuBest: document.getElementById('menu-best'),
      finalScore: document.getElementById('final-score'),
      finalRunes: document.getElementById('final-runes'),
      finalBest: document.getElementById('final-best'),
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
