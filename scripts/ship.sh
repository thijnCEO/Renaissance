#!/bin/bash
# scripts/ship.sh "message": commit everything, take in what others pushed, typecheck, push main, deploy,
# and refresh the owner's local copy (../renaissance-local, served at http://localhost:4180) when it is there.
# Run `npm test` and the browser check first.
set -e
cd "$(dirname "$0")/.."
[ -n "$1" ] || { echo 'usage: scripts/ship.sh "message"'; exit 1; }
git checkout -q tsconfig.tsbuildinfo 2>/dev/null || true
git add -A
git commit -qm "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git fetch -q
if [ -n "$(git log HEAD..origin/main --oneline)" ]; then
  echo "others pushed:"; git log HEAD..origin/main --oneline
  git pull -q --rebase
  npx vitest run || { echo "tests fail together with their work: nothing pushed"; exit 1; }
fi
npx tsc -b --noEmit
git checkout -q tsconfig.tsbuildinfo 2>/dev/null || true
git push -q origin HEAD:main
bash scripts/deploy.sh 2>&1 | tail -2
if [ -d ../renaissance-local ]; then
  git -C ../renaissance-local checkout -q --detach "$(git rev-parse HEAD)"
  (cd ../renaissance-local && npm run build >/dev/null 2>&1) && echo "local copy refreshed (reload http://localhost:4180)"
fi
git status -sb | head -3
