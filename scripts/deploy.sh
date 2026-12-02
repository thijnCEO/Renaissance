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
find . -mindepth 1 -maxdepth 1 ! -name .git ! -name .htaccess -exec rm -rf {} +
cp -r "$tmp/build/dist/." .
git add -A
git commit -qm "Deploy build of main $rev" || { echo "nothing changed"; exit 0; }
git push -q origin HEAD:deploy
echo "deployed main $rev to branch deploy"
