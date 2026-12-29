#!/usr/bin/env bash
set -euo pipefail
[[ -z "${DATABASE_URL:-}" && -z "${OPENAI_API_KEY:-}" ]] || { echo "Use env -i"; exit 1; }
candidate="${1:?candidate required}"
[[ "$candidate" == /tmp/mmhb-operations-* && -f "$candidate/dist/server.mjs" ]] || exit 1
preload="$(pwd)/scripts/operations/runtime-qualification-preload.mjs"
project="$(pwd)"
fixture="$(mktemp -d /tmp/mmhb-runtime-XXXXXX)"
app_pid=""
cleanup() {
  [[ -z "$app_pid" ]] || kill "$app_pid" 2>/dev/null || true
  pg_ctl -D "$fixture/db" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$fixture"
}
trap cleanup EXIT
initdb -D "$fixture/db" -U qualification --auth=trust --no-locale >/dev/null
openssl req -x509 -nodes -newkey rsa:2048 -keyout "$fixture/key.pem" -out "$fixture/cert.pem" \
  -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' >/dev/null 2>&1
chmod 600 "$fixture/key.pem"
pg_ctl -D "$fixture/db" -l "$fixture/postgres.log" -o "-k $fixture -p 6095 -h 127.0.0.1 -c ssl=on -c ssl_cert_file=$fixture/cert.pem -c ssl_key_file=$fixture/key.pem" -w start >/dev/null
createdb -h "$fixture" -p 6095 -U qualification qualification
mkdir -p "$candidate/runtime"
cp -a "$candidate/dist/." "$candidate/runtime/"
cd "$candidate/runtime"
env -i PATH="$PATH" HOME=/tmp NODE_ENV=production PORT=6094 \
  DATABASE_URL=postgresql://qualification@127.0.0.1:6095/qualification PGSSLROOTCERT="$fixture/cert.pem" \
  JWT_SECRET=synthetic-qualification-secret-32-characters JWT_REFRESH_SECRET=synthetic-refresh-secret-32-characters \
  SESSION_SECRET=synthetic-session-secret-32-characters REPL_ID=qualification ISSUER_URL=https://qualification.invalid \
  OPENAI_API_KEY=synthetic-unused STRIPE_SECRET_KEY=sk_test_synthetic_unused \
  AI_INTEGRATIONS_OPENAI_API_KEY=synthetic-unused AI_INTEGRATIONS_OPENAI_BASE_URL=https://qualification.invalid \
  node --import "$preload" server.mjs > "$candidate/runtime-isolated.log" 2>&1 &
app_pid=$!
for _ in $(seq 1 30); do
  if curl --noproxy '*' -fsS http://127.0.0.1:6094/healthz > "$candidate/runtime-health.json" 2>/dev/null; then
    curl --noproxy '*' -sS -o "$candidate/runtime-admin.json" -w 'missing-admin-status=%{http_code}\n' http://127.0.0.1:6094/api/admin/dashboard
    echo "ISOLATED_HTTP_STARTUP=PASS"
    cd "$project"
    # The configured regression pretest needs a server; direct it only at this fixture.
    for _ in $(seq 1 15); do
      curl --noproxy '*' -fsS http://127.0.0.1:6094/ready >/dev/null 2>&1 && break
      sleep 1
    done
    if env -i PATH="$PATH" HOME=/tmp VERIFY_BASE_URL=http://127.0.0.1:6094 \
      JWT_SECRET=synthetic-qualification-secret-32-characters NODE_ENV=test \
      npm test > "$candidate/regression.log" 2>&1; then
      echo "REGRESSION=PASS"
    else
      echo "REGRESSION=FAIL"
      tail -20 "$candidate/regression.log"
      exit 1
    fi
    exit 0
  fi
  kill -0 "$app_pid" 2>/dev/null || { echo "ISOLATED_HTTP_STARTUP=FAIL"; tail -12 "$candidate/runtime-isolated.log"; exit 1; }
  sleep 1
done
echo "ISOLATED_HTTP_STARTUP=TIMEOUT"
exit 1
