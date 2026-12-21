-- Depende de juego_imperio.sql. Amplía los mapas de Imperio en línea.
-- Las salas existentes conservan su mapa y su historial, las nuevas llevan
-- la revisión del catálogo. Los modos anteriores siguen disponibles.
alter table public.imperio_matches
  add column ruleset smallint not null default 1 check (ruleset between 1 and 3);
alter table public.imperio_matches alter column ruleset set default 3;
alter table public.imperio_matches drop constraint imperio_matches_map_type_check;
alter table public.imperio_matches add constraint imperio_matches_map_type_check
  check (map_type in ('pradera','bosque','lagos','arabia','arena','migraciones','selva_negra','costas'));
alter table public.imperio_matches drop constraint imperio_matches_speed_check;
alter table public.imperio_matches add constraint imperio_matches_speed_check
  check (speed in (1,2,4,8,16,32));
alter table public.imperio_turns drop constraint imperio_turns_turn_check;
alter table public.imperio_turns add constraint imperio_turns_turn_check check (turn >= 0);
