// Which puzzle a date gets. Dates are ISO strings ("2026-12-13"); "now" is always passed in.
import { LAUNCH_DATE, THEMES, type ThemeId } from "../config/scoring.ts";
import type { DailyPuzzle } from "./types.ts";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Midnight UTC of the date, in ms. Throws on anything that is not a real calendar date. */
export function dateToUtcMs(date: string): number {
  const m = ISO_DATE.exec(date);
  if (!m) throw new Error(`Not an ISO date: ${date}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  // Date.UTC rolls 2026-02-30 over to March; a real date round-trips unchanged.
  if (utcMsToDate(ms) !== date) throw new Error(`Not a real date: ${date}`);
  return ms;
}

export function isIsoDate(date: string): boolean {
  try {
    dateToUtcMs(date);
    return true;
  } catch {
    return false;
  }
}

export const utcMsToDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, days: number): string =>
  utcMsToDate(dateToUtcMs(date) + days * DAY_MS);

export const daysBetween = (from: string, to: string): number =>
  Math.round((dateToUtcMs(to) - dateToUtcMs(from)) / DAY_MS);

/** Puzzle #1 is the launch date; each later day adds one. */
export const puzzleNumber = (date: string, launchDate: string = LAUNCH_DATE): number =>
  daysBetween(launchDate, date) + 1;

/** The newest date anyone on Earth can be living in (UTC+14). Later dates are refused. */
export const latestPlayableDate = (nowMs: number): string => utcMsToDate(nowMs + 14 * HOUR_MS);

export const isPlayable = (date: string, nowMs: number): boolean =>
  isIsoDate(date) && date <= latestPlayableDate(nowMs);

/** When a date has ended everywhere (UTC−12): the day cache for it can expire. */
export const dateEndsEverywhereMs = (date: string): number =>
  dateToUtcMs(date) + DAY_MS + 12 * HOUR_MS;

/** A small deterministic PRNG (mulberry32) seeded from a string. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ThemePools = Partial<Record<ThemeId, readonly string[]>>;

/**
 * The puzzle for a date: the scheduled one if there is one, otherwise for each theme slot
 * a deterministic pick from that theme's pool, seeded by the date, so a day is never blank.
 * A theme with an empty pool gives an empty (null) slot. Dates before launch have no
 * fallback; they are served only if explicitly scheduled.
 */
export function puzzleForDate(
  date: string,
  schedule: readonly DailyPuzzle[],
  pools: ThemePools,
  launchDate: string = LAUNCH_DATE,
): DailyPuzzle | null {
  const scheduled = schedule.find((p) => p.date === date);
  if (scheduled) return scheduled;
  if (date < launchDate) return null;
  const categoryIds = THEMES.map(({ id }) => {
    const ids = [...new Set(pools[id] ?? [])].sort();
    if (ids.length === 0) return null;
    return ids[Math.floor(seededRandom(`${date}:${id}`)() * ids.length)]!;
  });
  return { date, number: puzzleNumber(date, launchDate), categoryIds };
}
