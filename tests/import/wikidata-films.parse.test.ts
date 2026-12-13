import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalize } from "../../src/core/normalize.ts";
import {
  canonicalize,
  parseWikidataFilms,
  type WikidataFilmsPayload,
} from "../../scripts/import/wikidata-films.parse.ts";

// Real Wikidata responses recorded on 2026-12-13, trimmed to 33 films (top 30 plus edge cases).
const payload = JSON.parse(
  readFileSync(new URL("./fixtures/wikidata-films.json", import.meta.url), "utf8"),
) as WikidataFilmsPayload;
const FETCHED_ON = "2026-12-13";
const { films, rejected } = parseWikidataFilms(payload, FETCHED_ON);
const film = (qid: string) => {
  const f = films.find((x) => x.qid === qid);
  if (!f) throw new Error(`${qid} missing`);
  return f;
};

describe("parseWikidataFilms", () => {
  it("returns one row per film", () => {
    expect(films).toHaveLength(33);
    expect(new Set(films.map((f) => f.qid)).size).toBe(films.length);
  });

  it("names films whose only label is multilingual (mul)", () => {
    expect(film("Q24871").name).toBe("Avatar");
    expect(film("Q44578").name).toBe("Titanic");
  });

  it("keeps the dated worldwide figure and drops the US-only one", () => {
    expect(film("Q24871").observations).toEqual([
      {
        value: 2847379794,
        periodEnd: "2022-03-26",
        undated: false,
        statementIds: expect.any(Array),
      },
    ]);
    expect(rejected).toContainEqual({
      qid: "Q24871",
      reason: expect.stringMatching(/regional figure \(Q30\)$/),
    });
  });

  it("uses only preferred statements when one exists", () => {
    const endgame = film("Q23781155");
    expect(endgame.observations.map((o) => o.value)).toEqual([2797501328]);
  });

  it("drops deprecated statements", () => {
    expect(film("Q246283").observations.map((o) => o.value)).toEqual([1281508100]);
    expect(rejected).toContainEqual({
      qid: "Q246283",
      reason: expect.stringMatching(/deprecated$/),
    });
  });

  it("dates undated figures to the fetch day and keeps the largest", () => {
    const [obs, ...rest] = film("Q131937861").observations;
    expect(rest).toEqual([]);
    expect(obs).toMatchObject({ value: 2267446370, periodEnd: FETCHED_ON, undated: true });
    expect(obs!.statementIds.length).toBeGreaterThanOrEqual(2);
  });

  it("drops a country-only figure but keeps the worldwide one", () => {
    expect(film("Q107273994").observations.map((o) => o.value)).toEqual([902172234]);
  });

  it("uses the earliest publication date as the release date", () => {
    expect(film("Q24871").releaseDate).toMatch(/^2009-/);
    expect(film("Q44578").releaseDate).toMatch(/^1997-/);
  });

  it("keeps aliases distinct from the name and from each other", () => {
    expect(film("Q23781155").aliases).toEqual(expect.arrayContaining(["Avengers 4", "Endgame"]));
    for (const f of films) {
      const keys = f.aliases.map(normalize);
      expect(keys).not.toContain(normalize(f.name));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("rejects a film with no worldwide figure", () => {
    const only = {
      statements: {
        head: { vars: [] },
        results: {
          bindings: [
            {
              film: { type: "uri", value: "http://www.wikidata.org/entity/Q1" },
              statement: { type: "uri", value: "http://www.wikidata.org/entity/statement/S1" },
              amount: { type: "literal", value: "900000000" },
              rank: { type: "uri", value: "http://wikiba.se/ontology#NormalRank" },
              place: { type: "uri", value: "http://www.wikidata.org/entity/Q30" },
            },
          ],
        },
      },
      details: { head: { vars: [] }, results: { bindings: [] } },
    };
    const parsed = parseWikidataFilms(only, FETCHED_ON);
    expect(parsed.films).toEqual([]);
    expect(parsed.rejected).toContainEqual({ qid: "Q1", reason: "no worldwide figure" });
  });
});

describe("canonicalize", () => {
  it("gives the same output whatever order Wikidata returns rows in", () => {
    const shuffled: WikidataFilmsPayload = {
      statements: {
        ...payload.statements,
        results: { bindings: [...payload.statements.results.bindings].reverse() },
      },
      details: payload.details,
    };
    expect(JSON.stringify(canonicalize(shuffled))).toBe(JSON.stringify(canonicalize(payload)));
  });
});
