#!/usr/bin/env bash
# Update this checkout from a Vexyline export zip (vexyline-app.zip or vexyline-tools.zip) and commit
# EXACTLY what changed — files added, changed and deleted — as one commit named after the round.
#
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip            # update + commit
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --push     # … and push
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --no-commit   # stage only, review with git diff --cached
#
# Safe by design:
#   - stops if the checkout has changes of yours that are not committed (nothing of yours is overwritten;
#     the build stamp a local build rewrites, src/generated/buildInfo.js, is not one);
#   - stops if the zip is for the OTHER repository (the app zip in the tools checkout, or the reverse);
#   - stops if the zip is OLDER than what is already here (--force to apply it anyway);
#   - replaces only files git tracks: node_modules, a local .env, build output and other ignored files stay,
#     and only the zip's own files are committed.
# Needs git and one of: unzip, bsdtar, python3.
set -euo pipefail

zip="" ; push=0 ; commit=1 ; force=0
for a in "$@"; do
  case "$a" in
    --push) push=1 ;;
    --no-commit) commit=0 ;;
    --force) force=1 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) zip="$a" ;;
  esac
done
[ -n "$zip" ] || { echo "usage: $0 path/to/export.zip [--push] [--no-commit] [--force]" >&2; exit 2; }
[ -f "$zip" ] || { echo "✗ no such file: $zip" >&2; exit 2; }
zip="$(cd "$(dirname "$zip")" && pwd)/$(basename "$zip")"

top="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "✗ run this inside a git checkout of vexyline-app or vexyline-tools" >&2; exit 2; }
cd "$top"
# The build stamp is rewritten by every local build (npm run web:build, npm run check): the time of that
# build, not a change of yours. It never stops an update; the zip's own stamp replaces it below, and a zip
# that is refused leaves it as it was.
stamp=src/generated/buildInfo.js
stamped="$(git status --porcelain --untracked-files=no -- "$stamp")"
# Only tracked files are replaced, so only their changes stop it (untracked files of yours are never touched).
if [ -n "$(git status --porcelain --untracked-files=no -- . ":(exclude)$stamp")" ]; then
  echo "✗ this checkout has changes that are not committed — commit or stash them first:" >&2
  git status --short --untracked-files=no -- . ":(exclude)$stamp" | head -20 >&2
  exit 1
fi

# A zip that holds a link, an absolute path or a ".." is refused BEFORE anything is unpacked: a link could
# lead a later file in the same zip outside this folder. (Vexyline's exports hold plain files only.)
unsafe_entries() {
  if command -v python3 >/dev/null 2>&1; then
    python3 - "$1" <<'PY'
import stat, sys, zipfile
bad = [i.filename for i in zipfile.ZipFile(sys.argv[1]).infolist()
       if stat.S_ISLNK(i.external_attr >> 16) or i.filename.startswith(('/', '\\')) or '..' in i.filename.replace('\\', '/').split('/')]
print('\n'.join(bad[:5]))
PY
  elif command -v unzip >/dev/null 2>&1; then
    { unzip -Z "$1" 2>/dev/null | grep '^l' | awk '{print $NF}' || true; unzip -Z1 "$1" | grep -E '^/|(^|/)\.\.(/|$)' || true; } | head -5
  elif command -v bsdtar >/dev/null 2>&1; then
    { bsdtar -tvf "$1" | grep '^l' | awk '{print $9}' || true; bsdtar -tf "$1" | grep -E '^/|(^|/)\.\.(/|$)' || true; } | head -5
  fi
}
bad="$(unsafe_entries "$zip")"
if [ -n "$bad" ]; then echo "✗ this zip holds a link or a path outside its folder — nothing was changed:" >&2; echo "$bad" >&2; exit 1; fi

tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
if command -v unzip >/dev/null 2>&1; then unzip -q "$zip" -d "$tmp"
elif command -v bsdtar >/dev/null 2>&1; then bsdtar -xf "$zip" -C "$tmp"
elif command -v python3 >/dev/null 2>&1; then python3 -m zipfile -e "$zip" "$tmp"
else echo "✗ install unzip (or bsdtar, or python3) to read the zip" >&2; exit 2; fi

if [ -n "$(find "$tmp" -type l | head -1)" ]; then echo "✗ this zip unpacked a link — nothing was changed" >&2; exit 1; fi

# The zip holds one folder (vexyline-app/ or vexyline-tools/) — its contents are the repository.
src="$tmp"
entries=("$tmp"/* "$tmp"/.[!.]*)
real=()
for e in "${entries[@]}"; do [ -e "$e" ] && real+=("$e"); done
if [ "${#real[@]}" -eq 1 ] && [ -d "${real[0]}" ]; then src="${real[0]}"; fi

# One "key": "text" or "key": number per line (the export writes it so; no jq needed).
field() {
  local v
  v="$(sed -n "s/^ *\"$1\": *\"\([^\"]*\)\".*/\1/p" "$2" | head -1)"
  [ -n "$v" ] || v="$(sed -n "s/^ *\"$1\": *\([0-9][0-9]*\).*/\1/p" "$2" | head -1)"
  printf '%s' "$v"
}
man="$src/.vexyline-export.json"
[ -f "$man" ] || { echo "✗ not a Vexyline export zip (no .vexyline-export.json inside)" >&2; exit 1; }
repo="$(field repo "$man")" ; round="$(field round "$man")" ; source="$(field source "$man")"
subject="$(field subject "$man")" ; date="$(field date "$man")"

# Which repository is this checkout? Its own record first, else the name of its GitHub remote.
here=""
[ -f .vexyline-export.json ] && here="$(field repo .vexyline-export.json)"
if [ -z "$here" ]; then
  url="$(git remote get-url origin 2>/dev/null || true)"
  here="$(basename "${url%.git}")"
fi
if [ -n "$here" ] && [ "$here" != "$repo" ]; then
  echo "✗ this zip is for $repo, but this checkout is $here — nothing was changed" >&2; exit 1
fi
if [ -f .vexyline-export.json ] && [ "$force" -eq 0 ]; then
  have="$(field round .vexyline-export.json)"
  if [ -n "$have" ] && [ -n "$round" ] && [ "$round" -lt "$have" ] 2>/dev/null; then
    echo "✗ this zip is round $round, the checkout already has round $have — nothing was changed (--force to apply it)" >&2; exit 1
  fi
fi

# Mirror: every tracked file out, the export in. Ignored files (node_modules, .env, builds) are not touched.
# Staged: exactly the zip's files, and the tracked files it no longer has — never a local file of yours,
# even one a new .gitignore stops ignoring.
list="$(mktemp)"
trap 'rm -rf -- "$tmp" "$list"' EXIT
(cd "$src" && find . -type f ! -path './.git/*' | sed 's|^\./||') > "$list"
[ -z "$stamped" ] || echo "· $stamp: the stamp of your last local build — replaced by the zip's"
git ls-files -z | xargs -0 rm -f --
cp -a "$src"/. .
git add -u
git add -f --pathspec-from-file="$list"

if git diff --cached --quiet; then echo "✓ already up to date (round ${round:-?})"; exit 0; fi
added=$(git diff --cached --name-status | grep -c '^A' || true)
changed=$(git diff --cached --name-status | grep -c '^M' || true)
deleted=$(git diff --cached --name-status | grep -c '^D' || true)
renamed=$(git diff --cached --name-status | grep -c '^R' || true)
echo "round ${round:-?}: $added added, $changed changed, $deleted deleted, $renamed renamed"
git diff --cached --stat | tail -1

if [ "$commit" -eq 0 ]; then echo "staged — review with: git diff --cached   then: git commit"; exit 0; fi
git commit -q -m "${subject:-Update from the Vexyline project}" -m "From the Vexyline project at ${source:-?} (${date:-?})."
echo "✓ committed: $(git log -1 --format='%h %s')"
if [ "$push" -eq 1 ]; then git push -q && echo "✓ pushed"; else echo "push with: git push"; fi
