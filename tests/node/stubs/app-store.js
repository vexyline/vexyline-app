// The app's redux store, for tests of modules that read it directly.
export const store = {
  state: { ui: {}, connections: { connections: [], roles: {} }, translationCache: {} },
  getState() { return this.state; },
  dispatch() {},
};
export default store;
