#!/usr/bin/env bash
# Build the web version and push it to the `deploy` branch, which Hostinger serves (hPanel → Websites →
# Manage → Advanced → Git: repo thijnCEO/Renaissance, branch deploy, root directory empty).
# Usage: scripts/deploy.sh   (from a clean, pushed `main`)
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
rev=$(git rev-parse --short HEAD)
tmp=$(mktemp -d)
trap 'cd "$root"; git worktree remove --force "$tmp/build" 2>/dev/null || true; git worktree remove --force "$tmp/site" 2>/dev/null || true; rm -rf "$tmp"' EXIT
git worktree add -q --detach "$tmp/build" HEAD
ln -s "$root/node_modules" "$tmp/build/node_modules"
bash scripts/check-hooks.sh "$tmp/build"
(cd "$tmp/build" && npm run build >/dev/null)
git fetch -q origin deploy
git worktree add -q "$tmp/site" origin/deploy --detach
cd "$tmp/site"
# Keep the files of the last KEEP builds: a page opened before this deploy still asks for its own build's files (the
# Play thread is loaded at the first Play). Deleting them made Play say "The physics stopped unexpectedly." (owner #149,
# reproduced by removing the old physics file while a page was open).
KEEP=10
[ -f .builds ] || { [ -d assets ] && echo "before $(ls assets | tr '\n' ' ')" > .builds || : > .builds; }
find . -mindepth 1 -maxdepth 1 ! -name .git ! -name .htaccess ! -name assets ! -name .builds -exec rm -rf {} +
cp -r "$tmp/build/dist/." .
echo "$rev $(ls "$tmp/build/dist/assets" | tr '\n' ' ')" >> .builds
tail -n "$KEEP" .builds > .builds.new && mv .builds.new .builds
keep=$(cut -d' ' -f2- .builds | tr ' ' '\n' | sort -u)
for f in assets/*; do echo "$keep" | grep -qxF "$(basename "$f")" || rm -f "$f"; done
git add -A
git commit -qm "Deploy build of main $rev" || { echo "nothing changed"; exit 0; }
git push -q origin HEAD:deploy
echo "deployed main $rev to branch deploy"
