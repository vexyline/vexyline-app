// The lint for `npm run lint` (ESLint 10, flat config). It catches what breaks at run time — names that
// are not defined (JSX tags included: ESLint 10 tracks JSX references itself), duplicate keys, code that
// cannot be reached — and refuses unused imports and variables.
import globals from 'globals';

export default [{
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
    globals: { ...globals.es2021, ...globals.browser, ...globals.node, __DEV__: 'readonly' },
  },
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  rules: {
    'no-undef': 'error',
    'no-dupe-keys': 'error',
    'no-unreachable': 'warn',
    'no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^React$|^_', caughtErrors: 'none' }],
  },
}];
