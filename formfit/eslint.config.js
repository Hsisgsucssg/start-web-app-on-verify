const { defineConfig } = require('eslint/config');
const expoFlat = require('eslint-config-expo/flat');

module.exports = defineConfig([
  {
    ignores: ['node_modules/**', 'dist/**', '.expo/**', 'android/**', 'ios/**'],
  },
  expoFlat,
]);
