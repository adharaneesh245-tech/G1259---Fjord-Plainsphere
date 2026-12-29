(function (global) {
  'use strict';

  const { GameState } = global.Fjord;

  const VALID_STATES = new Set(Object.values(GameState));

  class StateManager {
    constructor(initialState = GameState.MENU) {
      if (!VALID_STATES.has(initialState)) {
        throw new Error(`Invalid initial state: ${initialState}`);
      }
      this.current = initialState;
      this.previous = null;
      this.stateTime = 0;
      this.listeners = new Set();
      this.handlers = new Map();
    }

    register(stateName, lifecycleHooks) {
      if (!VALID_STATES.has(stateName)) {
        throw new Error(`Cannot register unknown state: ${stateName}`);
      }
      this.handlers.set(stateName, lifecycleHooks || {});
    }

    onChange(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    is(stateName) {
      return this.current === stateName;
    }

    setState(nextState, payload = null) {
      if (!VALID_STATES.has(nextState)) {
        throw new Error(`Invalid target state: ${nextState}`);
      }
      if (nextState === this.current) {
        return false;
      }

      const prevState = this.current;
      const prevHooks = this.handlers.get(prevState);
      if (prevHooks && typeof prevHooks.onExit === 'function') {
        prevHooks.onExit(nextState, payload);
      }

      this.previous = prevState;
      this.current = nextState;
      this.stateTime = 0;

      const nextHooks = this.handlers.get(nextState);
      if (nextHooks && typeof nextHooks.onEnter === 'function') {
        nextHooks.onEnter(prevState, payload);
      }

      for (const listener of this.listeners) {
        listener(nextState, prevState, payload);
      }

      return true;
    }

    tick(dt) {
      this.stateTime += dt;
    }

    getState() {
      return this.current;
    }

    getStateTime() {
      return this.stateTime;
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.StateManager = StateManager;
})(window);
