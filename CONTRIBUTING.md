# Contributing

Thank you for helping. A few things keep the app what it is:

- **Every interface text goes through `t()` / `tx()`** with its English text as the fallback
  (`t('wallet.send', 'Send')`). `npm run i18n` collects them; `npm run i18n:audit` finds any that do
  not.
- **Theme tokens only** (`src/theme`): no colours written by hand in screens.
- **Tests are specifications**: write them from what the change must do, not from the code you wrote
  (`tests/node/*.test.mjs`, run one with `VEXY_TEST=name.test.mjs node tests/node/run.mjs`).
- **Keys stay on the device.** Wallet words live only in the phone's secure store and are never sent
  anywhere; nothing that handles keys is loaded from a network.
- `npm run check` passes before a pull request.

By contributing you agree that your contribution is licensed under the AGPL-3.0, like the rest.
