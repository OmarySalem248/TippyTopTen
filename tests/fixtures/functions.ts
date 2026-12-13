// `supabase functions serve` restarts the runtime whenever a project file changes, and starting a
// test runner or building the app writes files. Wait until every function answers before testing.

/** Answers only our code gives: the gateway sends 502 while the runtime restarts, never 403/400. */
async function ready(base: string): Promise<boolean> {
  try {
    const puzzle = await fetch(`${base}/puzzle?date=2999-01-01`);
    if (puzzle.status !== 403) return false;
    for (const name of ["guess", "reveal", "result"]) {
      const res = await fetch(`${base}/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (res.status !== 400) return false;
    }
    return true;
  } catch {
    return false; // not listening yet
  }
}

export async function waitForFunctions(base: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  // Two good checks in a row, a second apart, so a restart that is about to happen is not missed.
  let good = 0;
  while (Date.now() < deadline) {
    good = (await ready(base)) ? good + 1 : 0;
    if (good === 2) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Edge functions at ${base} did not answer within ${timeoutMs / 1000}s.`);
}
