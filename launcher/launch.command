#!/bin/bash
# Starts the Whiteboard (if it is not already running) and opens it in its own window. macOS.
PORT=4173
URL="http://localhost:$PORT"
HERE="$(cd "$(dirname "$0")" && pwd)"
running() { (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; }

if ! running; then
  NODE="$(command -v node || true)"
  for p in /opt/homebrew/bin/node /usr/local/bin/node; do
    [ -z "$NODE" ] && [ -x "$p" ] && NODE="$p"
  done
  if [ -z "$NODE" ]; then
    osascript -e 'display dialog "Node.js was not found, so Whiteboard cannot start. Install it from nodejs.org." buttons {"OK"} with title "Whiteboard"' >/dev/null 2>&1
    echo "Node.js was not found. Install it from https://nodejs.org"
    exit 1
  fi
  nohup "$NODE" "$HERE/serve.mjs" >/dev/null 2>&1 &
  disown
  for i in $(seq 1 50); do running && break; sleep 0.1; done
fi

# Prefer a chromeless app window; fall back to the default browser.
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL"
else
  open "$URL"
fi
