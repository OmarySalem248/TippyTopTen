// Loads a day's full puzzle (answers included) from Postgres. Server-side only.
import postgres from "npm:postgres@3.4.7";
import { THEMES, type ThemeId } from "../../../src/config/scoring.ts";
import { puzzleForDate } from "../../../src/core/daily.ts";
import type { Answer, DailyPuzzle } from "../../../src/core/types.ts";
import type { PublicCategory, PuzzleResponse } from "../../../src/core/api.ts";
import { createDayCache } from "./dayCache.ts";

export interface FullCategory extends PublicCategory {
  theme: ThemeId;
  answers: Answer[];
}

export interface LoadedDay {
  date: string;
  number: number;
  slots: { theme: ThemeId; label: string; category: FullCategory | null }[];
}

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, onnotice: () => {} });

/** The schedule row for a date, or the persisted fallback pick (so a played day never changes). */
async function dailyPuzzle(date: string): Promise<DailyPuzzle | null> {
  const read = async () => {
    const [row] = await sql`
      select date::text as date, number, category_ids from daily_puzzles where date = ${date}`;
    return row
      ? { date: row.date, number: row.number, categoryIds: row.category_ids as (string | null)[] }
      : null;
  };
  const scheduled = await read();
  if (scheduled) return scheduled;

  const rows = await sql`
    select id, theme from categories where status = 'published' and not is_sample`;
  const pools: Partial<Record<ThemeId, string[]>> = {};
  for (const r of rows) (pools[r.theme as ThemeId] ??= []).push(r.id as string);

  const picked = puzzleForDate(date, [], pools);
  if (!picked) return null;
  await sql`
    insert into daily_puzzles (date, number, category_ids)
    values (${date}, ${picked.number}, ${picked.categoryIds as string[]})
    on conflict do nothing`;
  return (await read()) ?? picked;
}

export async function loadDay(date: string): Promise<LoadedDay | null> {
  const puzzle = await dailyPuzzle(date);
  if (!puzzle) return null;

  const ids = puzzle.categoryIds.filter((id): id is string => id !== null);
  const rows = ids.length
    ? await sql`
        select c.id, c.title, c.prompt, c.unit, c.theme,
               c.source_name, c.source_url, c.source_as_of::text as as_of,
               json_agg(json_build_object(
                 'rank', a.rank, 'name', a.name, 'aliases', a.aliases,
                 'value', a.value, 'display', a.display) order by a.rank) as answers
        from categories c
        join answers a on a.category_id = c.id
        where c.id = any(${ids})
        group by c.id`
    : [];

  const byId = new Map<string, FullCategory>(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        title: r.title,
        prompt: r.prompt,
        unit: r.unit,
        theme: r.theme,
        source: { name: r.source_name, url: r.source_url, asOf: r.as_of },
        slots: (r.answers as unknown[]).length,
        answers: (r.answers as Answer[]).map((a) => ({ ...a, value: Number(a.value) })),
      },
    ]),
  );

  return {
    date: puzzle.date,
    number: puzzle.number,
    slots: THEMES.map((t, i) => {
      const id = puzzle.categoryIds[i];
      return { theme: t.id, label: t.label, category: (id && byId.get(id)) || null };
    }),
  };
}

export const dayCache = createDayCache(loadDay);

/** What the browser may see before playing: titles and empty slots, never answers. */
export function publicDay(day: LoadedDay): PuzzleResponse {
  return {
    date: day.date,
    number: day.number,
    slots: day.slots.map(({ theme, label, category }) => ({
      theme,
      label,
      category: category && {
        id: category.id,
        title: category.title,
        prompt: category.prompt,
        unit: category.unit,
        source: category.source,
        slots: category.slots,
      },
    })),
  };
}

export function findCategory(day: LoadedDay, categoryId: string): FullCategory | null {
  return day.slots.find((s) => s.category?.id === categoryId)?.category ?? null;
}

export { sql };
