#!/usr/bin/env bash
# Run only with env -i PATH=... HOME=/tmp. No configured database is accepted.
set -euo pipefail
[[ -z "${DATABASE_URL:-}" && -z "${RESEND_API_KEY:-}" ]]
candidate="${1:?freshly installed and built candidate required}"
[[ "$candidate" == /tmp/mmhb-clean-* && -f "$candidate/dist/server.mjs" ]]
root="$(mktemp -d /tmp/mmhb-full-XXXXXX)"
chmod 700 "$root"
app_pid=""
cleanup() {
  if [[ -n "$app_pid" ]]; then
    kill "$app_pid" 2>/dev/null || true
    shutdown_status=0
    wait "$app_pid" || shutdown_status=$?
    echo "$shutdown_status" >"$root/shutdown-app.exit"
  fi
  pg_ctl -D "$root/data" -m fast -w stop >/dev/null 2>&1 || true
  if ! pg_ctl -D "$root/data" status >/dev/null 2>&1; then
    echo "database_stopped=true" >"$root/cleanup.txt"
  fi
  echo "fixture=$root"
}
trap cleanup EXIT
pg_port="$(python - <<'PY'
import socket
s=socket.socket(); s.bind(('127.0.0.1',0)); print(s.getsockname()[1]);s.close()
PY
)"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -keyout "$root/server.key" -out "$root/server.crt" >/dev/null 2>&1
chmod 600 "$root/server.key"
initdb -D "$root/data" -U isolated_fixture --auth=trust --no-locale >/dev/null
pg_options="-k $root -p $pg_port -c listen_addresses=127.0.0.1 -c unix_socket_permissions=0700 -c ssl=on -c ssl_cert_file=$root/server.crt -c ssl_key_file=$root/server.key -c log_error_verbosity=verbose"
start_db() {
  pg_ctl -D "$root/data" -l "$root/postgres.log" -o "$pg_options" -w start >/dev/null
}
start_db
createdb -h "$root" -p "$pg_port" -U isolated_fixture isolated_fixture
psql -h "$root" -p "$pg_port" -U isolated_fixture -d isolated_fixture -v ON_ERROR_STOP=1 \
  -f "$candidate/migrations/manual/20261008_revocable_sessions.sql" >/dev/null
mkdir "$root/app"
cp -R "$candidate/dist" "$root/app/dist"
# The deliverable bundles OpenAI; module substitution would not replace it.
# Keep network/subprocess guards and use an unusable synthetic constructor key.
sed '/^const unavailable =/,$d' "$candidate/scripts/security/isolated-network-barrier.mjs" \
  >"$root/app/barrier.mjs"
cd "$root/app"
export ISOLATED_SOCKET="$root" PORT=6088 NODE_ENV=production
export ISSUER_URL=https://identity.fixture.invalid REPL_ID=isolated-fixture
export ADMIN_TOKEN=synthetic-admin-exchange-qualification-only
export OPENAI_API_KEY=synthetic-unusable-fixture-only
export JWT_SECRET=synthetic-qualification-secret-at-least-32-characters
export JWT_REFRESH_SECRET=synthetic-refresh-qualification-at-least-32-characters
export SESSION_SECRET=synthetic-session-qualification-at-least-32-characters
export DATABASE_URL="postgresql://isolated_fixture@127.0.0.1:$pg_port/isolated_fixture"
export PGSSLROOTCERT="$root/server.crt" ISOLATED_PG_PORT="$pg_port" HEAL_AUTO_ENABLED=false
start_app() {
  node --import ./barrier.mjs dist/server.mjs >>"$root/runtime.log" 2>&1 &
  app_pid=$!
  for i in $(seq 1 60); do
    if curl -fsS --max-time 2 http://127.0.0.1:6088/readyz >/dev/null 2>&1; then return; fi
    kill -0 "$app_pid" || return 1
    sleep 1
  done
  return 1
}
start_app
echo "$pg_port" >"$root/pg-port"
echo "READY fixture=$root pg_port=$pg_port app_pid=$app_pid"
# Testers request lifecycle actions through fixture-only files. PostgreSQL stays
# a child of this persistent supervisor rather than a short-lived tool shell.
for i in $(seq 1 7200); do
  [[ ! -f "$root/finish" ]] || break
  if [[ -f "$root/restart-db" ]]; then
    rm "$root/restart-db"
    pg_ctl -D "$root/data" -m fast -w stop >/dev/null
    start_db
    date -u +%FT%TZ >"$root/restart-db.done"
  fi
  if [[ -f "$root/restart-app" ]]; then
    rm "$root/restart-app"
    kill "$app_pid"
    restart_status=0
    wait "$app_pid" || restart_status=$?
    echo "$restart_status" >"$root/restart-app.exit"
    # Never overwrite mapped native modules in a running process. Replacement
    # is fixture-only and uses the original explicitly supplied candidate.
    if [[ -f "$root/replace-package" ]]; then
      cp -R "$candidate/dist/." "$root/app/dist/"
      rm "$root/replace-package"
    fi
    start_app
    date -u +%FT%TZ >"$root/restart-app.done"
  fi
  sleep .5
done
