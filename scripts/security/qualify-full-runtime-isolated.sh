#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${DATABASE_URL:-}" || -n "${RESEND_API_KEY:-}" ]]; then
  echo "Use env -i PATH=... HOME=/tmp; configured services forbidden" >&2
  exit 1
fi
workspace="$PWD"
root="$(mktemp -d /tmp/mmhb-full-XXXXXX)"
app_pid=""
cleanup() {
  [[ -z "$app_pid" ]] || kill "$app_pid" 2>/dev/null || true
  [[ -z "$app_pid" ]] || wait "$app_pid" 2>/dev/null || true
  pg_ctl -D "$root/data" -m immediate stop >/dev/null 2>&1 || true
}
trap cleanup EXIT
chmod 700 "$root"
python - <<'PY'
import socket
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
s.bind(('0.0.0.0',6088)); s.close()
PY
pg_port="$(python - <<'PY'
import socket
s=socket.socket(); s.bind(('127.0.0.1',0)); print(s.getsockname()[1]); s.close()
PY
)"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -keyout "$root/server.key" -out "$root/server.crt" >/dev/null 2>&1
chmod 600 "$root/server.key"
initdb -D "$root/data" -U isolated_fixture --auth=trust --no-locale >/dev/null
pg_ctl -D "$root/data" -l "$root/postgres.log" -o "-k $root -p $pg_port -c listen_addresses='127.0.0.1' -c unix_socket_permissions=0700 -c ssl=on -c ssl_cert_file=$root/server.crt -c ssl_key_file=$root/server.key" -w start >/dev/null
createdb -h "$root" -p "$pg_port" -U isolated_fixture isolated_fixture
psql -h "$root" -p "$pg_port" -U isolated_fixture -d isolated_fixture -v ON_ERROR_STOP=1 \
  -f "$workspace/migrations/manual/20261008_revocable_sessions.sql" >/dev/null
node_modules/.bin/esbuild server/app.mjs --bundle --platform=node --format=esm --packages=external \
  --metafile="$root/modules.json" --outfile="$root/compiled.mjs" >/dev/null 2>&1
python - "$workspace" "$root" <<'PY'
import pathlib,json,shutil,sys
source,root=map(pathlib.Path,sys.argv[1:]); app=root/'app'; app.mkdir()
for name in json.loads((root/'modules.json').read_text())['inputs']:
 p=pathlib.Path(name)
 if p.is_absolute() or '..' in p.parts: raise Exception('Nonlocal module')
 dest=app/p; dest.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(source/p,dest)
shutil.copy2(source/'package.json',app/'package.json')
shutil.copy2(source/'server/db/schema.canonical.sql',app/'server/db/schema.canonical.sql')
(app/'node_modules').symlink_to(source/'node_modules',target_is_directory=True)
shutil.copytree(source/'client/dist',app/'client/dist',dirs_exist_ok=True)
PY
cd "$root/app"
export ISOLATED_SOCKET="$root" PORT=6088 NODE_ENV=production
export ISSUER_URL=https://identity.fixture.invalid REPL_ID=isolated-fixture
export ADMIN_TOKEN=synthetic-admin-exchange-qualification-only
export JWT_SECRET=synthetic-qualification-secret-at-least-32-characters
export JWT_REFRESH_SECRET=synthetic-refresh-qualification-at-least-32-characters
export SESSION_SECRET=synthetic-session-qualification-at-least-32-characters
export DATABASE_URL="postgresql://isolated_fixture@127.0.0.1:$pg_port/isolated_fixture"
export PGSSLROOTCERT="$root/server.crt" ISOLATED_PG_PORT="$pg_port" HEAL_AUTO_ENABLED=false
node --experimental-test-module-mocks --import "$workspace/scripts/security/isolated-network-barrier.mjs" server/app.mjs >"$root/runtime.log" 2>&1 &
app_pid=$!
ready=false
for attempt in $(seq 1 30); do
  if curl --max-time 2 -fsS http://127.0.0.1:6088/api/health >"$root/health.json" 2>/dev/null; then ready=true; break; fi
  if ! kill -0 "$app_pid" 2>/dev/null; then break; fi
  sleep 1
done
echo "Isolated artifacts: $root"
if [[ "$ready" != true ]]; then
  echo "FAIL: actual server did not serve its health endpoint"
  exit 1
fi
curl --max-time 5 -fsS http://127.0.0.1:6088/login >"$root/login.html"
ready=false
for attempt in $(seq 1 40); do
  if curl --max-time 2 -fsS http://127.0.0.1:6088/readyz >"$root/readiness.json" 2>/dev/null; then ready=true; break; fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "FAIL: server listens but actual schema readiness is not confirmed"
  exit 1
fi
first=0
python "$workspace/scripts/security/probe-full-runtime.py" "$root" || first=$?
if [[ -f "$root/restart-receipt.json" ]]; then
  kill "$app_pid"
  wait "$app_pid" || true
  node --experimental-test-module-mocks --import "$workspace/scripts/security/isolated-network-barrier.mjs" server/app.mjs >"$root/restarted-runtime.log" 2>&1 &
  app_pid=$!
  for attempt in $(seq 1 40); do
    if curl --max-time 2 -fsS http://127.0.0.1:6088/readyz >"$root/restarted-readiness.json" 2>/dev/null; then break; fi
    sleep 1
  done
  python "$workspace/scripts/security/probe-full-runtime.py" "$root" --reopen
fi
[[ "$first" == 0 ]] || exit "$first"
python "$workspace/scripts/security/probe-full-session-races.py" "$root"
# The merged administrator suite uses real durable-session issuance/revocation
# against this disposable socket, while business side effects remain substituted.
(
  cd "$workspace"
  env -i PATH="$PATH" HOME=/tmp NODE_ENV=test \
    JWT_SECRET=synthetic-qualification-secret-at-least-32-characters \
    JWT_ACCESS_EXPIRES=4h ADMIN_TOKEN=synthetic-admin-exchange-qualification-only \
    ADMIN_QUAL_SOCKET="$root" ADMIN_QUAL_PORT="$pg_port" \
    node node_modules/vitest/vitest.mjs run --config vitest.admin-qualification.config.mjs
)
echo "PASS: isolated full server readiness, frontend and listed authentication probes; not complete release acceptance"
if [[ "${ISOLATED_BROWSER_HOLD_SECONDS:-0}" =~ ^[0-9]+$ ]] && (( ${ISOLATED_BROWSER_HOLD_SECONDS:-0} > 0 )); then
  echo "Browser qualification ready on port 6088; disposable runtime: $root"
  sleep "$ISOLATED_BROWSER_HOLD_SECONDS"
fi
