-- Imperio en línea. Depende de schema.sql (viajeros) y Realtime de Supabase.
-- Sin esta parte se puede jugar contra la máquina. En línea, cada navegador simula la misma partida (es determinista)
-- y solo viajan las órdenes de los jugadores: por un canal privado de Broadcast mientras se juega, y guardadas en
-- imperio_turns (solo los turnos con órdenes) para quien vuelva a entrar a mitad de partida.
--   · imperio_matches: la partida y su configuración (mapa, población, tiempo, semilla).
--   · imperio_seats:   los puestos (2 a 8): viajero, máquina o libre; civilización y equipo.
--   · imperio_turns:   órdenes de un puesto para un turno (medio segundo de juego).

create table public.imperio_matches (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-F0-9]{6}$'),
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished', 'closed')),
  size integer not null check (size in (144, 192, 256, 384, 512)),
  map_type text not null check (map_type in ('pradera', 'bosque', 'lagos')),
  pop_limit integer not null check (pop_limit in (150, 200, 300, 500)),
  time_limit integer not null check (time_limit in (0, 30, 45, 60)),
  speed integer not null default 1 check (speed in (1, 2)),
  seed integer not null check (seed > 0),
  version integer not null default 0,
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) < 2000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz
);
create index imperio_matches_recent on public.imperio_matches(updated_at desc);

create table public.imperio_seats (
  match_id uuid not null references public.imperio_matches(id) on delete cascade,
  seat smallint not null check (seat between 0 and 7),
  kind text not null check (kind in ('human', 'ai', 'open')),
  user_id uuid references auth.users(id) on delete set null,
  name text not null default '' check (char_length(name) <= 40),
  civ text not null check (civ in ('silvanos', 'estepa', 'hierro', 'sol', 'jade')),
  team smallint not null check (team between 0 and 7),
  level text not null default 'normal' check (level in ('facil', 'normal', 'dificil')),
  primary key (match_id, seat),
  check ((kind = 'human') = (user_id is not null))
);
create unique index imperio_one_seat_per_user on public.imperio_seats(match_id, user_id) where user_id is not null;

create table public.imperio_turns (
  match_id uuid not null references public.imperio_matches(id) on delete cascade,
  turn integer not null check (turn between 0 and 100000),
  seat smallint not null check (seat between 0 and 7),
  cmds jsonb not null check (jsonb_typeof(cmds) = 'array' and jsonb_array_length(cmds) between 1 and 20 and octet_length(cmds::text) < 4000),
  created_at timestamptz not null default now(),
  primary key (match_id, turn, seat)
);

alter table public.imperio_matches enable row level security;
alter table public.imperio_seats enable row level security;
alter table public.imperio_turns enable row level security;
revoke all on public.imperio_matches, public.imperio_seats, public.imperio_turns from public, anon, authenticated;
grant select on public.imperio_matches, public.imperio_seats, public.imperio_turns to authenticated;
create policy imperio_matches_read on public.imperio_matches for select to authenticated
  using (public.is_member() and status <> 'closed');
create policy imperio_seats_read on public.imperio_seats for select to authenticated
  using (public.is_member() and exists (select 1 from public.imperio_matches m where m.id = match_id and m.status <> 'closed'));
create policy imperio_turns_read on public.imperio_turns for select to authenticated
  using (public.is_member() and exists (
    select 1 from public.imperio_seats s where s.match_id = imperio_turns.match_id and s.user_id = auth.uid()));

-- Comprueba y guarda los puestos que manda el anfitrión. Los viajeros que ya se sentaron conservan su sitio (aunque
-- el anfitrión puede pasar su puesto a «máquina» o «libre» para echarlos antes de empezar).
create function public.imperio_put_seats(p_match uuid, p_seats jsonb, p_host uuid, p_host_name text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_seat jsonb;
  v_n integer;
  v_i integer := 0;
  v_kind text;
  v_user uuid;
  v_name text;
  v_old public.imperio_seats;
  v_users uuid[] := array_fill(null::uuid, array[8]);
  v_names text[] := array_fill(''::text, array[8]);
  v_teams integer;
begin
  if p_seats is null or jsonb_typeof(p_seats) <> 'array' then raise exception 'Faltan los puestos.' using errcode = '22023'; end if;
  v_n := jsonb_array_length(p_seats);
  if v_n < 2 or v_n > 8 then raise exception 'Una partida es de 2 a 8 jugadores.' using errcode = '22023'; end if;
  for v_old in select * from public.imperio_seats where match_id = p_match and kind = 'human' loop
    v_users[v_old.seat + 1] := v_old.user_id;
    v_names[v_old.seat + 1] := v_old.name;
  end loop;
  delete from public.imperio_seats where match_id = p_match;
  for v_seat in select value from jsonb_array_elements(p_seats) loop
    v_kind := v_seat->>'kind';
    if v_kind is null or v_kind not in ('human', 'ai', 'open') then raise exception 'Tipo de puesto no válido.' using errcode = '22023'; end if;
    v_user := null;
    v_name := '';
    if v_i = 0 then
      v_kind := 'human'; v_user := p_host; v_name := coalesce(nullif(left(btrim(p_host_name), 40), ''), 'Viajero');
    elsif v_kind = 'human' then
      v_user := v_users[v_i + 1];
      v_name := v_names[v_i + 1];
      if v_user is null or v_user = p_host then v_kind := 'open'; v_user := null; v_name := ''; end if;
    end if;
    insert into public.imperio_seats (match_id, seat, kind, user_id, name, civ, team, level)
    values (p_match, v_i, v_kind, v_user, v_name, coalesce(v_seat->>'civ', ''),
      coalesce((v_seat->>'team')::smallint, v_i::smallint), coalesce(nullif(v_seat->>'level', ''), 'normal'));
    v_i := v_i + 1;
  end loop;
  select count(distinct team) into v_teams from public.imperio_seats where match_id = p_match;
  if v_teams < 2 then raise exception 'Hace falta al menos dos equipos.' using errcode = '22023'; end if;
end;
$$;

create function public.imperio_create(p_size integer, p_map text, p_pop integer, p_time integer, p_speed integer, p_seats jsonb, p_name text)
returns public.imperio_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := gen_random_uuid();
  v_match public.imperio_matches;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden crear partidas.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('imperio:' || v_uid::text, 0));
  -- limpieza: partidas viejas y salas propias sin empezar
  delete from public.imperio_matches where updated_at < now() - interval '3 days';
  update public.imperio_matches set status = 'closed', updated_at = now() where host_id = v_uid and status = 'lobby';
  insert into public.imperio_matches (id, host_id, code, size, map_type, pop_limit, time_limit, speed, seed)
  values (v_id, v_uid, upper(substr(replace(v_id::text, '-', ''), 1, 6)), p_size, p_map, p_pop, p_time, coalesce(p_speed, 1),
    1 + floor(random() * 2147483646)::integer)
  returning * into v_match;
  perform public.imperio_put_seats(v_id, p_seats, v_uid, p_name);
  return v_match;
end;
$$;

-- El anfitrión cambia la configuración en la sala de espera.
create function public.imperio_update(p_match uuid, p_size integer, p_map text, p_pop integer, p_time integer, p_speed integer, p_seats jsonb, p_name text)
returns public.imperio_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.imperio_matches;
begin
  if not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  select * into v_match from public.imperio_matches where id = p_match and host_id = auth.uid() and status = 'lobby' for update;
  if not found then raise exception 'Solo el anfitrión cambia una partida que no ha empezado.' using errcode = '42501'; end if;
  update public.imperio_matches set size = p_size, map_type = p_map, pop_limit = p_pop, time_limit = p_time,
    speed = coalesce(p_speed, 1), version = version + 1, updated_at = now()
    where id = p_match returning * into v_match;
  perform public.imperio_put_seats(p_match, p_seats, auth.uid(), p_name);
  return v_match;
end;
$$;

-- Sentarse en un puesto libre (o cambiar de civilización en el propio).
create function public.imperio_join(p_match uuid, p_seat integer, p_name text, p_civ text)
returns public.imperio_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_match public.imperio_matches;
  v_seat public.imperio_seats;
begin
  if v_uid is null or not public.is_member() then raise exception 'Solo los viajeros pueden unirse.' using errcode = '42501'; end if;
  if p_civ is null or p_civ not in ('silvanos', 'estepa', 'hierro', 'sol', 'jade') then
    raise exception 'Elige una civilización.' using errcode = '22023';
  end if;
  select * into v_match from public.imperio_matches where id = p_match and status = 'lobby' for update;
  if not found then raise exception 'Esa partida ya empezó o no existe.'; end if;
  select * into v_seat from public.imperio_seats where match_id = p_match and user_id = v_uid;
  if found and v_seat.seat <> p_seat then
    -- cambia de puesto: deja el anterior libre
    update public.imperio_seats set kind = 'open', user_id = null, name = '' where match_id = p_match and seat = v_seat.seat and seat <> 0;
  end if;
  select * into v_seat from public.imperio_seats where match_id = p_match and seat = p_seat for update;
  if not found then raise exception 'Ese puesto no existe.'; end if;
  if v_seat.kind = 'human' and v_seat.user_id <> v_uid then raise exception 'Ese puesto ya está ocupado.'; end if;
  if v_seat.kind = 'ai' then raise exception 'Ese puesto es de la máquina.'; end if;
  update public.imperio_seats set kind = 'human', user_id = v_uid, civ = p_civ,
    name = coalesce(nullif(left(btrim(p_name), 40), ''), 'Viajero')
    where match_id = p_match and seat = p_seat;
  update public.imperio_matches set version = version + 1, updated_at = now() where id = p_match returning * into v_match;
  return v_match;
end;
$$;

-- Salir de la sala de espera (el anfitrión la cierra).
create function public.imperio_leave(p_match uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.imperio_matches;
begin
  if auth.uid() is null then return; end if;
  select * into v_match from public.imperio_matches where id = p_match for update;
  if not found then return; end if;
  if v_match.status = 'lobby' then
    if v_match.host_id = auth.uid() then
      update public.imperio_matches set status = 'closed', updated_at = now() where id = p_match;
    else
      update public.imperio_seats set kind = 'open', user_id = null, name = '' where match_id = p_match and user_id = auth.uid();
      update public.imperio_matches set version = version + 1, updated_at = now() where id = p_match;
    end if;
  end if;
end;
$$;

-- Empezar: todos los puestos ocupados por un viajero o por la máquina. Se fija una semilla nueva.
create function public.imperio_start(p_match uuid)
returns public.imperio_matches
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.imperio_matches;
begin
  if not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  select * into v_match from public.imperio_matches where id = p_match and host_id = auth.uid() for update;
  if not found then raise exception 'Solo el anfitrión puede empezar la partida.' using errcode = '42501'; end if;
  if v_match.status <> 'lobby' then return v_match; end if;
  if exists (select 1 from public.imperio_seats where match_id = p_match and kind = 'open') then
    raise exception 'Quedan puestos libres: espera a que se sienten o dáselos a la máquina.';
  end if;
  if (select count(*) from public.imperio_seats where match_id = p_match and kind = 'human') < 2 then
    raise exception 'En línea hacen falta al menos dos viajeros (contra la máquina sola se juega sin conexión).';
  end if;
  update public.imperio_matches set status = 'playing', started_at = now(), updated_at = now(), version = version + 1,
    seed = 1 + floor(random() * 2147483646)::integer
    where id = p_match returning * into v_match;
  return v_match;
end;
$$;

-- Guardar las órdenes de un turno (solo las propias y solo una vez por turno).
create function public.imperio_send(p_match uuid, p_turn integer, p_cmds jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_seat smallint;
begin
  select s.seat into v_seat from public.imperio_seats s
    join public.imperio_matches m on m.id = s.match_id
    where s.match_id = p_match and s.user_id = auth.uid() and m.status = 'playing';
  if not found then raise exception 'No juegas en esa partida.' using errcode = '42501'; end if;
  insert into public.imperio_turns (match_id, turn, seat, cmds) values (p_match, p_turn, v_seat, p_cmds)
    on conflict do nothing;
end;
$$;

-- Fin: cualquiera de los viajeros de la partida la da por terminada con el resultado que calculó su simulación.
create function public.imperio_finish(p_match uuid, p_result jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.imperio_matches m set status = 'finished', result = p_result, updated_at = now()
    where m.id = p_match and m.status = 'playing'
      and exists (select 1 from public.imperio_seats s where s.match_id = m.id and s.user_id = auth.uid());
end;
$$;

-- Canal de la partida: lo leen y escriben los viajeros sentados en ella mientras se juega.
create function public.imperio_topic_allowed(p_topic text, p_write boolean)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member() and exists (
    select 1 from public.imperio_matches m
    join public.imperio_seats s on s.match_id = m.id and s.user_id = auth.uid()
    where p_topic = 'imperio:' || m.id::text and m.status = 'playing'
  ) and p_write in (true, false)
$$;

revoke all on function public.imperio_put_seats(uuid, jsonb, uuid, text),
  public.imperio_create(integer, text, integer, integer, integer, jsonb, text),
  public.imperio_update(uuid, integer, text, integer, integer, integer, jsonb, text),
  public.imperio_join(uuid, integer, text, text), public.imperio_leave(uuid), public.imperio_start(uuid),
  public.imperio_send(uuid, integer, jsonb), public.imperio_finish(uuid, jsonb), public.imperio_topic_allowed(text, boolean)
  from public, anon, authenticated;
grant execute on function public.imperio_create(integer, text, integer, integer, integer, jsonb, text),
  public.imperio_update(uuid, integer, text, integer, integer, integer, jsonb, text),
  public.imperio_join(uuid, integer, text, text), public.imperio_leave(uuid), public.imperio_start(uuid),
  public.imperio_send(uuid, integer, jsonb), public.imperio_finish(uuid, jsonb), public.imperio_topic_allowed(text, boolean)
  to authenticated;

do $realtime$
begin
  if to_regclass('realtime.messages') is not null and to_regprocedure('realtime.topic()') is not null then
    create policy imperio_receive on realtime.messages for select to authenticated
      using (extension = 'broadcast' and public.imperio_topic_allowed((select realtime.topic()), false));
    create policy imperio_send on realtime.messages for insert to authenticated
      with check (extension = 'broadcast' and public.imperio_topic_allowed((select realtime.topic()), true));
  end if;
end;
$realtime$;
