-- Parte 29. Después de chat_comunidad. Sin ella el plan desde mensajes y el PDF siguen disponibles.
-- El cliente nunca inserta el campo journey directamente. No guardar coordenadas en chat_messages.
alter table public.chat_messages add column journey jsonb;
create table public.chat_positions (
  id uuid primary key references public.chat_messages(id) on delete cascade,
  user_id uuid not null unique references auth.users on delete cascade,
  lat double precision not null check(lat between -90 and 90),
  lng double precision not null check(lng between -180 and 180),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.chat_positions enable row level security;
revoke all on public.chat_positions from public,anon,authenticated;
grant select on public.chat_positions to authenticated;
create policy visible_now on public.chat_positions for select to authenticated using (
  public.is_member() and expires_at>now() and updated_at>now()-interval '2 minutes'
);
alter publication supabase_realtime add table public.chat_positions;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('chat-video','chat-video',false,16777216,array['video/webm','video/mp4']);
create policy video_upload on storage.objects for insert to authenticated with check (
  bucket_id='chat-video' and public.is_member() and (storage.foldername(name))[1]=auth.uid()::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(webm|mp4)$'
);
create index chat_video_name on public.chat_messages((journey->>'path')) where journey->>'type'='video';
create policy video_read on storage.objects for select to authenticated using (
  bucket_id='chat-video' and public.is_member() and ((storage.foldername(name))[1]=auth.uid()::text or
   exists(select 1 from public.chat_messages m where m.journey->>'type'='video' and m.journey->>'path'=storage.objects.name))
);
create policy video_remove on storage.objects for delete to authenticated using (
  bucket_id='chat-video' and public.is_member() and (storage.foldername(name))[1]=auth.uid()::text
);

create function public.chat_trip_send(p_id uuid,p_name text,p_body text,p_reply uuid,p_content jsonb)
returns public.chat_messages language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  m public.chat_messages;
  j jsonb;
  k text := p_content->>'type';
  v_ids uuid[];
  v_path text;
  seconds integer;
  duration text;
  until_time timestamptz;
  fallback text;
begin
  if u is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  if p_id is null or pg_column_size(p_content)>4096 then raise exception 'Datos no válidos'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text),29);
  select * into m from public.chat_messages where id=p_id and user_id=u and journey->>'type'=k;
  if found then return m; end if;
  if p_reply is not null and not exists(select from public.chat_messages where id=p_reply and kind='texto')
    then raise exception 'La cita ya no existe'; end if;
  if k='album' then
    select array_agg(item::uuid order by ord) into v_ids
      from jsonb_array_elements_text(p_content->'ids') with ordinality as t(item,ord);
    if coalesce(cardinality(v_ids),0) not between 2 and 10 or
      (select count(*) from public.photos where id=any(v_ids) and created_by=u and expense_id is null)<>cardinality(v_ids)
      then raise exception 'Elegí de 2 a 10 fotos propias distintas'; end if;
    j:=jsonb_build_object('type',k,'ids',v_ids);
    fallback:='📸 '||cardinality(v_ids)||' fotos';
  elsif k='video' then
    seconds:=(p_content->>'seconds')::int;
    v_path:=p_content->>'path';
    if seconds is null or seconds not between 1 and 60 or v_path is null or
       v_path not in (u||'/'||p_id||'.mp4',u||'/'||p_id||'.webm') or
       not exists(select from storage.objects where bucket_id='chat-video' and name=v_path)
      then raise exception 'Video no válido'; end if;
    j:=jsonb_build_object('type',k,'path',v_path,'seconds',seconds);
    fallback:='🎥 Videomensaje';
  elsif k='live' then
    duration:=p_content->>'duration';
    if duration is null or duration not in ('15','60','arrival') then raise exception 'Duración no válida'; end if;
    until_time:=now()+case duration when '15' then interval '15 minutes' when '60' then interval '1 hour' else interval '24 hours' end;
    j:=jsonb_build_object('type',k,'duration',duration,'until',until_time);
    fallback:='📍 Ubicación en vivo';
  else raise exception 'Tipo desconocido';
  end if;
  insert into public.chat_messages(id,user_id,name,body,reply_to,journey)
    values(p_id,u,p_name,coalesce(nullif(btrim(p_body),''),fallback),p_reply,j) returning * into m;
  if k='live' then
    delete from public.chat_positions where user_id=u;
    insert into public.chat_positions(id,user_id,lat,lng,expires_at)
      values(p_id,u,(p_content->>'lat')::float8,(p_content->>'lng')::float8,until_time);
  end if;
  return m;
end $$;

-- Una posición activa por viajero. Un reintento retrasado nunca reactiva una sesión cerrada.
create function public.chat_move(p_id uuid,p_lat float8,p_lng float8) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  if p_lat is null and p_lng is null then
    delete from public.chat_positions where id=p_id and user_id=auth.uid();
  else
    update public.chat_positions set lat=p_lat,lng=p_lng,updated_at=now()
     where id=p_id and user_id=auth.uid() and expires_at>now() and updated_at>now()-interval '2 minutes';
  end if;
  return found;
end $$;

-- Referencias del relato, sin duplicar fotos ni texto de conversaciones. Los borrados se respetan al leer.
create table public.travel_recaps (
  day date primary key,
  photos uuid[] not null,
  quotes uuid[] not null,
  plans uuid[] not null,
  messages integer not null,
  generated_at timestamptz not null default now()
);
alter table public.travel_recaps enable row level security;
revoke all on public.travel_recaps from public,anon,authenticated;
grant select on public.travel_recaps to authenticated;
create policy group_recaps on public.travel_recaps for select to authenticated using(public.is_member());

-- 22 h de Florida. Recalcula también los días con subidas tardías, sin duplicar historias.
create function public.travel_night() returns void language plpgsql security definer set search_path='' as $$
declare cutoff date:=(timezone('America/New_York',now())+interval '2 hours')::date-1;
begin
  delete from public.chat_positions where expires_at<=now() or updated_at<=now()-interval '2 minutes';
  if not pg_try_advisory_xact_lock(2901,29) then return; end if;
  with pictures as (
    select coalesce(timezone('UTC',taken_at),timezone('America/New_York',created_at))::date as d,
      array_agg(id order by coalesce(timezone('UTC',taken_at),timezone('America/New_York',created_at)),id) as ids
    from public.photos where expense_id is null group by 1
  ), messages as (
    select timezone('America/New_York',created_at)::date as d,count(*) as n,
      (array_agg(id order by (pinned_at is not null) desc,(body ~ '[!¡]|😂|🤣|❤️') desc,created_at,id)
       filter(where media_id is null and journey is null and length(body) between 8 and 250
         and body !~* 'https?://|^🎨 Sticker|^🎞️ GIF|[0-9]{5}'))[1:4] as ids
    from public.chat_messages where kind='texto' and to_users is null and journey->>'type' is distinct from 'live' group by 1
  ), stops as (
    select day as d,array_agg(id order by start_time nulls last,id) as ids from public.activities group by 1
  ), source as (
    select d, coalesce(p.ids,'{}') as pictures,coalesce(m.ids,'{}') as quotes,coalesce(s.ids,'{}') as plans,coalesce(m.n,0) as n
      from pictures p full join messages m using(d) full join stops s using(d)
      where d<=cutoff
  ), clean as (
    delete from public.travel_recaps r where not exists(select from source where d=r.day)
  )
  insert into public.travel_recaps as r (day,photos,quotes,plans,messages)
    select d,pictures,quotes,plans,n from source
    on conflict(day) do update set photos=excluded.photos,quotes=excluded.quotes,plans=excluded.plans,
      messages=excluded.messages,generated_at=now()
    where (r.photos,r.quotes,r.plans,r.messages) is distinct from (excluded.photos,excluded.quotes,excluded.plans,excluded.messages);
end $$;

create function public.chat_journal() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  perform public.travel_night();
  return coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('quotes',
    coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'body',m.body) order by array_position(r.quotes,m.id))
      from public.chat_messages m where m.id=any(r.quotes) and m.kind='texto' and m.to_users is null),'[]'::jsonb))
    order by r.day desc) from public.travel_recaps r),'[]'::jsonb);
end $$;
revoke all on function public.chat_trip_send(uuid,text,text,uuid,jsonb), public.chat_move(uuid,float8,float8),
 public.travel_night(),public.chat_journal() from public,anon,authenticated;
grant execute on function public.chat_trip_send(uuid,text,text,uuid,jsonb),public.chat_move(uuid,float8,float8),
 public.chat_journal() to authenticated;
do $night$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('viaje-relato-nocturno','0 * * * *','select public.travel_night()');
    perform cron.schedule('viaje-ubicaciones','* * * * *','delete from public.chat_positions where expires_at<=now() or updated_at<=now()-interval ''2 minutes''');
  end if;
end $night$;
