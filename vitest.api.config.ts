import { defineConfig } from "vitest/config";

// HTTP tests against the edge functions on the local Supabase stack
// (`npx supabase start`, then `npm run functions`).
export default defineConfig({
  test: {
    include: ["tests/api/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
