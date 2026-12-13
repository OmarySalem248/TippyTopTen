import { describe, expect, it } from "vitest";
import { createDayCache } from "../../supabase/functions/_shared/dayCache.ts";

const HOUR = 3_600_000;

function setup(start = "2026-12-13T12:00:00Z") {
  let now = Date.parse(start);
  const calls: string[] = [];
  const cache = createDayCache(
    async (date: string) => {
      calls.push(date);
      return { date, version: calls.length };
    },
    () => now,
  );
  return { cache, calls, advance: (ms: number) => (now += ms) };
}

describe("day cache", () => {
  it("loads a date once and serves later requests from memory", async () => {
    const { cache, calls } = setup();
    expect((await cache.get("2026-12-13")).hit).toBe(false);
    expect((await cache.get("2026-12-13")).hit).toBe(true);
    expect(calls).toEqual(["2026-12-13"]);
    expect(cache.loads).toBe(1);
  });

  it("keeps each date separately", async () => {
    const { cache, calls } = setup();
    await cache.get("2026-12-13");
    await cache.get("2026-12-12");
    expect(calls).toEqual(["2026-12-13", "2026-12-12"]);
  });

  it("shares one load between concurrent misses", async () => {
    const { cache, calls } = setup();
    await Promise.all([cache.get("2026-12-13"), cache.get("2026-12-13")]);
    expect(calls).toHaveLength(1);
  });

  it("expires a date once it has ended everywhere (UTC−12)", async () => {
    const { cache, advance } = setup("2026-12-14T11:00:00Z");
    await cache.get("2026-12-13");
    advance(HOUR - 1); // 11:59:59 — still 13 December somewhere
    expect((await cache.get("2026-12-13")).hit).toBe(true);
    advance(2); // past 12:00
    expect((await cache.get("2026-12-13")).hit).toBe(false);
  });

  it("caches past dates for at least an hour", async () => {
    const { cache, advance } = setup();
    await cache.get("2026-01-01");
    advance(HOUR - 1);
    expect((await cache.get("2026-01-01")).hit).toBe(true);
    advance(2);
    expect((await cache.get("2026-01-01")).hit).toBe(false);
  });

  it("does not cache a failed load", async () => {
    let fail = true;
    const cache = createDayCache(async (date: string) => {
      if (fail) throw new Error("db down");
      return date;
    });
    await expect(cache.get("2026-12-13")).rejects.toThrow("db down");
    fail = false;
    expect(await cache.get("2026-12-13")).toEqual({ value: "2026-12-13", hit: false });
  });
});
