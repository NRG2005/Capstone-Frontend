#!/usr/bin/env bash
# One command to run the whole platform (backend API + portal).
#
#   ./start.sh           development: API on :8000 with auto-reload, portal on :5173   (default)
#   ./start.sh prod      builds the portal and serves everything from :8000
#   ./start.sh api       API only
#   ./start.sh setup     create the Python environment and install the portal packages, then exit
#
# Everything is configured by the single .env file in this folder (see .env.example).
set -euo pipefail
cd "$(dirname "$0")"

MODE="${1:-dev}"
PY="${PYTHON:-python3.11}"

setup() {
  if [ ! -f .env ]; then
    cp .env.example .env
    echo "Created .env from .env.example — add your API keys to it."
  fi
  if [ ! -x .venv/bin/python ]; then
    command -v "$PY" >/dev/null || { echo "Python 3.11 not found (brew install python@3.11, or PYTHON=python3 ./start.sh)"; exit 1; }
    echo "Creating the Python environment (.venv) — this installs PyTorch and friends, it takes a while..."
    "$PY" -m venv .venv
    .venv/bin/python -m pip install --upgrade pip
    .venv/bin/python -m pip install -r requirements.txt
  fi
  if [ ! -d frontend/node_modules ]; then
    echo "Installing portal packages..."
    (cd frontend && npm install)
  fi
  command -v ffmpeg >/dev/null || echo "WARNING: ffmpeg not found — video and audio features need it (brew install ffmpeg)."
}

setup
[ "$MODE" = "setup" ] && { echo "Setup complete."; exit 0; }

mkdir -p logs
API=(.venv/bin/python -W ignore -m uvicorn backend.main:app --host 0.0.0.0 --port 8000)

case "$MODE" in
  api)
    exec "${API[@]}"
    ;;
  prod)
    (cd frontend && npm run build)
    echo "Platform: http://localhost:8000"
    exec "${API[@]}"
    ;;
  dev)
    "${API[@]}" --reload --reload-dir backend 2>&1 | tee logs/backend.log &
    API_PID=$!
    trap 'kill $API_PID 2>/dev/null || true' EXIT INT TERM
    echo "API:    http://localhost:8000  (docs: /docs)"
    echo "Portal: http://localhost:5173"
    cd frontend && npm run dev
    ;;
  *)
    echo "Usage: ./start.sh [dev|prod|api|setup]"; exit 1
    ;;
esac
