import { connect } from "../../scripts/lib/db.ts";
import { cleanupFixtureDay, seedFixtureDay } from "../fixtures/fixtureDay.ts";
import { waitForFunctions } from "../fixtures/functions.ts";

/**
 * Seeds the fixture day in the local Supabase stack and waits for the edge functions (the app
 * build that runs first can restart them); returns the teardown.
 */
export default async function globalSetup() {
  const sql = connect();
  await seedFixtureDay(sql);
  await sql.end();
  await waitForFunctions(
    `${process.env.VITE_SUPABASE_URL ?? "http://localhost:54321"}/functions/v1`,
  );
  return async () => {
    const teardown = connect();
    await cleanupFixtureDay(teardown);
    await teardown.end();
  };
}
