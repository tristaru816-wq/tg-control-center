#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node -e 'if(Number(process.versions.node.split(".")[0])<22)throw Error("請使用 Node.js 22 以上")'
npm --prefix functions install --omit=dev
npx --yes firebase-tools deploy --project tg-control-center --only functions:tg-notifications
