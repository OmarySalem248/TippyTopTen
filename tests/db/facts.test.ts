import { describe, expect, it } from "vitest";
import { importWikidataFilms } from "../../scripts/import/wikidata-films.ts";
import { FETCHED_ON, count, fixture, inRollback, sql } from "./helpers.ts";

const CONTRACT = [
  "entity_id",
  "name",
  "metric_key",
  "value",
  "region",
  "period_end",
  "detail",
  "source_id",
];
const CONTENT_TABLES = [
  "facts.entities",
  "facts.films",
  "facts.external_ids",
  "facts.aliases",
  "facts.observations",
  "facts.raw_imports",
];

describe("entity kind contract", () => {
  it("every registered kind has its detail table and a ranking view with the leading columns", async () => {
    const kinds = await sql`select kind, detail_table, ranking_view from facts.entity_kinds`;
    expect(kinds.length).toBeGreaterThan(0);
    for (const k of kinds) {
      const [detail] = await sql`select to_regclass(${k.detail_table}) as oid`;
      expect(detail!.oid, `${k.kind} detail table`).not.toBeNull();
      const [schema, view] = (k.ranking_view as string).split(".");
      const cols = await sql`
        select column_name from information_schema.columns
        where table_schema = ${schema!} and table_name = ${view!}
        order by ordinal_position`;
      expect(
        cols.slice(0, CONTRACT.length).map((c) => c.column_name),
        `${k.kind} ranking view`,
      ).toEqual(CONTRACT);
    }
  });
});

describe("wikidata films import", () => {
  it("imports the fixture and creates no duplicates when run again", async () => {
    await inRollback(async (tx) => {
      const first = await importWikidataFilms(tx, fixture, FETCHED_ON);
      expect(first.alreadyStored).toBe(false);
      expect(first.created).toBe(33);
      const counts = await Promise.all(CONTENT_TABLES.map((t) => count(tx, t)));

      const second = await importWikidataFilms(tx, fixture, FETCHED_ON);
      expect(second).toMatchObject({
        alreadyStored: true,
        importId: first.importId,
        created: 0,
        observationsAdded: 0,
        observationsCorrected: 0,
      });
      expect(await Promise.all(CONTENT_TABLES.map((t) => count(tx, t)))).toEqual(counts);
    });
  });

  it("reprocesses a stored response under its original fetch date", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const counts = await Promise.all(CONTENT_TABLES.map((t) => count(tx, t)));
      // Seen again a day later: undated figures keep the original date, so nothing new appears.
      const again = await importWikidataFilms(tx, fixture, "2026-12-14");
      expect(again).toMatchObject({ alreadyStored: true, observationsAdded: 0 });
      expect(await Promise.all(CONTENT_TABLES.map((t) => count(tx, t)))).toEqual(counts);
    });
  });

  it("treats a new value for the same film, date and source as a correction", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      // Ne Zha 2's figure is undated, so it is stored under the fetch date.
      const fixed = structuredClone(fixture);
      for (const b of fixed.statements.results.bindings) {
        if (b.film!.value.endsWith("/Q131937861")) b.amount!.value = "2300000000";
      }
      const s = await importWikidataFilms(tx, fixed, FETCHED_ON);
      expect(s).toMatchObject({
        alreadyStored: false,
        observationsAdded: 0,
        observationsCorrected: 1,
      });
      const rows = await tx`
        select o.value::float8 as value from facts.observations o
        join facts.external_ids x on x.entity_id = o.entity_id and x.value = 'Q131937861'`;
      expect(rows.map((r) => r.value)).toEqual([2300000000]);
    });
  });

  it("matches existing films by Wikidata id when the response changes", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const changed = structuredClone(fixture);
      changed.statements.results.bindings.pop();
      const s = await importWikidataFilms(tx, changed, "2026-12-14");
      expect(s.alreadyStored).toBe(false);
      expect(s.created).toBe(0);
      expect(s.matched).toBeGreaterThan(30);
      expect(await count(tx, "facts.entities")).toBe(33);
      expect(await count(tx, "facts.raw_imports")).toBe(2);
    });
  });

  it("refuses to import from an unapproved source", async () => {
    await inRollback(async (tx) => {
      await tx`update facts.sources set approved = false where id = 'wikidata'`;
      await expect(importWikidataFilms(tx, fixture, FETCHED_ON)).rejects.toThrow(/not approved/);
    });
  });

  it("references an approved source from every observation", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const [row] = await tx`
        select count(*)::int as n from facts.observations o
        join facts.sources s on s.id = o.source_id where not s.approved`;
      expect(row!.n).toBe(0);
    });
  });
});
