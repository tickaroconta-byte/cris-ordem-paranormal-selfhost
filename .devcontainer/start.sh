#!/usr/bin/env bash
# Sobe o C.R.I.S. automaticamente ao iniciar o Codespace.
# Sem dependências externas: só Node >= 18 (módulos nativos).
# Dados nascem vazios em ./data (gitignored) — nenhum dado real acompanha o repo.
set -u
cd "$(dirname "$0")/.."

export PORT="${PORT:-8080}"
export HOST="${HOST:-0.0.0.0}"

if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  echo "C.R.I.S. já está rodando na porta ${PORT}."
  exit 0
fi

mkdir -p data
setsid nohup node server/index.mjs > /tmp/cris.log 2>&1 < /dev/null &
echo "C.R.I.S. iniciando (pid $!, log em /tmp/cris.log)..."

for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "C.R.I.S. no ar: http://127.0.0.1:${PORT} (health OK)"
    exit 0
  fi
  sleep 1
done

echo "C.R.I.S. não respondeu em 30s — veja /tmp/cris.log" >&2
exit 1
