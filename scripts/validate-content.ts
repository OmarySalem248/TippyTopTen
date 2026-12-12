// M0 placeholder: confirms every content file is readable JSON.
// The full schema and ranking checks arrive in M2.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const dir = join(import.meta.dirname, "..", "content", "categories");
const files = (await readdir(dir)).filter((f) => f.endsWith(".json"));

let failed = 0;
for (const file of files) {
  try {
    JSON.parse(await readFile(join(dir, file), "utf8"));
  } catch (err) {
    failed++;
    console.error(`✗ ${file}: ${(err as Error).message}`);
  }
}

if (failed > 0) {
  console.error(`Content validation failed: ${failed} of ${files.length} file(s).`);
  process.exit(1);
}
console.log(`Content OK: ${files.length} category file(s).`);
