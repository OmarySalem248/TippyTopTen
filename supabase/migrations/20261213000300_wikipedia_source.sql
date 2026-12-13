-- Wikipedia lists as a second, fallback source: they fill gaps the primary source has and
-- flag figures that disagree. When several approved sources have a figure for the same
-- entity, the freeze uses the source with the lowest priority number.
alter table facts.sources add column priority smallint not null default 100;

update facts.sources set priority = 10 where id = 'wikidata';

insert into facts.sources (id, name, url, licence, attribution, approved, priority) values
  ('wikipedia', 'Wikipedia', 'https://en.wikipedia.org', 'CC BY-SA 4.0',
   'Figures from Wikipedia (CC BY-SA 4.0)', true, 50);  -- approved by the owner on 2026-12-13
