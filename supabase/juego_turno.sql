-- Turno Cero. Depende de schema.sql (viajeros) y Realtime de Supabase.
-- Sin esta parte se puede jugar en solitario. Las salas son de 2 a 4 viajeros.
-- Postgres guarda la sala y su reloj. Los controles y el estado del juego viajan
-- por canales privados de Broadcast, sin escribir una fila por fotograma.

create table public.turno_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-F0-9]{8}$'),
  duration integer not null check (duration in (10, 20, 30)),
  seed integer not null check (seed > 0),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  expires_at timestamptz not null default (now() + interval '12 minutes'),
  closed_at timestamptz
);
create unique index turno_one_room_per_host on public.turno_rooms(host_id) where closed_at is null;
create index turno_expiration on public.turno_rooms(expires_at);

create table public.turno_players (
  room_id uuid not null references public.turno_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  gear text not null check (gear in ('pulse', 'scatter', 'beam', 'frost', 'nova', 'coil')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.turno_rooms enable row level security;
alter table public.turno_players enable row level security;
revoke all on public.turno_rooms, public.turno_players from public, anon, authenticated;
grant select on public.turno_rooms, public.turno_players to authenticated;
create policy turno_rooms_read on public.turno_rooms for select to authenticated
  using (public.is_member() and closed_at is null and expires_at > now());
create policy turno_players_read on public.turno_players for select to authenticated
  using (public.is_member() and exists (select 1 from public.turno_rooms r where r.id = room_id));

create function public.turno_create(p_name text, p_gear text, p_duration integer)
returns public.turno_rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := gen_random_uuid();
  v_room public.turno_rooms;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden crear salas.' using errcode = '42501';
  end if;
  if p_duration is null or p_duration not in (10, 20, 30)
    or p_gear is null or p_gear not in ('pulse', 'scatter', 'beam', 'frost', 'nova', 'coil') then
    raise exception 'Elige una duración y un equipo válidos.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('turno:' || v_uid::text, 0));
  delete from public.turno_rooms where expires_at < now() - interval '1 day';
  update public.turno_rooms set closed_at = now()
    where host_id = v_uid and closed_at is null and expires_at <= now();
  select * into v_room from public.turno_rooms where host_id = v_uid and closed_at is null;
  if found then return v_room; end if;
  insert into public.turno_rooms (id, host_id, code, duration, seed)
  values (v_id, v_uid, upper(substr(v_id::text, 1, 8)), p_duration, 1 + floor(random() * 2147483646)::integer)
  returning * into v_room;
  insert into public.turno_players (room_id, user_id, name, gear)
  values (v_id, v_uid, coalesce(nullif(left(btrim(p_name), 40), ''), 'Viajero'), p_gear);
  return v_room;
end;
$$;

create function public.turno_join(p_code text, p_name text, p_gear text)
returns public.turno_rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.turno_rooms;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden unirse.' using errcode = '42501';
  end if;
  if p_gear is null or p_gear not in ('pulse', 'scatter', 'beam', 'frost', 'nova', 'coil') then
    raise exception 'Elige un equipo válido.' using errcode = '22023';
  end if;
  select * into v_room from public.turno_rooms
    where code = upper(btrim(p_code)) and closed_at is null and expires_at > now() for update;
  if not found then raise exception 'Esa sala ya no está disponible.'; end if;
  if exists (select 1 from public.turno_players where room_id = v_room.id and user_id = v_uid) then
    return v_room;
  end if;
  if v_room.started_at is not null then raise exception 'La partida ya empezó.'; end if;
  if (select count(*) from public.turno_players where room_id = v_room.id) >= 4 then
    raise exception 'La sala está llena.';
  end if;
  insert into public.turno_players (room_id, user_id, name, gear)
  values (v_room.id, v_uid, coalesce(nullif(left(btrim(p_name), 40), ''), 'Viajero'), p_gear);
  return v_room;
end;
$$;

create function public.turno_start(p_room uuid)
returns public.turno_rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.turno_rooms;
  v_start timestamptz := clock_timestamp();
begin
  if not public.is_member() then raise exception 'Solo los viajeros pueden jugar.' using errcode = '42501'; end if;
  select * into v_room from public.turno_rooms
    where id = p_room and host_id = auth.uid() and closed_at is null and expires_at > now() for update;
  if not found then raise exception 'Solo el anfitrión puede iniciar una sala activa.' using errcode = '42501'; end if;
  if v_room.started_at is not null then return v_room; end if;
  if (select count(*) from public.turno_players where room_id = p_room) < 2 then
    raise exception 'Hace falta otro viajero para empezar.';
  end if;
  update public.turno_rooms set started_at = v_start, expires_at = v_start + make_interval(mins => v_room.duration)
    where id = p_room returning * into v_room;
  return v_room;
end;
$$;

create function public.turno_leave(p_room uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.turno_rooms;
begin
  if auth.uid() is null then return; end if;
  select * into v_room from public.turno_rooms where id = p_room and closed_at is null for update;
  if not found then return; end if;
  if v_room.host_id = auth.uid() then
    update public.turno_rooms set closed_at = now() where id = p_room;
  else
    delete from public.turno_players where room_id = p_room and user_id = auth.uid();
  end if;
end;
$$;

-- El anfitrión publica el mundo. Cada invitado publica solo sus controles en
-- su propio tema. Se comprueba también que la sala siga activa.
create function public.turno_topic_allowed(p_topic text, p_write boolean)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member() and exists (
    select 1 from public.turno_rooms r
    join public.turno_players mine on mine.room_id = r.id and mine.user_id = auth.uid()
    where r.closed_at is null and r.started_at is not null and r.expires_at > now()
      and (
        (p_topic = 'turno:' || r.id::text and (not p_write or r.host_id = mine.user_id))
        or (r.host_id <> mine.user_id and p_topic = 'turno:' || r.id::text || ':' || mine.user_id::text)
        or (not p_write and r.host_id = mine.user_id and exists (
          select 1 from public.turno_players guest
          where guest.room_id = r.id and guest.user_id <> mine.user_id
            and p_topic = 'turno:' || r.id::text || ':' || guest.user_id::text
        ))
      )
  )
$$;

revoke all on function public.turno_create(text, text, integer), public.turno_join(text, text, text),
  public.turno_start(uuid), public.turno_leave(uuid), public.turno_topic_allowed(text, boolean) from public, anon, authenticated;
grant execute on function public.turno_create(text, text, integer), public.turno_join(text, text, text),
  public.turno_start(uuid), public.turno_leave(uuid), public.turno_topic_allowed(text, boolean) to authenticated;

do $realtime$
begin
  if to_regclass('realtime.messages') is not null and to_regprocedure('realtime.topic()') is not null then
    create policy turno_receive on realtime.messages for select to authenticated
      using (extension = 'broadcast' and public.turno_topic_allowed((select realtime.topic()), false));
    create policy turno_send on realtime.messages for insert to authenticated
      with check (extension = 'broadcast' and public.turno_topic_allowed((select realtime.topic()), true));
  end if;
end;
$realtime$;
