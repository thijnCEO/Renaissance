#!/usr/bin/env bash
# React's "rules of hooks": a component that reads its data after an early return crashes the page in the built site
# (session 7: opening an empty project and adding a part blanked the app). Run before every deploy.
set -euo pipefail
root=$(git rev-parse --show-toplevel); tool=${TMPDIR:-/tmp}/renaissance-hooks-check
mkdir -p "$tool"; cd "$tool"
[ -d node_modules/eslint ] || { npm init -y >/dev/null; npm i --silent eslint@9 eslint-plugin-react-hooks@5 @typescript-eslint/parser@8 typescript@5; }
rm -rf src; cp -R "${1:-$root}/src" src
cat > eslint.config.mjs <<'X'
import hooks from 'eslint-plugin-react-hooks'; import parser from '@typescript-eslint/parser';
export default [{ files: ['src/**/*.{ts,tsx}'], linterOptions: { reportUnusedDisableDirectives: 'off' }, languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error' } }];
X
npx eslint src && echo "hooks: ok"
