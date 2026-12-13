import { describe, expect, it } from "vitest";
import {
  addDays,
  dateEndsEverywhereMs,
  isIsoDate,
  isPlayable,
  latestPlayableDate,
  puzzleForDate,
  puzzleNumber,
} from "../../src/core/daily.ts";
import type { DailyPuzzle } from "../../src/core/types.ts";

const POOL = ["a", "b", "c", "d", "e", "f", "g", "h"];
const at = (iso: string) => Date.parse(iso);

describe("puzzle number", () => {
  it("is 1 on launch day and counts up by day", () => {
    expect(puzzleNumber("2026-12-13", "2026-12-13")).toBe(1);
    expect(puzzleNumber("2026-12-14", "2026-12-13")).toBe(2);
  });
  it("counts across month, year and leap-day boundaries", () => {
    expect(puzzleNumber("2027-01-01", "2026-12-13")).toBe(20);
    expect(puzzleNumber("2028-03-01", "2028-02-28")).toBe(3);
  });
});

describe("dates", () => {
  it("rejects strings that are not real dates", () => {
    expect(isIsoDate("2026-12-13")).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "13/12/2026", ""]) {
      expect(isIsoDate(bad)).toBe(false);
    }
  });
  it("adds days across a year boundary", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
});

describe("puzzleForDate", () => {
  it("returns the same fallback puzzle for the same date every time", () => {
    const first = puzzleForDate("2027-03-14", [], POOL);
    for (let i = 0; i < 5; i++)
      expect(puzzleForDate("2027-03-14", [], [...POOL].reverse())).toEqual(first);
  });
  it("picks three different categories from the pool", () => {
    const { categoryIds } = puzzleForDate("2027-03-14", [], POOL);
    expect(categoryIds).toHaveLength(3);
    expect(new Set(categoryIds).size).toBe(3);
    for (const id of categoryIds) expect(POOL).toContain(id);
  });
  it("varies the fallback from day to day", () => {
    const picks = new Set(
      Array.from({ length: 10 }, (_, i) =>
        puzzleForDate(addDays("2027-01-01", i), [], POOL).categoryIds.join(),
      ),
    );
    expect(picks.size).toBeGreaterThan(1);
  });
  it("prefers the scheduled puzzle", () => {
    const scheduled: DailyPuzzle = { date: "2027-03-14", number: 92, categoryIds: ["x", "y", "z"] };
    expect(puzzleForDate("2027-03-14", [scheduled], POOL)).toBe(scheduled);
  });
  it("numbers fallback puzzles from the launch date", () =>
    expect(puzzleForDate("2026-12-14", [], POOL).number).toBe(2));
  it("refuses a pool that is too small", () =>
    expect(() => puzzleForDate("2027-03-14", [], ["a", "b"])).toThrow(/pool/));
});

describe("playable dates", () => {
  it("allows a date once it has started anywhere (UTC+14)", () => {
    expect(latestPlayableDate(at("2026-12-13T09:59:59Z"))).toBe("2026-12-13");
    expect(latestPlayableDate(at("2026-12-13T10:00:00Z"))).toBe("2026-12-14");
  });
  it("refuses future dates and invalid strings", () => {
    const now = at("2026-12-13T12:00:00Z");
    expect(isPlayable("2026-12-14", now)).toBe(true);
    expect(isPlayable("2026-12-15", now)).toBe(false);
    expect(isPlayable("2026-12-01", now)).toBe(true);
    expect(isPlayable("nonsense", now)).toBe(false);
  });
  it("ends a date once it is over everywhere (UTC−12)", () =>
    expect(new Date(dateEndsEverywhereMs("2026-12-13")).toISOString()).toBe(
      "2026-12-14T12:00:00.000Z",
    ));
});
