import { connect } from "../../scripts/lib/db.ts";
import { cleanupFixtureDay, seedFixtureDay } from "../fixtures/fixtureDay.ts";

/** Seeds the fixture day in the local Supabase stack; returns the teardown. */
export default async function globalSetup() {
  const sql = connect();
  await seedFixtureDay(sql);
  await sql.end();
  return async () => {
    const teardown = connect();
    await cleanupFixtureDay(teardown);
    await teardown.end();
  };
}
