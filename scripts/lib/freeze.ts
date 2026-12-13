// Preview and freeze a question's top 20 as of a date.
import { normalize } from "../../src/core/normalize.ts";
import type { Question } from "../questions.ts";
import type { Tx } from "./db.ts";

export const ANSWER_COUNT = 20;
export const PREVIEW_COUNT = 25;

export interface RankedRow {
  entityId: string;
  qid: string | null;
  name: string;
  value: number;
  periodEnd: string;
  sourceId: string;
  aliases: string[];
}

export interface Preview {
  categoryId: string;
  asOf: string;
  rows: RankedRow[]; // up to PREVIEW_COUNT, best first
  warnings: string[];
}

export const categoryIdFor = (question: Question, asOf: string) => `${question.id}-${asOf}`;

/** "$2.85B", "$858M": the display string stored with each answer. */
export function formatUsd(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${Math.round(value / 1e6)}M`;
  return `$${value.toLocaleString("en-US")}`;
}

/**
 * Per entity, the most recent approved figure at or before asOf, ranked by value. A figure its
 * source gave no date for (stamped with the fetch day) loses to a dated one; on the same date,
 * the source with the lowest facts.sources.priority wins.
 * Kind, ranking view and tie-break column come from the question and the registry,
 * never from free text.
 */
export async function previewCategory(
  tx: Tx,
  question: Question,
  asOf: string,
  exclude: string[] = [],
): Promise<Preview> {
  const [kind] = await tx`
    select ranking_view, filter_columns from facts.entity_kinds where kind = ${question.kind}`;
  if (!kind) throw new Error(`Unknown entity kind '${question.kind}'.`);
  const filterColumns = kind.filter_columns as Record<string, string>;
  if (!(question.tieBreak in filterColumns)) {
    throw new Error(
      `Tie-break column '${question.tieBreak}' is not a filter column of '${question.kind}'.`,
    );
  }
  const [metric] = await tx`select kinds from facts.metrics where key = ${question.metricKey}`;
  if (!metric || !(metric.kinds as string[]).includes(question.kind)) {
    throw new Error(`Metric '${question.metricKey}' does not apply to '${question.kind}'.`);
  }

  const view = tx(kind.ranking_view as string);
  const tie = tx(question.tieBreak);
  const rows = await tx`
    with latest as (
      select distinct on (r.entity_id) r.*
      from ${view} r
      join facts.sources s on s.id = r.source_id and s.approved
      where r.metric_key = ${question.metricKey}
        and r.region = ${question.region}
        and r.period_end <= ${asOf}
      order by r.entity_id, coalesce((r.detail ->> 'undated')::boolean, false),
               r.period_end desc, s.priority, r.value desc
    )
    select l.entity_id, l.name, l.value::float8 as value, l.period_end::text as period_end,
           l.source_id, x.value as qid,
           array(select a.alias from facts.aliases a
                 where a.entity_id = l.entity_id order by a.alias) as aliases
    from latest l
    left join facts.external_ids x on x.entity_id = l.entity_id and x.system = 'wikidata'
    where x.value is null or not (x.value = any(${exclude}))
    order by l.value desc, l.${tie} asc nulls last, l.name
    limit ${PREVIEW_COUNT}`;

  const ranked: RankedRow[] = rows.map((r) => ({
    entityId: r.entity_id as string,
    qid: r.qid as string | null,
    name: r.name as string,
    value: r.value as number,
    periodEnd: r.period_end as string,
    sourceId: r.source_id as string,
    aliases: r.aliases as string[],
  }));

  const warnings: string[] = [];
  if (ranked.length < ANSWER_COUNT) {
    warnings.push(`Only ${ranked.length} results; a category needs ${ANSWER_COUNT}.`);
  }
  dropAliasCollisions(ranked.slice(0, ANSWER_COUNT), warnings);
  return { categoryId: categoryIdFor(question, asOf), asOf, rows: ranked, warnings };
}

/**
 * Within the answers, an alias may not normalise to another answer's name or alias.
 * Colliding aliases are dropped (from every answer that has them) with a warning.
 */
function dropAliasCollisions(rows: RankedRow[], warnings: string[]) {
  const owners = new Map<string, Set<number>>();
  rows.forEach((row, i) => {
    for (const key of [row.name, ...row.aliases].map(normalize)) {
      const set = owners.get(key) ?? new Set<number>();
      set.add(i);
      owners.set(key, set);
    }
  });
  rows.forEach((row, i) => {
    row.aliases = row.aliases.filter((alias) => {
      const shared = owners.get(normalize(alias))!;
      if (shared.size === 1) return true;
      const others = [...shared].filter((j) => j !== i).map((j) => rows[j]!.name);
      warnings.push(
        `Dropped alias "${alias}" from "${row.name}": also matches ${others.join(", ")}.`,
      );
      return false;
    });
  });
}

/** Writes the category and its 20 answers. Call inside a transaction. */
export async function publishCategory(tx: Tx, question: Question, preview: Preview) {
  const answers = preview.rows.slice(0, ANSWER_COUNT);
  if (answers.length < ANSWER_COUNT) throw new Error(preview.warnings[0]);

  const [existing] = await tx`select 1 from categories where id = ${preview.categoryId}`;
  if (existing) {
    throw new Error(
      `Category '${preview.categoryId}' is already frozen. Pick another --as-of date to take a new snapshot.`,
    );
  }

  const sourceIds = [...new Set(answers.map((a) => a.sourceId))];
  const sources = await tx`select name, url from facts.sources where id = any(${sourceIds})`;

  await tx`
    insert into categories
      (id, title, unit, source_name, source_url, source_as_of, tags, status, theme)
    values (${preview.categoryId}, ${question.title}, ${question.unit},
            ${sources.map((s) => s.name as string).join(", ")},
            ${sources.map((s) => s.url as string).join(" ")},
            ${preview.asOf}, ${question.tags}, 'published', ${question.theme})`;

  for (const [i, a] of answers.entries()) {
    await tx`
      insert into answers (category_id, rank, name, aliases, value, display, entity_id)
      values (${preview.categoryId}, ${i + 1}, ${a.name}, ${a.aliases}, ${a.value},
              ${formatUsd(a.value)}, ${a.entityId})`;
  }
}
