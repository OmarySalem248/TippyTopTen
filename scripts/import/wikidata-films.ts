// Wikidata films importer: fetch box office figures, store the raw response,
// resolve films by Wikidata id, and add one observation per dated figure.
import { createHash } from "node:crypto";
import { normalize } from "../../src/core/normalize.ts";
import type { Tx } from "../lib/db.ts";
import {
  STATEMENTS_QUERY,
  canonicalize,
  detailsQuery,
  filmQids,
  parseWikidataFilms,
  type Rejection,
  type SparqlJson,
  type WikidataFilmsPayload,
} from "./wikidata-films.parse.ts";

const SOURCE_ID = "wikidata";
const ENDPOINT = "https://query.wikidata.org/sparql";
const METRIC = "box_office_usd";

async function runSparql(query: string): Promise<SparqlJson> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "TippyTopTen-importer/0.1",
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Wikidata query failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as SparqlJson;
}

export async function fetchWikidataFilms(): Promise<WikidataFilmsPayload> {
  // The query service can serve a cached result for an identical query text, which hides
  // recent edits. A timestamp comment makes each fetch a new query.
  const fresh = `\n# fetched ${new Date().toISOString()}`;
  const statements = await runSparql(STATEMENTS_QUERY + fresh);
  const details = await runSparql(detailsQuery(filmQids(statements)) + fresh);
  return canonicalize({ statements, details });
}

export interface ImportSummary {
  alreadyStored: boolean; // this exact response was imported before and was reprocessed
  importId: string | null;
  created: number;
  matched: number;
  updated: number;
  aliasesAdded: number;
  observationsAdded: number;
  observationsCorrected: number; // same film, date and source, new value
  rejected: Rejection[];
}

/** Imports one payload. Call inside a transaction; it either fully applies or not at all. */
export async function importWikidataFilms(
  tx: Tx,
  payload: WikidataFilmsPayload,
  fetchedOn: string,
): Promise<ImportSummary> {
  const [source] = await tx`select approved from facts.sources where id = ${SOURCE_ID}`;
  if (!source?.approved) {
    throw new Error(`Source '${SOURCE_ID}' is not approved in facts.sources; refusing to import.`);
  }

  const canonical = canonicalize(payload);
  const checksum = createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
  const summary: ImportSummary = {
    alreadyStored: false,
    importId: null,
    created: 0,
    matched: 0,
    updated: 0,
    aliasesAdded: 0,
    observationsAdded: 0,
    observationsCorrected: 0,
    rejected: [],
  };

  // The same response is stored once. Seeing it again reprocesses it under its original
  // import id and fetch date; every write below is idempotent, so that is safe.
  const [stored] = await tx`
    select id, fetched_at::date::text as fetched_on from facts.raw_imports
    where source_id = ${SOURCE_ID} and checksum = ${checksum}`;
  let asOfFetch = fetchedOn;
  if (stored) {
    summary.alreadyStored = true;
    summary.importId = stored.id as string;
    asOfFetch = stored.fetched_on as string;
  } else {
    const [raw] = await tx`
      insert into facts.raw_imports (source_id, fetched_at, checksum, payload)
      values (${SOURCE_ID}, ${fetchedOn}, ${checksum}, ${tx.json(canonical as never)})
      returning id`;
    summary.importId = raw!.id as string;
  }

  const { films, rejected } = parseWikidataFilms(canonical, asOfFetch);
  summary.rejected = rejected;

  for (const film of films) {
    const releaseYear = film.releaseDate ? Number(film.releaseDate.slice(0, 4)) : null;
    const [known] = await tx`
      select e.id, e.canonical_name, f.release_date::text as release_date
      from facts.external_ids x
      join facts.entities e on e.id = x.entity_id
      join facts.films f on f.entity_id = e.id
      where x.system = ${SOURCE_ID} and x.value = ${film.qid}`;

    let entityId: string;
    if (known) {
      entityId = known.id as string;
      summary.matched++;
      if (known.canonical_name !== film.name || known.release_date !== film.releaseDate) {
        await tx`update facts.entities set canonical_name = ${film.name} where id = ${entityId}`;
        await tx`
          update facts.films set release_date = ${film.releaseDate}, release_year = ${releaseYear}
          where entity_id = ${entityId}`;
        summary.updated++;
      }
    } else {
      const [created] = await tx`
        insert into facts.entities (kind, canonical_name) values ('film', ${film.name}) returning id`;
      entityId = created!.id as string;
      await tx`
        insert into facts.films (entity_id, release_date, release_year)
        values (${entityId}, ${film.releaseDate}, ${releaseYear})`;
      await tx`
        insert into facts.external_ids (entity_id, system, value)
        values (${entityId}, ${SOURCE_ID}, ${film.qid})`;
      summary.created++;
    }

    for (const alias of film.aliases) {
      const added = await tx`
        insert into facts.aliases (entity_id, alias, normalized, source_id)
        values (${entityId}, ${alias}, ${normalize(alias)}, ${SOURCE_ID})
        on conflict (entity_id, normalized) do nothing`;
      summary.aliasesAdded += added.count;
    }

    // A new date adds a row. The same source giving a different value for the same date is a
    // correction of that figure, so it replaces the row. Frozen answers are copies and never change.
    for (const obs of film.observations) {
      const detail = { wikidata_statements: obs.statementIds, undated: obs.undated };
      const [row] = await tx`
        insert into facts.observations
          (entity_id, metric_key, value, region, period_end, detail, source_id, import_id)
        values (${entityId}, ${METRIC}, ${obs.value}, 'WORLD', ${obs.periodEnd},
                ${tx.json(detail)}, ${SOURCE_ID}, ${summary.importId})
        on conflict (entity_id, metric_key, region, period_end, source_id) do update
          set value = excluded.value, detail = excluded.detail, import_id = excluded.import_id
          where facts.observations.value is distinct from excluded.value
        returning (xmax = 0) as inserted`;
      if (row?.inserted) summary.observationsAdded++;
      else if (row) summary.observationsCorrected++;
    }
  }

  return summary;
}
