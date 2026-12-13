// Usage: npm run freeze -- <question> [--as-of YYYY-MM-DD] [--exclude Q1,Q2] [--publish]
// Without --publish this only prints the preview. Each publish creates a new dated category;
// earlier snapshots are never changed.
import { parseArgs } from "node:util";
import { connect } from "./lib/db.ts";
import { ANSWER_COUNT, formatUsd, previewCategory, publishCategory } from "./lib/freeze.ts";
import { QUESTIONS } from "./questions.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    "as-of": { type: "string" },
    exclude: { type: "string" },
    publish: { type: "boolean", default: false },
  },
});

const question = QUESTIONS[positionals[0] ?? ""];
if (!question) {
  console.error(
    `Unknown question '${positionals[0] ?? ""}'. Available: ${Object.keys(QUESTIONS).join(", ")}`,
  );
  process.exit(1);
}
const asOf = values["as-of"] ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
  console.error("--as-of must be YYYY-MM-DD");
  process.exit(1);
}
const exclude = values.exclude ? values.exclude.split(",").map((s) => s.trim()) : [];

const sql = connect();
try {
  await sql.begin(async (tx) => {
    const preview = await previewCategory(tx, question, asOf, exclude);
    console.log(`${question.title} — as of ${asOf} → ${preview.categoryId}\n`);
    preview.rows.forEach((r, i) => {
      const marker = i === ANSWER_COUNT ? "---- not frozen below this line ----\n" : "";
      const aliases = r.aliases.length ? `  [${r.aliases.join("; ")}]` : "";
      process.stdout.write(
        `${marker}${String(i + 1).padStart(2)}. ${r.name.padEnd(48)} ${formatUsd(r.value).padStart(8)}` +
          `  as of ${r.periodEnd}  ${r.qid ?? ""}${aliases}\n`,
      );
    });
    for (const w of preview.warnings) console.warn(`! ${w}`);

    if (values.publish) {
      await publishCategory(tx, question, preview);
      console.log(`\nPublished ${preview.categoryId} with ${ANSWER_COUNT} frozen answers.`);
    } else {
      console.log(
        "\nPreview only. Re-run with --publish to freeze it (use --exclude QID to drop rows).",
      );
    }
  });
} catch (err) {
  console.error(`✗ ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
