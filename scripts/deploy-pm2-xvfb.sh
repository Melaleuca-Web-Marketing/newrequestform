#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/home/brand/apps/newrequestform}"
APP_NAME="${APP_NAME:-newrequestform}"
PORT="${PORT:-3000}"
PLAYWRIGHT_HEADLESS="${PLAYWRIGHT_HEADLESS:-false}"

cd "$APP_DIR"

if ! command -v pm2 >/dev/null 2>&1; then
  echo "pm2 is not installed or not on PATH." >&2
  exit 1
fi

if [ "$PLAYWRIGHT_HEADLESS" = "false" ] && ! command -v xvfb-run >/dev/null 2>&1; then
  echo "xvfb-run is required when PLAYWRIGHT_HEADLESS=false." >&2
  exit 1
fi

pm2 delete "$APP_NAME" >/dev/null 2>&1 || true

if [ "$PLAYWRIGHT_HEADLESS" = "false" ]; then
  PLAYWRIGHT_HEADLESS="$PLAYWRIGHT_HEADLESS" PORT="$PORT" \
    pm2 start "xvfb-run -a npm start" --name "$APP_NAME"
else
  PLAYWRIGHT_HEADLESS="$PLAYWRIGHT_HEADLESS" PORT="$PORT" \
    pm2 start npm --name "$APP_NAME" -- start
fi

pm2 save
pm2 status
