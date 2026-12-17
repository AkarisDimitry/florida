-- Encuestas e invitaciones del chat. Requiere chat.sql y presencia.sql.
-- Se instala una vez. El instalador comprueba la columna chat_messages.social.
alter table public.chat_messages add column social jsonb;
alter table public.chat_messages drop constraint chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check
  check (kind in ('texto', 'alerta', 'encuesta', 'invitacion'));
alter table public.chat_messages add constraint chat_messages_social_check check (
  (kind in ('texto', 'alerta') and social is null)
  or (kind in ('encuesta', 'invitacion') and social is not null and jsonb_typeof(social) = 'object'
      and char_length(body) between 1 and 120 and attached_photo is null and attached_audio is null
      and (kind <> 'invitacion' or to_users is not null))
);
-- La política de lectura existente ya limita las filas dirigidas al remitente y a sus destinatarios.
-- La política de inserción sigue admitiendo solo texto al cliente. Estas tarjetas se crean por RPC.

create function public.chat_social_people()
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(nullif(btrim(p.name), ''), nullif(btrim(c.name), ''), 'Viajero ' || left(u.id::text, 4))
  from auth.users u
  join public.members m on m.email = lower(u.email)
  left join public.presence p on p.user_id = u.id
  left join lateral (
    select t.name from public.chat_messages t
    where t.user_id = u.id and t.kind = 'texto'
    order by t.created_at desc limit 1
  ) c on true
  where auth.uid() is not null and public.is_member()
  order by 2, 1;
$$;

create function public.chat_social_create(p_id uuid, p_kind text, p_title text, p_name text,
  p_options text[], p_to uuid[], p_details jsonb)
returns public.chat_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_choices text[];
  v_to uuid[];
  v_people jsonb;
  v_detail jsonb := '{}'::jsonb;
  v_activity public.activities;
  v_game text := p_details->>'game';
  v_room text := p_details->>'room';
  v_time text := nullif(p_details->>'time', '');
  v_row public.chat_messages;
  v_room_open boolean;
begin
  if v_uid is null or not public.is_member() then
    raise exception 'Solo los viajeros pueden publicar en el chat.' using errcode = '42501';
  end if;
  if p_id is null or p_kind is null or p_kind not in ('encuesta', 'invitacion') then
    raise exception 'Elige una encuesta o invitación.';
  end if;
  -- Permite reintentar la misma publicación cuando se pierde la respuesta de red.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into v_row from public.chat_messages where id = p_id and user_id = v_uid and kind = p_kind;
  if found then return v_row; end if;

  if p_kind = 'encuesta' then
    if coalesce(cardinality(p_options), 0) not between 2 and 8 or array_ndims(p_options) <> 1 then
      raise exception 'Añade entre dos y ocho opciones.';
    end if;
    select array_agg(btrim(choice) order by n) into v_choices from unnest(p_options) with ordinality t(choice, n);
    if exists (select 1 from unnest(v_choices) choice where choice is null or char_length(choice) not between 1 and 80)
      or (select count(distinct lower(choice)) from unnest(v_choices) choice) <> cardinality(v_choices) then
      raise exception 'Cada opción debe ser distinta y tener entre 1 y 80 caracteres.';
    end if;
  else
    if coalesce(cardinality(p_to), 0) not between 1 and 40 or array_position(p_to, null) is not null then
      raise exception 'Selecciona de 1 a 40 viajeros.';
    end if;
    select array_agg(distinct person) into v_to from unnest(p_to) person;
    select jsonb_object_agg(id, name) into v_people from public.chat_social_people() where id = any(v_to) and id <> v_uid;
    if v_people is null or (select count(*) from jsonb_object_keys(v_people)) <> cardinality(v_to) then
      raise exception 'Solo puedes invitar a otros viajeros autorizados.';
    end if;
    v_choices := array['Voy', 'Quizá', 'No voy'];

    if nullif(p_details->>'activity', '') is not null then
      select * into v_activity from public.activities where id = (p_details->>'activity')::uuid;
      if not found then raise exception 'Ese plan ya no está en el itinerario.'; end if;
      v_title := v_activity.title;
      v_detail := jsonb_build_object('activity', v_activity.id, 'day', v_activity.day, 'hour', v_activity.start_time, 'place', v_activity.place);
    elsif v_game is not null then
      if v_game not in ('batalla', 'bolsa', 'bingo', 'dibujos', 'turno') then raise exception 'Elige un juego compartido.'; end if;
      if v_room is not null then
        if v_game <> 'turno' or v_room !~ '^[A-F0-9]{8}$' or to_regclass('public.turno_rooms') is null then
          raise exception 'La sala ya no está disponible.';
        end if;
        execute 'select exists (select 1 from public.turno_rooms where code = $1 and host_id = $2
          and closed_at is null and started_at is null and expires_at > now())'
          into v_room_open using v_room, v_uid;
        if not v_room_open then raise exception 'Solo puedes invitar a una sala propia que siga abierta.'; end if;
      end if;
      v_detail := jsonb_strip_nulls(jsonb_build_object('game', v_game, 'room', v_room));
    else
      if v_time is null or v_time !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
        raise exception 'Elige la fecha y la hora del evento.';
      end if;
      v_detail := jsonb_build_object('time', v_time::timestamptz, 'place', left(btrim(coalesce(p_details->>'place', '')), 120));
    end if;
  end if;
  if char_length(v_title) not between 1 and 120 then raise exception 'Escribe un título de hasta 120 caracteres.'; end if;

  insert into public.chat_messages(id, kind, body, name, to_users, social)
  values (p_id, p_kind, v_title, coalesce(p_name, 'Viajero'), v_to,
    v_detail || jsonb_build_object('choices', v_choices, 'people', coalesce(v_people, '{}'::jsonb), 'answers', '{}'::jsonb, 'revision', 0))
  returning * into v_row;

  if to_regprocedure('public.push_notify(text,text,text,text,uuid,boolean,text,uuid[],text,boolean,text,integer)') is not null then
    perform public.push_notify('chat', (case when p_kind = 'encuesta' then '📊 Encuesta de ' else '📅 Invitación de ' end) || v_row.name,
      v_title, '#chat?m=' || p_id, v_uid, false, null, v_to, 'chat-social-' || p_id, false, null, 0);
  end if;
  return v_row;
end;
$$;

create function public.chat_social_answer(p_id uuid, p_choice integer, p_name text)
returns public.chat_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_row public.chat_messages;
  v_name text;
begin
  if v_uid is null or not public.is_member() then raise exception 'Solo los viajeros pueden responder.' using errcode = '42501'; end if;
  select * into v_row from public.chat_messages where id = p_id and kind in ('encuesta','invitacion')
    and (to_users is null or v_uid = any(to_users)) for update;
  if not found then raise exception 'Esta tarjeta no está disponible para ti.' using errcode = '42501'; end if;
  if v_row.social ? 'closed_at' then raise exception 'Ya se cerraron las respuestas.'; end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(v_row.social->'choices') then raise exception 'Elige una opción válida.'; end if;
  v_name := coalesce(v_row.social->'people'->>v_uid::text,
    nullif(btrim(left(regexp_replace(coalesce(p_name,''), '[[:space:][:cntrl:]]+', ' ', 'g'), 40)), ''), 'Viajero');
  update public.chat_messages
    set social = jsonb_set(social, array['answers', v_uid::text], jsonb_build_object('choice', p_choice, 'name', v_name))
      || jsonb_build_object('revision', (social->>'revision')::bigint + 1)
    where id = p_id returning * into v_row;
  return v_row;
end;
$$;

create function public.chat_social_close(p_id uuid)
returns public.chat_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.chat_messages;
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Solo los viajeros pueden cerrar sus tarjetas.' using errcode = '42501'; end if;
  update public.chat_messages set social = social || jsonb_build_object(
    'closed_at', coalesce(social->'closed_at', to_jsonb(now())), 'revision', (social->>'revision')::bigint + 1)
    where id = p_id and user_id = auth.uid() and kind in ('encuesta','invitacion')
    returning * into v_row;
  if not found then raise exception 'Solo el autor puede cerrar esta tarjeta.' using errcode = '42501'; end if;
  return v_row;
end;
$$;

revoke all on function public.chat_social_people(), public.chat_social_create(uuid,text,text,text,text[],uuid[],jsonb),
  public.chat_social_answer(uuid,integer,text), public.chat_social_close(uuid) from public, anon, authenticated;
grant execute on function public.chat_social_people(), public.chat_social_create(uuid,text,text,text,text[],uuid[],jsonb),
  public.chat_social_answer(uuid,integer,text), public.chat_social_close(uuid) to authenticated;
