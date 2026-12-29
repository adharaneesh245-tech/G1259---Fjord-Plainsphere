(function (global) {
  'use strict';

  class InputHandler {
    constructor() {
      this.keys = new Set();
      this.virtualLeft = false;
      this.virtualRight = false;
      this.jumpPressed = false;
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

    bindTouchButtons(leftBtn, rightBtn, jumpBtn) {
      const bindHold = (el, onChange) => {
        if (!el) return;
        const start = (e) => {
          e.preventDefault();
          onChange(true);
        };
        const end = (e) => {
          e.preventDefault();
          onChange(false);
        };
        el.addEventListener('pointerdown', start);
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        el.addEventListener('pointerleave', end);
      };

      bindHold(leftBtn, (active) => {
        this.virtualLeft = active;
      });
      bindHold(rightBtn, (active) => {
        this.virtualRight = active;
      });

      if (jumpBtn) {
        jumpBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.jumpPressed = true;
        });
      }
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

      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        this.jumpPressed = true;
      }
      if (code === 'KeyP' || code === 'Escape') {
        this.pausePressed = true;
      }
      if (code === 'Enter') {
        this.confirmPressed = true;
      }
      if (code === 'F3') {
        this.debugPressed = true;
      }
      if (code === 'KeyM') {
        this.mutePressed = true;
      }
    }

    _onKeyUp(event) {
      this.keys.delete(event.code);
    }

    _onBlur() {
      this.keys.clear();
      this.virtualLeft = false;
      this.virtualRight = false;
    }

    getHorizontalAxis() {
      let axis = 0;
      if (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.virtualLeft) {
        axis -= 1;
      }
      if (this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.virtualRight) {
        axis += 1;
      }
      return axis;
    }

    consumeJump() {
      const value = this.jumpPressed;
      this.jumpPressed = false;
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
      this.jumpPressed = false;
      this.pausePressed = false;
      this.confirmPressed = false;
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.InputHandler = InputHandler;
})(window);
