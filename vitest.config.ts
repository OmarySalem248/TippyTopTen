import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/import/**/*.test.ts"],
    // No tests exist until M1; remove this once they do.
    passWithNoTests: true,
  },
});
