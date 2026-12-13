import postgres from "postgres";

export type Tx = postgres.TransactionSql;

export const DEFAULT_DATABASE_URL = "postgresql://postgres:postgres@localhost:54322/postgres";

/**
 * One client for scripts and DB tests. Inside Docker, set DATABASE_URL to host.docker.internal.
 * bigint and numeric columns come back as strings, so ids and large values never lose precision.
 */
export function connect() {
  return postgres(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL, { onnotice: () => {} });
}
