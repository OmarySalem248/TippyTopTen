import { describe, expect, it } from "vitest";
import {
  addDays,
  dateEndsEverywhereMs,
  isIsoDate,
  isPlayable,
  latestPlayableDate,
  puzzleForDate,
  puzzleNumber,
  type ThemePools,
} from "../../src/core/daily.ts";
import type { DailyPuzzle } from "../../src/core/types.ts";

const POOLS: ThemePools = { "pop-culture": ["a", "b", "c", "d", "e"], world: ["w1", "w2", "w3"] };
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
  const LAUNCH = "2026-12-13";
  const fallback = (date: string, pools: ThemePools = POOLS) =>
    puzzleForDate(date, [], pools, LAUNCH)!;

  it("returns the same fallback puzzle for the same date every time", () => {
    const first = fallback("2027-03-14");
    const reversed = { "pop-culture": [...POOLS["pop-culture"]!].reverse(), world: POOLS.world };
    for (let i = 0; i < 5; i++) expect(fallback("2027-03-14", reversed)).toEqual(first);
  });
  it("fills one slot per theme, in order, from that theme's pool", () => {
    const [pop, world, misc] = fallback("2027-03-14").categoryIds;
    expect(POOLS["pop-culture"]).toContain(pop);
    expect(POOLS.world).toContain(world);
    expect(misc).toBeNull(); // no misc content yet
  });
  it("leaves every slot empty when there is no content", () =>
    expect(fallback("2027-03-14", {}).categoryIds).toEqual([null, null, null]));
  it("varies the fallback from day to day", () => {
    const picks = new Set(
      Array.from({ length: 10 }, (_, i) => fallback(addDays("2027-01-01", i)).categoryIds.join()),
    );
    expect(picks.size).toBeGreaterThan(1);
  });
  it("prefers the scheduled puzzle, even before launch", () => {
    const scheduled: DailyPuzzle = {
      date: "2000-01-01",
      number: 0,
      categoryIds: ["x", null, null],
    };
    expect(puzzleForDate("2000-01-01", [scheduled], POOLS, LAUNCH)).toBe(scheduled);
  });
  it("has no fallback before launch", () =>
    expect(puzzleForDate("2026-12-12", [], POOLS, LAUNCH)).toBeNull());
  it("numbers fallback puzzles from the launch date", () =>
    expect(fallback("2026-12-14").number).toBe(2));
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
