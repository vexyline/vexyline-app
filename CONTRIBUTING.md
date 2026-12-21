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

## Updating from the Vexyline project (maintainers)

This repository is published from the Vexyline project as `vexyline-app.zip`. To apply a new one exactly —
files added, changed **and deleted**, one commit named after the round:

```bash
cd vexyline-app                                         # this checkout, with nothing uncommitted
git pull                                      # anything newer on GitHub first
scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --push
```

It refuses a zip meant for the other repository or older than what is here, and it never touches or
commits files git does not track (`node_modules`, a local `.env`, build output). `--no-commit` stages
the change for you to review (`git diff --cached`) instead. The build stamp that every local build
rewrites (`src/generated/buildInfo.js`) is not an uncommitted change: the zip's own stamp replaces it.
If you downloaded the zip more than once, your browser named the newest one something like
`"vexyline-app (2).zip"`: `ls -t ~/Downloads/vexyline-app*.zip | head -1` shows the newest; keep the
quotes around a name with spaces.
