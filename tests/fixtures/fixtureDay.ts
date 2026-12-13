// A fixture day on 2000-01-01, before launch, so it is reached only by its explicit schedule
// row and never collides with a real day. Used by the API and end-to-end tests.
// Slots: pop culture = FILMS_ID, world = WORLD_ID, misc = empty (coming soon).
import type postgres from "postgres";
import { FILMS } from "../unit/fixtures.ts";

export const DATE = "2000-01-01";
export const FILMS_ID = "test-fixture-films";
export const WORLD_ID = "test-fixture-world";
export const OTHER_ID = "test-fixture-other"; // published, but not part of DATE
const IDS = [FILMS_ID, WORLD_ID, OTHER_ID];

// Sample data: titles say so, and values are made up.
const WORLD = Array.from({ length: 20 }, (_, i) => ({
  rank: i + 1,
  name: `Sample city ${String.fromCharCode(65 + i)}${String.fromCharCode(65 + i)}`,
  aliases: [] as string[],
}));

export async function cleanupFixtureDay(sql: postgres.Sql) {
  await sql`delete from results where puzzle_date = ${DATE}`;
  await sql`delete from daily_puzzles where date = ${DATE}`;
  await sql`delete from categories where id = any(${IDS})`;
}

export async function seedFixtureDay(sql: postgres.Sql) {
  await cleanupFixtureDay(sql);
  const categories = [
    {
      id: FILMS_ID,
      title: "Sample: films by made-up popularity",
      theme: "pop-culture",
      rows: FILMS,
    },
    { id: WORLD_ID, title: "Sample: cities by made-up size", theme: "world", rows: WORLD },
    { id: OTHER_ID, title: "Sample: not scheduled", theme: "pop-culture", rows: FILMS },
  ];
  for (const c of categories) {
    await sql`
      insert into categories
        (id, title, unit, source_name, source_url, source_as_of, theme, status, is_sample)
      values (${c.id}, ${c.title}, 'made-up units', 'Test fixture', 'https://example.com',
              ${DATE}, ${c.theme}, 'published', true)`;
    for (const a of c.rows) {
      await sql`
        insert into answers (category_id, rank, name, aliases, value, display)
        values (${c.id}, ${a.rank}, ${a.name}, ${a.aliases}, ${1000 - a.rank}, ${`${1000 - a.rank} u`})`;
    }
  }
  await sql`
    insert into daily_puzzles (date, number, category_ids)
    values (${DATE}, 0, ${[FILMS_ID, WORLD_ID, null] as string[]})`;
}
