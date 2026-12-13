import { readFileSync } from "node:fs";
import { afterAll } from "vitest";
import { connect, type Tx } from "../../scripts/lib/db.ts";
import type { WikidataFilmsPayload } from "../../scripts/import/wikidata-films.parse.ts";

export const sql = connect();
afterAll(() => sql.end());

export const FETCHED_ON = "2026-12-13";
export const fixture = JSON.parse(
  readFileSync(new URL("../import/fixtures/wikidata-films.json", import.meta.url), "utf8"),
) as WikidataFilmsPayload;

class Rollback extends Error {}

/**
 * Runs fn in a transaction on an emptied copy of the content tables, then rolls back,
 * so tests never change the local database. Registry rows (sources, kinds, metrics) stay.
 */
export async function inRollback(fn: (tx: Tx) => Promise<void>) {
  try {
    await sql.begin(async (tx) => {
      await tx`delete from results`;
      await tx`delete from daily_puzzles`;
      await tx`delete from categories`;
      await tx`delete from facts.entities`;
      await tx`delete from facts.raw_imports`;
      await fn(tx);
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }
}

export async function count(tx: Tx, table: string): Promise<number> {
  const [row] = await tx`select count(*)::int as n from ${tx(table)}`;
  return row!.n as number;
}
