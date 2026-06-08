#!/usr/bin/env bash
# start.sh — start all services for local testing
# Usage: ./start.sh

set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Colors
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

header() { echo -e "\n${CYAN}▶ $1${NC}"; }
ok()     { echo -e "${GREEN}✓ $1${NC}"; }
warn()   { echo -e "${YELLOW}⚠ $1${NC}"; }

# ── 1. Back (Next.js API, port 3001) ─────────────────────────────────────
header "Starting back (port 3001)..."
if [ ! -f "$ROOT/back/.env.local" ]; then
  warn "back/.env.local not found — copying from .env"
  cp "$ROOT/back/.env" "$ROOT/back/.env.local"
fi
cd "$ROOT/back"
if [ ! -d node_modules ]; then
  echo "Installing back dependencies..."
  npm install --silent
fi
npm run dev &
BACK_PID=$!
ok "Back started (pid $BACK_PID)"

# ── 2. Front (Next.js UI, port 3000) ─────────────────────────────────────
header "Starting front (port 3000)..."
cd "$ROOT/front"
if [ ! -d node_modules ]; then
  echo "Installing front dependencies..."
  npm install --silent
fi
npm run dev &
FRONT_PID=$!
ok "Front started (pid $FRONT_PID)"

# ── 3. Mentor API (Go, port 8080) ────────────────────────────────────────
header "Starting mentor-api (port 8080)..."
OPENROUTER_API_KEY="${OPENROUTER_API_KEY:-$(grep OPENROUTER_API_KEY "$ROOT/back/.env.local" | cut -d= -f2)}"
if [ -z "$OPENROUTER_API_KEY" ]; then
  warn "OPENROUTER_API_KEY not set — mentor-api will not start"
else
  export OPENROUTER_API_KEY
  cd "$ROOT/ext/mentor-api"
  /home/japa/go/bin/go run ./cmd/function/ &
  MENTOR_PID=$!
  ok "Mentor API started (pid $MENTOR_PID)"
fi

# ── Summary ──────────────────────────────────────────────────────────────
echo -e "\n${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}  All services running${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""
echo "  🌐 Front (Mestre Yoda)  →  http://localhost:3000"
echo "  🔧 Back (API)           →  http://localhost:3001"
echo "  🐹 Mentor API (Go)      →  http://localhost:8080"
echo ""
echo "  📝 Login password: 12345  (set ADMIN_PASSWORD in back/.env.local)"
echo ""
echo "  🐣 VS Code extension:"
echo "     1. Open ext/grogu/ in VS Code"
echo "     2. Press F5 to launch Extension Development Host"
echo "     3. Open any folder, press Ctrl+Shift+G"
echo ""
echo "  Press Ctrl+C to stop all services"
echo ""

# Wait for all background jobs and kill them on Ctrl+C
trap 'echo "Stopping..."; kill $BACK_PID $FRONT_PID ${MENTOR_PID:-} 2>/dev/null; exit 0' INT TERM
wait
