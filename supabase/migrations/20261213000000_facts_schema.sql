-- Fact database, film slice: registries, identity, raw imports, observations,
-- film/person/franchise detail tables, their links and the film ranking view.
-- Music and country tables arrive in a later migration.

create schema facts;

-- Registries ---------------------------------------------------------------

create table facts.sources (
  id           text primary key,          -- 'wikidata', 'musicbrainz', 'aria'
  name         text not null,
  url          text not null,
  licence      text not null,
  attribution  text,                      -- shown in the game when used
  approved     boolean not null default false
);

create table facts.entity_kinds (
  kind            text primary key,       -- 'film', 'person', 'franchise', ...
  label           text not null,
  detail_table    text not null,          -- 'facts.films'
  ranking_view    text not null,          -- 'facts.rank_films'
  filter_columns  jsonb not null          -- {"release_year": "int", "genres": "text[]"}
);

create table facts.metrics (
  key         text primary key,           -- 'box_office_usd'
  label       text not null,
  unit        text not null,
  value_type  text not null check (value_type in ('integer', 'decimal')),
  kinds       text[] not null             -- entity kinds this metric applies to
);

-- Identity -----------------------------------------------------------------

create table facts.entities (
  id              bigint generated always as identity primary key,
  kind            text not null references facts.entity_kinds(kind),
  canonical_name  text not null,
  created_at      timestamptz not null default now(),
  unique (id, kind)                       -- lets detail tables pin their kind
);

create table facts.external_ids (
  entity_id  bigint not null references facts.entities(id) on delete cascade,
  system     text not null,               -- 'wikidata', 'musicbrainz', 'iso3166'
  value      text not null,
  primary key (system, value)             -- one external id maps to one entity
);
create index on facts.external_ids (entity_id);

create table facts.aliases (
  entity_id   bigint not null references facts.entities(id) on delete cascade,
  alias       text not null,
  normalized  text not null,              -- same normalisation as src/core/normalize.ts
  approved    boolean not null default false,
  source_id   text references facts.sources(id),
  primary key (entity_id, normalized)
);

-- Numbers over time --------------------------------------------------------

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
  detail        jsonb not null default '{}',
  source_id     text not null references facts.sources(id),
  import_id     bigint references facts.raw_imports(id),
  unique (entity_id, metric_key, region, period_end, source_id)
);
create index on facts.observations (metric_key, region, period_end);

-- Detail tables: the (entity_id, kind) foreign key pins each row to its kind --

create table facts.films (
  entity_id     bigint primary key,
  kind          text not null default 'film' check (kind = 'film'),
  release_date  date,
  release_year  smallint,
  genres        text[] not null default '{}',
  foreign key (entity_id, kind) references facts.entities (id, kind) on delete cascade
);

create table facts.people (
  entity_id   bigint primary key,
  kind        text not null default 'person' check (kind = 'person'),
  birth_year  smallint,
  foreign key (entity_id, kind) references facts.entities (id, kind) on delete cascade
);

create table facts.franchises (
  entity_id  bigint primary key,
  kind       text not null default 'franchise' check (kind = 'franchise'),
  parent_id  bigint references facts.franchises(entity_id),
  foreign key (entity_id, kind) references facts.entities (id, kind) on delete cascade
);

-- Typed relationships ------------------------------------------------------

create table facts.film_credits (
  film_id    bigint not null references facts.films(entity_id) on delete cascade,
  person_id  bigint not null references facts.people(entity_id) on delete cascade,
  role       text not null check (role in ('director', 'writer', 'lead')),
  primary key (film_id, person_id, role)
);

create table facts.franchise_films (
  franchise_id  bigint not null references facts.franchises(entity_id) on delete cascade,
  film_id       bigint not null references facts.films(entity_id) on delete cascade,
  series_order  smallint,
  primary key (franchise_id, film_id)
);

-- Ranking contract: entity_id, name, metric_key, value, region, period_end,
-- detail, source_id, then the kind's filter columns. One row per observation;
-- the query builder picks the newest row per entity at or before its as-of date.

create view facts.rank_films with (security_invoker = true) as
select e.id as entity_id, e.canonical_name as name,
       o.metric_key, o.value, o.region, o.period_end, o.detail, o.source_id,
       f.release_year, f.genres, f.release_date,
       array(select c.person_id from facts.film_credits c
             where c.film_id = e.id and c.role = 'director') as director_ids,
       array(select ff.franchise_id from facts.franchise_films ff
             where ff.film_id = e.id) as franchise_ids
from facts.entities e
join facts.films f on f.entity_id = e.id
join facts.observations o on o.entity_id = e.id;

create view facts.rank_people with (security_invoker = true) as
select e.id as entity_id, e.canonical_name as name,
       o.metric_key, o.value, o.region, o.period_end, o.detail, o.source_id,
       p.birth_year
from facts.entities e
join facts.people p on p.entity_id = e.id
join facts.observations o on o.entity_id = e.id;

-- Franchise totals (summed from member films) replace this once franchise data is imported.
create view facts.rank_franchises with (security_invoker = true) as
select e.id as entity_id, e.canonical_name as name,
       o.metric_key, o.value, o.region, o.period_end, o.detail, o.source_id
from facts.entities e
join facts.franchises fr on fr.entity_id = e.id
join facts.observations o on o.entity_id = e.id;

-- Lock it down: only the service role and migrations touch facts ------------

alter table facts.sources        enable row level security;
alter table facts.entity_kinds   enable row level security;
alter table facts.metrics        enable row level security;
alter table facts.entities       enable row level security;
alter table facts.external_ids   enable row level security;
alter table facts.aliases        enable row level security;
alter table facts.raw_imports    enable row level security;
alter table facts.observations   enable row level security;
alter table facts.films          enable row level security;
alter table facts.people         enable row level security;
alter table facts.franchises     enable row level security;
alter table facts.film_credits   enable row level security;
alter table facts.franchise_films enable row level security;

revoke all on schema facts from anon, authenticated;

-- Registry rows ------------------------------------------------------------

insert into facts.sources (id, name, url, licence, attribution, approved) values
  ('wikidata', 'Wikidata', 'https://www.wikidata.org', 'CC0 1.0',
   'Data from Wikidata (CC0)', true);  -- approved by the owner on 2026-12-13

insert into facts.entity_kinds (kind, label, detail_table, ranking_view, filter_columns) values
  ('film', 'Film', 'facts.films', 'facts.rank_films',
   '{"release_year": "int", "release_date": "date", "genres": "text[]", "director_ids": "entity[]", "franchise_ids": "entity[]"}'),
  ('person', 'Person', 'facts.people', 'facts.rank_people', '{"birth_year": "int"}'),
  ('franchise', 'Franchise', 'facts.franchises', 'facts.rank_franchises', '{}');

insert into facts.metrics (key, label, unit, value_type, kinds) values
  ('box_office_usd', 'Worldwide box office', 'USD', 'integer', '{film}');
