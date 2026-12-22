-- Parte 31. Planeta de 128 expediciones. Aplicar después de juego_alisios.sql.
-- Las salas y puntuaciones de la revisión 3 siguen siendo válidas. Cada RPC
-- pública fija su revisión; una sala nunca mezcla clientes de motores distintos.
alter table public.alisios_rooms drop constraint alisios_rooms_zone_check;
alter table public.alisios_rooms add constraint alisios_rooms_zone_revision_check
  check ((revision<=3 and zone between 0 and 29) or (revision=4 and zone between 0 and 127));


create function public.alisios_room_revision(p_revision integer,p_action text,p_room uuid,p_zone integer,p_level integer,p_pilot integer,p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r public.alisios_rooms;
  u uuid:=auth.uid();
  who text:=left(btrim(coalesce(p_name,'')),40);
  i integer;
  a integer[];
begin
  if u is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros'; end if;
  if p_revision not in (3,4) or p_revision is null then raise exception 'Revisión no admitida'; end if;
  if p_action in ('create','join') and (who='' or p_pilot is null or p_pilot not between 0 and 9)
    then raise exception 'Piloto no válido'; end if;
  if p_action='create' then
    if p_zone is null or p_zone<0 or p_zone>(case p_revision when 3 then 29 else 127 end)
      then raise exception 'Lugar fuera del catálogo de esta revisión'; end if;
    if p_level is null or p_level not between 0 and 3 then raise exception 'Dificultad no válida';end if;
    perform pg_advisory_xact_lock(hashtextextended('alisios:'||u::text,1));
    delete from public.alisios_rooms where updated_at<now()-interval '30 days';
    update public.alisios_rooms set status='closed' where host_id=u and status in ('lobby','playing') and updated_at<now()-interval '2 days';
    if (select count(*) from public.alisios_rooms where host_id=u and status in ('lobby','playing'))>=4
      then raise exception 'Cerrá alguna sala antes de crear otra'; end if;
    insert into public.alisios_rooms(host_id,users,names,pilots,zone,level,revision)
      values(u,array[u],array[who],array[p_pilot],p_zone,p_level,p_revision) returning * into r;
    return to_jsonb(r);
  end if;
  select * into r from public.alisios_rooms where id=p_room for update;
  if not found then raise exception 'Sala inexistente'; end if;
  if r.revision<>p_revision then raise exception 'Sala de otra revisión';end if;
  i:=array_position(r.users,u);
  if p_action='join' and r.status='lobby' then
    if i is null then
      if cardinality(r.users)>=4 then raise exception 'Sala llena';end if;
      r.users:=array_append(r.users,u);r.names:=array_append(r.names,who);r.pilots:=array_append(r.pilots,p_pilot);
    else
      r.names[i]:=who;r.pilots[i]:=p_pilot;
    end if;
  elsif p_action='start' and r.host_id=u and r.status='lobby' and cardinality(r.users)>=2 then
    r.status:='playing';
  elsif p_action='leave' and r.host_id=u and r.status in ('lobby','playing') then
    r.status:='closed';
  elsif p_action='leave' and r.status='lobby' and i is not null then
    -- Dos personas pueden tener exactamente el mismo nombre y piloto.
    select array_agg(j order by j) into a from generate_subscripts(r.users,1) j where j<>i;
    r.users:=array(select r.users[j] from unnest(a) j);
    r.names:=array(select r.names[j] from unnest(a) j);
    r.pilots:=array(select r.pilots[j] from unnest(a) j);
  else raise exception 'Acción no disponible en esta sala';end if;
  update public.alisios_rooms set users=r.users,names=r.names,pilots=r.pilots,status=r.status,updated_at=now()
    where id=r.id returning * into r;
  return to_jsonb(r);
end $$;


create function public.alisios_sync_revision(p_revision integer,p_room uuid,p_after integer,p_token uuid,p_steps integer,p_cmds jsonb,p_score integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r public.alisios_rooms;
  seat_index int;
  cmd jsonb;
  events jsonb;
begin
  if auth.uid() is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  select * into r from public.alisios_rooms where id=p_room for update;
  if found and r.revision is distinct from p_revision then raise exception 'Sala de otra revisión';end if;
  seat_index:=array_position(r.users,auth.uid())-1;
  if seat_index is null or r.status='lobby' then raise exception 'No participás en esta partida'; end if;
  if p_after is null or p_after<0 or p_after>r.cursor_n or p_steps is null or p_steps not between 0 and 20 or p_token is null
    then raise exception 'Secuencia inválida';end if;
  if seat_index<>0 and (p_steps<>0 or p_score is not null) then raise exception 'Solo el anfitrión controla el reloj y el cierre'; end if;
  if jsonb_typeof(p_cmds) is distinct from 'array' or octet_length(p_cmds::text)>1600 or jsonb_array_length(p_cmds)>8
    then raise exception 'Lote inválido';end if;
  for cmd in select jsonb_array_elements(p_cmds) loop
    if jsonb_typeof(cmd)<>'object' or cmd-array['op','site','value']<>'{}'::jsonb
      or coalesce(cmd->>'op','') not in ('build','up','card','gift','sell','toggle','ready','target','study','policy','mark','power','reroll','merge','lead')
      or coalesce(jsonb_typeof(cmd->'site'),'null') not in ('number','null')
      or coalesce(jsonb_typeof(cmd->'value'),'null') not in ('number','boolean','null')
    then raise exception 'Orden inválida';end if;
  end loop;
  if r.status='playing' and (p_steps>0 or p_cmds<>'[]'::jsonb or p_score is not null)
      and not exists(select 1 from public.alisios_log where room=p_room and seat=seat_index and token=p_token) then
    insert into public.alisios_log(room,n,seat,token,steps,cmds)
      values (r.id,r.cursor_n+1,seat_index,p_token,p_steps,p_cmds);
    update public.alisios_rooms set cursor_n=r.cursor_n+1,updated_at=now(),score=p_score,
      status=case when p_score is not null then 'finished' else 'playing' end where id=r.id returning * into r;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.n),'[]'::jsonb) into events from
    (select n,seat,steps,cmds from public.alisios_log where room=r.id and n>p_after order by n limit 256) x;
  return jsonb_build_object('status',r.status,'last',r.cursor_n,'events',events);
end $$;

create or replace function public.alisios_room(p_action text,p_room uuid,p_zone integer,p_level integer,p_pilot integer,p_name text)
returns jsonb language sql security definer set search_path='' as $$
  select public.alisios_room_revision(3,p_action,p_room,p_zone,p_level,p_pilot,p_name);
$$;

create or replace function public.alisios_sync(p_room uuid,p_after integer,p_token uuid,p_steps integer,p_cmds jsonb,p_score integer)
returns jsonb language sql security definer set search_path='' as $$
  select public.alisios_sync_revision(3,p_room,p_after,p_token,p_steps,p_cmds,p_score);
$$;

create or replace function public.alisios_room_v4(p_action text,p_room uuid,p_zone integer,p_level integer,p_pilot integer,p_name text)
returns jsonb language sql security definer set search_path='' as $$
  select public.alisios_room_revision(4,p_action,p_room,p_zone,p_level,p_pilot,p_name);
$$;

create or replace function public.alisios_sync_v4(p_room uuid,p_after integer,p_token uuid,p_steps integer,p_cmds jsonb,p_score integer)
returns jsonb language sql security definer set search_path='' as $$
  select public.alisios_sync_revision(4,p_room,p_after,p_token,p_steps,p_cmds,p_score);
$$;

create function public.alisios_planeta_version()
returns integer language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  return 4;
end $$;

revoke all on function public.alisios_room_revision(integer,text,uuid,integer,integer,integer,text),
  public.alisios_sync_revision(integer,uuid,integer,uuid,integer,jsonb,integer) from public,anon,authenticated;
revoke all on function public.alisios_room_v4(text,uuid,integer,integer,integer,text),
  public.alisios_sync_v4(uuid,integer,uuid,integer,jsonb,integer),public.alisios_planeta_version() from public,anon,authenticated;
grant execute on function public.alisios_room_v4(text,uuid,integer,integer,integer,text),
  public.alisios_sync_v4(uuid,integer,uuid,integer,jsonb,integer),public.alisios_planeta_version() to authenticated;
