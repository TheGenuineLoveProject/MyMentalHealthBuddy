#!/usr/bin/env bash
set -euo pipefail
MMHB_ATOMIC_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MMHB_PG_BIN="$MMHB_ATOMIC_ROOT/pg-tools/node_modules/@embedded-postgres/linux-x64/native/bin"
MMHB_DATA_DIR="$MMHB_ATOMIC_ROOT/runtime/pgdata-suite"
if [ ! -f "$MMHB_DATA_DIR/PG_VERSION" ]; then
  "$MMHB_PG_BIN/initdb" -D "$MMHB_DATA_DIR" -U mmhb_test --pwfile="$MMHB_ATOMIC_ROOT/runtime/db.pw" --auth-local=scram-sha-256 --auth-host=scram-sha-256 --encoding=UTF8 --locale=C > "$MMHB_ATOMIC_ROOT/runtime/initdb-suite.log"
  node --input-type=module - "$MMHB_ATOMIC_ROOT" "$MMHB_DATA_DIR" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2], data=process.argv[3];
const c=JSON.parse(fs.readFileSync(path.join(root,'runtime/connection.json'),'utf8'));
fs.appendFileSync(path.join(data,'postgresql.conf'), `\nlisten_addresses = '127.0.0.1'\nport = ${c.port}\nunix_socket_directories = ''\nssl = on\nssl_cert_file = '${root}/runtime/server.crt'\nssl_key_file = '${root}/runtime/server.key'\nlog_statement = 'none'\nlog_min_error_statement = 'panic'\n`);
fs.writeFileSync(path.join(data,'pg_hba.conf'),'hostssl all all 127.0.0.1/32 scram-sha-256\n');
JS
fi
"$MMHB_PG_BIN/pg_ctl" -D "$MMHB_DATA_DIR" -l "$MMHB_ATOMIC_ROOT/runtime/suite-postgres.log" -w start
trap '"$MMHB_PG_BIN/pg_ctl" -D "$MMHB_DATA_DIR" -m fast -w stop' EXIT
node "$@"
