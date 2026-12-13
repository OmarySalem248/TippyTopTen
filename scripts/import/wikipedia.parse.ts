// Pure parsing for Wikipedia ranked lists. A list is described by its page, its table caption
// and the names of the columns to read, so a new list is a new registry entry, not new code.

export interface WikipediaList {
  page: string; // English Wikipedia page title
  caption: string; // the table's caption, to pick the right table on the page
  nameColumn: string; // header of the column linking each row to its article
  valueColumn: string;
  yearColumn?: string;
  kind: "film"; // entity kind created when a row has no entity yet
  region: string;
}

/** Metric key -> the Wikipedia list that cross-checks it. */
export const WIKIPEDIA_LISTS: Record<string, WikipediaList> = {
  box_office_usd: {
    page: "List of highest-grossing films",
    caption: "Highest-grossing films",
    nameColumn: "Title",
    valueColumn: "Worldwide gross",
    yearColumn: "Year",
    kind: "film",
    region: "WORLD",
  },
};

export interface WikipediaPayload {
  page: string;
  revid: number;
  tableHtml: string;
  qids: Record<string, string | null>; // linked article title -> Wikidata item
}

export interface ListRow {
  position: number; // row order in the table, 1-based
  article: string; // linked article title, e.g. "Titanic (1997 film)"
  label: string; // text shown, e.g. "Titanic"
  value: number;
  year: number | null;
}

export interface ParsedList {
  rows: ListRow[];
  rejected: { position: number; reason: string }[];
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n === 160 ? " " : String.fromCodePoint(n);
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Visible text of a cell, without footnote markers or hidden sort keys. */
export function cellText(html: string): string {
  const visible = html
    .replace(/<sup\b[\s\S]*?<\/sup>/gi, "")
    .replace(/<span[^>]*display:\s*none[^>]*>[\s\S]*?<\/span>/gi, "")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(visible).replace(/\s+/g, " ").trim();
}

/** The table whose caption starts with `caption`, or null. */
export function extractTable(html: string, caption: string): string | null {
  for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const cap = /<caption\b[^>]*>([\s\S]*?)<\/caption>/i.exec(m[0]);
    if (cap && cellText(cap[1]!).startsWith(caption)) return m[0];
  }
  return null;
}

interface Cell {
  tag: string;
  html: string;
}

function rowsOf(table: string): Cell[][] {
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((tr) =>
    [...tr[1]!.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((c) => ({
      tag: c[1]!.toLowerCase(),
      html: c[2]!,
    })),
  );
}

export function parseList(tableHtml: string, list: WikipediaList): ParsedList {
  const [header, ...body] = rowsOf(tableHtml);
  const names = (header ?? []).map((c) => cellText(c.html));
  const col = (name: string) => names.findIndex((n) => n === name);
  const nameCol = col(list.nameColumn);
  const valueCol = col(list.valueColumn);
  const yearCol = list.yearColumn ? col(list.yearColumn) : -1;
  if (nameCol < 0 || valueCol < 0) {
    throw new Error(
      `Table on '${list.page}' has columns [${names.join(", ")}]; expected '${list.nameColumn}' and '${list.valueColumn}'.`,
    );
  }

  const result: ParsedList = { rows: [], rejected: [] };
  body.forEach((cells, i) => {
    const position = i + 1;
    if (cells.length !== names.length) {
      result.rejected.push({
        position,
        reason: `has ${cells.length} cells, header has ${names.length}`,
      });
      return;
    }
    const nameHtml = cells[nameCol]!.html;
    const link = /<a\b[^>]*href="\/wiki\/[^"]*"[^>]*title="([^"]+)"/i.exec(nameHtml);
    if (!link) {
      result.rejected.push({ position, reason: "no article link" });
      return;
    }
    const money = /\$\s*([\d,]+)/.exec(cellText(cells[valueCol]!.html));
    if (!money) {
      result.rejected.push({ position, reason: "no dollar figure" });
      return;
    }
    const year = yearCol >= 0 ? /\b(\d{4})\b/.exec(cellText(cells[yearCol]!.html)) : null;
    result.rows.push({
      position,
      article: decodeEntities(link[1]!),
      label: cellText(nameHtml).replace(/\s*[†‡*]+$/, ""),
      value: Number(money[1]!.replace(/,/g, "")),
      year: year ? Number(year[1]) : null,
    });
  });
  return result;
}
