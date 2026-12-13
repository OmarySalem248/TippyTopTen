// In-memory cache of each day's full puzzle, one per function instance.
// Everyone plays the same puzzle, so almost every request is a hit.
// Pure TypeScript (the loader and clock are injected), so it is unit tested under Node.
import { dateEndsEverywhereMs } from "../../../src/core/daily.ts";

const HOUR_MS = 3_600_000;

export interface DayCache<T> {
  /** The day's puzzle, loading it on a miss. `hit` says whether the store was skipped. */
  get(date: string): Promise<{ value: T; hit: boolean }>;
  /** How many times the loader ran (a miss reads the database once). */
  readonly loads: number;
}

/**
 * Entries live until their date has ended everywhere (UTC−12), and at least an hour,
 * so past dates (the archive) are cached too. Concurrent misses share one load.
 */
export function createDayCache<T>(
  load: (date: string) => Promise<T>,
  now: () => number = () => Date.now(),
): DayCache<T> {
  const entries = new Map<string, { value: Promise<T>; expiresAt: number }>();
  let loads = 0;

  return {
    async get(date) {
      const t = now();
      const cached = entries.get(date);
      if (cached && cached.expiresAt > t) return { value: await cached.value, hit: true };

      for (const [key, entry] of entries) if (entry.expiresAt <= t) entries.delete(key);
      loads++;
      const value = load(date);
      entries.set(date, { value, expiresAt: Math.max(dateEndsEverywhereMs(date), t + HOUR_MS) });
      try {
        return { value: await value, hit: false };
      } catch (err) {
        entries.delete(date); // never cache a failure
        throw err;
      }
    },
    get loads() {
      return loads;
    },
  };
}
