// server/db/client.mjs
import 'dotenv/config';
import pg from "pg";
import { getPostgresConnectionString, getPostgresSslConfig } from "./sslConfig.mjs";
import { drizzle } from "drizzle-orm/node-postgres";
import { logger } from "../utils/logger.mjs";
import * as schema from "../../shared/schema.mjs";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  logger.error("FATAL: DATABASE_URL missing");
  process.exit(1);
}

export const pool = new Pool({ 
  connectionString: getPostgresConnectionString(process.env.DATABASE_URL),
  ssl: getPostgresSslConfig(),
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  logger.error('Unexpected database pool error', { error: err.message, code: err.code });
});

pool.on('connect', (client) => {
  // pg-pool only installs its own error listener while a client is idle.
  // Keep a listener during checked-out transactions too: a dropped connection
  // must reject the request, not emit an unhandled EventEmitter error and crash
  // unrelated sessions. Query/rollback rejection still propagates to callers.
  client.on('error', (err) => {
    logger.error('Database client connection error', { error: err.message, code: err.code });
  });
  logger.debug('Database pool connection established');
});

export const db = drizzle(pool, { schema });
export default db;
