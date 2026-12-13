# TippyTopTen: rules for the coding agent

The full spec is `TippyTopTen architecture and roadmap.md`. Read it before starting a milestone.

1. **Work one milestone at a time, in order.** Don't start the next milestone until the current one's "Done when" passes. Stop and report when a milestone is done.
2. **Keep `src/core` pure.** No React, DOM, Node or Deno APIs, no `window`, `localStorage` or `Date.now()` inside it. Pass the current date in as an argument. The edge functions depend on this. (ESLint enforces part of this.)
3. **Never send an answer to the browser before it is earned.** Only `/guess` (one answer, on a hit) and `/reveal` (after the round) return answer names or values. Add a test for any new endpoint that proves it leaks nothing.
4. **Never invent statistics.** Every number in `content/` must come from the cited source URL. When real data can't be fetched, create clearly fake sample categories (`"sample": true`, titles like "Sample: Fruit by made-up popularity") and say so. Sample categories never go into the production schedule. Importers may only pull from sources marked approved in `facts.sources`, and never scrape a site whose terms forbid it.
5. **Schema changes go through migrations.** Never edit the database by hand; add a new file in `supabase/migrations/`.
6. **Tests before UI.** Any change to matching, scoring, caching or streak logic needs a test in the same commit.
7. **Point values live only in `src/config/scoring.ts`.** No magic numbers in components or functions.
8. **Keep dependencies few.** Ask before adding any runtime dependency beyond React, Zod, `@supabase/supabase-js` and the fuzzy-match helper you write yourself.
9. **`npm run check` must be green inside the test container (`docker compose run --rm test`)** before every commit.
10. **When a spec point is unclear, use the default in Open decisions (in the spec) and note it in the PR,** rather than stopping.

## Commands

- `docker compose up web`: app at http://localhost:5173 with hot reload
- `docker compose run --rm test`: typecheck, lint, format check, unit tests, content validation
- `docker compose run --rm e2e`: Playwright; plays the fixture day, so it needs the local stack and served functions (`npx supabase start`, `npm run functions`)
- `docker compose --profile preview up preview`: production build at http://localhost:8080
- `npm run up` / `npm run down`: local Supabase stack plus the web container
- `npm run db:reset`: rebuild the local database from `supabase/migrations/` (wipes local data)
- `npm run import -- wikidata-films` (or `docker compose run --rm import wikidata-films`): fetch and import films, then cross-check against Wikipedia
- `npm run import -- wikipedia <metric_key>`: the Wikipedia cross-check on its own. It fills gaps and reports disagreements. The freeze uses the most recent figure from any approved source (undated figures lose to dated ones; `facts.sources.priority` breaks same-day ties). Register new lists in `WIKIPEDIA_LISTS` (`scripts/import/wikipedia.parse.ts`) and new importers' metrics in `IMPORTERS` (`scripts/import/run.ts`).
- `npm run freeze -- box-office-all-time [--as-of YYYY-MM-DD] [--exclude Q1,Q2] [--publish]`: preview, then freeze a dated top 20
- `npm run test:db`: database tests against the local stack (each test rolls back)
- `npm run functions`: serve the edge functions (puzzle, guess, reveal, result) with hot reload at http://localhost:54321/functions/v1/
- `npm run test:api`: HTTP tests against the served functions (fixture day on 2000-01-01, cleaned up afterwards)
- Edge functions import `src/core` by relative path. They may import only dependency-free modules: use `src/core/api.ts` types, never `schema.ts` (Zod).
- The Supabase CLI is a dev dependency; run it as `npx supabase ...`. Its config is `supabase/config.jsonc` (CLI v3 format).
