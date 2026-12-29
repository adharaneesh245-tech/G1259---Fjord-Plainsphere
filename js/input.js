(function (global) {
  'use strict';

  class InputHandler {
    constructor() {
      this.keys = new Set();
      this.directionQueue = null; // 'N' | 'E' | 'S' | 'W'
      this.stepQueue = 0; // -1 (CCW) | +1 (CW)
      this.pulsePressed = false;
      this.pausePressed = false;
      this.confirmPressed = false;
      this.debugPressed = false;
      this.mutePressed = false;

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onBlur = this._onBlur.bind(this);
    }

    attach() {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
    }

    detach() {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
    }

    requestDirection(dir) {
      if (dir === 'N' || dir === 'E' || dir === 'S' || dir === 'W') {
        this.directionQueue = dir;
      }
    }

    requestPulse() {
      this.pulsePressed = true;
    }

    _onKeyDown(event) {
      const code = event.code;
      const isControlKey =
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'Space' ||
        code === 'F3';

      if (isControlKey) {
        event.preventDefault();
      }

      const isFirstPress = !this.keys.has(code);
      this.keys.add(code);

      if (!isFirstPress) return;

      if (code === 'ArrowUp' || code === 'KeyW') {
        this.directionQueue = 'N';
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.directionQueue = 'E';
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.directionQueue = 'S';
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        this.directionQueue = 'W';
      } else if (code === 'KeyQ') {
        this.stepQueue = -1;
      } else if (code === 'KeyE') {
        this.stepQueue = 1;
      } else if (code === 'Space') {
        this.pulsePressed = true;
      } else if (code === 'KeyP' || code === 'Escape') {
        this.pausePressed = true;
      } else if (code === 'Enter') {
        this.confirmPressed = true;
      } else if (code === 'F3') {
        this.debugPressed = true;
      } else if (code === 'KeyM') {
        this.mutePressed = true;
      }
    }

    _onKeyUp(event) {
      this.keys.delete(event.code);
    }

    _onBlur() {
      this.keys.clear();
    }

    consumeDirection() {
      const dir = this.directionQueue;
      this.directionQueue = null;
      return dir;
    }

    consumeStep() {
      const step = this.stepQueue;
      this.stepQueue = 0;
      return step;
    }

    consumePulse() {
      const value = this.pulsePressed;
      this.pulsePressed = false;
      return value;
    }

    consumePause() {
      const value = this.pausePressed;
      this.pausePressed = false;
      return value;
    }

    consumeConfirm() {
      const value = this.confirmPressed;
      this.confirmPressed = false;
      return value;
    }

    consumeDebugToggle() {
      const value = this.debugPressed;
      this.debugPressed = false;
      return value;
    }

    consumeMuteToggle() {
      const value = this.mutePressed;
      this.mutePressed = false;
      return value;
    }

    clearOneShots() {
      this.directionQueue = null;
      this.stepQueue = 0;
      this.pulsePressed = false;
      this.pausePressed = false;
      this.confirmPressed = false;
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.InputHandler = InputHandler;
})(window);
