-- Parte 32. Alisios revisión 5. Aplicar después de juego_alisios_planeta.
-- Las funciones y las salas de las revisiones 3 y 4 conservan sus contratos.
alter table public.alisios_rooms drop constraint alisios_rooms_zone_revision_check;
alter table public.alisios_rooms add constraint alisios_rooms_zone_revision_check
  check ((revision<=3 and zone between 0 and 29) or (revision in (4,5) and zone between 0 and 127));
alter table public.alisios_rooms add column settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=16000);

create function public.alisios_number_v5(v jsonb, lo int, hi int, fallback int)
returns int language sql immutable set search_path='' as $$
  select case when jsonb_typeof(v)='number' and length(v::text)<12 and v::text~'^-?[0-9]+$'
    then greatest(lo,least(hi,(v::text)::numeric))::int else fallback end;
$$;
create function public.alisios_loadout_v5(v jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object(
    'weapons',coalesce((select jsonb_agg(n order by n) from
      (select distinct public.alisios_number_v5(x,0,1000,-1) as n
        from jsonb_array_elements(case when jsonb_typeof(v->'weapons')='array' then v->'weapons' else '[]'::jsonb end) x) q
      where n between 160 and 175),'[]'::jsonb),
    'tech',coalesce((select jsonb_agg(n order by n) from
      (select distinct public.alisios_number_v5(x,0,1000,-1) as n
        from jsonb_array_elements(case when jsonb_typeof(v->'tech')='array' then v->'tech' else '[]'::jsonb end) x) q
      where n between 24 and 28),'[]'::jsonb),
    'mod',public.alisios_number_v5(v->'mod',-1,4,-1));
$$;
create function public.alisios_support_v5(v jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('levels',(select jsonb_agg(public.alisios_number_v5(v->'levels'->i,0,3,0) order by i) from generate_series(0,3) i),
    'supply',public.alisios_number_v5(v->'supply',0,5,0),'pressure',public.alisios_number_v5(v->'pressure',65,100,100));
$$;
create function public.alisios_mode_v5(v jsonb)
returns int language sql immutable set search_path='' as $$
  select case when public.alisios_number_v5(v,0,30,20) in (0,10,20,30) then public.alisios_number_v5(v,0,30,20) else 20 end;
$$;

create function public.alisios_room_v5(p_action text,p_room uuid,p_zone int,p_level int,p_pilot int,p_name text,p_settings jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r public.alisios_rooms;
  u uuid:=auth.uid();
  who text:=left(btrim(coalesce(p_name,'')),40);
  i int;
  remain int[];
  role int;
  kit jsonb;
begin
  if u is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  if jsonb_typeof(p_settings) is distinct from 'object' or octet_length(p_settings::text)>12000 then raise exception 'Configuración inválida';end if;
  role:=public.alisios_number_v5(p_settings->'role',0,4,0);
  kit:=public.alisios_loadout_v5(p_settings->'loadout');
  if p_action in ('create','join') and (who='' or p_pilot is null or p_pilot not between 0 and 14) then raise exception 'Comandante inválido';end if;
  if p_action='create' then
    if p_zone is null or p_zone not between 0 and 127 or p_level is null or p_level not between 0 and 3 then raise exception 'Expedición inválida';end if;
    perform pg_advisory_xact_lock(hashtextextended('alisios:'||u::text,1));
    delete from public.alisios_rooms where updated_at<now()-interval '30 days';
    update public.alisios_rooms set status='closed' where host_id=u and status in ('lobby','playing') and updated_at<now()-interval '2 days';
    if (select count(*) from public.alisios_rooms where host_id=u and status in ('lobby','playing'))>=4 then raise exception 'Cerrá alguna sala antes de crear otra';end if;
    insert into public.alisios_rooms(host_id,users,names,pilots,zone,level,revision,settings)
      values(u,array[u],array[who],array[p_pilot],p_zone,p_level,5,
        jsonb_build_object('minutes',public.alisios_mode_v5(p_settings->'minutes'),'mission',public.alisios_number_v5(p_settings->'mission',0,4,0),
          'support',public.alisios_support_v5(p_settings->'support'),'roles',jsonb_build_array(role),'loadouts',jsonb_build_array(kit)))
      returning * into r;
    return to_jsonb(r);
  end if;
  select * into r from public.alisios_rooms where id=p_room for update;
  if not found then raise exception 'Sala inexistente';end if;
  if r.revision<>5 then raise exception 'Sala de otra revisión';end if;
  i:=array_position(r.users,u);
  if p_action='join' and r.status='lobby' then
    if i is null then
      if cardinality(r.users)>=4 then raise exception 'Sala llena';end if;
      r.users:=array_append(r.users,u);r.names:=array_append(r.names,who);r.pilots:=array_append(r.pilots,p_pilot);
      r.settings:=jsonb_set(r.settings,'{roles}',(r.settings->'roles')||jsonb_build_array(role));
      r.settings:=jsonb_set(r.settings,'{loadouts}',(r.settings->'loadouts')||jsonb_build_array(kit));
    else
      r.names[i]:=who;r.pilots[i]:=p_pilot;
      r.settings:=jsonb_set(r.settings,array['roles',(i-1)::text],to_jsonb(role));
      r.settings:=jsonb_set(r.settings,array['loadouts',(i-1)::text],kit);
    end if;
  elsif p_action='role' and r.status='lobby' and i is not null then
    r.settings:=jsonb_set(r.settings,array['roles',(i-1)::text],to_jsonb(role));
  elsif p_action='start' and r.host_id=u and r.status='lobby' and cardinality(r.users)>=2 then r.status:='playing';
  elsif p_action='leave' and r.host_id=u and r.status in ('lobby','playing') then r.status:='closed';
  elsif p_action='leave' and r.status='lobby' and i is not null then
    select array_agg(j order by j) into remain from generate_subscripts(r.users,1) j where j<>i;
    r.users:=array(select r.users[j] from unnest(remain) j);
    r.names:=array(select r.names[j] from unnest(remain) j);
    r.pilots:=array(select r.pilots[j] from unnest(remain) j);
    r.settings:=jsonb_set(r.settings,'{roles}',(r.settings->'roles')-(i-1));
    r.settings:=jsonb_set(r.settings,'{loadouts}',(r.settings->'loadouts')-(i-1));
  else raise exception 'Acción no disponible en esta sala';end if;
  update public.alisios_rooms set users=r.users,names=r.names,pilots=r.pilots,settings=r.settings,status=r.status,updated_at=now()
    where id=r.id returning * into r;
  return to_jsonb(r);
end $$;

create function public.alisios_sync_v5(p_room uuid,p_after int,p_token uuid,p_steps int,p_cmds jsonb,p_score int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r public.alisios_rooms;
  seat_index int;
  cmd jsonb;
  events jsonb;
begin
  if auth.uid() is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  select * into r from public.alisios_rooms where id=p_room for update;
  if found and r.revision<>5 then raise exception 'Sala de otra revisión';end if;
  seat_index:=array_position(r.users,auth.uid())-1;
  if seat_index is null or r.status='lobby' then raise exception 'No participás en esta partida';end if;
  if p_after is null or p_after<0 or p_after>r.cursor_n or p_steps is null or p_steps not between 0 and 20 or p_token is null
    then raise exception 'Secuencia inválida';end if;
  if seat_index<>0 and (p_steps<>0 or p_score is not null) then raise exception 'Solo el anfitrión controla el reloj y el cierre';end if;
  if jsonb_typeof(p_cmds) is distinct from 'array' then raise exception 'Lote inválido';end if;
  if octet_length(p_cmds::text)>1600 or jsonb_array_length(p_cmds)>8 then raise exception 'Lote inválido';end if;
  for cmd in select jsonb_array_elements(p_cmds) loop
    if jsonb_typeof(cmd)<>'object' or cmd-array['op','site','value']<>'{}'::jsonb
      or coalesce(cmd->>'op','') not in ('build','up','card','gift','sell','toggle','ready','target','study','policy','mark','power','reroll','merge','lead',
        'role','engineer','combo','support','request','assist','repair')
      or coalesce(jsonb_typeof(cmd->'site'),'null') not in ('number','null')
      or coalesce(jsonb_typeof(cmd->'value'),'null') not in ('number','boolean','null')
      or (jsonb_typeof(cmd->'site')='number' and public.alisios_number_v5(cmd->'site',-100000000,100000000,-1)<0)
      then raise exception 'Orden inválida';end if;
  end loop;
  if r.status='playing' and (p_steps>0 or p_cmds<>'[]'::jsonb or p_score is not null)
      and not exists(select 1 from public.alisios_log where room=p_room and seat=seat_index and token=p_token) then
    insert into public.alisios_log(room,n,seat,token,steps,cmds) values(r.id,r.cursor_n+1,seat_index,p_token,p_steps,p_cmds);
    update public.alisios_rooms set cursor_n=r.cursor_n+1,updated_at=now(),score=p_score,
      status=case when p_score is not null then 'finished' else 'playing' end where id=r.id returning * into r;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.n),'[]'::jsonb) into events from
    (select n,seat,steps,cmds from public.alisios_log where room=r.id and n>p_after order by n limit 256) x;
  return jsonb_build_object('status',r.status,'last',r.cursor_n,'events',events);
end $$;

create table public.alisios_configs_v5(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  config jsonb not null check (jsonb_typeof(config)='object' and octet_length(config::text)<=12000),
  created_at timestamptz not null default now()
);
create index alisios_configs_recent_v5 on public.alisios_configs_v5(created_at desc);
create unique index alisios_configs_owner_digest_v5 on public.alisios_configs_v5(owner_id,md5(config::text));
alter table public.alisios_configs_v5 enable row level security;
revoke all on public.alisios_configs_v5 from public,anon,authenticated;
grant select,delete on public.alisios_configs_v5 to authenticated;
create policy alisios_configs_read_v5 on public.alisios_configs_v5 for select to authenticated using (public.is_member());
create policy alisios_configs_delete_v5 on public.alisios_configs_v5 for delete to authenticated using (public.is_member() and owner_id=auth.uid());

create function public.alisios_share_v5(p_name text,p_config jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  who text:=left(btrim(coalesce(p_name,'')),40);
  c jsonb;
  n int;
  pilot jsonb;
  cmd jsonb;
  opening jsonb;
  result uuid;
begin
  if u is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  if who='' or jsonb_typeof(p_config) is distinct from 'object' or octet_length(p_config::text)>12000 or
    jsonb_typeof(p_config->'pilots') is distinct from 'array' then raise exception 'Configuración inválida';end if;
  n:=jsonb_array_length(p_config->'pilots');
  if n not between 1 and 4 or jsonb_typeof(p_config->'seed') is distinct from 'number' or p_config->>'seed' !~ '^[0-9]{1,10}$' or
    (p_config->>'seed')::numeric>4294967295 then raise exception 'Semilla o tripulación inválida';end if;
  for pilot in select jsonb_array_elements(p_config->'pilots') loop
    if public.alisios_number_v5(pilot,-100,100,-1) not between 0 and 14 then raise exception 'Comandante inválido';end if;
  end loop;
  opening:=coalesce(p_config->'opening','[]'::jsonb);
  if jsonb_typeof(opening) is distinct from 'array' or jsonb_array_length(opening)>128 then raise exception 'Despliegue inválido';end if;
  for cmd in select jsonb_array_elements(opening) loop
    if jsonb_typeof(cmd)<>'object' or cmd-array['seat','op','site','value']<>'{}'::jsonb
      or public.alisios_number_v5(cmd->'seat',-100,100,-1) not between 0 and n-1
      or coalesce(cmd->>'op','') not in ('build','up','sell','toggle','target','study','policy','merge','lead','role','engineer','gift','request','assist','repair')
      or coalesce(jsonb_typeof(cmd->'site'),'null') not in ('number','null')
      or coalesce(jsonb_typeof(cmd->'value'),'null') not in ('number','boolean','null')
      then raise exception 'Orden de despliegue inválida';end if;
  end loop;
  c:=jsonb_build_object('seed',(p_config->>'seed')::bigint,
    'map',public.alisios_number_v5(p_config->'map',0,127,0),'level',public.alisios_number_v5(p_config->'level',0,3,1),
    'pilots',p_config->'pilots','minutes',public.alisios_mode_v5(p_config->'minutes'),'mission',public.alisios_number_v5(p_config->'mission',0,4,0),
    'support',public.alisios_support_v5(p_config->'support'),
    'roles',(select jsonb_agg(public.alisios_number_v5(p_config->'roles'->i,0,4,0) order by i) from generate_series(0,n-1) i),
    'loadouts',(select jsonb_agg(public.alisios_loadout_v5(p_config->'loadouts'->i) order by i) from generate_series(0,n-1) i),'opening',opening);
  perform pg_advisory_xact_lock(hashtextextended('alisios-config:'||u::text,1));
  select id into result from public.alisios_configs_v5 where owner_id=u and config=c;
  if found then return result;end if;
  if (select count(*) from public.alisios_configs_v5 where owner_id=u and created_at>now()-interval '1 hour')>=30
    then raise exception 'Demasiadas configuraciones compartidas';end if;
  insert into public.alisios_configs_v5(owner_id,name,config) values(u,who,c) returning id into result;
  return result;
end $$;

create function public.alisios_operaciones_version()
returns integer language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.is_member(),false) then raise exception 'Solo viajeros';end if;
  return 5;
end $$;
revoke all on function public.alisios_number_v5(jsonb,int,int,int),public.alisios_loadout_v5(jsonb),public.alisios_support_v5(jsonb),public.alisios_mode_v5(jsonb) from public,anon,authenticated;
revoke all on function public.alisios_room_v5(text,uuid,int,int,int,text,jsonb),public.alisios_sync_v5(uuid,int,uuid,int,jsonb,int),public.alisios_share_v5(text,jsonb),public.alisios_operaciones_version() from public,anon,authenticated;
grant execute on function public.alisios_room_v5(text,uuid,int,int,int,text,jsonb),public.alisios_sync_v5(uuid,int,uuid,int,jsonb,int),public.alisios_share_v5(text,jsonb),public.alisios_operaciones_version() to authenticated;
