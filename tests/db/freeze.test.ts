import { describe, expect, it } from "vitest";
import { importWikidataFilms } from "../../scripts/import/wikidata-films.ts";
import { formatUsd, previewCategory, publishCategory } from "../../scripts/lib/freeze.ts";
import type { Tx } from "../../scripts/lib/db.ts";
import { QUESTIONS } from "../../scripts/questions.ts";
import { FETCHED_ON, fixture, inRollback } from "./helpers.ts";

const question = QUESTIONS["box-office-all-time"]!;
const LATER = "2027-01-01";

async function entityId(tx: Tx, qid: string): Promise<string> {
  const [row] = await tx`
    select entity_id from facts.external_ids where system = 'wikidata' and value = ${qid}`;
  return row!.entity_id as string;
}

/** A re-release pushes Titanic past Avatar from LATER onwards. */
async function titanicRerelease(tx: Tx) {
  await tx`
    insert into facts.observations (entity_id, metric_key, value, region, period_end, source_id)
    values (${await entityId(tx, "Q44578")}, 'box_office_usd', 3000000000, 'WORLD', ${LATER}, 'wikidata')`;
}

describe("previewCategory", () => {
  it("ranks the latest figure per film by value", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const p = await previewCategory(tx, question, FETCHED_ON);
      expect(p.categoryId).toBe("box-office-all-time-2026-12-13");
      expect(p.rows).toHaveLength(25);
      expect(p.rows.slice(0, 3).map((r) => r.name)).toEqual([
        "Avatar",
        "Avengers: Endgame",
        "Ne Zha 2",
      ]);
      const values = p.rows.map((r) => r.value);
      expect(values).toEqual([...values].sort((a, b) => b - a));
    });
  });

  it("uses a new figure only for as-of dates on or after it", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await titanicRerelease(tx);
      expect((await previewCategory(tx, question, FETCHED_ON)).rows[0]!.name).toBe("Avatar");
      expect((await previewCategory(tx, question, LATER)).rows[0]!.name).toBe("Titanic");
    });
  });

  it("leaves out excluded films", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const p = await previewCategory(tx, question, FETCHED_ON, ["Q24871"]);
      expect(p.rows.map((r) => r.qid)).not.toContain("Q24871");
      expect(p.rows[0]!.name).toBe("Avengers: Endgame");
    });
  });

  it("drops an alias that matches another answer", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await tx`
        insert into facts.aliases (entity_id, alias, normalized, source_id)
        values (${await entityId(tx, "Q44578")}, 'The Avatar', 'avatar', 'wikidata')`;
      const p = await previewCategory(tx, question, FETCHED_ON);
      expect(p.rows.find((r) => r.name === "Titanic")!.aliases).not.toContain("The Avatar");
      expect(p.warnings).toContainEqual(expect.stringContaining('"The Avatar" from "Titanic"'));
    });
  });
});

describe("publishCategory", () => {
  it("freezes 20 answers, and a later snapshot never changes an earlier one", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await publishCategory(tx, question, await previewCategory(tx, question, FETCHED_ON));

      const first = await tx`
        select rank, name, value::float8 as value, display, entity_id
        from answers where category_id = 'box-office-all-time-2026-12-13' order by rank`;
      expect(first).toHaveLength(20);
      expect(first[0]).toMatchObject({ rank: 1, name: "Avatar", display: "$2.85B" });
      expect(first.every((a) => a.entity_id !== null)).toBe(true);
      const [cat] = await tx`
        select status, source_name, source_as_of::text as as_of from categories
        where id = 'box-office-all-time-2026-12-13'`;
      expect(cat).toEqual({ status: "published", source_name: "Wikidata", as_of: FETCHED_ON });

      await titanicRerelease(tx);
      await publishCategory(tx, question, await previewCategory(tx, question, LATER));
      const later = await tx`
        select name from answers where category_id = 'box-office-all-time-2027-01-01' order by rank`;
      expect(later[0]!.name).toBe("Titanic");

      const again = await tx`
        select rank, name, value::float8 as value, display, entity_id
        from answers where category_id = 'box-office-all-time-2026-12-13' order by rank`;
      expect(again).toEqual(first);
    });
  });

  it("keeps frozen answers when a figure is corrected afterwards", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      await publishCategory(tx, question, await previewCategory(tx, question, FETCHED_ON));
      await tx`
        update facts.observations set value = 1
        where entity_id = ${await entityId(tx, "Q24871")}`;
      const [avatar] = await tx`
        select value::float8 as value from answers
        where category_id = 'box-office-all-time-2026-12-13' and rank = 1`;
      expect(avatar!.value).toBe(2847379794);
    });
  });

  it("refuses to refreeze the same date", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const p = await previewCategory(tx, question, FETCHED_ON);
      await publishCategory(tx, question, p);
      await expect(publishCategory(tx, question, p)).rejects.toThrow(/already frozen/);
    });
  });

  it("refuses to publish fewer than 20 answers", async () => {
    await inRollback(async (tx) => {
      await importWikidataFilms(tx, fixture, FETCHED_ON);
      const p = await previewCategory(tx, question, "2015-01-01");
      expect(p.rows.length).toBeLessThan(20);
      await expect(publishCategory(tx, question, p)).rejects.toThrow(/needs 20/);
    });
  });
});

describe("formatUsd", () => {
  it("formats billions and millions", () => {
    expect(formatUsd(2847379794)).toBe("$2.85B");
    expect(formatUsd(858373000)).toBe("$858M");
  });
});
