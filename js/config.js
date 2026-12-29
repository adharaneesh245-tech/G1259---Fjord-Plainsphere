(function (global) {
  'use strict';

  const GameState = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
  });

  const CONFIG = Object.freeze({
    VIRTUAL_WIDTH: 1280,
    VIRTUAL_HEIGHT: 720,

    // Fixed-timestep simulation settings
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,

    // World scrolling & terrain parameters
    BASE_SCROLL_SPEED: 260,
    MAX_SCROLL_SPEED: 540,
    SCROLL_ACCEL_PER_SEC: 4.2,
    GROUND_BASE_Y: 545,
    WATER_LEVEL_Y: 590,

    // Player Plainsphere physics
    PLAYER: Object.freeze({
      RADIUS: 24,
      START_X: 290,
      MIN_X: 110,
      MAX_X: 560,
      MOVE_ACCEL: 2200,
      MOVE_MAX_SPEED: 380,
      MOVE_DRAG: 9,
      GRAVITY: 2150,
      JUMP_VELOCITY: -790,
      COYOTE_TIME: 0.11,
      JUMP_BUFFER_TIME: 0.12,
      MAX_LIVES: 3,
      INVULN_DURATION: 1.4,
      TRAIL_LENGTH: 18,
    }),

    // Spawning & scoring
    RUNE_SCORE: 100,
    DISTANCE_SCORE_RATE: 0.05,
    RUNE_SPAWN_MIN: 0.95,
    RUNE_SPAWN_MAX: 1.9,
    HAZARD_SPAWN_MIN: 1.45,
    HAZARD_SPAWN_MAX: 2.55,
    STORAGE_KEY: 'fjord_plainsphere_best_v1',

    // Nordic Fjord color palette
    PALETTE: Object.freeze({
      skyTop: '#071522',
      skyMid: '#0f2c40',
      skyHorizon: '#23596d',
      moonCore: '#f2faf8',
      moonGlow: 'rgba(182, 238, 235, 0.24)',
      auroraPrimary: 'rgba(92, 225, 198, 0.26)',
      auroraSecondary: 'rgba(116, 185, 255, 0.18)',
      farMountain: '#112a3b',
      farSnow: 'rgba(205, 233, 240, 0.18)',
      midMountain: '#0d2331',
      midSnow: 'rgba(195, 230, 238, 0.26)',
      waterTop: '#124052',
      waterBottom: '#071e29',
      waterHighlight: 'rgba(155, 234, 230, 0.28)',
      plainTop: '#1d4a4c',
      plainMid: '#133339',
      plainBottom: '#091b22',
      plainRim: '#4ebaa7',
      grassHighlight: '#6fd4be',
      sphereLight: '#eafffa',
      sphereMid: '#4ad6c0',
      sphereDark: '#126068',
      sphereGlow: 'rgba(92, 225, 198, 0.42)',
      runeCore: '#fff6dc',
      runeMid: '#f7be6d',
      runeDark: '#c97a29',
      runeGlow: 'rgba(247, 190, 109, 0.42)',
      frostLight: '#d8f6ff',
      frostMid: '#58b8d6',
      frostDark: '#174f6b',
      mist: 'rgba(176, 226, 232, 0.12)',
    }),
  });

  global.Fjord = global.Fjord || {};
  global.Fjord.GameState = GameState;
  global.Fjord.CONFIG = CONFIG;
})(window);
