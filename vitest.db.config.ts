import { defineConfig } from "vitest/config";

// Tests against the local Supabase Postgres. Each test runs in a transaction that is
// rolled back, so they never change your local data.
export default defineConfig({
  test: {
    include: ["tests/db/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
