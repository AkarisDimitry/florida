-- Parte 28. Requiere chat, chat_respuestas y chat_social. Las imágenes van fuera de las filas de Realtime.
create table public.chat_media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  name text not null,
  kind text not null check (kind in ('sticker','gif','historia')),
  label text not null check (char_length(label) between 1 and 140),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  check ((kind = 'historia') = (expires_at is not null))
);
create index chat_media_recent on public.chat_media(created_at desc);
create index chat_media_expiry on public.chat_media(expires_at) where expires_at is not null;
create table public.chat_media_bytes (
  id uuid primary key references public.chat_media on delete cascade,
  mime text not null,
  content bytea not null
);
alter table public.chat_messages
  add column edited_at timestamptz,
  add column pinned_at timestamptz,
  add column mention_ids uuid[],
  add column media_id uuid references public.chat_media,
  add constraint chat_media_message check (media_id is null or
    (kind='texto' and attached_photo is null and attached_audio is null and body <> ''));
create index chat_messages_pins on public.chat_messages(pinned_at desc) where pinned_at is not null;
create index chat_messages_media on public.chat_messages(media_id) where media_id is not null;
grant insert(media_id) on public.chat_messages to authenticated;

create table public.chat_activity (
  user_id uuid primary key references auth.users on delete cascade,
  action text not null check (action in ('','escribe','graba')),
  updated_at timestamptz not null
);
create table public.chat_receipts (
  message_id uuid references public.chat_messages on delete cascade,
  user_id uuid references auth.users on delete cascade,
  author_id uuid not null references auth.users on delete cascade,
  received_at timestamptz not null default now(),
  read_at timestamptz,
  primary key(message_id,user_id)
);
create index chat_receipts_author on public.chat_receipts(author_id,received_at desc);
revoke all on public.chat_activity,public.chat_receipts,public.chat_media,public.chat_media_bytes from public,anon,authenticated;
alter table public.chat_activity enable row level security;
alter table public.chat_receipts enable row level security;
alter table public.chat_media enable row level security;
alter table public.chat_media_bytes enable row level security;
grant select on public.chat_activity,public.chat_receipts,public.chat_media to authenticated;
create policy activity_members on public.chat_activity for select to authenticated
  using (public.is_member() and updated_at>now()-interval '7 seconds');
create policy receipts_participants on public.chat_receipts for select to authenticated
  using (public.is_member() and auth.uid() in (user_id,author_id));
create policy media_current on public.chat_media for select to authenticated
  using (public.is_member() and (expires_at is null or expires_at > now()));
grant delete on public.chat_media to authenticated;
create policy story_author on public.chat_media for delete to authenticated
  using (public.is_member() and user_id = auth.uid() and kind='historia');
alter publication supabase_realtime add table public.chat_activity,public.chat_receipts,public.chat_media;

-- Alias inequívocos incluso si dos personas usan el mismo nombre.
create function public.chat_handles() returns table (id uuid, name text, handle text)
language sql stable security definer set search_path='' as $$
  with names as (
    select p.*, coalesce(nullif(regexp_replace(lower(p.name),'[^[:alnum:]]','','g'),''),'viajero') as base
    from public.chat_social_people() p
  )
  select id,name,base || case when count(*) over(partition by base)>1
    then '_' || row_number() over(partition by base order by id)::text else '' end from names order by name,id
$$;

create function public.chat_activity_set(p_action text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  insert into public.chat_activity values (auth.uid(),p_action,clock_timestamp())
    on conflict(user_id) do update set action=excluded.action, updated_at=excluded.updated_at;
end $$;

-- Los acuses son independientes de «Entendido» y nunca se aplican a las tarjetas dirigidas.
create function public.chat_receive(p_ids uuid[], p_read boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_member() or cardinality(p_ids)>200 then raise exception 'Sin acceso'; end if;
  insert into public.chat_receipts as r(message_id,user_id,author_id,read_at)
    select m.id,auth.uid(),m.user_id,case when p_read then now() end
    from public.chat_messages m where m.id=any(p_ids) and m.kind='texto' and m.user_id<>auth.uid() order by m.id
  on conflict(message_id,user_id) do update set read_at=excluded.read_at where p_read and r.read_at is null;
end $$;

create function public.chat_edit(p_id uuid, p_body text, p_previous timestamptz) returns public.chat_messages
language plpgsql security definer set search_path='' as $$
declare v public.chat_messages;
begin
  if auth.uid() is null or not public.is_member() or coalesce(btrim(p_body),'')='' then raise exception 'Texto no válido'; end if;
  update public.chat_messages set body=btrim(p_body),edited_at=clock_timestamp()
    where id=p_id and user_id=auth.uid() and kind='texto' and media_id is null
      and edited_at is not distinct from p_previous returning * into v;
  if not found then raise exception 'El mensaje cambió o no se puede editar'; end if;
  return v;
end $$;

create function public.chat_pin(p_id uuid, p_pin boolean) returns public.chat_messages
language plpgsql security definer set search_path='' as $$
declare v public.chat_messages;
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  update public.chat_messages set pinned_at=case when p_pin then clock_timestamp() end
    where id=p_id and kind='texto' and to_users is null returning * into v;
  if not found then raise exception 'Solo se pueden fijar mensajes del grupo'; end if;
  return v;
end $$;

create function public.chat_validate_text() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  v_text text := new.body;
begin
  if new.media_id is not null and not exists
    (select 1 from public.chat_media where id=new.media_id and kind in ('gif','sticker'))
    then raise exception 'Adjunto no disponible'; end if;
  new.mention_ids := null;
  -- Solo el pie escrito por quien envía la imagen puede mencionar. Se descarta el nombre del archivo.
  if new.media_id is not null then
    v_text := case when position(chr(10) in new.body)>0 then substr(new.body,position(chr(10) in new.body)+1) else '' end;
  end if;
  if position('@' in v_text)>0 then
    select array_agg(h.id) into new.mention_ids from public.chat_handles() h
      where h.id<>new.user_id and lower(v_text) ~ ('(^|[[:space:](])@' || h.handle || '([^[:alnum:]_]|$)');
  end if;
  return new;
end $$;
create trigger chat_validate_text before insert or update of body on public.chat_messages
  for each row when (new.kind='texto') execute function public.chat_validate_text();

-- Un único aviso por destinatario. La mención tiene prioridad sobre la respuesta y el aviso general.
create or replace function public.chat_messages_notify() returns trigger
language plpgsql security definer set search_path=public, pg_temp as $$
declare
  v_text text := coalesce(nullif(left(new.body,140),''),case when new.attached_photo is not null then '📷 Foto' else '🎤 Nota de voz' end);
  v_orig uuid;
  v_direct uuid[] := coalesce(new.mention_ids,'{}');
  v_others uuid[];
begin
  if to_regprocedure('public.push_notify(text,text,text,text,uuid,boolean,text,uuid[],text,boolean,text,integer)') is null then return new; end if;
  if tg_op='UPDATE' then
    select coalesce(array_agg(i),'{}') into v_direct from unnest(v_direct) i where i<>all(coalesce(old.mention_ids,'{}'));
  end if;
  if cardinality(v_direct)>0 then
    perform public.push_notify('chat','@ '||new.name||' te mencionó',v_text,'#chat?m='||new.id,new.user_id,false,null,v_direct,'mencion-'||new.id,false,null,0);
  end if;
  if tg_op='UPDATE' then return new; end if;
  if new.reply_to is not null then
    select user_id into v_orig from public.chat_messages where id=new.reply_to;
    if v_orig<>new.user_id and v_orig<>all(v_direct) then
      perform public.push_notify('chat','↩️ '||new.name||' te respondió',v_text,'#chat',new.user_id,false,null,array[v_orig],'respuesta-'||new.id,false,null,0);
      v_direct:=array_append(v_direct,v_orig);
    end if;
  end if;
  if cardinality(v_direct)>0 then
    select array_agg(u.id) into v_others from auth.users u join public.members mb on mb.email=lower(u.email)
      where u.id<>new.user_id and u.id<>all(v_direct);
    if v_others is null then return new; end if;
  end if;
  perform public.push_notify('chat','💬 '||new.name,v_text,'#chat',new.user_id,false,null,v_others,'chat',false,'chat-'||new.user_id,30);
  return new;
exception when others then
  raise warning 'chat_messages_notify: %',sqlerrm;
  return new;
end $$;
create trigger chat_mentions_changed after update of body on public.chat_messages
  for each row when (new.mention_ids is not null) execute function public.chat_messages_notify();

create function public.chat_media_add(p_kind text,p_label text,p_data text) returns public.chat_media
language plpgsql security definer set search_path='' as $$
declare
  v public.chat_media;
  v_bytes bytea;
  v_mime text;
  v_name text;
begin
  if auth.uid() is null or not public.is_member() then raise exception 'Sin acceso'; end if;
  if length(p_data)>2100000 or p_data !~ '^data:image/(gif|webp|png|jpeg);base64,' then raise exception 'Formato o tamaño no válido'; end if;
  v_mime:=split_part(substr(p_data,6),';',1);
  v_bytes:=decode(split_part(p_data,',',2),'base64');
  if not (case v_mime
    when 'image/gif' then substring(v_bytes for 6) in ('GIF87a'::bytea,'GIF89a'::bytea)
    when 'image/jpeg' then substring(v_bytes for 3)=decode('ffd8ff','hex')
    when 'image/png' then substring(v_bytes for 8)=decode('89504e470d0a1a0a','hex')
    when 'image/webp' then substring(v_bytes for 4)='RIFF'::bytea and substring(v_bytes from 9 for 4)='WEBP'::bytea
    else false end)
    or (p_kind='gif')<>(v_mime='image/gif') or octet_length(v_bytes)>(case p_kind when 'gif' then 1572864 when 'sticker' then 262144 else 524288 end)
    then raise exception 'Imagen incompatible o demasiado grande'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text),28);
  delete from public.chat_media where expires_at<=now();
  if (select count(*) from public.chat_media where user_id=auth.uid() and created_at>now()-interval '1 hour')>=30
    then raise exception 'Llegaste al límite de 30 imágenes por hora'; end if;
  select name into v_name from public.chat_social_people() where id=auth.uid();
  insert into public.chat_media(user_id,name,kind,label,expires_at)
    values(auth.uid(),v_name,p_kind,left(btrim(p_label),140),case when p_kind='historia' then now()+interval '24 hours' end)
    returning * into v;
  insert into public.chat_media_bytes values (v.id,v_mime,v_bytes);
  return v;
end $$;
create function public.chat_media_get(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select 'data:'||b.mime||';base64,'||replace(encode(b.content,'base64'),chr(10),'')
    from public.chat_media_bytes b join public.chat_media m using(id)
    where m.id=p_id and auth.uid() is not null and public.is_member() and (m.expires_at is null or m.expires_at>now())
$$;
revoke all on function public.chat_validate_text(),public.chat_messages_notify(),public.chat_handles(),public.chat_activity_set(text),
  public.chat_receive(uuid[],boolean),public.chat_edit(uuid,text,timestamptz),public.chat_pin(uuid,boolean),
  public.chat_media_add(text,text,text),public.chat_media_get(uuid) from public,anon,authenticated;
grant execute on function public.chat_handles(),public.chat_activity_set(text),public.chat_receive(uuid[],boolean),
  public.chat_edit(uuid,text,timestamptz),public.chat_pin(uuid,boolean),public.chat_media_add(text,text,text),public.chat_media_get(uuid) to authenticated;
-- La caducidad se comprueba en cada lectura incluso sin pg_cron.
do $cleanup$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('viaje-chat-caducar','*/10 * * * *','delete from public.chat_media where expires_at<=now()');
  end if;
end $cleanup$;
