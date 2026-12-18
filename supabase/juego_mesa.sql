-- Juegos de mesa en línea: ajedrez, damas, reversi, cuatro en línea y backgammon. Depende de schema.sql (viajeros).
-- Sin esta parte los juegos de mesa funcionan igual contra la máquina y con dos personas en el mismo móvil.
-- Dos modos: «vs» (un viajero contra otro) y «coop» (dos viajeros en equipo, por turnos, contra la máquina).
-- Cada partida guarda la lista de jugadas. Las reglas de cada juego las comprueban los dos navegadores al reproducirla
-- (una jugada ilegal deja la partida marcada como inválida en pantalla). La base de datos garantiza lo que no se puede
-- falsear desde un navegador: quién juega, que cada uno juegue solo en su turno, que dos envíos a la vez no se pisen
-- (número de versión), la semilla de los dados y la tirada inicial del backgammon.

create table public.board_matches (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('ajedrez', 'damas', 'reversi', 'cuatro', 'backgammon')),
  variant text not null default '',
  mode text not null check (mode in ('vs', 'coop')),
  level smallint check (level between 0 and 2),
  host_side smallint not null check (host_side in (0, 1)),
  first_side smallint not null check (first_side in (0, 1)),
  seed integer not null check (seed > 0),
  opening smallint[],
  seat0 uuid not null references auth.users(id) on delete cascade,
  seat0_name text not null check (char_length(seat0_name) between 1 and 40),
  seat1 uuid references auth.users(id) on delete cascade,
  seat1_name text check (seat1_name is null or char_length(seat1_name) between 1 and 40),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  moves jsonb not null default '[]'::jsonb check (jsonb_typeof(moves) = 'array'),
  turn_seat smallint check (turn_seat in (0, 1)),
  draw_offer smallint check (draw_offer in (0, 1)),
  result jsonb check (result is null or jsonb_typeof(result) = 'object'),
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint board_variant_check check ((game = 'damas' and variant in ('internacional', 'inglesa')) or (game <> 'damas' and variant = '')),
  constraint board_mode_check check ((mode = 'coop') = (level is not null)),
  constraint board_seats_check check ((status = 'waiting') = (seat1 is null) and (seat1 is null or seat1 <> seat0)),
  constraint board_turn_check check ((status = 'playing') = (turn_seat is not null)),
  constraint board_opening_check check ((game = 'backgammon') = (opening is not null))
);
create index board_matches_recent on public.board_matches(updated_at desc);
create index board_matches_seat0 on public.board_matches(seat0);
create index board_matches_seat1 on public.board_matches(seat1);

alter table public.board_matches enable row level security;
revoke all on public.board_matches from public, anon, authenticated;
grant select on public.board_matches to authenticated;
-- Los viajeros ven todas las partidas (para unirse a una abierta o mirar una en curso). Nadie escribe directamente.
create policy board_matches_read on public.board_matches for select to authenticated using (public.is_member());

-- Lado de cada asiento: en «vs» el anfitrión (asiento 0) juega host_side y el invitado el otro; en «coop» los dos
-- juegan host_side y la máquina el otro.
create function public.board_side_of(p_match public.board_matches, p_seat smallint)
returns smallint language sql immutable set search_path = '' as $$
  select case when p_match.mode = 'coop' or p_seat = 0 then p_match.host_side else (1 - p_match.host_side)::smallint end
$$;

create function public.board_create(p_game text, p_mode text, p_variant text, p_side integer, p_level integer, p_name text)
returns public.board_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_matches;
  v_variant text := coalesce(p_variant, '');
  v_a smallint;
  v_b smallint;
  v_opening smallint[];
  v_first smallint := 0;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden crear partidas.' using errcode = '42501';
  end if;
  if p_game is null or p_game not in ('ajedrez', 'damas', 'reversi', 'cuatro', 'backgammon')
    or p_mode is null or p_mode not in ('vs', 'coop') or p_side is null or p_side not in (0, 1)
    or (p_mode = 'coop' and (p_level is null or p_level not between 0 and 2))
    or (p_game = 'damas' and v_variant not in ('internacional', 'inglesa'))
    or (p_game <> 'damas' and v_variant <> '') then
    raise exception 'Elige un juego, un modo y un lado válidos.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mesa:' || v_uid::text, 0));
  delete from public.board_matches where status = 'waiting' and created_at < now() - interval '2 days';
  if (select count(*) from public.board_matches where seat0 = v_uid and status = 'waiting') >= 5 then
    raise exception 'Ya tienes 5 partidas esperando rival. Cancela alguna antes de crear otra.';
  end if;
  if p_game = 'backgammon' then
    loop -- tirada inicial: un dado cada uno, se repite si empatan; empieza quien saca más
      v_a := 1 + floor(random() * 6)::smallint;
      v_b := 1 + floor(random() * 6)::smallint;
      exit when v_a <> v_b;
    end loop;
    v_opening := array[v_a, v_b];
    v_first := case when v_a > v_b then 0 else 1 end;
  end if;
  insert into public.board_matches (game, variant, mode, level, host_side, first_side, seed, opening, seat0, seat0_name)
  values (p_game, v_variant, p_mode, case when p_mode = 'coop' then p_level end, p_side, v_first,
    1 + floor(random() * 2147483646)::integer, v_opening, v_uid, coalesce(nullif(left(btrim(p_name), 40), ''), 'Viajero'))
  returning * into v_row;
  return v_row;
end;
$$;

create function public.board_join(p_id uuid, p_name text)
returns public.board_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_matches;
  v_first_seat smallint;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501';
  end if;
  select * into v_row from public.board_matches where id = p_id for update;
  if not found then raise exception 'Esa partida ya no existe.'; end if;
  if v_row.seat0 = v_uid or v_row.seat1 = v_uid then return v_row; end if;
  if v_row.status <> 'waiting' then raise exception 'Esa partida ya tiene dos jugadores.'; end if;
  -- En «vs» empieza el asiento cuyo lado sale primero; en «coop» siempre el anfitrión (si empieza la máquina, su
  -- navegador envía esa jugada de la máquina).
  v_first_seat := case when v_row.mode = 'coop' or v_row.first_side = v_row.host_side then 0 else 1 end;
  update public.board_matches set seat1 = v_uid, seat1_name = coalesce(nullif(left(btrim(p_name), 40), ''), 'Viajero'),
    status = 'playing', turn_seat = v_first_seat, updated_at = now()
    where id = p_id returning * into v_row;
  return v_row;
end;
$$;

-- Añade jugadas. En «vs», exactamente una (la propia). En «coop», la propia y las respuestas de la máquina que siguen,
-- hasta que vuelva a tocar al equipo. p_result (opcional) cierra la partida: { winner: 0 | 1 | null, reason: texto }.
create function public.board_move(p_id uuid, p_version integer, p_moves jsonb, p_result jsonb default null)
returns public.board_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_matches;
  v_seat smallint;
  v_count integer;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501';
  end if;
  select * into v_row from public.board_matches where id = p_id for update;
  if not found then raise exception 'Esa partida ya no existe.'; end if;
  v_seat := case when v_row.seat0 = v_uid then 0 when v_row.seat1 = v_uid then 1 end;
  if v_seat is null then raise exception 'No juegas en esta partida.' using errcode = '42501'; end if;
  if v_row.status <> 'playing' then raise exception 'La partida no está en juego.'; end if;
  if v_row.turn_seat <> v_seat then raise exception 'No es tu turno.'; end if;
  if p_version is distinct from v_row.version then
    raise exception 'La partida cambió mientras jugabas. Se ha actualizado.' using errcode = '40001';
  end if;
  if p_moves is null or jsonb_typeof(p_moves) <> 'array' then raise exception 'Jugada no válida.' using errcode = '22023'; end if;
  v_count := jsonb_array_length(p_moves);
  if (v_row.mode = 'vs' and v_count <> 1) or (v_row.mode = 'coop' and v_count not between 1 and 40)
    or length(p_moves::text) > 8000
    or exists (select 1 from jsonb_array_elements(p_moves) e where jsonb_typeof(e) <> 'object')
    or jsonb_array_length(v_row.moves) + v_count > 2000 then
    raise exception 'Jugada no válida.' using errcode = '22023';
  end if;
  if p_result is not null and (jsonb_typeof(p_result) <> 'object'
    or not (p_result ? 'winner') or coalesce(p_result ->> 'winner', 'null') not in ('0', '1', 'null')
    or jsonb_typeof(p_result -> 'reason') is distinct from 'string' or char_length(p_result ->> 'reason') > 120
    or length(p_result::text) > 1000) then
    raise exception 'Resultado no válido.' using errcode = '22023';
  end if;
  update public.board_matches set
    moves = moves || p_moves,
    version = version + 1,
    draw_offer = null,
    turn_seat = case when p_result is null then (1 - v_seat)::smallint end,
    status = case when p_result is null then 'playing' else 'finished' end,
    result = case when p_result is null then null
      else jsonb_build_object('winner', p_result -> 'winner', 'reason', p_result ->> 'reason', 'by', v_seat) end,
    updated_at = now()
    where id = p_id returning * into v_row;
  return v_row;
end;
$$;

-- Rendirse: gana el otro lado (en «coop», la máquina).
create function public.board_resign(p_id uuid)
returns public.board_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_matches;
  v_seat smallint;
begin
  if v_uid is null or not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  select * into v_row from public.board_matches where id = p_id for update;
  if not found then raise exception 'Esa partida ya no existe.'; end if;
  v_seat := case when v_row.seat0 = v_uid then 0 when v_row.seat1 = v_uid then 1 end;
  if v_seat is null then raise exception 'No juegas en esta partida.' using errcode = '42501'; end if;
  if v_row.status <> 'playing' then raise exception 'La partida no está en juego.'; end if;
  update public.board_matches set status = 'finished', turn_seat = null, draw_offer = null, version = version + 1,
    result = jsonb_build_object('winner', 1 - public.board_side_of(v_row, v_seat),
      'reason', 'Abandono de ' || case when v_seat = 0 then v_row.seat0_name else v_row.seat1_name end,
      'by', v_seat, 'resign', true),
    updated_at = now()
    where id = p_id returning * into v_row;
  return v_row;
end;
$$;

-- Tablas de mutuo acuerdo (solo «vs»): p_action = 'offer' | 'accept' | 'decline'. Jugar retira la oferta.
create function public.board_draw(p_id uuid, p_action text)
returns public.board_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_matches;
  v_seat smallint;
begin
  if v_uid is null or not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  select * into v_row from public.board_matches where id = p_id for update;
  if not found then raise exception 'Esa partida ya no existe.'; end if;
  v_seat := case when v_row.seat0 = v_uid then 0 when v_row.seat1 = v_uid then 1 end;
  if v_seat is null then raise exception 'No juegas en esta partida.' using errcode = '42501'; end if;
  if v_row.status <> 'playing' or v_row.mode <> 'vs' then raise exception 'Solo se ofrecen tablas en una partida contra otro viajero.'; end if;
  if p_action = 'offer' then
    update public.board_matches set draw_offer = v_seat, updated_at = now() where id = p_id returning * into v_row;
  elsif p_action = 'accept' and v_row.draw_offer = 1 - v_seat then
    update public.board_matches set status = 'finished', turn_seat = null, draw_offer = null, version = version + 1,
      result = jsonb_build_object('winner', null, 'reason', 'Tablas de mutuo acuerdo', 'by', v_seat), updated_at = now()
      where id = p_id returning * into v_row;
  elsif p_action = 'decline' and v_row.draw_offer = 1 - v_seat then
    update public.board_matches set draw_offer = null, updated_at = now() where id = p_id returning * into v_row;
  else
    raise exception 'No hay ninguna oferta de tablas que responder.' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

-- El anfitrión cancela una partida que todavía espera rival.
create function public.board_cancel(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  delete from public.board_matches where id = p_id and seat0 = auth.uid() and status = 'waiting';
end;
$$;

revoke all on function public.board_side_of(public.board_matches, smallint),
  public.board_create(text, text, text, integer, integer, text), public.board_join(uuid, text),
  public.board_move(uuid, integer, jsonb, jsonb), public.board_resign(uuid), public.board_draw(uuid, text),
  public.board_cancel(uuid) from public, anon, authenticated;
grant execute on function public.board_create(text, text, text, integer, integer, text), public.board_join(uuid, text),
  public.board_move(uuid, integer, jsonb, jsonb), public.board_resign(uuid), public.board_draw(uuid, text),
  public.board_cancel(uuid) to authenticated;
