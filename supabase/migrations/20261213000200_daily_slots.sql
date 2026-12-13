-- Each day has three themed slots, in order: pop culture, world, miscellaneous.
-- A slot can be empty (null) while its theme has no content yet; the game shows it as "coming soon".

alter table categories add column theme text
  check (theme in ('pop-culture', 'world', 'misc'));
update categories set theme = 'pop-culture' where id like 'box-office-%';
alter table categories alter column theme set not null;

alter table daily_puzzles
  add constraint daily_puzzles_three_slots check (array_length(category_ids, 1) = 3);
