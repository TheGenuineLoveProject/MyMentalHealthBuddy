import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'repo/package.json'));
const { Client } = require('pg');
const config = JSON.parse(await fs.readFile(path.join(root, 'runtime/connection.json'), 'utf8'));
const ca = await fs.readFile(path.join(root, 'runtime/server.crt'), 'utf8');
const mode = process.argv[2] || 'baseline';
if (!['baseline', 'proposal', 'refined', 'legacy'].includes(mode)) throw new Error('Unsupported qualification mode');
const database = `mmhb_atomic_${mode}`;
const ssl = { ca, rejectUnauthorized: true };
const admin = new Client({ ...config, ssl });
await admin.connect();
const tls = await admin.query('SELECT ssl, version FROM pg_stat_ssl WHERE pid=pg_backend_pid()');
if (tls.rows[0]?.ssl !== true) throw new Error('Database TLS verification failed');
const version = await admin.query('SHOW server_version');
const found = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database]);
if (!found.rowCount) await admin.query(`CREATE DATABASE ${database}`);
await admin.end();
const observer = new Client({ ...config, database, ssl });
await observer.connect();
{
  const source = await fs.readFile(path.join(root, 'repo/server/db/schema.canonical.sql'), 'utf8');
  const statements = source.split('--> statement-breakpoint').map(value => value.trim()).filter(Boolean);
  for (const statement of statements) await observer.query(statement);
  if (mode === 'legacy') {
    const canonical = await observer.query("SELECT 1 FROM pg_constraint WHERE conname='users_email_unique' AND conrelid='users'::regclass");
    if (canonical.rowCount) await observer.query('ALTER TABLE users RENAME CONSTRAINT users_email_unique TO users_email_key');
  }
  console.log(JSON.stringify({ phase: 'database', tls: true, serverVersion: version.rows[0].server_version, statements: statements.length }));
}
await observer.end();
const url = new URL(`postgresql://${config.host}:${config.port}/${database}`);
url.username = config.user;
url.password = config.password;
const script = path.join(root, 'qualification/qualify-registration.mjs');
const env = {
  ...process.env,
  DATABASE_URL: url.href,
  DATABASE_SSL: 'true',
  DATABASE_SSL_CA_PEM: ca,
  PGSSLROOTCERT: path.join(root, 'runtime/server.crt'),
  JWT_SECRET: 'mmhb-isolated-qualification-only-secret-20261110',
  SESSION_SECRET: 'mmhb-isolated-session-only-secret-20261110',
  NODE_ENV: 'test',
  LOG_LEVEL: 'error',
  OTEL_DISABLED: 'true',
  DOTENV_CONFIG_PATH: path.join(root, 'runtime/absent.env'),
};
const receipt = path.join(root, 'qualification', `${mode}.json`);
const child = spawn(process.execPath, [script, '--mode', mode === 'baseline' ? 'baseline' : 'candidate', '--label', mode, '--receipt', receipt], { cwd: path.join(root, 'repo'), env, stdio: 'inherit' });
const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', resolve); });
process.exitCode = code;
