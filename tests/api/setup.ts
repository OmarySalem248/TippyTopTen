import { afterAll, beforeAll } from "vitest";
import { connect } from "../../scripts/lib/db.ts";
import { cleanupFixtureDay, seedFixtureDay } from "../fixtures/fixtureDay.ts";
import { waitForFunctions } from "../fixtures/functions.ts";

export { DATE, FILMS_ID, OTHER_ID, WORLD_ID } from "../fixtures/fixtureDay.ts";
export const API = process.env.API_URL ?? "http://localhost:54321/functions/v1";

const sql = connect();

beforeAll(async () => {
  await seedFixtureDay(sql);
  await waitForFunctions(API);
}, 90_000);

afterAll(async () => {
  await cleanupFixtureDay(sql);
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
