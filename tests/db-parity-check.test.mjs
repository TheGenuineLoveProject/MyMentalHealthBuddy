import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { connectHostForPg, databaseIdentity, isLoopbackHost } from "../scripts/db-parity-check.mjs";

function urlFor(database) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  if (url.includes("?")) {
    const [base, query] = url.split("?");
    return `${base.replace(/\/[^/]+$/, `/${database}`)}?${query}`;
  }
  return url.replace(/\/[^/]+$/, `/${database}`);
}

async function admin(sql) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

function runParity(args, env) {
  return spawnSync(process.execPath, ["scripts/db-parity-check.mjs", ...args], {
    cwd: new URL("..", import.meta.url).pathname,
    env,
    encoding: "utf8",
  });
}

test("parity check runs when launched through a symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "mmhb-parity-"));
  const link = join(dir, "db-parity-check.mjs");
  symlinkSync(new URL("../scripts/db-parity-check.mjs", import.meta.url), link);
  const result = spawnSync(process.execPath, [link], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, SOURCE_DATABASE_URL: "", TARGET_DATABASE_URL: "" },
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SOURCE_DATABASE_URL and TARGET_DATABASE_URL are required/);
});

test("parity check refuses --apply when target is the same database as source", () => {
  const url = "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_same";
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: url,
    TARGET_DATABASE_URL: url,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /same database as SOURCE_DATABASE_URL/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check refuses a Neon pooler target that is the same database as source", () => {
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@Example-Pooler.neon.tech/AppDb",
    TARGET_DATABASE_URL: "postgresql://other:pw@example.neon.tech:5432/AppDb",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /same database as SOURCE_DATABASE_URL/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check refuses --apply when the target host is the production database", () => {
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_dev",
    TARGET_DATABASE_URL: "postgresql://parity:secret@ep-flat-flower-ae4c1cb7-pooler.c-2.us-east-2.aws.neon.tech/neondb",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /production database/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check uses a host query parameter when refusing a production target", () => {
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_dev",
    TARGET_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/neondb?host=ep-flat-flower-ae4clcb7.neon.tech",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /production database/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check uses a port query parameter when refusing the same database", () => {
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_same",
    TARGET_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:6543/mmhb_parity_same?port=5432",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /same database as SOURCE_DATABASE_URL/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check treats a literal [::1] URL as local and connects with host ::1", () => {
  const sourceUrl = "postgres://user:pass@[::1]:5432/mmhb_parity_ipv6_source";
  const targetUrl = "postgres://user:pass@[::1]:5432/mmhb_parity_ipv6_target";
  assert.equal(databaseIdentity(sourceUrl).host, "::1");
  assert.equal(isLoopbackHost(databaseIdentity(sourceUrl).host), true);
  assert.equal(connectHostForPg(sourceUrl), "::1");
  assert.equal(connectHostForPg(targetUrl), "::1");
  const result = runParity([], {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_SSL: "false",
    SOURCE_DATABASE_URL: sourceUrl,
    TARGET_DATABASE_URL: targetUrl,
  });
  assert.doesNotMatch(result.stderr, /DATABASE_SSL=false cannot be used for a remote database/);
  assert.doesNotMatch(`${result.stderr}\n${result.stdout}`, /ENOTFOUND/);
});

test("parity check refuses --apply when the last host query value is the production database", () => {
  const result = runParity(["--apply"], {
    ...process.env,
    NODE_ENV: "test",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_dev",
    TARGET_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/neondb?host=127.0.0.1&host=ep-flat-flower-ae4clcb7.neon.tech",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /production database/);
  assert.doesNotMatch(result.stdout, /APPLIED/);
});

test("parity check refuses DATABASE_SSL=false for a remote database", () => {
  const result = runParity([], {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_SSL: "false",
    SOURCE_DATABASE_URL: "postgresql://parity:secret@db.example.neon.tech/source",
    TARGET_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_dev",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DATABASE_SSL=false cannot be used for a remote database/);
});

test("parity check refuses --apply when TARGET_IS_PRODUCTION=1 or NODE_ENV=production", () => {
  const env = {
    ...process.env,
    SOURCE_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_source",
    TARGET_DATABASE_URL: "postgresql://parity:secret@127.0.0.1:5432/mmhb_parity_target",
  };
  const flagged = runParity(["--apply"], { ...env, NODE_ENV: "test", TARGET_IS_PRODUCTION: "1" });
  assert.notEqual(flagged.status, 0);
  assert.match(flagged.stderr, /TARGET_IS_PRODUCTION=1/);
  const production = runParity(["--apply"], { ...env, NODE_ENV: "production", TARGET_IS_PRODUCTION: "" });
  assert.notEqual(production.status, 0);
  assert.match(production.stderr, /NODE_ENV=production/);
});

test("parity check reports additive SQL and applies it only with --apply", async () => {
  const sourceName = "mmhb_parity_source";
  const targetName = "mmhb_parity_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);

  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL,
        over_18 boolean
      );
      CREATE INDEX users_email_idx ON users (email);
      CREATE TABLE notes (
        id uuid PRIMARY KEY,
        body text NOT NULL DEFAULT ''
      );
    `);
    await target.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL
      );
    `);

    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const dry = spawnSync(process.execPath, ["scripts/db-parity-check.mjs"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /MISSING COLUMN users\.over_18/);
    assert.match(dry.stdout, /MISSING TABLE notes/);
    assert.match(dry.stdout, /ADD COLUMN IF NOT EXISTS "over_18" boolean/);
    assert.match(dry.stdout, /CREATE TABLE IF NOT EXISTS "notes"/);
    assert.doesNotMatch(dry.stdout, /\bDROP\b/);
    assert.doesNotMatch(dry.stdout, /DISABLE ROW LEVEL SECURITY/);
    assert.match(dry.stdout, /No changes written/);

    const before = await target.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'over_18'`);
    assert.equal(before.rowCount, 0);

    const applied = spawnSync(process.execPath, ["scripts/db-parity-check.mjs", "--apply"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(applied.status, 0, applied.stderr);
    assert.match(applied.stdout, /APPLIED/);
    const after = await target.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'over_18'`);
    assert.equal(after.rowCount, 1);
    const notes = await target.query(`SELECT to_regclass('public.notes') AS name`);
    assert.equal(notes.rows[0].name, "notes");

    await target.query(`ALTER TABLE users ALTER COLUMN email DROP NOT NULL`);
    await source.query(`
      CREATE TABLE parents (id uuid PRIMARY KEY);
      CREATE TABLE child_rows (
        id uuid PRIMARY KEY,
        parent_id uuid NOT NULL REFERENCES parents(id)
      );
    `);
    const ordered = spawnSync(process.execPath, ["scripts/db-parity-check.mjs", "--apply"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(ordered.status, 0, ordered.stderr || ordered.stdout);
    const child = await target.query(`SELECT to_regclass('public.child_rows') AS name`);
    assert.equal(child.rows[0].name, "child_rows");
    const fk = await target.query(`SELECT conname FROM pg_constraint WHERE conname = 'child_rows_parent_id_fkey'`);
    assert.equal(fk.rowCount, 1);

    await target.query(`INSERT INTO users (id, email) VALUES ('11111111-1111-1111-1111-111111111111', 'a@example.com')`);
    await source.query(`ALTER TABLE users ADD COLUMN required_code text NOT NULL`);
    const required = spawnSync(process.execPath, ["scripts/db-parity-check.mjs", "--apply"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(required.status, 0, required.stderr || required.stdout);
    assert.match(required.stdout, /MANUAL REVIEW: users\.required_code is NOT NULL/);
    const added = await target.query(`SELECT is_nullable FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'required_code'`);
    assert.equal(added.rows[0].is_nullable, "YES");

    await source.query(`ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email)`);
    const unique = spawnSync(process.execPath, ["scripts/db-parity-check.mjs", "--apply"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(unique.status, 0, unique.stderr || unique.stdout);
    const uniqueConstraint = await target.query(`SELECT conname FROM pg_constraint WHERE conname = 'users_email_key'`);
    assert.equal(uniqueConstraint.rowCount, 1);
    const review = spawnSync(process.execPath, ["scripts/db-parity-check.mjs"], {
      cwd: new URL("..", import.meta.url).pathname,
      env,
      encoding: "utf8",
    });
    assert.equal(review.status, 0, review.stderr);
    assert.match(review.stdout, /MANUAL REVIEW: column users\.email differs/);
    assert.doesNotMatch(review.stdout, /ALTER COLUMN "email"/);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check creates sequences and numeric precision for missing objects", async () => {
  const sourceName = "mmhb_parity_seq_source";
  const targetName = "mmhb_parity_seq_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);

  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE TABLE ledger (
        id serial PRIMARY KEY,
        amount numeric(10,2) NOT NULL
      );
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.match(applied.stdout, /CREATE SEQUENCE IF NOT EXISTS "ledger_id_seq" AS integer/);
    assert.match(applied.stdout, /ALTER SEQUENCE "ledger_id_seq" OWNED BY "ledger"\."id"/);
    assert.match(applied.stdout, /"amount" numeric\(10,2\)/);
    const sequence = await target.query(`
      SELECT format_type(s.seqtypid, NULL) AS data_type,
             tbl.relname AS owned_table,
             attr.attname AS owned_column
      FROM pg_class seq
      JOIN pg_sequence s ON s.seqrelid = seq.oid
      LEFT JOIN pg_depend dep ON dep.objid = seq.oid AND dep.deptype = 'a'
      LEFT JOIN pg_class tbl ON tbl.oid = dep.refobjid
      LEFT JOIN pg_attribute attr ON attr.attrelid = tbl.oid AND attr.attnum = dep.refobjsubid
      WHERE seq.relname = 'ledger_id_seq'
    `);
    assert.equal(sequence.rows[0].data_type, "integer");
    assert.equal(sequence.rows[0].owned_table, "ledger");
    assert.equal(sequence.rows[0].owned_column, "id");
    const amount = await target.query(`
      SELECT numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_name = 'ledger' AND column_name = 'amount'
    `);
    assert.equal(amount.rows[0].numeric_precision, 10);
    assert.equal(amount.rows[0].numeric_scale, 2);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check advances a recreated sequence past existing rows and leaves unowned sequences unowned", async () => {
  const sourceName = "mmhb_parity_seq_rows_source";
  const targetName = "mmhb_parity_seq_rows_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE TABLE ledger (id serial PRIMARY KEY, amount integer NOT NULL);
      INSERT INTO ledger (amount) VALUES (1), (2), (3), (4), (5);
      CREATE SEQUENCE loose_seq AS integer;
      CREATE TABLE loose_rows (id integer NOT NULL DEFAULT nextval('loose_seq'), note text);
    `);
    await target.query(`
      CREATE TABLE ledger (id integer PRIMARY KEY, amount integer NOT NULL);
      INSERT INTO ledger (id, amount) VALUES (1, 1), (5, 5);
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.match(applied.stdout, /setval\('"ledger_id_seq"'/);
    const nextId = await target.query(`SELECT nextval('ledger_id_seq') AS id`);
    assert.equal(Number(nextId.rows[0].id), 6);
    const loose = await target.query(`
      SELECT tbl.relname AS owned_table
      FROM pg_class seq
      LEFT JOIN pg_depend dep ON dep.objid = seq.oid AND dep.deptype = 'a'
      LEFT JOIN pg_class tbl ON tbl.oid = dep.refobjid
      WHERE seq.relname = 'loose_seq'
    `);
    assert.equal(loose.rows[0].owned_table, null);
    assert.doesNotMatch(applied.stdout, /ALTER SEQUENCE "loose_seq" OWNED BY/);
    await target.query(`ALTER SEQUENCE loose_seq OWNED BY loose_rows.id`);
    const mismatch = runParity([], env);
    assert.equal(mismatch.status, 0, mismatch.stderr || mismatch.stdout);
    assert.match(mismatch.stdout, /MANUAL REVIEW: sequence loose_seq ownership differs/);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check advances a shared sequence past every column and adds a missing owner column first", async () => {
  const sourceName = "mmhb_parity_shared_source";
  const targetName = "mmhb_parity_shared_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE SEQUENCE shared_seq AS integer;
      CREATE TABLE items (
        id integer PRIMARY KEY DEFAULT nextval('shared_seq'),
        legacy_id integer DEFAULT nextval('shared_seq')
      );
      ALTER SEQUENCE shared_seq OWNED BY items.id;
    `);
    await target.query(`
      CREATE TABLE items (legacy_id integer);
      INSERT INTO items (legacy_id) VALUES (9);
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    const nextId = await target.query(`SELECT nextval('shared_seq') AS id`);
    assert.equal(Number(nextId.rows[0].id), 10);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check advances a lagging sequence and does not move an existing sequence backward", async () => {
  const sourceName = "mmhb_parity_seq_keep_source";
  const targetName = "mmhb_parity_seq_keep_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`CREATE TABLE ledger (id serial PRIMARY KEY)`);
    await target.query(`
      CREATE TABLE ledger (id serial PRIMARY KEY);
      INSERT INTO ledger DEFAULT VALUES;
      SELECT setval('ledger_id_seq', 20, true);
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    const current = await target.query(`SELECT last_value FROM ledger_id_seq`);
    assert.equal(Number(current.rows[0].last_value), 20);
    await target.query(`SELECT setval('ledger_id_seq', 1, true)`);
    await target.query(`INSERT INTO ledger (id) VALUES (9)`);
    const advanced = runParity(["--apply"], env);
    assert.equal(advanced.status, 0, advanced.stderr || advanced.stdout);
    const nextId = await target.query(`SELECT nextval('ledger_id_seq') AS id`);
    assert.equal(Number(nextId.rows[0].id), 10);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check leaves a non-integer sequence column for manual review", async () => {
  const sourceName = "mmhb_parity_seq_type_source";
  const targetName = "mmhb_parity_seq_type_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE SEQUENCE code_seq AS integer;
      CREATE TABLE codes (code integer DEFAULT nextval('code_seq'), note text);
    `);
    await target.query(`
      CREATE SEQUENCE code_seq AS integer;
      CREATE TABLE codes (code text, note text);
      INSERT INTO codes (code, note) VALUES ('keep', 'row');
      CREATE TABLE notes (id uuid PRIMARY KEY);
    `);
    await source.query(`CREATE TABLE notes (id uuid PRIMARY KEY, body text)`);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.match(applied.stdout, /MANUAL REVIEW: sequence code_seq is used by a column that is not an integer type/);
    const body = await target.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'notes' AND column_name = 'body'`);
    assert.equal(body.rowCount, 1);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check advances a descending sequence and leaves mixed or mismatched sequences unchanged", async () => {
  const sourceName = "mmhb_parity_seq_opts_source";
  const targetName = "mmhb_parity_seq_opts_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE SEQUENCE down_seq INCREMENT BY -1 MINVALUE -100 MAXVALUE -1 START WITH -1;
      CREATE TABLE downs (id integer PRIMARY KEY DEFAULT nextval('down_seq'));
      ALTER SEQUENCE down_seq OWNED BY downs.id;
      INSERT INTO downs (id) VALUES (-1), (-2);
      CREATE SEQUENCE mix_seq AS integer;
      CREATE TABLE mixes (id integer DEFAULT nextval('mix_seq'), code text DEFAULT nextval('mix_seq')::text);
      CREATE SEQUENCE step_seq INCREMENT BY 2;
      CREATE TABLE steps (id integer DEFAULT nextval('step_seq'));
    `);
    await target.query(`
      CREATE SEQUENCE down_seq INCREMENT BY -1 MINVALUE -100 MAXVALUE -1 START WITH -1;
      CREATE TABLE downs (id integer PRIMARY KEY DEFAULT nextval('down_seq'));
      ALTER SEQUENCE down_seq OWNED BY downs.id;
      INSERT INTO downs (id) VALUES (-1), (-2);
      SELECT setval('down_seq', -1, true);
      CREATE SEQUENCE mix_seq AS integer;
      CREATE TABLE mixes (id integer DEFAULT nextval('mix_seq'), code text DEFAULT nextval('mix_seq')::text);
      INSERT INTO mixes (id, code) VALUES (4, '9');
      SELECT setval('mix_seq', 1, true);
      CREATE SEQUENCE step_seq INCREMENT BY 5;
      CREATE TABLE steps (id integer DEFAULT nextval('step_seq'));
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    const nextDown = await target.query(`SELECT nextval('down_seq') AS id`);
    assert.equal(Number(nextDown.rows[0].id), -3);
    assert.match(applied.stdout, /MANUAL REVIEW: sequence mix_seq is used by a column that is not an integer type/);
    const mix = await target.query(`SELECT last_value FROM mix_seq`);
    assert.equal(Number(mix.rows[0].last_value), 1);
    assert.match(applied.stdout, /MANUAL REVIEW: sequence step_seq/);
    const step = await target.query(`SELECT seqincrement FROM pg_sequence WHERE seqrelid = 'step_seq'::regclass`);
    assert.equal(Number(step.rows[0].seqincrement), 5);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check recreates an identity column without rewriting sequence ownership", async () => {
  const sourceName = "mmhb_parity_ident_source";
  const targetName = "mmhb_parity_ident_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`CREATE TABLE tickets (id integer GENERATED ALWAYS AS IDENTITY (START WITH 10 INCREMENT BY 3) PRIMARY KEY, label text NOT NULL)`);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.doesNotMatch(applied.stdout, /ALTER SEQUENCE "tickets_id_seq" OWNED BY/);
    const identity = await target.query(`
      SELECT a.attidentity, s.seqstart, s.seqincrement
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_depend d ON d.refobjid = c.oid AND d.refobjsubid = a.attnum AND d.deptype = 'i'
      JOIN pg_sequence s ON s.seqrelid = d.objid
      WHERE c.relname = 'tickets' AND a.attname = 'id'
    `);
    assert.equal(identity.rows[0].attidentity, "a");
    assert.equal(Number(identity.rows[0].seqstart), 10);
    assert.equal(Number(identity.rows[0].seqincrement), 3);
    const inserted = await target.query(`INSERT INTO tickets (label) VALUES ('first') RETURNING id`);
    assert.equal(inserted.rows[0].id, 10);
    const again = runParity(["--apply"], env);
    assert.equal(again.status, 0, again.stderr || again.stdout);
    assert.doesNotMatch(again.stdout, /MANUAL REVIEW: column tickets\.id differs/);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});

test("parity check adds a missing identity column with the source sequence options", async () => {
  const sourceName = "mmhb_parity_ident_col_source";
  const targetName = "mmhb_parity_ident_col_target";
  await admin(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('${sourceName}', '${targetName}') AND pid <> pg_backend_pid()`);
  await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
  await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  await admin(`CREATE DATABASE ${sourceName}`);
  await admin(`CREATE DATABASE ${targetName}`);
  const source = new pg.Client({ connectionString: urlFor(sourceName) });
  const target = new pg.Client({ connectionString: urlFor(targetName) });
  await source.connect();
  await target.connect();
  try {
    await source.query(`
      CREATE TABLE tickets (label text NOT NULL);
      ALTER TABLE tickets ADD COLUMN id integer GENERATED BY DEFAULT AS IDENTITY (START WITH 4 INCREMENT BY 2);
    `);
    await target.query(`
      CREATE TABLE tickets (label text NOT NULL);
      INSERT INTO tickets (label) VALUES ('kept');
    `);
    const env = {
      ...process.env,
      NODE_ENV: "test",
      TARGET_IS_PRODUCTION: "",
      SOURCE_DATABASE_URL: urlFor(sourceName),
      TARGET_DATABASE_URL: urlFor(targetName),
    };
    const applied = runParity(["--apply"], env);
    assert.equal(applied.status, 0, applied.stderr || applied.stdout);
    assert.match(applied.stdout, /GENERATED BY DEFAULT AS IDENTITY \(START WITH 4 INCREMENT BY 2/);
    const row = await target.query(`SELECT id, label FROM tickets`);
    assert.equal(row.rows[0].label, "kept");
    assert.equal(row.rows[0].id, 4);
    const inserted = await target.query(`INSERT INTO tickets (label) VALUES ('next') RETURNING id`);
    assert.equal(inserted.rows[0].id, 6);
  } finally {
    await source.end();
    await target.end();
    await admin(`DROP DATABASE IF EXISTS ${sourceName}`);
    await admin(`DROP DATABASE IF EXISTS ${targetName}`);
  }
});
