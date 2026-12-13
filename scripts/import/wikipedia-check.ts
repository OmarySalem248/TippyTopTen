// Cross-checks a metric against its Wikipedia list (see WIKIPEDIA_LISTS). Run it after any
// importer that feeds that metric. It is a fallback, not an override:
// - every listed figure is stored as a Wikipedia observation, which the freeze uses only when
//   no higher-priority source has a figure for that entity;
// - entities missing from the database are created (linked by their Wikidata item);
// - the report lists gaps the primary sources had and figures that disagree, to fix upstream.
import { normalize } from "../../src/core/normalize.ts";
import type { Tx } from "../lib/db.ts";
import { requireApprovedSource, storeRawImport } from "../lib/rawImports.ts";
import {
  WIKIPEDIA_LISTS,
  extractTable,
  parseList,
  type WikipediaList,
  type WikipediaPayload,
} from "./wikipedia.parse.ts";

const SOURCE_ID = "wikipedia";
const API = "https://en.wikipedia.org/w/api.php";
const HEADERS = { "User-Agent": "TippyTopTen-importer/0.1" };
/** Figures further apart than this are reported as disagreements. */
export const DISAGREEMENT_RATIO = 0.02;

async function api(params: Record<string, string>): Promise<unknown> {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Wikipedia API failed: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Fetches the list's table and the Wikidata item of every linked article. */
export async function fetchWikipediaList(list: WikipediaList): Promise<WikipediaPayload> {
  const page = (await api({ action: "parse", page: list.page, prop: "text|revid" })) as {
    parse: { text: string; revid: number };
  };
  const tableHtml = extractTable(page.parse.text, list.caption);
  if (!tableHtml) throw new Error(`No table captioned '${list.caption}' on '${list.page}'.`);

  const articles = [...new Set(parseList(tableHtml, list).rows.map((r) => r.article))];
  const qids: Record<string, string | null> = {};
  for (let i = 0; i < articles.length; i += 50) {
    const batch = articles.slice(i, i + 50);
    const res = (await api({
      action: "query",
      prop: "pageprops",
      ppprop: "wikibase_item",
      redirects: "1",
      titles: batch.join("|"),
    })) as {
      query: {
        normalized?: { from: string; to: string }[];
        redirects?: { from: string; to: string }[];
        pages: { title: string; pageprops?: { wikibase_item?: string } }[];
      };
    };
    const byTitle = new Map(res.query.pages.map((p) => [p.title, p.pageprops?.wikibase_item]));
    const follow = (t: string, hops?: { from: string; to: string }[]) =>
      hops?.find((h) => h.from === t)?.to ?? t;
    for (const title of batch) {
      const target = follow(follow(title, res.query.normalized), res.query.redirects);
      qids[title] = byTitle.get(target) ?? null;
    }
  }
  return { page: list.page, revid: page.parse.revid, tableHtml, qids };
}

export interface Disagreement {
  name: string;
  wikipedia: number;
  other: number;
  otherSource: string;
  otherAsOf: string;
}

export interface CheckReport {
  metricKey: string;
  revid: number;
  importId: string;
  listed: number;
  created: string[]; // not in the database at all
  gaps: string[]; // in the database, but no figure from any other source
  disagreements: Disagreement[];
  rejected: string[];
}

/** Applies one Wikipedia payload for a metric. Call inside a transaction. */
export async function checkAgainstWikipedia(
  tx: Tx,
  metricKey: string,
  payload: WikipediaPayload,
  fetchedOn: string,
): Promise<CheckReport> {
  const list = WIKIPEDIA_LISTS[metricKey];
  if (!list) throw new Error(`No Wikipedia list registered for metric '${metricKey}'.`);
  await requireApprovedSource(tx, SOURCE_ID);

  const stored = await storeRawImport(tx, SOURCE_ID, payload, fetchedOn);
  const { rows, rejected } = parseList(payload.tableHtml, list);
  const report: CheckReport = {
    metricKey,
    revid: payload.revid,
    importId: stored.importId,
    listed: rows.length,
    created: [],
    gaps: [],
    disagreements: [],
    rejected: rejected.map((r) => `row ${r.position}: ${r.reason}`),
  };

  for (const row of rows) {
    const qid = payload.qids[row.article];
    if (!qid) {
      report.rejected.push(`${row.label}: article has no Wikidata item`);
      continue;
    }

    const [known] = await tx`
      select e.id from facts.external_ids x join facts.entities e on e.id = x.entity_id
      where x.system = 'wikidata' and x.value = ${qid} and e.kind = ${list.kind}`;
    let entityId: string;
    if (known) {
      entityId = known.id as string;
    } else {
      const [created] = await tx`
        insert into facts.entities (kind, canonical_name) values (${list.kind}, ${row.label})
        returning id`;
      entityId = created!.id as string;
      await tx`
        insert into facts.films (entity_id, release_year) values (${entityId}, ${row.year})`;
      await tx`
        insert into facts.external_ids (entity_id, system, value)
        values (${entityId}, 'wikidata', ${qid})`;
      await tx`
        insert into facts.aliases (entity_id, alias, normalized, source_id)
        values (${entityId}, ${row.label}, ${normalize(row.label)}, ${SOURCE_ID})
        on conflict (entity_id, normalized) do nothing`;
      report.created.push(row.label);
    }

    // The figure the freeze would use without Wikipedia: best other source, latest date.
    const [other] = await tx`
      select o.value::float8 as value, o.source_id, o.period_end::text as period_end
      from facts.observations o join facts.sources s on s.id = o.source_id
      where o.entity_id = ${entityId} and o.metric_key = ${metricKey}
        and o.region = ${list.region} and o.source_id <> ${SOURCE_ID} and s.approved
      order by s.priority, o.period_end desc
      limit 1`;
    if (!other) {
      if (known) report.gaps.push(row.label);
    } else if (Math.abs(row.value - (other.value as number)) > DISAGREEMENT_RATIO * row.value) {
      report.disagreements.push({
        name: row.label,
        wikipedia: row.value,
        other: other.value as number,
        otherSource: other.source_id as string,
        otherAsOf: other.period_end as string,
      });
    }

    const detail = { revid: payload.revid, position: row.position, article: row.article };
    await tx`
      insert into facts.observations
        (entity_id, metric_key, value, region, period_end, detail, source_id, import_id)
      values (${entityId}, ${metricKey}, ${row.value}, ${list.region}, ${stored.fetchedOn},
              ${tx.json(detail)}, ${SOURCE_ID}, ${stored.importId})
      on conflict (entity_id, metric_key, region, period_end, source_id) do update
        set value = excluded.value, detail = excluded.detail, import_id = excluded.import_id
        where facts.observations.value is distinct from excluded.value`;
  }
  return report;
}

export function formatReport(r: CheckReport, formatValue: (n: number) => string): string[] {
  const lines = [
    `Wikipedia check for ${r.metricKey}: ${r.listed} listed (revision ${r.revid}, import #${r.importId}).`,
  ];
  const section = (title: string, items: string[]) => {
    lines.push(`  ${title}: ${items.length}`);
    for (const item of items) lines.push(`    - ${item}`);
  };
  section("missing from the database, added from Wikipedia", r.created);
  section("no figure from other sources, Wikipedia fills the gap", r.gaps);
  section(
    `figures more than ${DISAGREEMENT_RATIO * 100}% apart (the other source is used; fix it upstream)`,
    r.disagreements.map(
      (d) =>
        `${d.name}: Wikipedia ${formatValue(d.wikipedia)}, ${d.otherSource} ${formatValue(d.other)} as of ${d.otherAsOf}`,
    ),
  );
  if (r.rejected.length) section("rows skipped", r.rejected);
  return lines;
}
