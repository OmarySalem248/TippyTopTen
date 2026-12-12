# TippyTopTen architecture and roadmap

Dec 13, 2026 · @Omar

## Overview

TippyTopTen is a daily web trivia game in the style of Family Feud. Answers are ranked by objective statistics (box office, streams, populations) instead of surveys. The first release is single-player with no logins. Puzzles live in Postgres and every guess is checked on the server, so answers never reach the browser before they are earned.

**Daily loop**

- Each day has 3 categories, each a ranked list of 20 answers (for example "Highest-grossing films of 2019").
- The player types guesses; a correct guess reveals the tile, its rank and its real value.
- A wrong guess is a strike. Three strikes end the category. Repeat and empty guesses never cost a strike.
- When a category ends, the full list of 20 is revealed, including missed answers.
- After the last category, the player sees a score summary and a share grid.

**Scoring**

| Rank | Points |
| --- | --- |
| 11–20 | 1 each |
| 6–10 | 5 each |
| 5 | 10 |
| 4 | 15 |
| 3 | 20 |
| 2 | 25 |
| 1 | 30 |
| Bonus: all of the top 5 | +25 |

A perfect category scores 160 (135 + 25 bonus), so a perfect day is 480. All values live in one config file so they can be tuned without touching game logic.

**How puzzles are made:** categories are generated, not hand-typed. A fact database holds pop-culture and world data (movies, countries, and more as sources are cleared). An admin picks a category template such as "Highest-grossing {genre} films of {year}", previews the ranked result, fixes aliases, and publishes. Publishing freezes the top 20 as that category's answers. The name stays TippyTopTen because the top 10 carry nearly all the points.

**Later goals:** optional accounts, "32% found #4" stats, auto-generated draft puzzles, async play against friends, real-time multiplayer, and eventually player-run surveys.

## Tech stack and architecture

The MVP is a React site backed by Supabase: Postgres holds every puzzle, and edge functions check guesses against a cached copy of the day's puzzle.

| Concern | Choice | Reason |
| --- | --- | --- |
| Framework | Vite + React + TypeScript (strict) | Fast dev loop, familiar, easy static deploy |
| State | `useReducer` around a pure core reducer | No state library needed; logic is testable without React |
| Styling | CSS Modules + CSS variables for themes | Built into Vite, no extra dependency |
| Database | Supabase Postgres | Source of truth for puzzles, the schedule and player results |
| API | Supabase Edge Functions (Deno) | Checks guesses server-side using the shared core code |
| Caching | In-memory day cache in each function instance; localStorage in the browser | One daily puzzle for everyone, so almost every guess is a cache hit |
| Validation | Zod | One schema for authoring checks, seeding and API responses |
| Tests | Vitest, Playwright, Supabase CLI local stack | Unit, end-to-end, and API tests against a local database |
| Dev environment | Docker Compose + Supabase CLI | Same Node version and tools on every machine and in CI |
| Player progress | localStorage, versioned | No accounts needed for the MVP |
| Hosting | Cloudflare Pages (frontend) + Supabase (database and functions) | Free tiers, deploys from GitHub |

**Key decisions**

- **Postgres is the source of truth.** It holds the fact database, category templates, published puzzles and results. New puzzles never need a deploy.
- **Generate categories from facts.** Import jobs fill typed fact tables from approved sources. A template plus parameters becomes a ranked query, so one template yields many categories.
- **Publish a frozen copy.** Publishing writes the top 20 into `answers`. Later fact refreshes never change a live puzzle, and every list is reviewed by a person first.
- **Rights first.** Every fact row points to a source in a registry, and only sources marked approved can be imported.
- **Answers stay on the server.** The browser gets titles and empty tiles; an answer arrives only when it is guessed or the round ends.
- **Cache the day, not the database.** Everyone plays the same puzzle, so each function instance loads it from Postgres once and keeps it until that date ends.
- **One shared core.** Matching, scoring and the game reducer live in `src/core` with no React, browser or Node APIs, so both the browser and the Deno edge functions import the same code.

&#91;embedded content: TrivRun MVP architecture · build time and browser\]

Import jobs fill the fact tables, and the admin builder publishes frozen top-20 lists into the puzzle tables. In the browser, the hook sends guesses to the edge functions, which answer from the day cache and fall back to Postgres on a miss.

## Project structure

The repo has four parts: content (authored puzzles), supabase (database and edge functions), core (pure logic) and app (React). Dependencies point inward only: `app` and the edge functions import `core`, and `core` imports neither.

```
tippytopten/
├─ .devcontainer/
│  └─ devcontainer.json       # optional: VS Code in the dev image
├─ content/
│  └─ categories/            # hand-made categories and test fixtures
├─ supabase/
│  ├─ config.toml            # local stack settings
│  ├─ migrations/            # SQL schema (public + facts), applied by CI
│  └─ functions/             # Deno edge functions
│     ├─ _shared/            # day cache, Postgres client, auth, CORS
│     ├─ puzzle/             # GET public puzzle (no answers)
│     ├─ guess/              # POST guess -> hit or miss
│     ├─ reveal/             # POST full list after a round ends
│     ├─ result/             # POST anonymous result
│     ├─ admin-preview/      # POST template + params -> ranked rows
│     └─ admin-publish/      # POST reviewed rows -> frozen category
├─ scripts/
│  ├─ import/                # one importer per source
│  │  ├─ wikidata-films.ts
│  │  ├─ wikidata-countries.ts
│  │  └─ worldbank-population.ts
│  ├─ validate-content.ts
│  ├─ seed-content.ts        # fixtures and hand-made categories
│  └─ new-category.ts
├─ src/
│  ├─ config/
│  │  └─ scoring.ts           # all point values and limits
│  ├─ core/                  # pure TS, no React/DOM/Node, unit tested
│  │  ├─ types.ts
│  │  ├─ schema.ts            # Zod schemas
│  │  ├─ normalize.ts
│  │  ├─ match.ts
│  │  ├─ scoring.ts
│  │  ├─ game.ts              # reducer
│  │  ├─ daily.ts
│  │  ├─ stats.ts             # streak rules
│  │  ├─ share.ts
│  │  └─ templates.ts         # template + params -> query spec, title
│  ├─ services/
│  │  ├─ api.ts               # typed calls to the edge functions
│  │  └─ storage.ts           # localStorage + migrate()
│  ├─ app/                   # the game
│  │  ├─ App.tsx
│  │  ├─ hooks/useGame.ts
│  │  ├─ components/
│  │  └─ screens/             # Play, CategoryEnd, DaySummary, Archive
│  ├─ admin/                 # /admin: template builder, preview, schedule
│  └─ styles/
├─ tests/
│  ├─ unit/                  # Vitest, mirrors src/core
│  ├─ api/                   # Vitest against local Supabase
│  ├─ import/                # importers against recorded responses
│  ├─ e2e/                   # Playwright
│  └─ fixtures/
├─ Dockerfile                # dev, build and prod targets
├─ docker-compose.yml        # web, test, e2e, import, preview
├─ .dockerignore
└─ CLAUDE.md                 # agent rules (see below)
```

Edge functions import `src/core` by relative path, so matching and scoring run identically in tests, in the browser and on the server. Keeping `core` free of Node and browser APIs is what makes that work under Deno.

## Development environment (Docker)

Docker runs the whole stack in development and CI, so the only things a machine needs are Docker and the Supabase CLI. Production does not run containers: Cloudflare Pages serves the static build, and hosted Supabase runs the database and functions.

| Piece | How it runs | Local port |
| --- | --- | --- |
| Supabase stack (Postgres, edge functions, Studio) | `supabase start`; the CLI manages its own containers | 54321 API, 54322 Postgres, 54323 Studio |
| `web` | Compose service from the `dev` target, source bind-mounted, Vite with hot reload | 5173 |
| `test` | Compose service, same image, runs `npm run check` | — |
| `e2e` | Compose service on the official Playwright image, pinned to the same version as the npm package | — |
| `preview` | Compose profile: the `prod` target, nginx serving the production build | 8080 |

**Dockerfile** (one file, three targets)

```dockerfile
FROM node:24-bookworm-slim AS dev
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM dev AS build
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
RUN npm run build

FROM nginx:stable-alpine AS prod
COPY --from=build /app/dist /usr/share/nginx/html
```

**docker-compose.yml** (outline)

```yaml
services:
  web:
    build: { context: ., target: dev }
    ports: ["5173:5173"]
    volumes: [".:/app", "/app/node_modules"]   # keep container node_modules
    env_file: .env.local                         # VITE_SUPABASE_URL=http://localhost:54321
  test:
    build: { context: ., target: dev }
    command: npm run check
    environment:
      SUPABASE_URL: http://host.docker.internal:54321
    extra_hosts: ["host.docker.internal:host-gateway"]
  e2e:
    image: mcr.microsoft.com/playwright:<version matching package.json>
    working_dir: /app
    volumes: [".:/app"]
    command: npx playwright test
    extra_hosts: ["host.docker.internal:host-gateway"]
  preview:
    profiles: ["preview"]
    build: { context: ., target: prod }
    ports: ["8080:80"]
```

The browser on your machine reaches Supabase at `localhost:54321`, but containers must use `host.docker.internal:54321`. The `e2e` service tests a build made with the `host.docker.internal` URL, so the browser inside the container can reach the API.

**Everyday commands** (wrapped as npm scripts)

- `npm run up`: `supabase start`, seed the database, then `docker compose up web`
- `npm run down`: `docker compose down` and `supabase stop`
- `docker compose run --rm test`: typecheck, lint, unit, API and content tests
- `docker compose run --rm e2e`: Playwright against the running stack
- `docker compose --profile preview up preview`: the production build on port 8080

**CI** runs the same commands on a GitHub Actions Ubuntu runner, which has Docker built in: install the Supabase CLI, `supabase start`, then the `test` and `e2e` services. The production frontend is built with the `build` target and uploaded to Cloudflare Pages with Wrangler, so it is built in the same image used in development.

## Data model

Postgres is the source of truth for content and results. The same shapes are typed in `src/core/types.ts` and checked with Zod when content is seeded and when the API responds.

**Content types**

```ts
// One ranked answer in a category
interface Answer {
  rank: number;          // 1..20, unique within a category
  name: string;          // canonical display name, e.g. "Avengers: Endgame"
  aliases: string[];     // accepted alternatives, e.g. ["Endgame", "Avengers 4"]
  value: number;         // the raw statistic, e.g. 2797800564
  display?: string;      // optional formatted value, e.g. "$2.80B"
}

interface Category {
  id: string;            // slug, e.g. "box-office-2019"
  title: string;         // "Highest-grossing films of 2019"
  prompt?: string;       // optional hint shown under the title
  unit: string;          // "USD worldwide gross"
  source: { name: string; url: string; asOf: string }; // asOf = ISO date
  tags: string[];        // "movies", "music", "geography"
  answers: Answer[];     // exactly 20, sorted by rank
}

interface DailyPuzzle {
  date: string;          // ISO date, "2026-12-13"
  number: number;        // puzzle #, shown in the share text
  categoryIds: string[]; // 3 category ids, played in order
}
```

**Game state** (pure data, serialisable, held in a reducer)

```ts
interface CategoryState {
  categoryId: string;
  found: number[];        // ranks found, in the order guessed
  wrongGuesses: string[]; // raw text of each strike
  status: "playing" | "won" | "lost"; // won = all 20 found
}

interface DayState {
  date: string;
  currentIndex: number;   // which category is active
  categories: CategoryState[];
  completed: boolean;
}
```

Score is never stored; it is derived from `found` with the scoring config. This keeps old saves correct if point values change.

**Persistence** (localStorage, one versioned key)

```ts
interface SaveFile {
  version: 1;
  days: Record<string, DayState>;   // keyed by ISO date
  stats: {
    played: number;
    currentStreak: number;
    maxStreak: number;
    lastCompleted: string | null;   // ISO date
    bestScore: number;
  };
  settings: { theme: "system" | "light" | "dark" };
}
```

All reads go through one `storage.ts` module with a `migrate()` step, so a future `version: 2` can upgrade old saves instead of wiping them.

**Database schema** (Supabase migration)

```sql
create table categories (
  id            text primary key,          -- slug, e.g. 'box-office-2019'
  title         text not null,
  prompt        text,
  unit          text not null,
  source_name   text not null,
  source_url    text not null,
  source_as_of  date not null,
  tags          text[] not null default '{}',
  is_sample     boolean not null default false
);

create table answers (
  category_id  text not null references categories(id) on delete cascade,
  rank         smallint not null check (rank between 1 and 20),
  name         text not null,
  aliases      text[] not null default '{}',
  value        numeric not null,
  display      text,
  primary key (category_id, rank)
);

create table daily_puzzles (
  date          date primary key,
  number        int not null unique,
  category_ids  text[] not null             -- 3 ids, in play order
);

create table results (
  id           bigint generated always as identity primary key,
  puzzle_date  date not null references daily_puzzles(date),
  category_id  text not null references categories(id),
  found_ranks  smallint[] not null,
  strikes      smallint not null,
  score        int not null,
  created_at   timestamptz not null default now()
);
```

Row-level security is on for every table with no policies for anonymous users, so the browser cannot query Postgres directly. All reads and writes go through the edge functions, which use the service role.

**API responses**

- `GET /puzzle?date=` returns the date, puzzle number, and per category: id, title, prompt, unit, source and `slots: 20`. It never contains names, aliases or values.
- `POST /guess { date, categoryId, guess }` returns `hit { rank, name, value, display }`, `miss` or `invalid`. The browser handles duplicates and counts strikes.
- `POST /reveal { date, categoryId }` returns all 20 answers, called once the round has ended.
- `POST /result { date, categoryId, foundRanks, strikes }` stores an anonymous result; the server recomputes the score.

### Fact database (`facts` schema)

The fact database is the core of TippyTopTen. It separates three things: **what things are** (entities, with typed detail tables and typed relationships such as artist → album → song and franchise → film), **what is measured about them** (observations: one row per value, region, period and source), and **where each value came from** (sources and raw imports). New kinds of thing and new measures are added by registering them, not by rewriting the model.

```mermaid
erDiagram
  ENTITY_KINDS ||--o{ ENTITIES : "classifies"
  ENTITIES ||--o{ EXTERNAL_IDS : "known as"
  ENTITIES ||--o{ ALIASES : "also called"
  ENTITIES ||--o{ OBSERVATIONS : "measured by"
  METRICS ||--o{ OBSERVATIONS : "defines"
  SOURCES ||--o{ OBSERVATIONS : "backs"
  SOURCES ||--o{ RAW_IMPORTS : "fetched as"
  RAW_IMPORTS ||--o{ OBSERVATIONS : "parsed into"
  ENTITIES ||--o| ARTISTS : "detail"
  ENTITIES ||--o| ALBUMS : "detail"
  ENTITIES ||--o| SONGS : "detail"
  ENTITIES ||--o| FILMS : "detail"
  ENTITIES ||--o| PEOPLE : "detail"
  ENTITIES ||--o| FRANCHISES : "detail"
  ENTITIES ||--o| COUNTRIES : "detail"
  ARTISTS ||--o{ ALBUM_ARTISTS : "credited on"
  ALBUMS ||--o{ ALBUM_ARTISTS : "by"
  ALBUMS ||--o{ ALBUM_TRACKS : "contains"
  SONGS ||--o{ ALBUM_TRACKS : "appears on"
  ARTISTS ||--o{ SONG_ARTISTS : "performs"
  SONGS ||--o{ SONG_ARTISTS : "by"
  PEOPLE ||--o{ FILM_CREDITS : "worked on"
  FILMS ||--o{ FILM_CREDITS : "credits"
  FRANCHISES ||--o{ FRANCHISE_FILMS : "includes"
  FILMS ||--o{ FRANCHISE_FILMS : "part of"
  FRANCHISES |o--o{ FRANCHISES : "parent of"
  CATEGORY_TEMPLATES ||--o{ CATEGORIES : "generates"
  TIE_RULES ||--o{ CATEGORIES : "breaks ties for"
  CATEGORIES ||--|{ ANSWERS : "frozen top 20"
  ENTITIES ||--o{ ANSWERS : "answer is"
```

**Registries.** Adding a kind of thing, a measure or a source is a row, checked by foreign keys.

```sql
create schema facts;

create table facts.sources (
  id           text primary key,          -- 'wikidata', 'musicbrainz', 'aria'
  name         text not null,
  url          text not null,
  licence      text not null,
  attribution  text,                      -- shown in the game when used
  approved     boolean not null default false
);

create table facts.entity_kinds (
  kind            text primary key,       -- 'film', 'song', 'artist', ...
  label           text not null,          -- 'Film'
  detail_table    text not null,          -- 'facts.films'
  ranking_view    text not null,          -- 'facts.rank_films'
  filter_columns  jsonb not null          -- {"release_year": "int", "genres": "text[]", "director_ids": "entity[]"}
);

create table facts.metrics (
  key         text primary key,           -- 'box_office_usd', 'population', 'certified_units'
  label       text not null,
  unit        text not null,
  value_type  text not null check (value_type in ('integer', 'decimal')),
  kinds       text[] not null             -- entity kinds this metric applies to
);
```

**Identity.** Every film, song, artist or country exists once, however many sources mention it.

```sql
create table facts.entities (
  id              bigint generated always as identity primary key,
  kind            text not null references facts.entity_kinds(kind),
  canonical_name  text not null,
  created_at      timestamptz not null default now(),
  unique (id, kind)                       -- lets detail tables pin their kind
);

create table facts.external_ids (
  entity_id  bigint not null references facts.entities(id) on delete cascade,
  system     text not null,               -- 'wikidata', 'musicbrainz', 'iso3166', 'isrc'
  value      text not null,
  primary key (system, value)             -- one external id maps to one entity
);

create table facts.aliases (
  entity_id   bigint not null references facts.entities(id) on delete cascade,
  alias       text not null,
  normalized  text not null,              -- same normalisation as match.ts
  approved    boolean not null default false,
  source_id   text references facts.sources(id),
  primary key (entity_id, normalized)
);
```

**Numbers over time.** Every value is one row, so history and per-country figures need no schema changes.

```sql
create table facts.raw_imports (
  id          bigint generated always as identity primary key,
  source_id   text not null references facts.sources(id),
  fetched_at  timestamptz not null default now(),
  checksum    text not null,
  payload     jsonb not null,
  unique (source_id, checksum)            -- the same file is never stored twice
);

create table facts.observations (
  id            bigint generated always as identity primary key,
  entity_id     bigint not null references facts.entities(id) on delete cascade,
  metric_key    text not null references facts.metrics(key),
  value         numeric not null,
  region        text not null default 'WORLD', -- ISO country code or 'WORLD'
  period_start  date,
  period_end    date not null,            -- the value is true as of this date
  detail        jsonb not null default '{}', -- {"level": "2x Platinum", "certified_on": "2019-04-02"}
  source_id     text not null references facts.sources(id),
  import_id     bigint references facts.raw_imports(id),
  unique (entity_id, metric_key, region, period_end, source_id)
);
create index on facts.observations (metric_key, region, period_end);
```

**Typed detail tables and hierarchy.** Each kind has a detail table whose `(entity_id, kind)` foreign key guarantees a film row can only point at a film entity. Relationships are typed link tables, because real data is many-to-many (deluxe editions, featured artists, co-directors, nested franchises).

```sql
create table facts.films (
  entity_id     bigint primary key,
  kind          text not null default 'film' check (kind = 'film'),
  release_year  smallint,
  genres        text[] not null default '{}',
  foreign key (entity_id, kind) references facts.entities (id, kind)
);
-- Same pattern: people, franchises (+ parent_id), artists, albums (+ album_type), songs (+ isrc), countries (+ iso3, continent)

create table facts.film_credits (
  film_id    bigint not null references facts.films(entity_id),
  person_id  bigint not null references facts.people(entity_id),
  role       text not null check (role in ('director', 'writer', 'lead')),
  primary key (film_id, person_id, role)
);

create table facts.franchise_films (
  franchise_id  bigint not null references facts.franchises(entity_id),
  film_id       bigint not null references facts.films(entity_id),
  series_order  smallint,
  primary key (franchise_id, film_id)
);

create table facts.album_artists (
  album_id   bigint not null references facts.albums(entity_id),
  artist_id  bigint not null references facts.artists(entity_id),
  role       text not null default 'primary',
  primary key (album_id, artist_id)
);

create table facts.album_tracks (
  album_id  bigint not null references facts.albums(entity_id),
  song_id   bigint not null references facts.songs(entity_id),
  position  smallint,
  primary key (album_id, song_id)
);

create table facts.song_artists (
  song_id    bigint not null references facts.songs(entity_id),
  artist_id  bigint not null references facts.artists(entity_id),
  role       text not null check (role in ('primary', 'featured')),
  primary key (song_id, artist_id)
);
```

**The ranking contract.** Every kind exposes one ranking view with the same leading columns (`entity_id`, `name`, `metric_key`, `value`, `region`, `period_end`, `detail`), followed by that kind's filter columns. The template builder only ever queries these views, so it works for any kind that honours the contract.

```sql
create view facts.rank_films as
select e.id as entity_id, e.canonical_name as name,
       o.metric_key, o.value, o.region, o.period_end, o.detail,
       f.release_year, f.genres,
       array(select person_id from facts.film_credits c
             where c.film_id = e.id and c.role = 'director') as director_ids,
       array(select franchise_id from facts.franchise_films ff
             where ff.film_id = e.id) as franchise_ids
from facts.entities e
join facts.films f on f.entity_id = e.id
join facts.observations o on o.entity_id = e.id;
```

- **Latest value as of a date:** the query builder picks the newest row per entity at or before the template's `as_of` parameter (default today). That single rule serves both current and historical questions.
- **Totals are derived, never stored:** a franchise's or artist's total comes from a view that sums its children (`facts.franchise_totals`, `facts.artist_totals`) and feeds that kind's ranking view. There is one source of truth, so totals cannot drift.

**Adding a new entity kind** (for example TV shows, video games, sports teams)

1. Insert a row into `facts.entity_kinds` with its label, detail table, ranking view and filter columns.
2. Add a migration with the detail table, using the `(entity_id, kind)` foreign key pattern, plus any link tables (such as `show_seasons`).
3. Add the ranking view following the contract above.
4. Register any new measures in `facts.metrics`, or reuse existing ones.
5. Write an importer for an approved source.

The admin builder reads the registries, so the new kind and its filters appear there with no front-end change. A contract test checks that every registered kind has its detail table, its ranking view and the required leading columns.

**Templates, tie rules and drafts**

```sql
create table tie_rules (
  id           text primary key,  -- 'earlier-date', 'secondary-metric', 'alphabetical'
  label        text not null,
  description  text not null
);

create table category_templates (
  id                text primary key,  -- 'films-box-office-genre-year'
  kind              text not null references facts.entity_kinds(kind),
  metric_key        text not null references facts.metrics(key),
  filters           jsonb not null default '{}', -- {"release_year": "{year}", "genres": "{genre}"}
  params            jsonb not null default '{}', -- {"year": {"min": 1980, "max": 2025}, "genre": ["Horror", "Comedy"]}
  title_pattern     text not null,     -- 'Highest-grossing {genre} films of {year}'
  default_tie_rule  text not null references tie_rules(id)
);

alter table categories
  add column template_id     text references category_templates(id),
  add column template_params jsonb,
  add column tie_rule_id     text references tie_rules(id),
  add column status          text not null default 'draft'
    check (status in ('draft', 'published'));

alter table answers
  add column entity_id bigint references facts.entities(id);
```

Each category stores the tie rule chosen when it was built (defaulting to the template's). Ties are settled once at publish time, and the frozen answers never change. Templates may only filter on columns listed in that kind's `filter_columns`.

The admin functions require a signed-in user with an `admin` role claim (Supabase Auth). Players never sign in for the MVP.

## Core systems

Each system is a pure TypeScript module in `src/core` with no React or browser imports, so all of it can be unit tested.

### Answer matching (`match.ts`)

Matching is the part players will judge the game on, so it gets the most tests. `matchGuess(input, category, alreadyFound)` returns one of: `{ kind: "hit", rank }`, `{ kind: "duplicate", rank }`, `{ kind: "miss" }` or `{ kind: "invalid" }`.

1. **Normalise** the guess and every name and alias the same way: lowercase, strip accents (NFD), turn `&` into `and`, drop punctuation, collapse spaces, and drop a leading "the", "a" or "an".
2. **Exact match** against the normalised names and aliases.
3. **Fuzzy match** with Damerau–Levenshtein distance. Allowed distance scales with length: 0 for 4 characters or fewer, 1 for 5–8, 2 for 9 or more.
4. **Ambiguity guard:** if the best fuzzy score ties between two answers, treat it as a miss, never a guess at the player's meaning.
5. **Empty or 1-character input** returns `invalid` and never costs a strike. A guess for an answer already found returns `duplicate` and costs nothing.

The build-time validator checks that no two answers in a category share a normalised alias, and that no alias sits within the fuzzy distance of another answer's alias.

### Scoring (`scoring.ts`)

`scoreCategory(foundRanks, config)` sums per-rank points and adds the top-5 bonus when ranks 1–5 are all found. `scoreDay` sums the categories. Point values come from `src/config/scoring.ts`:

```ts
export const SCORING = {
  tiers: [
    { from: 11, to: 20, points: 1 },
    { from: 6, to: 10, points: 5 },
  ],
  top5: { 5: 10, 4: 15, 3: 20, 2: 25, 1: 30 },
  top5Bonus: 25,
  maxStrikes: 3,
};
```

### Game reducer (`game.ts`)

A single `reduce(state, action)` handles `GUESS`, `GIVE_UP`, `NEXT_CATEGORY` and `RESTORE`. It calls `matchGuess`, updates found ranks or strikes, and ends a category on 3 strikes or 20 finds. The UI only dispatches actions and renders state.

### Daily selection (`daily.ts`)

- The puzzle is chosen by the player's **local date**, like Wordle. The browser sends its date; puzzle number = days since a fixed launch date + 1.
- The server looks the date up in `daily_puzzles`. If a date has no entry, it falls back to a deterministic pick from the category pool, seeded by the date, so the site never shows a blank day.
- The server refuses any date later than today in the earliest time zone (UTC+14), so nobody can fetch tomorrow's puzzle early.

### Sharing (`share.ts`)

The share text is built from state alone and copied to the clipboard (Web Share API on mobile when available). One row per category, one square per guess in order:

```
TippyTopTen #42 — 312 pts
🟨🟩🟩❌🟩❌❌
🟨🟨🟩⬜🟨❌⬜❌❌
🟩❌🟨🟨❌❌
tippytopten.example
```

Key: 🟨 top 5, 🟩 ranks 6–10, ⬜ ranks 11–20, ❌ strike. No answers appear, so the grid never spoils the puzzle.

### Category generation (`templates.ts`, admin functions)

A category is a template plus parameters, run against the fact database once, then frozen.

1. **Pick.** The admin chooses a template and fills its parameters, limited to the allowed values in `params`.
2. **Build the query.** `buildQuery(template, params)` in `src/core` returns a query spec: dataset, filters, metric, limit 25. The `admin-preview` function turns the spec into parameterised SQL. Kinds, metrics and filter columns come only from the registries (facts.entity\_kinds and facts.metrics), and user input is never put into the SQL text.
3. **Preview.** The admin sees the top 25 with values, aliases, source and as-of date. Rows can be excluded (a re-release, a disputed figure) and the list re-ranks; aliases and display names can be edited.
4. **Validate.** The same checks as hand-made content run: at least 20 results, no alias collisions, every row from an approved source.
5. **Publish.** `admin-publish` writes the category, its 20 answers (a frozen copy) and its schedule date in one transaction. The category records its template, parameters and sources.

If a template and parameter combination returns fewer than 20 results, the builder says so and the category cannot be published.

### Guess checking and caching (`supabase/functions`)

Every guess is checked on the server against a cached copy of the day's puzzle, so answers never ship in the bundle.

1. The browser fetches `/puzzle` for its date and stores the public half (titles, units, sources, 20 empty slots) in localStorage, so reloads are instant.
2. Each guess goes to `/guess`. The function looks for the day's full puzzle in its **day cache**, an in-memory map keyed by date.
3. On a cache miss, it loads the puzzle and its 60 answers from Postgres in one query, stores it, and sets it to expire when that date ends everywhere (UTC−12).
4. It runs `matchGuess` from `src/core` and returns hit, miss or invalid. A hit includes that one answer's name, rank and value.
5. When a round ends, the browser calls `/reveal` for the full list and `/result` to log an anonymous result.

Because every player gets the same daily puzzle, Postgres is read roughly once per function instance per day. A scheduled job can call `/puzzle` just after midnight to warm the cache. If one database read per instance ever becomes a bottleneck, a shared cache such as Upstash Redis can sit between the functions and Postgres without changing the API.

**Accepted trade-offs:** strikes are counted in the browser, and `/reveal` trusts the browser's claim that a round is over. A player who cheats only spoils their own game, and the server recomputes scores before storing results.

## Data sources and rights

Which sources to use is still open; nothing is imported until a source is marked approved in `facts.sources`. TippyTopTen may carry ads or earn money later, so plan for commercial-use terms from the start. This is not legal advice; read each source's current terms before approving it.

| Data | Candidate source | Terms as published (Dec 2026) | Fit |
| --- | --- | --- | --- |
| Countries: population, area, continent | Wikidata; World Bank Open Data | Wikidata data is public domain (CC0); check World Bank's licence page | Good starting dataset |
| Movies: year, genre, box office | Wikidata | CC0; box office coverage is uneven, so templates must handle gaps | Good for well-known films |
| Movies: ratings, popularity | TMDB API | Free for non-commercial use with attribution; commercial use needs a licence ([TMDB FAQ](https://developer.themoviedb.org/docs/faq)) | Only with a licence once commercial |
| Movies: anything | IMDb datasets | Personal, non-commercial use only, and may not be used to build a movie database ([IMDb help](https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX)) | Avoid |
| Music: artists, releases, release years, tags | MusicBrainz | Core data CC0; supplementary data non-commercial ([MusicBrainz](https://mb.videolan.org/doc/MusicBrainz_Database)) | Music metadata and IDs; import core data only |
| Music: certified sales by country | National certification bodies (RIAA US, BPI UK, ARIA Australia, Music Canada, and others) | Check each body's terms before importing | Main music metric; rank by certified units within one country |
| Music: chart positions | Billboard (data from Luminate) | Proprietary; Billboard's data terms bar building database products ([Billboard](https://www.billboard.com/p/premium-membership-agreement)) | No bulk import; a few hand-made lists at most |
| Music: streams or listener counts | Spotify, ListenBrainz and others | No source chosen yet | Out of scope for now |

**Safer kinds of question while sources are settled:** public facts such as population, area, release year and openly licensed rankings. Music templates rank by certified units within one country and a narrow slice (one artist, one decade, one genre) so that era bias matters less. Hold off on ratings until a source with clear commercial terms is approved.

Every published category shows its source and as-of date in the game, with the attribution text from `facts.sources`.

## Roadmap

Milestones 0–9 are the MVP: a deployed daily game whose categories are generated from a fact database through an admin builder, with every guess checked on the server. Milestones 10–13 are later phases. Each milestone ends with tests passing in the test container and one commit or PR per milestone.

### M0 — Scaffold

- [ ] Vite + React + TypeScript (strict) project with the folder layout above
- [ ] ESLint, Prettier, Vitest, and Playwright installed
- [ ] `Dockerfile` with `dev`, `build` and `prod` targets, plus `.dockerignore`
- [ ] `docker-compose.yml` with `web`, `test`, `e2e` and `preview` services as outlined in Development environment
- [ ] `npm run check` script runs typecheck, lint, unit tests and content validation
- [ ] `npm run up` / `npm run down` scripts
- [ ] GitHub Actions workflow runs `docker compose run --rm test` on every push

**Done when:** on a machine with only Docker and the Supabase CLI installed, a fresh clone runs `docker compose up web` (app at `localhost:5173`, hot reload working) and `docker compose run --rm test` with no errors, and CI is green.

### M1 — Core game logic (no UI)

- [ ] `types.ts`, `config/scoring.ts`
- [ ] `match.ts` with normalisation, aliases, fuzzy matching and the ambiguity guard
- [ ] `scoring.ts` with tiers, top-5 points and bonus
- [ ] `game.ts` reducer covering guess, duplicate, strike, category end, next category, give up
- [ ] `daily.ts` for date-to-puzzle lookup, puzzle number and seeded fallback
- [ ] `share.ts` for the emoji grid

**Done when:** at least 40 unit tests pass, including: typos within threshold hit, typos beyond it miss, "the" prefix ignored, accents ignored, duplicate guess costs no strike, 3 strikes ends a category, all top 5 adds exactly 25, a perfect category scores 160, and the fallback returns the same puzzle for the same date every time.

### M2 — Content pipeline

- [ ] Zod schemas for `Category` and `DailyPuzzle`
- [ ] `scripts/validate-content.ts`: exactly 20 answers, ranks 1–20 unique, sorted by `value` descending, source URL and `asOf` present, no alias collisions inside a category, every scheduled category id exists
- [ ] `scripts/new-category.ts` generates a blank category file to fill in
- [ ] 3 sample categories marked `"sample": true` (see the data rule under Rules for the coding agent)

**Done when:** validation fails with a clear message on each broken fixture in `tests/fixtures/bad-content/`, and passes on the samples.

### M3 — Backend: database, guess API and day cache

- [ ] Supabase CLI with a local stack (`supabase start`) and `npm run db:reset` to rebuild it
- [ ] Migration with the four tables from Data model; row-level security on, no anonymous policies
- [ ] `scripts/seed-content.ts`: runs the validator, then upserts categories, answers and the schedule in one transaction
- [ ] `_shared/dayCache.ts`: in-memory map keyed by date, one Postgres query on a miss, expiry when the date ends in UTC−12
- [ ] Edge functions `puzzle`, `guess`, `reveal` and `result` as specified in Data model, all importing `src/core`
- [ ] `puzzle` refuses dates later than today in UTC+14
- [ ] `src/services/api.ts` with typed calls and response validation

**Done when:** API tests against the local stack show that: the `/puzzle` response contains no answer name, alias or value; `/guess` returns the right hit or miss for exact, alias, typo and ambiguous inputs; a future date is refused; and a second guess for the same date does not query Postgres (checked with a query counter in the cache module).

### M4 — Fact database and imports

- [ ] Migrations for the `facts` schema: registries (`sources`, `entity_kinds`, `metrics`), identity (`entities`, `external_ids`, `aliases`), `raw_imports`, `observations`
- [ ] Detail tables and link tables for films, people, franchises, artists, albums, songs and countries, using the `(entity_id, kind)` foreign key pattern
- [ ] Ranking views per kind following the ranking contract, plus `franchise_totals` and `artist_totals`
- [ ] Contract test: every registered kind has its detail table, its ranking view and the required leading columns
- [ ] Seed `facts.sources` with candidate sources, all `approved = false` until the owner approves them
- [ ] Importers in `scripts/import/` for Wikidata (films, people, franchises, countries), World Bank (population) and MusicBrainz core data (artists, albums, songs), run with `docker compose run --rm import <name>`
- [ ] Every importer stores the raw response in `raw_imports`, refuses unapproved sources, resolves entities through `external_ids` before creating new ones, and pulls aliases where available
- [ ] Import summary after each run: entities created, matched, observations added, rows rejected and why

**Done when:** importer tests pass against recorded API responses (no live network in tests); running an import twice creates no duplicates; and every fact row references an approved source.

### M5 — Category templates and admin builder

- [ ] Migration for `tie_rules`, `category_templates` and the new `categories` and `answers` columns; seed the starter tie rules
- [ ] `src/core/templates.ts`: validates parameters and filters against the kind's `filter_columns`, builds the query spec, applies the as-of date, and fills the title pattern
- [ ] `src/core/ties.ts`: one pure function per tie rule, unit tested
- [ ] 10 starter templates, including at least one hierarchy template (such as "Top films by {director}") and one historical template (such as "Most populous countries in {year}")
- [ ] Supabase Auth sign-in for admins, checked through an `admin` role claim in both admin functions
- [ ] `admin-preview` and `admin-publish` edge functions as described in Category generation
- [ ] `/admin` screens built from the registries: kind and template picker, parameter inputs, tie-rule picker, preview table with exclude and alias editing, publish to a date, schedule calendar

**Done when:** a Playwright test goes from template to a scheduled, playable category; parameters outside the allowed values and SQL-like input are rejected; a non-admin gets 403 from both admin functions; and updating a fact after publishing leaves the published answers unchanged.

### M6 — Playable game UI

- [ ] Board of 20 tiles grouped by tier (top 5 large, 6–10 medium, 11–20 compact)
- [ ] Guess input with submit on Enter, cleared after each guess, focus kept
- [ ] Tile flip animation on a hit showing name and formatted value; shake on a miss; a short "already found" toast on a duplicate
- [ ] Strike counter (3 markers) and running score
- [ ] Category-end screen revealing all 20, missed ones dimmed
- [ ] Progress through the 3 categories, then a day summary
- [ ] Mobile-first layout that works at 360 px wide

**Done when:** a Playwright test plays a full day against a fixture puzzle seeded into the local Supabase stack (hits, a duplicate, 3 strikes, next category, summary), and the page has no console errors.

### M7 — Persistence, stats and streaks

- [ ] `storage.ts` with versioned save file and `migrate()`
- [ ] Reloading mid-game restores the exact state
- [ ] Finishing a day updates played count, streak, max streak and best score
- [ ] Streak resets when a local day is skipped
- [ ] Stats modal

**Done when:** unit tests cover streak edge cases (same day replay, skipped day, month and year boundaries), and a Playwright test reloads mid-category and sees the same board.

### M8 — Share, polish and accessibility

- [ ] Share button (Web Share API on mobile, clipboard elsewhere) with "Copied" feedback
- [ ] How-to-play modal shown on first visit
- [ ] Countdown to the next puzzle on the summary screen
- [ ] Light and dark themes following the system setting
- [ ] Keyboard-only play works; tiles announce reveals through an ARIA live region; colour is never the only signal
- [ ] `prefers-reduced-motion` disables flip and shake animations

**Done when:** Lighthouse accessibility score is 95 or higher and the share text matches the format in Core systems.

### M9 — Deploy and archive

- [ ] Production Supabase project; CI applies migrations and deploys edge functions on merge to `main`
- [ ] CI runs `seed-content.ts` against production when `content/` changes
- [ ] Scheduled job calls `/puzzle` just after midnight UTC+14 to warm the cache
- [ ] CI builds the frontend with the Docker `build` target and uploads `dist/` to Cloudflare Pages with Wrangler
- [ ] Archive page to play past puzzles (these do not count toward streaks)
- [ ] Basic privacy-friendly analytics (page views and completions only)
- [ ] Open Graph image and meta tags for link previews

**Done when:** the live URL serves today's puzzle, the archive plays any past date, and neither the JS bundle nor any network response contains an answer before it is guessed or revealed.

### Later phases (after the MVP has players)

**M10 — Accounts, global stats and auto-drafts.** Optional sign-in to sync stats across devices. Show "32% of players found #4" on the reveal screen from the `results` table. A scheduled job fills templates with random allowed parameters and queues draft categories for admin approval. More datasets (songs, TV, sport) as sources are approved.

**M11 — Async play with friends.** Private groups via a share code. A daily leaderboard per group for the same puzzle.

**M12 — Real-time multiplayer.** Rooms of 2–8 players with Family Feud-style turns and a steal round. Built on Supabase Realtime or PartyKit, with the server as the source of truth for turns and scoring.

**M13 — Player surveys.** Players answer short prompts ("Name a food you eat with your hands"). Answers are clustered, and once a prompt has enough responses its top 20 becomes a survey-based category, which brings back the original Family Feud format.

## Rules for the coding agent

Paste this section into the agent's instructions file (`CLAUDE.md` or `AGENTS.md`) at the repo root.

1. **Work one milestone at a time, in order.** Don't start the next milestone until the current one's "Done when" passes. Stop and report when a milestone is done.
2. **Keep `src/core` pure.** No React, DOM, Node or Deno APIs, no `window`, `localStorage` or `Date.now()` inside it. Pass the current date in as an argument. The edge functions depend on this.
3. **Never send an answer to the browser before it is earned.** Only `/guess` (one answer, on a hit) and `/reveal` (after the round) return answer names or values. Add a test for any new endpoint that proves it leaks nothing.
4. **Never invent statistics.** Every number in `content/` must come from the cited source URL. When real data can't be fetched, create clearly fake sample categories (`"sample": true`, titles like "Sample: Fruit by made-up popularity") and say so. Sample categories never go into the production schedule. Importers may only pull from sources marked approved in facts.sources, and never scrape a site whose terms forbid it.
5. **Schema changes go through migrations.** Never edit the database by hand; add a new file in `supabase/migrations/`.
6. **Tests before UI.** Any change to matching, scoring, caching or streak logic needs a test in the same commit.
7. **Point values live only in `config/scoring.ts`.** No magic numbers in components or functions.
8. **Keep dependencies few.** Ask before adding any runtime dependency beyond React, Zod, `@supabase/supabase-js` and the fuzzy-match helper you write yourself.
9. **`npm run check` must be green inside the test container (docker compose run --rm test)** before every commit.
10. **When a spec point is unclear, use the default in Open decisions below and note it in the PR,** rather than stopping.

## Open decisions

These have working defaults so the agent can proceed. Change them any time.

| Decision | Default | Alternatives |
| --- | --- | --- |
| Categories per day | 3 | 2, or 1 big category |
| Guess cap per category, besides 3 strikes | None | Cap at 10 or 15 guesses |
| Which date the puzzle follows | Player's local date | One global UTC day, so everyone shares the same puzzle at once |
| Top-5 bonus | +25 | None, or scaled per category |
| Fuzzy thresholds | 0 / 1 / 2 by length | Stricter (exact plus aliases only) |
| Day cache | In-memory per function instance | Upstash Redis or Cloudflare KV, if database reads grow |
| Puzzle authoring | Generated from the fact database in the admin builder | Hand-made JSON only (smaller MVP) |
| Hosting | Cloudflare Pages + Supabase | Vercel or Netlify for the frontend |
| Domain and final name | TippyTopTen, domain to be chosen | — |
