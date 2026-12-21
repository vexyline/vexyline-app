#!/usr/bin/env bash
# Update this checkout from a Vexyline export zip (vexyline-app.zip or vexyline-tools.zip): the new round is
# MERGED into your folder, staged, and left for you to commit under the name you choose.
#
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip              # merge + stage; you commit and push
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --commit     # … and commit, named after the round
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --push       # … commit and push
#   scripts/update-from-zip.sh ~/Downloads/vexyline-app.zip --exact      # replace: the folder becomes the zip
#
# How the merge works (round 175): every round's files are kept in a ref of this checkout only
# (refs/vexyline/export — never pushed). For each file, the last round, your folder and the new round:
#   - only the new round changed it        → the new version
#   - only you changed it (or deleted it)  → yours stays
#   - both changed it                      → merged line by line; where both changed the same lines,
#                                            conflict markers (<<<<<<< yours … >>>>>>> round N) to settle
#   - a binary both changed                → yours stays, the new one beside it as <file>.round<N>
# Your uncommitted changes are merged too. The build stamp (src/generated/buildInfo.js) is always the zip's.
#
# Safe by design:
#   - stops if the zip is for the OTHER repository, or OLDER than what is here (--force to apply it anyway);
#   - a zip holding a link or a path outside its folder is refused before anything is unpacked;
#   - files git does not track (node_modules, a local .env, builds) are never touched nor staged.
# --exact (publishing): the old way — every tracked file replaced by the zip's; refuses uncommitted changes.
# Needs git and one of: unzip, bsdtar, python3.
#
# Round 190: the whole script is one function, read before it runs — this script is among the files an update
# replaces, and bash reads a script as it goes: a new version copied over the running one made it read the
# rest at the old place ("syntax error near unexpected token `)'" after every file was copied, nothing staged).
main() {
set -euo pipefail

zip="" ; push=0 ; commit=0 ; force=0 ; exact=0
for a in "$@"; do
  case "$a" in
    --push) push=1; commit=1 ;;
    --commit) commit=1 ;;
    --no-commit) commit=0 ;;
    --exact) exact=1 ;;
    --force) force=1 ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) zip="$a" ;;
  esac
done
[ -n "$zip" ] || { echo "usage: $0 path/to/export.zip [--commit] [--push] [--exact] [--force]" >&2; exit 2; }
[ -f "$zip" ] || { echo "✗ no such file: $zip" >&2; exit 2; }
zip="$(cd "$(dirname "$zip")" && pwd)/$(basename "$zip")"

top="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "✗ run this inside a git checkout of vexyline-app or vexyline-tools" >&2; exit 2; }
cd "$top"
# The build stamp is rewritten by every local build (npm run web:build, npm run check): the time of that
# build, not a change of yours. It never stops an update, and the zip's own stamp replaces it.
stamp=src/generated/buildInfo.js
stamped="$(git status --porcelain --untracked-files=no -- "$stamp")"
if [ "$exact" -eq 1 ] && [ -n "$(git status --porcelain --untracked-files=no -- . ":(exclude)$stamp")" ]; then
  echo "✗ this checkout has changes that are not committed — commit or stash them first (or leave out --exact to merge):" >&2
  git status --short --untracked-files=no -- . ":(exclude)$stamp" | head -20 >&2
  exit 1
fi
if [ -f "$(git rev-parse --git-dir)/MERGE_HEAD" ] || [ -n "$(git diff --name-only --diff-filter=U)" ]; then
  echo "✗ a merge is not finished here (files with conflicts) — settle it first, then run this again" >&2; exit 1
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
mkdir "$tmp/zip"
if command -v unzip >/dev/null 2>&1; then unzip -q "$zip" -d "$tmp/zip"
elif command -v bsdtar >/dev/null 2>&1; then bsdtar -xf "$zip" -C "$tmp/zip"
elif command -v python3 >/dev/null 2>&1; then python3 -m zipfile -e "$zip" "$tmp/zip"
else echo "✗ install unzip (or bsdtar, or python3) to read the zip" >&2; exit 2; fi

if [ -n "$(find "$tmp/zip" -type l | head -1)" ]; then echo "✗ this zip unpacked a link — nothing was changed" >&2; exit 1; fi

# The zip holds one folder (vexyline-app/ or vexyline-tools/) — its contents are the repository.
src="$tmp/zip"
entries=("$tmp/zip"/* "$tmp/zip"/.[!.]*)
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
subject="${subject:-Update from the Vexyline project}"

# Which repository is this checkout? Its own record first, else the name of its GitHub remote.
here="" ; have=""
[ -f .vexyline-export.json ] && { here="$(field repo .vexyline-export.json)"; have="$(field round .vexyline-export.json)"; }
if [ -z "$here" ]; then
  url="$(git remote get-url origin 2>/dev/null || true)"
  here="$(basename "${url%.git}")"
fi
if [ -n "$here" ] && [ "$here" != "$repo" ]; then
  echo "✗ this zip is for $repo, but this checkout is $here — nothing was changed" >&2; exit 1
fi
if [ -n "$have" ] && [ "$force" -eq 0 ] && [ -n "$round" ] && [ "$round" -lt "$have" ] 2>/dev/null; then
  echo "✗ this zip is round $round, the checkout already has round $have — nothing was changed (--force to apply it)" >&2; exit 1
fi

list="$tmp/list"
(cd "$src" && find . -type f ! -path './.git/*' | sed 's|^\./||' | LC_ALL=C sort) > "$list"

# The zip's files as a commit on refs/vexyline/export (this checkout only): the next update merges from it.
REF=refs/vexyline/export
record_round() {
  local idx="$tmp/index" tree parent c
  rm -f "$idx"
  GIT_INDEX_FILE="$idx" git --work-tree="$src" add -f --pathspec-from-file="$list"
  tree="$(GIT_INDEX_FILE="$idx" git write-tree)"
  parent="$(git rev-parse -q --verify "$REF^{commit}" 2>/dev/null || true)"
  c="$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Vexyline export, round ${round:-?} (${source:-?})")"
  git update-ref "$REF" "$c"
}

finish() {
  if git diff --cached --quiet; then echo "✓ already up to date (round ${round:-?})"; return 0; fi
  local added changed deleted
  added=$(git diff --cached --name-status | grep -c '^A' || true)
  changed=$(git diff --cached --name-status | grep -c '^M' || true)
  deleted=$(git diff --cached --name-status | grep -c '^D' || true)
  echo "round ${round:-?}: $added added, $changed changed, $deleted deleted (staged)"
  if [ "$commit" -eq 0 ]; then
    echo ""
    echo "Suggested commit name:  $subject"
    echo "Review:  git diff --cached        Then:  git commit -m \"$subject\" && git push"
    return 0
  fi
  git commit -q -m "$subject" -m "From the Vexyline project at ${source:-?} (${date:-?})."
  echo "✓ committed: $(git log -1 --format='%h %s')"
  if [ "$push" -eq 1 ]; then git push -q && echo "✓ pushed"; else echo "push with: git push"; fi
}

# ── --exact: every tracked file out, the export in (publishing; the old way). ────────────────────────────
if [ "$exact" -eq 1 ]; then
  [ -z "$stamped" ] || echo "· $stamp: the stamp of your last local build — replaced by the zip's"
  git ls-files -z | xargs -0 rm -f --
  cp -a "$src"/. .
  # Round 188: every file copied gets the time of now (see `take` below) so git looks at its contents.
  (cd "$src" && find . -type f -print0) | xargs -0 touch -c --
  git add -u
  git add -f --pathspec-from-file="$list"
  record_round
  finish
  exit 0
fi

# ── The merge. ────────────────────────────────────────────────────────────────────────────────────────────
# The last round as it came: the recorded one when it is the round this folder says it has; else the last
# commit that changed .vexyline-export.json (it applied that round); else what is committed now.
base=""
if git rev-parse -q --verify "$REF^{commit}" >/dev/null 2>&1; then
  was="$(git show "$REF:.vexyline-export.json" 2>/dev/null | sed -n 's/^ *"round": *\([0-9][0-9]*\).*/\1/p' | head -1)"
  [ -n "$was" ] && [ "$was" = "$have" ] && base="$(git rev-parse "$REF^{commit}")"
fi
[ -n "$base" ] || base="$(git log -1 --format=%H -- .vexyline-export.json 2>/dev/null || true)"
if [ -z "$base" ]; then
  base="$(git rev-parse -q --verify HEAD 2>/dev/null || true)"
  echo "· no earlier round recorded here: what is committed now counts as the last round"
fi

# Three lists "hash<TAB>path": the last round, your folder, the new round (the same content → the same hash).
B="$tmp/base" ; O="$tmp/ours" ; T="$tmp/theirs"
if [ -n "$base" ]; then git -c core.quotepath=off ls-tree -r --full-tree "$base" | awk -F'\t' '{split($1, m, " "); print m[3] "\t" $2}' > "$B"; else : > "$B"; fi
paste <(cd "$src" && git hash-object --no-filters --stdin-paths < "$list") "$list" > "$T"
cut -f2 "$B" | cat - "$list" | LC_ALL=C sort -u > "$tmp/all"
: > "$tmp/present"
while IFS= read -r p; do [ -f "$p" ] && [ ! -L "$p" ] && printf '%s\n' "$p" >> "$tmp/present"; done < "$tmp/all"
if [ -s "$tmp/present" ]; then paste <(git hash-object --no-filters --stdin-paths < "$tmp/present") "$tmp/present" > "$O"; else : > "$O"; fi

# What to do with each file (awk: everywhere, even an old bash).
awk -F'\t' -v stamp="$stamp" '
  FILENAME == ARGV[1] { b[$2] = $1; all[$2] = 1; next }
  FILENAME == ARGV[2] { o[$2] = $1; next }
  FILENAME == ARGV[3] { t[$2] = $1; all[$2] = 1; next }
  END {
    for (p in all) {
      B = b[p]; O = o[p]; T = t[p]
      if (p == stamp) { if (O != T) print (T == "" ? "delete" : "take") "\t" p; continue }
      if (T == B) continue                         # the new round did not change it: yours, as it is
      if (O == B) { print (T == "" ? "delete" : "take") "\t" p; continue }   # only the new round changed it
      if (O == T) { if (O != "") print "stage\t" p; continue }   # already the round'"'"'s (a run cut short, or yours): staged
      if (T == "") { print "kept-deleted-upstream\t" p; continue }          # you changed it; the round removed it
      if (O == "") { print "kept-deleted-here\t" p; continue }              # you removed it; the round changed it
      print "merge\t" p
    }
  }' "$B" "$O" "$T" | LC_ALL=C sort -t$'\t' -k2 > "$tmp/plan"

[ -z "$stamped" ] || echo "· $stamp: the stamp of your last local build — replaced by the zip's"
taken=0 ; merged=0 ; ready=0 ; conflicts=() ; binaries=() ; kept=()
stage=()
while IFS=$'\t' read -r act p; do
  case "$act" in
    take)
      # Round 188: touched after copying — cp -p keeps the zip's time, and a file of the same size and time as
      # git last saw it was taken as unchanged ("already up to date" though the zip changed it).
      # Round 190: written beside it, then renamed over it — a program running from the old file (this script)
      # keeps reading the old one.
      mkdir -p "$(dirname "$p")"; cp -p "$src/$p" "$p.vx-new"; mv -f -- "$p.vx-new" "$p"; touch -- "$p"
      stage+=("$p"); taken=$((taken + 1)) ;;
    stage)
      stage+=("$p"); ready=$((ready + 1)) ;;
    delete)
      if git ls-files --error-unmatch -- "$p" >/dev/null 2>&1; then git rm -q --cached -- "$p"; fi
      rm -f -- "$p"; taken=$((taken + 1)) ;;
    merge)
      bfile="$tmp/merge.base"
      bhash="$(awk -F'\t' -v p="$p" '$2 == p { print $1; exit }' "$B")"
      if [ -n "$bhash" ]; then git cat-file blob "$bhash" > "$bfile"; else : > "$bfile"; fi
      set +e
      git merge-file -L "yours" -L "round ${have:-before}" -L "round ${round:-new}" "$p" "$bfile" "$src/$p" 2>/dev/null
      rc=$?
      set -e
      if [ "$rc" -eq 0 ]; then stage+=("$p"); merged=$((merged + 1))
      elif [ "$rc" -gt 0 ] && [ "$rc" -lt 128 ]; then conflicts+=("$p")
      else cp -p "$src/$p" "$p.round${round:-new}"; binaries+=("$p"); fi ;;
    kept-deleted-upstream) kept+=("$p — you changed it; round ${round:-new} removed it (yours kept)") ;;
    kept-deleted-here) kept+=("$p — you removed it; round ${round:-new} changed it (still removed)") ;;
  esac
done < "$tmp/plan"
[ "${#stage[@]}" -eq 0 ] || git add -f -- "${stage[@]}"
record_round

already="" ; [ "$ready" -eq 0 ] || already=", $ready already as the round has them"
echo "round ${round:-?} merged into your folder: $taken from the new round, $merged merged with your changes$already"
for k in "${kept[@]+"${kept[@]}"}"; do echo "· $k"; done
for b in "${binaries[@]+"${binaries[@]}"}"; do echo "· $b — changed by you and by the round; the round's is beside it: $b.round${round:-new}"; done
if [ "${#conflicts[@]}" -gt 0 ]; then
  echo ""
  echo "✗ ${#conflicts[@]} file(s) with conflict markers (<<<<<<< yours … >>>>>>> round ${round:-new}) — settle them, then git add:"
  printf '   %s\n' "${conflicts[@]}"
  echo ""
  echo "Suggested commit name:  $subject"
  exit 3
fi
finish
}
main "$@"; exit $?
