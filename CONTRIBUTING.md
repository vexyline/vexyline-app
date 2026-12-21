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

This repository is published from the Vexyline project as `vexyline-app.zip`. The script merges a new one into
your folder, stages it, and leaves the commit to you (it suggests the name):

```bash
cd vexyline-app
git pull                                      # anything newer on GitHub first
scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip
git diff --cached                             # what the round changes
git commit -m "Round N: …" && git push        # the name it suggested, or yours
```

The merge goes file by file, against the last round as it came (kept in `refs/vexyline/export`, a ref of
this checkout only, never pushed): what only the new round changed is updated; what only you changed —
committed or not — stays yours; a file both changed is merged line by line, and where both changed the
same lines it gets conflict markers (`<<<<<<< yours … >>>>>>> round N`) for you to settle, then `git add`.
A binary both changed keeps yours, with the round's beside it as `<file>.roundN`.

`--commit` commits under the round's name, `--push` also pushes, and `--exact` replaces every tracked file
with the zip's instead of merging (it needs nothing uncommitted). It refuses a zip meant for the other
repository or older than what is here, and never touches or commits files git does not track
(`node_modules`, a local `.env`, build output).
The build stamp that every local build rewrites (`src/generated/buildInfo.js`) is always the zip's.
If you downloaded the zip more than once, your browser named the newest one something like
`"vexyline-app (2).zip"`: `ls -t ~/Downloads/vexyline-app*.zip | head -1` shows the newest; keep the
quotes around a name with spaces.
