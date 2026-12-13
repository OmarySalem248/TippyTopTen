-- Puzzle tables: frozen categories and answers, the daily schedule, anonymous results.
-- Template and tie-rule columns arrive with the admin builder (M5).

create table categories (
  id            text primary key,          -- slug, e.g. 'box-office-all-time-2026-12-13'
  title         text not null,
  prompt        text,
  unit          text not null,
  source_name   text not null,
  source_url    text not null,
  source_as_of  date not null,
  tags          text[] not null default '{}',
  is_sample     boolean not null default false,
  status        text not null default 'draft' check (status in ('draft', 'published')),
  created_at    timestamptz not null default now()
);

create table answers (
  category_id  text not null references categories(id) on delete cascade,
  rank         smallint not null check (rank between 1 and 20),
  name         text not null,
  aliases      text[] not null default '{}',
  value        numeric not null,
  display      text,
  entity_id    bigint references facts.entities(id),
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

-- No anonymous policies: the browser reaches these only through edge functions.
alter table categories    enable row level security;
alter table answers       enable row level security;
alter table daily_puzzles enable row level security;
alter table results       enable row level security;
