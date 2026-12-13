// Usage: npm run import -- wikidata-films [--from-file payload.json] [--save payload.json]
//   --from-file  import a recorded response instead of calling Wikidata
//   --save       also write the fetched response to a file (to record test fixtures)
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { connect } from "../lib/db.ts";
import type { WikidataFilmsPayload } from "./wikidata-films.parse.ts";
import { fetchWikidataFilms, importWikidataFilms } from "./wikidata-films.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { "from-file": { type: "string" }, save: { type: "string" } },
});

const name = positionals[0];
if (name !== "wikidata-films") {
  console.error(`Unknown importer '${name ?? ""}'. Available: wikidata-films`);
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
let payload: WikidataFilmsPayload;
if (values["from-file"]) {
  payload = JSON.parse(await readFile(values["from-file"], "utf8")) as WikidataFilmsPayload;
} else {
  console.log("Querying Wikidata (this takes about a minute)...");
  payload = await fetchWikidataFilms();
}
if (values.save) {
  await writeFile(values.save, JSON.stringify(payload, null, 1) + "\n");
  console.log(`Saved response to ${values.save}`);
}

const sql = connect();
try {
  const s = await sql.begin((tx) => importWikidataFilms(tx, payload, today));
  const again = s.alreadyStored ? " (response already stored; reprocessed)" : "";
  console.log(`Import #${s.importId} done${again}.`);
  console.log(`  films created:          ${s.created}`);
  console.log(`  films matched:          ${s.matched} (${s.updated} updated)`);
  console.log(`  aliases added:          ${s.aliasesAdded}`);
  console.log(`  observations added:     ${s.observationsAdded}`);
  console.log(`  observations corrected: ${s.observationsCorrected}`);
  console.log(`  rows rejected:          ${s.rejected.length}`);
  const reasons = new Map<string, number>();
  for (const r of s.rejected) {
    const key = r.reason.replace(/^statement \S+: /, "");
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  for (const [reason, n] of reasons) console.log(`    ${n} x ${reason}`);
} finally {
  await sql.end();
}
