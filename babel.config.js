module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-reanimated v4 registers itself automatically
    // DO NOT add 'react-native-reanimated/plugin' — causes crashes in v4
    env: {
      // Release builds (round 53): console.log / info / debug go — each one crossed into native
      // logging, many per second in a long reply. Warnings and errors stay.
      production: { plugins: [['transform-remove-console', { exclude: ['error', 'warn'] }]] },
    },
  };
};
