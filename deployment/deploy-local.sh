#!/usr/bin/env bash
set -Eeuo pipefail

# Local development deployment for the configured backend and admin frontend.
# Intentionally frees only the application ports. The MySQL service on 3307 is
# left running.

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
RUNTIME_DIR="${TMPDIR:-/tmp}/transport-platform-local"
BACKEND_PORT=8081
FRONTEND_PORT=3001
DB_PORT=3307
FRONTEND_ORIGIN="http://localhost:$FRONTEND_PORT"
BACKEND_LOG="$RUNTIME_DIR/backend.log"
FRONTEND_LOG="$RUNTIME_DIR/frontend.log"

log() { printf '[local-deploy] %s\n' "$*"; }
fail() { log "ERROR: $*" >&2; exit 1; }

for command in lsof curl nohup; do
  command -v "$command" >/dev/null 2>&1 || fail "Required command not found: $command"
done
[[ -f "$ROOT_DIR/.env.local" ]] || fail "Missing $ROOT_DIR/.env.local (local database and application settings)."
[[ -x "$ROOT_DIR/frontend/node_modules/.bin/vite" ]] || fail "Frontend dependencies are missing; run npm install in frontend/."
command -v mvn >/dev/null 2>&1 || fail "Maven is required to start the backend."

mkdir -p "$RUNTIME_DIR"

listener_pids() {
  lsof -nP -tiTCP:"$1" -sTCP:LISTEN 2>/dev/null || true
}

stop_port_listeners() {
  local port="$1" pids pid attempt
  pids="$(listener_pids "$port")"
  [[ -n "$pids" ]] || { log "Port $port is already free."; return; }

  log "Stopping all processes listening on port $port: $(printf '%s' "$pids" | tr '\n' ' ')"
  while IFS= read -r pid; do
    [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true
  done <<< "$pids"

  for attempt in {1..10}; do
    pids="$(listener_pids "$port")"
    [[ -z "$pids" ]] && break
    sleep 1
  done

  pids="$(listener_pids "$port")"
  if [[ -n "$pids" ]]; then
    log "Forcing remaining listeners off port $port: $(printf '%s' "$pids" | tr '\n' ' ')"
    while IFS= read -r pid; do
      [[ -n "$pid" ]] && kill -KILL "$pid" 2>/dev/null || true
    done <<< "$pids"
  fi

  for attempt in {1..5}; do
    pids="$(listener_pids "$port")"
    [[ -z "$pids" ]] && return
    sleep 1
  done
  fail "Could not free port $port. Check permissions and retry."
}

wait_for_url() {
  local url="$1" name="$2" log_file="$3" port="$4" pid_file="$5" attempt pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  for attempt in {1..60}; do
    if curl --silent --show-error --fail --max-time 2 "$url" >/dev/null 2>&1; then
      log "$name is ready: $url"
      return
    fi
    if [[ -n "$pid" ]] && ! kill -0 "$pid" 2>/dev/null; then
      log "$name process exited before becoming ready. Last log output:"
      tail -n 80 "$log_file" >&2 || true
      fail "$name failed to start."
    fi
    if [[ "$attempt" -eq 60 ]]; then
      log "$name did not become ready. Last log output:"
      tail -n 80 "$log_file" >&2 || true
      fail "$name startup timed out on port $port."
    fi
    sleep 2
  done
}

check_browser_origin() {
  local url="$1" name="$2" attempt headers_file="$RUNTIME_DIR/cors-headers.txt"
  for attempt in {1..10}; do
    if curl --silent --show-error --max-time 4 -D "$headers_file" -o /dev/null \
      -X OPTIONS "$url" \
      -H "Origin: $FRONTEND_ORIGIN" \
      -H 'Access-Control-Request-Method: POST' \
      -H 'Access-Control-Request-Headers: content-type'; then
      if grep -iq "^access-control-allow-origin:[[:space:]]*$FRONTEND_ORIGIN[[:space:]]*$" "$headers_file"; then
        log "$name allows browser origin $FRONTEND_ORIGIN."
        return
      fi
    fi
    sleep 1
  done
  log "$name did not allow browser origin $FRONTEND_ORIGIN. Last response headers:"
  cat "$headers_file" >&2 2>/dev/null || true
  fail "Check app.security.allowed-origins in backend/src/main/resources/application-local.yml and .env.local."
}

if ! lsof -nP -iTCP:"$DB_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  fail "No MySQL listener on port $DB_PORT. Start the local transport_platform database first."
fi

stop_port_listeners "$BACKEND_PORT"
stop_port_listeners "$FRONTEND_PORT"

log "Starting backend on $BACKEND_PORT..."
(
  cd "$ROOT_DIR/backend"
  nohup env SERVER_PORT="$BACKEND_PORT" SPRING_PROFILES_ACTIVE=local \
    mvn -Dmaven.test.skip=true spring-boot:run >"$BACKEND_LOG" 2>&1 < /dev/null &
  echo "$!" > "$RUNTIME_DIR/backend.pid"
)

wait_for_url "http://127.0.0.1:$BACKEND_PORT/api/actuator/health" "Backend" "$BACKEND_LOG" "$BACKEND_PORT" "$RUNTIME_DIR/backend.pid"
check_browser_origin "http://127.0.0.1:$BACKEND_PORT/api/v1/auth/login" "Backend API"

log "Starting admin frontend on $FRONTEND_PORT..."
(
  cd "$ROOT_DIR/frontend"
  nohup env VITE_DEV_SERVER_PORT="$FRONTEND_PORT" \
    VITE_DEV_API_PROXY_TARGET="http://127.0.0.1:$BACKEND_PORT" \
    npm run dev:admin -- --config vite.config.ts --host 0.0.0.0 --port "$FRONTEND_PORT" --strictPort \
    >"$FRONTEND_LOG" 2>&1 < /dev/null &
  echo "$!" > "$RUNTIME_DIR/frontend.pid"
)

wait_for_url "http://127.0.0.1:$FRONTEND_PORT/" "Frontend" "$FRONTEND_LOG" "$FRONTEND_PORT" "$RUNTIME_DIR/frontend.pid"
wait_for_url "http://127.0.0.1:$FRONTEND_PORT/api/actuator/health" "Frontend API proxy" "$FRONTEND_LOG" "$FRONTEND_PORT" "$RUNTIME_DIR/frontend.pid"
check_browser_origin "http://127.0.0.1:$FRONTEND_PORT/api/v1/auth/login" "Frontend API proxy"

log "Local deployment is ready."
log "Backend: http://localhost:$BACKEND_PORT/api"
log "Admin frontend: http://localhost:$FRONTEND_PORT"
log "Database: localhost:$DB_PORT/transport_platform (MySQL left running)"
log "Logs: $RUNTIME_DIR"
