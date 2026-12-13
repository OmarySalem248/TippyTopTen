// Pure parsing for the Wikidata films import: SPARQL JSON in, typed rows out.
// No network or database access here, so it is tested against recorded responses.
import { normalize } from "../../src/core/normalize.ts";

export const WORLDWIDE = "Q13780930";
const DEPRECATED = "http://wikiba.se/ontology#DeprecatedRank";
const PREFERRED = "http://wikiba.se/ontology#PreferredRank";

interface SparqlTerm {
  type: string;
  value: string;
  "xml:lang"?: string;
  datatype?: string;
}
export interface SparqlJson {
  head: { vars: string[] };
  results: { bindings: Record<string, SparqlTerm>[] };
}

/** Both query responses, stored together as one raw import. */
export interface WikidataFilmsPayload {
  statements: SparqlJson;
  details: SparqlJson;
}

export interface FilmObservation {
  value: number;
  periodEnd: string; // ISO date the figure is true as of
  undated: boolean; // Wikidata gave no point in time; periodEnd is the fetch date
  statementIds: string[];
}

export interface FilmRow {
  qid: string;
  name: string;
  releaseDate: string | null;
  aliases: string[];
  observations: FilmObservation[];
}

export interface Rejection {
  qid: string;
  reason: string;
}

export interface ParsedFilms {
  films: FilmRow[];
  rejected: Rejection[];
}

const qidOf = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);
const dateOf = (iso: string) => iso.slice(0, 10);

/** Box office statements worth at least this much, in USD, are fetched. */
export const MIN_BOX_OFFICE_USD = 500_000_000;

export const STATEMENTS_QUERY = `
SELECT ?film ?statement ?amount ?rank ?pointInTime ?place WHERE {
  ?film p:P2142 ?statement .
  ?statement psv:P2142 ?quantity ; wikibase:rank ?rank .
  ?quantity wikibase:quantityAmount ?amount ; wikibase:quantityUnit wd:Q4917 .
  FILTER(?amount >= ${MIN_BOX_OFFICE_USD})
  ?film wdt:P31/wdt:P279* wd:Q11424 .
  OPTIONAL { ?statement pq:P585 ?pointInTime }
  OPTIONAL { ?statement pq:P3005 ?place }
}`;

/** Labels (en, or the multilingual "mul" label), aliases and release dates for the given films. */
export function detailsQuery(qids: string[]): string {
  const values = qids.map((q) => `wd:${q}`).join(" ");
  return `
SELECT ?film ?label ?alt ?published WHERE {
  VALUES ?film { ${values} }
  OPTIONAL { ?film rdfs:label ?label . FILTER(LANG(?label) IN ("en", "mul")) }
  OPTIONAL { ?film skos:altLabel ?alt . FILTER(LANG(?alt) IN ("en", "mul")) }
  OPTIONAL { ?film wdt:P577 ?published }
}`;
}

export function filmQids(statements: SparqlJson): string[] {
  const ids = new Set(statements.results.bindings.map((b) => qidOf(b.film!.value)));
  return [...ids].sort();
}

/** Sorts result rows so the same data always serialises (and checksums) the same way. */
export function canonicalize(payload: WikidataFilmsPayload): WikidataFilmsPayload {
  const sortJson = (json: SparqlJson): SparqlJson => {
    const rows = json.results.bindings.map((b) =>
      Object.fromEntries(
        Object.keys(b)
          .sort()
          .map((k) => [k, b[k]!]),
      ),
    );
    const keyed = rows.map((r) => [JSON.stringify(r), r] as const);
    keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return {
      head: { vars: [...json.head.vars].sort() },
      results: { bindings: keyed.map(([, r]) => r) },
    };
  };
  return { statements: sortJson(payload.statements), details: sortJson(payload.details) };
}

interface Statement {
  id: string;
  value: number;
  preferred: boolean;
  periodEnd: string | null;
}

/**
 * Turns the two responses into one row per film.
 * - Deprecated statements and figures for a single country are dropped.
 * - If any remaining statement is preferred, only preferred statements count (Wikidata's "best rank").
 * - Statements without a place are treated as worldwide; regional ones carry a P3005 qualifier.
 * - Several figures for the same date keep the largest (later updates only grow a gross).
 */
export function parseWikidataFilms(payload: WikidataFilmsPayload, fetchedOn: string): ParsedFilms {
  const rejected: Rejection[] = [];
  const statementsByFilm = new Map<string, Statement[]>();

  for (const b of payload.statements.results.bindings) {
    const qid = qidOf(b.film!.value);
    const list = statementsByFilm.get(qid) ?? [];
    statementsByFilm.set(qid, list);
    const id = qidOf(b.statement!.value);
    if (b.rank!.value === DEPRECATED) {
      rejected.push({ qid, reason: `statement ${id}: deprecated` });
      continue;
    }
    if (b.place && qidOf(b.place.value) !== WORLDWIDE) {
      rejected.push({ qid, reason: `statement ${id}: regional figure (${qidOf(b.place.value)})` });
      continue;
    }
    list.push({
      id,
      value: Number(b.amount!.value),
      preferred: b.rank!.value === PREFERRED,
      periodEnd: b.pointInTime ? dateOf(b.pointInTime.value) : null,
    });
  }

  const details = new Map<
    string,
    { en?: string; mul?: string; alts: Set<string>; published: string[] }
  >();
  for (const b of payload.details.results.bindings) {
    const qid = qidOf(b.film!.value);
    const d = details.get(qid) ?? { alts: new Set<string>(), published: [] };
    details.set(qid, d);
    if (b.label) {
      if (b.label["xml:lang"] === "en") d.en = b.label.value;
      else if (b.label["xml:lang"] === "mul") d.mul = b.label.value;
    }
    if (b.alt) d.alts.add(b.alt.value);
    if (b.published) d.published.push(dateOf(b.published.value));
  }

  const films: FilmRow[] = [];
  for (const [qid, all] of [...statementsByFilm].sort(([a], [b]) => a.localeCompare(b))) {
    if (all.length === 0) {
      rejected.push({ qid, reason: "no worldwide figure" });
      continue;
    }
    const d = details.get(qid);
    const name = d?.en ?? d?.mul;
    if (!d || !name) {
      rejected.push({ qid, reason: "no English or multilingual label" });
      continue;
    }

    const best = all.some((s) => s.preferred) ? all.filter((s) => s.preferred) : all;
    const byDate = new Map<string, FilmObservation>();
    for (const s of best) {
      const periodEnd = s.periodEnd ?? fetchedOn;
      const existing = byDate.get(periodEnd);
      if (!existing || s.value > existing.value) {
        byDate.set(periodEnd, {
          value: s.value,
          periodEnd,
          undated: s.periodEnd === null,
          statementIds: [s.id],
        });
      } else if (s.value === existing.value) {
        existing.statementIds.push(s.id);
      }
    }

    const nameKey = normalize(name);
    const aliases = new Map<string, string>();
    for (const alt of [d.en, d.mul, ...d.alts]) {
      if (!alt) continue;
      const key = normalize(alt);
      if (key && key !== nameKey && !aliases.has(key)) aliases.set(key, alt);
    }

    films.push({
      qid,
      name,
      releaseDate: d.published.length ? d.published.sort()[0]! : null,
      aliases: [...aliases.values()].sort(),
      observations: [...byDate.values()].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)),
    });
  }

  return { films, rejected };
}
