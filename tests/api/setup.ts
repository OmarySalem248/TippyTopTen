// Seeds a fixture day on 2000-01-01, before launch, so it can only be reached by its
// explicit schedule row and never collides with a real day. Cleans up after the run.
import { afterAll, beforeAll } from "vitest";
import { connect } from "../../scripts/lib/db.ts";
import { FILMS } from "../unit/fixtures.ts";

export const API = process.env.API_URL ?? "http://localhost:54321/functions/v1";
export const DATE = "2000-01-01";
export const FILMS_ID = "test-api-films";
export const OTHER_ID = "test-api-other"; // published, but not scheduled on DATE

const sql = connect();

async function cleanup() {
  await sql`delete from results where puzzle_date = ${DATE}`;
  await sql`delete from daily_puzzles where date = ${DATE}`;
  await sql`delete from categories where id in (${FILMS_ID}, ${OTHER_ID})`;
}

beforeAll(async () => {
  await cleanup();
  for (const id of [FILMS_ID, OTHER_ID]) {
    await sql`
      insert into categories (id, title, unit, source_name, source_url, source_as_of, theme, status, is_sample)
      values (${id}, 'Sample: test films', 'test units', 'Test fixture', 'https://example.com',
              '2000-01-01', 'pop-culture', 'published', true)`;
    for (const f of FILMS) {
      await sql`
        insert into answers (category_id, rank, name, aliases, value, display)
        values (${id}, ${f.rank}, ${f.name}, ${f.aliases}, ${1000 - f.rank}, ${`${1000 - f.rank} u`})`;
    }
  }
  await sql`insert into daily_puzzles (date, number, category_ids) values (${DATE}, 0, ${[FILMS_ID, null, null] as string[]})`;
});

afterAll(async () => {
  await cleanup();
  await sql.end();
});

export async function call(path: string, body?: unknown) {
  const res = await fetch(`${API}/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, cache: res.headers.get("x-day-cache"), body: await res.json(), res };
}

export { sql };
