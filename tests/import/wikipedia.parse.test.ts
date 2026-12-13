import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  WIKIPEDIA_LISTS,
  cellText,
  extractTable,
  parseList,
  type WikipediaPayload,
} from "../../scripts/import/wikipedia.parse.ts";

const list = WIKIPEDIA_LISTS.box_office_usd!;
// Recorded from en.wikipedia.org (revision 1391032011): the table and its Wikidata links.
const payload = JSON.parse(
  readFileSync(new URL("./fixtures/wikipedia-box-office.json", import.meta.url), "utf8"),
) as WikipediaPayload;

const table = (rows: string) =>
  `<table><caption>Highest-grossing films</caption>
   <tr><th>Rank</th><th>Title</th><th>Worldwide gross</th><th>Year</th></tr>${rows}</table>`;

describe("parseList on the recorded page", () => {
  const { rows, rejected } = parseList(payload.tableHtml, list);

  it("reads every row", () => {
    expect(rows).toHaveLength(50);
    expect(rejected).toEqual([]);
  });

  it("reads the article, label, figure and year", () =>
    expect(rows[0]).toEqual({
      position: 1,
      article: "Avengers: Endgame",
      label: "Avengers: Endgame",
      value: 2_942_750_967,
      year: 2019,
    }));

  it("uses the rendered figure when the page computes it", () =>
    expect(rows.find((r) => r.label === "Titanic")).toMatchObject({
      article: "Titanic (1997 film)",
      value: 2_257_906_828,
    }));

  it("drops footnote markers and the still-in-cinemas dagger", () => {
    for (const r of rows) expect(r.label).not.toMatch(/[†[\]]/);
  });

  it("has a Wikidata item for every linked article", () => {
    for (const r of rows) expect(payload.qids[r.article]).toMatch(/^Q\d+$/);
  });
});

describe("parseList on small tables", () => {
  it("finds columns by header, so column order does not matter", () => {
    const html = `<table><caption>X</caption>
      <tr><th>Worldwide gross</th><th>Title</th></tr>
      <tr><td>$1,000<sup>[a]</sup></td><th><i><a href="/wiki/Foo_(film)" title="Foo (film)">Foo</a></i></th></tr>
    </table>`;
    expect(parseList(html, { ...list, yearColumn: undefined }).rows).toEqual([
      { position: 1, article: "Foo (film)", label: "Foo", value: 1000, year: null },
    ]);
  });

  it("rejects rows it cannot read, with a reason", () => {
    const { rows, rejected } = parseList(
      table(`
        <tr><td>1</td><th>No link</th><td>$5</td><td>2001</td></tr>
        <tr><td>2</td><th><a href="/wiki/A" title="A">A</a></th><td>unknown</td><td>2001</td></tr>
        <tr><td>3</td><th><a href="/wiki/B" title="B">B</a></th><td>$5</td></tr>`),
      list,
    );
    expect(rows).toEqual([]);
    expect(rejected.map((r) => r.reason)).toEqual([
      "no article link",
      "no dollar figure",
      "has 3 cells, header has 4",
    ]);
  });

  it("refuses a table without the expected columns", () =>
    expect(() => parseList("<table><tr><th>Name</th><th>Gross</th></tr></table>", list)).toThrow(
      /expected 'Title' and 'Worldwide gross'/,
    ));
});

describe("helpers", () => {
  it("picks the table by caption", () => {
    const html = `<table><caption>Other</caption></table>${table("")}`;
    expect(extractTable(html, "Highest-grossing films")).toContain("Worldwide gross");
    expect(extractTable(html, "Missing")).toBeNull();
  });

  it("reads cell text without markup, footnotes or hidden sort keys", () =>
    expect(
      cellText(
        `<span style="display:none">sortkey</span><i>Fast &amp; Furious&#160;7</i><sup>[1]</sup>`,
      ),
    ).toBe("Fast & Furious 7"));
});
