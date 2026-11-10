#!/bin/bash
# Run this checkout's dev server for looking at pages, with a THROWAWAY home
# and data folder so nothing can touch the real ~/Learning/renfy-data
# (the app moves an old data/ folder using os.homedir(), so HOME matters).
#
#   RENFY_SCRATCH=/some/folder PORT=3111 scripts/dev-scratch.sh
#
# Copy sample data into $RENFY_SCRATCH/data first if you want a full app.
set -e
cd "$(dirname "$0")/.."
REAL_HOME="$HOME"
SCRATCH="${RENFY_SCRATCH:-${TMPDIR:-/tmp}/renfy-scratch}"
mkdir -p "$SCRATCH/home" "$SCRATCH/data"
export PATH="$REAL_HOME/.local/share/renfy/node/bin:$PATH"
export HOME="$SCRATCH/home"
export RENFY_DATA_DIR="$SCRATCH/data"
export RENFY_AUTH_FILE="$SCRATCH/auth.json"
if [ -z "$RENFY_COURSE_FILE" ] && [ -f "$REAL_HOME/Learning/d2l/sections.json" ]; then
	export RENFY_COURSE_FILE="$REAL_HOME/Learning/d2l/sections.json"
fi
export NEXT_TELEMETRY_DISABLED=1
echo "Scratch Renfy on http://127.0.0.1:${PORT:-3111} (data in $SCRATCH)"
exec npx next dev --hostname 127.0.0.1 --port "${PORT:-3111}"
