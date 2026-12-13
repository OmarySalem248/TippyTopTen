// Usage:
//   npm run import -- wikidata-films [--from-file payload.json] [--save payload.json] [--no-check]
//   npm run import -- wikipedia <metric_key> [--save payload.json]
//     --from-file  import a recorded response instead of calling the source
//     --save       also write the fetched response to a file (to record test fixtures)
//     --no-check   skip the Wikipedia cross-check that follows every importer
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { formatUsd } from "../lib/freeze.ts";
import { connect } from "../lib/db.ts";
import type { WikidataFilmsPayload } from "./wikidata-films.parse.ts";
import { fetchWikidataFilms, importWikidataFilms } from "./wikidata-films.ts";
import { checkAgainstWikipedia, fetchWikipediaList, formatReport } from "./wikipedia-check.ts";
import { WIKIPEDIA_LISTS } from "./wikipedia.parse.ts";

/** Metrics each importer feeds; each is cross-checked against Wikipedia afterwards. */
const IMPORTERS = { "wikidata-films": ["box_office_usd"] } as const;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    "from-file": { type: "string" },
    save: { type: "string" },
    "no-check": { type: "boolean" },
  },
});

const [name, metricArg] = positionals;
const today = new Date().toISOString().slice(0, 10);
const sql = connect();

async function save(payload: unknown) {
  if (!values.save) return;
  await writeFile(values.save, JSON.stringify(payload, null, 1) + "\n");
  console.log(`Saved response to ${values.save}`);
}

async function wikipediaCheck(metricKey: string) {
  const list = WIKIPEDIA_LISTS[metricKey];
  if (!list) {
    console.log(`No Wikipedia list registered for ${metricKey}; not cross-checked.`);
    return;
  }
  console.log(`Fetching Wikipedia: ${list.page}...`);
  const payload = await fetchWikipediaList(list);
  if (name === "wikipedia") await save(payload);
  const report = await sql.begin((tx) => checkAgainstWikipedia(tx, metricKey, payload, today));
  for (const line of formatReport(report, formatUsd)) console.log(line);
}

async function wikidataFilms() {
  let payload: WikidataFilmsPayload;
  if (values["from-file"]) {
    payload = JSON.parse(await readFile(values["from-file"], "utf8")) as WikidataFilmsPayload;
  } else {
    console.log("Querying Wikidata (this takes about a minute)...");
    payload = await fetchWikidataFilms();
  }
  await save(payload);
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
}

try {
  if (name === "wikipedia") {
    if (!metricArg) throw new Error(`Name a metric: ${Object.keys(WIKIPEDIA_LISTS).join(", ")}`);
    await wikipediaCheck(metricArg);
  } else if (name === "wikidata-films") {
    await wikidataFilms();
    if (!values["no-check"]) for (const m of IMPORTERS[name]) await wikipediaCheck(m);
  } else {
    throw new Error(
      `Unknown importer '${name ?? ""}'. Available: ${[...Object.keys(IMPORTERS), "wikipedia"].join(", ")}`,
    );
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
