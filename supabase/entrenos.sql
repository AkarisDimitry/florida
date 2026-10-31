-- Entrenamientos: cada viajero guarda sus entrenamientos (grabados con el móvil o importados de un archivo GPX) y los demás los ven;
-- mientras alguien entrena puede compartirse en vivo. Ejecutar en Supabase → SQL Editor DESPUÉS de schema.sql (usa public.is_member()) y
-- acceso.sql (usa public.is_admin()). Una sola vez; el todo en uno solo la aplica si falta public.workouts. No depende de avisos.sql.
--
-- Contenido:
--   1. public.workouts       un entrenamiento por fila: quién, deporte, cuándo, cifras y la ruta (lista de puntos). Se insertan,
--                            se borran y solo se puede cambiar el título, las notas y el deporte; nunca la ruta ni las cifras.
--   2. public.workout_live   quién está entrenando AHORA (una fila por persona, con su última posición, sus cifras y un rastro corto).
--                            Solo se escribe con workout_live_set() y workout_live_stop(); se ven las de menos de 10 minutos.
--
-- Ruta: jsonb, lista de puntos [lat, lng, altura|null, segundos desde el inicio|null], entre 2 y 3000 puntos (la web guarda como mucho
-- 1500 y simplifica). Las cifras (distancia, desnivel…) las calcula la web con todos los puntos; la base de datos comprueba que sean
-- plausibles (rangos) pero no las recalcula: es un diario personal, no una competición.
--
-- Seguridad: todo con RLS y permisos mínimos por columna.
--   · Cada uno guarda solo como él mismo (user_id = auth.uid()) y borra solo lo suyo; un administrador puede borrar cualquiera.
--   · La hora de alta (created_at) la pone el servidor; el nombre y el título se normalizan en un disparador.
--   · Como mucho 2000 entrenamientos por persona. El mismo entrenamiento (misma hora de inicio y misma distancia) no se guarda dos
--     veces: importar dos veces el mismo GPX da un aviso en castellano.
--   · Reintentar un guardado que ya llegó no duplica: la web manda un id propio, y repetirlo da el error de «ya existe».

-- ---------- 1. los entrenamientos ----------

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,                                    -- nombre de quien entrena (lo normaliza el disparador)
  sport text not null default 'correr',
  title text,                                            -- «Vuelta al lago»; opcional
  notes text,
  started_at timestamptz not null,
  duration_s integer not null default 0,
  distance_m integer not null default 0,
  moving_s integer,                                      -- tiempo en movimiento (sin paradas), si se pudo calcular
  elev_gain_m integer,
  elev_loss_m integer,
  source text not null default 'grabado',                -- 'grabado' con el móvil o 'gpx' importado
  route jsonb not null,
  created_at timestamptz not null default now(),         -- la fija el disparador
  constraint workouts_name_check check (char_length(name) between 1 and 40),
  constraint workouts_sport_check check (sport in ('correr', 'caminar', 'bici', 'senderismo', 'otro')),
  constraint workouts_title_check check (title is null or char_length(title) between 1 and 80),
  constraint workouts_notes_check check (notes is null or char_length(notes) between 1 and 500),
  constraint workouts_source_check check (source in ('grabado', 'gpx')),
  constraint workouts_duration_check check (duration_s between 0 and 259200),
  constraint workouts_distance_check check (distance_m between 0 and 2000000),
  constraint workouts_moving_check check (moving_s is null or moving_s between 0 and 259200),
  constraint workouts_elev_check check (
    (elev_gain_m is null or elev_gain_m between 0 and 30000) and (elev_loss_m is null or elev_loss_m between 0 and 30000)
  ),
  constraint workouts_route_check check (
    jsonb_typeof(route) = 'array' and jsonb_array_length(route) between 2 and 3000 and pg_column_size(route) <= 400000
  )
);
create index workouts_started_idx on public.workouts (started_at desc);
create index workouts_user_idx on public.workouts (user_id);
-- El mismo entrenamiento no se guarda dos veces (importar el mismo GPX otra vez).
create unique index workouts_same_idx on public.workouts (user_id, started_at, distance_m);

-- Supabase concede por defecto todos los permisos sobre las tablas nuevas: se quitan y se dan solo los necesarios.
revoke all on public.workouts from anon, authenticated;
grant select, delete on public.workouts to authenticated;
grant insert (id, user_id, name, sport, title, notes, started_at, duration_s, distance_m, moving_s, elev_gain_m, elev_loss_m, source, route)
  on public.workouts to authenticated;
grant update (title, notes, sport) on public.workouts to authenticated;   -- ni la ruta ni las cifras se editan
alter table public.workouts enable row level security;

create policy workouts_select on public.workouts
  for select to authenticated using (public.is_member());
create policy workouts_insert on public.workouts
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
create policy workouts_update on public.workouts
  for update to authenticated using (public.is_member() and user_id = auth.uid()) with check (public.is_member() and user_id = auth.uid());
create policy workouts_delete on public.workouts
  for delete to authenticated using (public.is_member() and (user_id = auth.uid() or public.is_admin()));

-- ---------- disparador: normalizar y limitar ----------

create or replace function public.workouts_prepare()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.name := left(btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g')), 40);
  if new.name = '' then
    raise exception 'Falta tu nombre.' using errcode = '23514';
  end if;
  new.title := nullif(left(btrim(regexp_replace(coalesce(new.title, ''), '\s+', ' ', 'g')), 80), '');
  new.notes := nullif(left(btrim(coalesce(new.notes, '')), 500), '');
  if tg_op = 'INSERT' then
    new.created_at := now();
    if new.started_at < timestamptz '2000-01-01' or new.started_at > now() + interval '1 day' then
      raise exception 'La fecha del entrenamiento no es válida.' using errcode = '23514';
    end if;
    if (select count(*) from public.workouts w where w.user_id = new.user_id) >= 2000 then
      raise exception 'Llegaste al máximo de 2000 entrenamientos. Borra alguno para guardar otro.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.workouts_prepare() from public, anon, authenticated;

create trigger workouts_prepare
  before insert or update on public.workouts
  for each row execute function public.workouts_prepare();

-- ---------- 2. entrenando ahora (en vivo) ----------

create table public.workout_live (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  sport text not null,
  started_at timestamptz not null,
  lat double precision not null,
  lng double precision not null,
  distance_m integer not null default 0,
  duration_s integer not null default 0,
  trail jsonb,                                           -- rastro corto [[lat, lng], …] para dibujar por dónde va
  updated_at timestamptz not null default now(),
  constraint workout_live_name_check check (char_length(name) between 1 and 40),
  constraint workout_live_sport_check check (sport in ('correr', 'caminar', 'bici', 'senderismo', 'otro')),
  constraint workout_live_pos_check check (lat between -90 and 90 and lng between -180 and 180),
  constraint workout_live_nums_check check (distance_m between 0 and 2000000 and duration_s between 0 and 259200),
  constraint workout_live_trail_check check (trail is null or (jsonb_typeof(trail) = 'array' and jsonb_array_length(trail) <= 400))
);

revoke all on public.workout_live from anon, authenticated;
grant select on public.workout_live to authenticated;     -- escribir solo con las funciones de abajo
alter table public.workout_live enable row level security;

-- Los viajeros ven a quien está entrenando; una fila de hace más de 10 minutos es de alguien que se fue sin parar: no se enseña.
create policy workout_live_select on public.workout_live
  for select to authenticated using (public.is_member() and updated_at > now() - interval '10 minutes');

-- Publicar mi posición y mis cifras (la web lo llama cada ~10 s mientras entreno y comparto).
create or replace function public.workout_live_set(
  p_name text, p_sport text, p_started_at timestamptz, p_lat double precision, p_lng double precision,
  p_distance_m integer, p_duration_s integer, p_trail jsonb default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_name text := left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 40);
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'Falta tu nombre.' using errcode = '23514';
  end if;
  if p_trail is not null and (jsonb_typeof(p_trail) <> 'array' or jsonb_array_length(p_trail) > 400) then
    p_trail := null;
  end if;
  insert into public.workout_live as l (user_id, name, sport, started_at, lat, lng, distance_m, duration_s, trail, updated_at)
  values (auth.uid(), v_name, p_sport, p_started_at, p_lat, p_lng, greatest(coalesce(p_distance_m, 0), 0), greatest(coalesce(p_duration_s, 0), 0), p_trail, now())
  on conflict (user_id) do update
    set name = excluded.name, sport = excluded.sport, started_at = excluded.started_at, lat = excluded.lat, lng = excluded.lng,
        distance_m = excluded.distance_m, duration_s = excluded.duration_s, trail = excluded.trail, updated_at = now();
  -- Limpieza: filas de ayer que nadie paró (el móvil se apagó).
  delete from public.workout_live where updated_at < now() - interval '1 day';
end;
$$;
revoke all on function public.workout_live_set(text, text, timestamptz, double precision, double precision, integer, integer, jsonb) from public, anon;
grant execute on function public.workout_live_set(text, text, timestamptz, double precision, double precision, integer, integer, jsonb) to authenticated;

-- Dejar de compartir (al terminar o pausar para siempre): borra mi fila.
create or replace function public.workout_live_stop()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  delete from public.workout_live where user_id = auth.uid();
end;
$$;
revoke all on function public.workout_live_stop() from public, anon;
grant execute on function public.workout_live_stop() to authenticated;
