import { describe, expect, it } from "vitest";
import { normalize } from "../../src/core/normalize.ts";
import {
  GuessResponseSchema,
  PuzzleResponseSchema,
  ResultResponseSchema,
  RevealResponseSchema,
} from "../../src/core/schema.ts";
import { FILMS } from "../unit/fixtures.ts";
import { API, DATE, FILMS_ID, OTHER_ID, WORLD_ID, call, sql } from "./setup.ts";

const guess = (text: string, categoryId = FILMS_ID, date = DATE) =>
  call("guess", { date, categoryId, guess: text });

describe("GET /puzzle", () => {
  it("returns the day's three slots with empty ones marked coming soon", async () => {
    const { status, body } = await call(`puzzle?date=${DATE}`);
    expect(status).toBe(200);
    const puzzle = PuzzleResponseSchema.parse(body);
    expect(puzzle.number).toBe(0);
    expect(puzzle.slots.map((s) => s.theme)).toEqual(["pop-culture", "world", "misc"]);
    expect(puzzle.slots[0]!.category).toMatchObject({ id: FILMS_ID, slots: 20 });
    expect(puzzle.slots[1]!.category).toMatchObject({ id: WORLD_ID });
    expect(puzzle.slots[2]!.category).toBeNull();
  });

  it("contains no answer name, alias or value", async () => {
    const { body } = await call(`puzzle?date=${DATE}`);
    const text = normalize(JSON.stringify(body));
    for (const f of FILMS) {
      for (const key of [f.name, ...f.aliases].map(normalize).filter((k) => k.length > 3)) {
        expect(text, f.name).not.toContain(key);
      }
    }
    expect(JSON.stringify(body)).not.toMatch(/"(value|aliases|answers|rank|display)"/);
  });

  it("refuses a date that has not started anywhere", async () => {
    const { status } = await call("puzzle?date=2099-01-01");
    expect(status).toBe(403);
  });

  it("rejects a malformed date and 404s an unscheduled pre-launch date", async () => {
    expect((await call("puzzle?date=13-12-2026")).status).toBe(400);
    expect((await call("puzzle?date=2000-01-02")).status).toBe(404);
  });
});

describe("POST /guess", () => {
  const hitRank = async (text: string) => {
    const r = GuessResponseSchema.parse((await guess(text)).body);
    return r.kind === "hit" ? r.answer.rank : r.kind;
  };

  it("hits exact names, aliases and typos within the threshold", async () => {
    expect(await hitRank("Titanic")).toBe(8);
    expect(await hitRank("endgame")).toBe(2);
    expect(await hitRank("Titanc")).toBe(8);
    expect(await hitRank("the lion king")).toBe(11);
  });

  it("returns the one answer it hit, with its value", async () => {
    const r = GuessResponseSchema.parse((await guess("Titanic")).body);
    expect(r).toEqual({
      kind: "hit",
      answer: { rank: 8, name: "Titanic", value: 992, display: "992 u" },
    });
  });

  it("misses ambiguous and wrong guesses, and flags invalid ones", async () => {
    expect(await hitRank("Avengers 3")).toBe("miss"); // equally close to two answers
    expect(await hitRank("Casablanca")).toBe("miss");
    expect(await hitRank("a")).toBe("invalid");
  });

  it("serves a second guess for the same date from the day cache", async () => {
    await guess("Titanic");
    const second = await guess("Barbie");
    expect(second.cache).toBe("hit");
  });

  it("refuses categories that are not part of that day", async () => {
    expect((await guess("Titanic", OTHER_ID)).status).toBe(404);
  });

  it("refuses future dates and bad bodies", async () => {
    expect((await guess("Titanic", FILMS_ID, "2099-01-01")).status).toBe(403);
    expect((await call("guess", { date: DATE, categoryId: FILMS_ID })).status).toBe(400);
    expect(
      (await call("guess", { date: DATE, categoryId: FILMS_ID, guess: "x".repeat(101) })).status,
    ).toBe(400);
  });
});

describe("POST /reveal", () => {
  it("returns all 20 answers in rank order", async () => {
    const { status, body } = await call("reveal", { date: DATE, categoryId: FILMS_ID });
    expect(status).toBe(200);
    const { answers } = RevealResponseSchema.parse(body);
    expect(answers.map((a) => a.rank)).toEqual(FILMS.map((f) => f.rank));
    expect(answers[0]).toEqual({ rank: 1, name: "Avatar", value: 999, display: "999 u" });
  });
});

describe("POST /result", () => {
  it("stores the result with a score recomputed on the server", async () => {
    const { status, body } = await call("result", {
      date: DATE,
      categoryId: FILMS_ID,
      foundRanks: [1, 2, 3, 4, 5],
      strikes: 3,
      score: 99999, // ignored
    });
    expect(status).toBe(201);
    expect(ResultResponseSchema.parse(body).score).toBe(125);
    const [row] = await sql`
      select score, strikes, found_ranks from results
      where puzzle_date = ${DATE} order by id desc limit 1`;
    expect(row).toEqual({ score: 125, strikes: 3, found_ranks: [1, 2, 3, 4, 5] });
  });

  it("rejects impossible results", async () => {
    const post = (foundRanks: unknown, strikes: unknown) =>
      call("result", { date: DATE, categoryId: FILMS_ID, foundRanks, strikes });
    expect((await post([1, 1], 0)).status).toBe(400);
    expect((await post([21], 0)).status).toBe(400);
    expect((await post([1], 4)).status).toBe(400);
    expect((await post("1,2", 0)).status).toBe(400);
  });
});

describe("CORS", () => {
  it("answers the browser's preflight", async () => {
    const res = await fetch(`${API}/guess`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });
});
