import { describe, expect, it } from "vitest";
import { SCORING } from "../../src/config/scoring.ts";
import { newDay } from "../../src/core/game.ts";
import {
  maxCategoryScore,
  pointsForRank,
  scoreCategory,
  scoreDay,
} from "../../src/core/scoring.ts";

const ranks = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe("scoring", () => {
  it("gives the table's points per rank", () => {
    expect([1, 2, 3, 4, 5].map((r) => pointsForRank(r))).toEqual([30, 25, 20, 15, 10]);
    expect([6, 10, 11, 20].map((r) => pointsForRank(r))).toEqual([5, 5, 1, 1]);
  });

  it("adds exactly 25 when all of the top 5 are found", () => {
    const without = ranks(1, 5).reduce((s, r) => s + pointsForRank(r), 0);
    expect(scoreCategory(ranks(1, 5)) - without).toBe(25);
    expect(scoreCategory(ranks(1, 4))).toBe(90); // no bonus without #5
  });

  it("scores a perfect category at 160", () => {
    expect(scoreCategory(ranks(1, 20))).toBe(160);
    expect(maxCategoryScore()).toBe(160);
  });

  it("does not count a rank twice", () => expect(scoreCategory([8, 8])).toBe(5));

  it("scores an empty category at 0", () => expect(scoreCategory([])).toBe(0));

  it("sums the day, so a perfect day is 480", () => {
    const day = newDay("2026-12-13", ["a", "b", "c"]);
    day.categories.forEach((c) => (c.found = ranks(1, 20)));
    expect(scoreDay(day)).toBe(480);
  });

  it("reads every value from the config", () => {
    const custom = { ...SCORING, top5Bonus: 0, top5: { ...SCORING.top5, 1: 100 } };
    expect(scoreCategory(ranks(1, 5), custom)).toBe(100 + 25 + 20 + 15 + 10);
  });
});
