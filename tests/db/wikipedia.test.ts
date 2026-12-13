import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { importWikidataFilms } from "../../scripts/import/wikidata-films.ts";
import { checkAgainstWikipedia } from "../../scripts/import/wikipedia-check.ts";
import type { WikipediaPayload } from "../../scripts/import/wikipedia.parse.ts";
import type { Tx } from "../../scripts/lib/db.ts";
import { previewCategory } from "../../scripts/lib/freeze.ts";
import { QUESTIONS } from "../../scripts/questions.ts";
import { FETCHED_ON, count, fixture, inRollback } from "./helpers.ts";

const wikipedia = JSON.parse(
  readFileSync(new URL("../import/fixtures/wikipedia-box-office.json", import.meta.url), "utf8"),
) as WikipediaPayload;
const question = QUESTIONS["box-office-all-time"]!;
const check = (tx: Tx) => checkAgainstWikipedia(tx, "box_office_usd", wikipedia, FETCHED_ON);

async function figures(tx: Tx, qid: string) {
  return tx`
    select o.source_id, o.value::float8 as value from facts.observations o
    join facts.external_ids x on x.entity_id = o.entity_id and x.system = 'wikidata'
    where x.value = ${qid} order by o.source_id`;
}

describe("checkAgainstWikipedia", () => {
  it("adds listed films the database lacks, linked by their Wikidata item", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const report = await check(tx);
      expect(report.listed).toBe(50);
      // The Wikidata fixture is a 33-film sample, so the films outside it are created.
      expect(report.created).toContain("Moana 2");
      expect(report.created).not.toContain("Avatar");
      const [moana] = await tx`
        select e.canonical_name, f.release_year from facts.entities e
        join facts.films f on f.entity_id = e.id
        join facts.external_ids x on x.entity_id = e.id
        where x.value = ${wikipedia.qids["Moana 2"]!}`;
      expect(moana).toMatchObject({ canonical_name: "Moana 2", release_year: 2024 });
    });
  });

  it("stores every figure as a Wikipedia observation beside the other source's", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await check(tx);
      const titanic = await figures(tx, "Q44578");
      expect(titanic.map((f) => f.source_id)).toEqual(["wikidata", "wikipedia"]);
      expect(titanic[1]!.value).toBe(2_257_906_828);
    });
  });

  it("reports figures that disagree, and gaps the other sources have", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      // Avatar is known but has lost its figures: a gap Wikipedia fills.
      await tx`
        delete from facts.observations o using facts.external_ids x
        where x.entity_id = o.entity_id and x.value = 'Q24871'`;
      const report = await check(tx);
      expect(report.gaps).toEqual(["Avatar"]);
      expect(report.disagreements.map((d) => d.name)).toContain("Titanic");
      expect(report.disagreements.find((d) => d.name === "Titanic")).toMatchObject({
        wikipedia: 2_257_906_828,
        otherSource: "wikidata",
      });
    });
  });

  it("is idempotent", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await check(tx);
      const before = [await count(tx, "facts.observations"), await count(tx, "facts.raw_imports")];
      const again = await check(tx);
      expect(again.created).toEqual([]);
      expect([await count(tx, "facts.observations"), await count(tx, "facts.raw_imports")]).toEqual(
        before,
      );
    });
  });

  it("refuses when Wikipedia is not approved", async () => {
    await inRollback(async (tx) => {
      await tx`update facts.sources set approved = false where id = 'wikipedia'`;
      await expect(check(tx)).rejects.toThrow(/not approved/);
    });
  });
});

describe("freezing with two sources", () => {
  const row = async (tx: Tx, qid: string) =>
    (await previewCategory(tx, question, FETCHED_ON)).rows.find((r) => r.qid === qid)!;

  it("uses the most recent figure, whichever source it comes from", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await check(tx);
      // Wikidata's Titanic figure is dated 2020; Wikipedia's is from today.
      expect(await row(tx, "Q44578")).toMatchObject({
        sourceId: "wikipedia",
        value: 2_257_906_828,
      });
      // Not in the Wikidata sample at all, so Wikipedia fills the gap.
      expect(await row(tx, wikipedia.qids["Spider-Man: Brand New Day"]!)).toMatchObject({
        sourceId: "wikipedia",
        value: 2_535_300_626,
      });
    });
  });

  it("prefers a dated figure to one its source gave no date for", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await check(tx);
      const [undated] = await tx`
        select count(*)::int as n from facts.observations
        where source_id = 'wikidata' and period_end = ${FETCHED_ON} and detail ->> 'undated' = 'true'`;
      expect(undated!.n).toBeGreaterThan(0); // same day as Wikipedia's, but not really dated
      const rows = (await previewCategory(tx, question, FETCHED_ON)).rows;
      const listed = new Set(Object.values(wikipedia.qids));
      for (const r of rows.filter((r) => listed.has(r.qid!))) expect(r.sourceId).toBe("wikipedia");
    });
  });

  it("breaks a same-day tie between dated figures by source priority", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await check(tx);
      await tx`
        insert into facts.observations (entity_id, metric_key, value, region, period_end, source_id)
        select entity_id, 'box_office_usd', 2000000000, 'WORLD', ${FETCHED_ON}, 'wikidata'
        from facts.external_ids where system = 'wikidata' and value = 'Q44578'
        on conflict (entity_id, metric_key, region, period_end, source_id)
          do update set value = excluded.value, detail = '{}'`;
      expect(await row(tx, "Q44578")).toMatchObject({ sourceId: "wikidata", value: 2_000_000_000 });
    });
  });
});
