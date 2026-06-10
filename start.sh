#!/usr/bin/env bash
# start.sh — inicia todos os serviços do GK em um comando
# Uso: ./start.sh [pasta-do-projeto]
# Exemplo: ./start.sh /home/japa/projeto-teste
# Logs: /tmp/gk-logs/<serviço>.log

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_PROJECT="${1:-/home/japa/projeto-teste}"
LOGS="/tmp/gk-logs"
mkdir -p "$LOGS"

# Cores
GR='\033[0;32m'; YL='\033[1;33m'; CY='\033[0;36m'; RD='\033[0;31m'
BL='\033[1m'; NC='\033[0m'

hdr()  { echo -e "\n${CY}▶ $1${NC}"; }
ok()   { echo -e "${GR}✓ $1${NC}"; }
warn() { echo -e "${YL}⚠ $1${NC}"; }
err()  { echo -e "${RD}✗ $1${NC}"; }

PIDS=()

cleanup() {
  echo -e "\n${YL}Parando serviços...${NC}"
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null
  done
  wait 2>/dev/null
  echo -e "${GR}Tudo parado.${NC}"
  exit 0
}
trap cleanup INT TERM

# ── Env ──────────────────────────────────────────────────────────────────
if [ ! -f "$ROOT/back/.env.local" ]; then
  warn "back/.env.local não encontrado — copiando de .env"
  cp "$ROOT/back/.env" "$ROOT/back/.env.local"
fi

# Lê OPENROUTER_API_KEY do .env.local se não estiver no ambiente
if [ -z "$OPENROUTER_API_KEY" ]; then
  OPENROUTER_API_KEY="$(grep '^OPENROUTER_API_KEY=' "$ROOT/back/.env.local" 2>/dev/null | cut -d= -f2-)"
fi
export OPENROUTER_API_KEY

# ── 1. Back — Next.js API + UI (porta 3001) ───────────────────────────────
hdr "Back (Next.js, porta 3001)..."
cd "$ROOT/back"
if [ ! -d node_modules ]; then
  echo "  Instalando dependências do back..."
  npm install --silent
fi
npm run dev > "$LOGS/back.log" 2>&1 &
BACK_PID=$!
PIDS+=($BACK_PID)
ok "Back → pid $BACK_PID | log: $LOGS/back.log"

# ── 2. Mentor API — Go (porta 8080) ──────────────────────────────────────
hdr "Mentor API (Go, porta 8080)..."
if [ -z "$OPENROUTER_API_KEY" ]; then
  warn "OPENROUTER_API_KEY não definida — mentor-api não será iniciada"
else
  cd "$ROOT/ext/mentor-api"
  /home/japa/go/bin/go run ./cmd/function/ > "$LOGS/mentor-api.log" 2>&1 &
  MENTOR_PID=$!
  PIDS+=($MENTOR_PID)
  ok "Mentor API → pid $MENTOR_PID | log: $LOGS/mentor-api.log"
fi

# ── 4. Grogu — compila e inicia watcher ──────────────────────────────────
hdr "Grogu (ext/grogu)..."
cd "$ROOT/ext/grogu"
if [ ! -d node_modules ]; then
  echo "  Instalando dependências do Grogu..."
  npm install --silent
fi
echo "  Compilando TypeScript..."
npm run compile > "$LOGS/grogu.log" 2>&1
ok "Grogu compilado"
npm run watch >> "$LOGS/grogu.log" 2>&1 &
GROGU_PID=$!
PIDS+=($GROGU_PID)
ok "Grogu watcher → pid $GROGU_PID | log: $LOGS/grogu.log"

# ── 5. VS Code — abre projeto de teste com Grogu instalado ───────────────
hdr "VS Code — abrindo projeto de teste..."
if [ ! -d "$TEST_PROJECT" ]; then
  mkdir -p "$TEST_PROJECT"
  ok "Pasta de teste criada: $TEST_PROJECT"
fi
# Garante que o symlink da extensão existe
EXT_LINK="$HOME/.vscode-server/extensions/local.grogu-0.1.0"
if [ ! -L "$EXT_LINK" ]; then
  ln -sf "$ROOT/ext/grogu" "$EXT_LINK"
  ok "Grogu instalado em extensions/"
fi
code "$TEST_PROJECT" &
ok "VS Code aberto em: $TEST_PROJECT"

# ── Aguarda serviços subirem ──────────────────────────────────────────────
echo -e "\n${CY}Aguardando serviços...${NC}"
sleep 4

# Verifica se back subiu
if curl -s http://localhost:3001/api/context > /dev/null 2>&1; then
  BACK_STATUS="${GR}online${NC}"
else
  BACK_STATUS="${YL}iniciando...${NC}"
fi

# ── Resumo ────────────────────────────────────────────────────────────────
echo -e "\n${BL}${GR}═══════════════════════════════════════════════${NC}"
echo -e "${BL}${GR}  GK — todos os serviços rodando${NC}"
echo -e "${BL}${GR}═══════════════════════════════════════════════${NC}"
echo ""
echo -e "  ARCHON / GK     →  ${BL}http://localhost:3001${NC}   [${BACK_STATUS}]"
echo -e "  Mentor API      →  ${BL}http://localhost:8080${NC}"
echo -e "  Projeto de teste →  ${BL}$TEST_PROJECT${NC}"
echo ""
echo -e "  Acesso: ${BL}http://localhost:3001${NC} — crie sua conta na primeira visita"
echo ""
echo -e "  ${CY}Logs em tempo real:${NC}"
echo -e "    tail -f $LOGS/back.log"
echo -e "    tail -f $LOGS/mentor-api.log"
echo -e "    tail -f $LOGS/grogu.log"
echo ""
echo -e "  ${CY}Grogu já está ativo no VS Code — use Ctrl+Shift+S para sincronizar${NC}"
echo ""
echo -e "  ${YL}Ctrl+C para parar tudo${NC}"
echo ""

wait
