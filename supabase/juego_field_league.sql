-- Field League. Depende de schema.sql. Dos viajeros comparten una simulación
-- determinista por bloques de seis pasos. El juego local no necesita esta parte.
create table public.field_league_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete cascade,
  host_name text not null,
  guest_name text,
  host_team integer[] not null,
  guest_team integer[],
  host_build jsonb not null default '[]',
  guest_build jsonb,
  arena text not null check (arena in ('meadow','coast','crag','marsh','volcano','frost','ruins','hybrid')),
  seed integer not null default (floor(random()*2147483646)::integer+1),
  engine_version integer not null default 2 check(engine_version>0),
  status text not null default 'lobby' check(status in ('lobby','playing','finished','disputed','closed')),
  cursor_host integer not null default 0,
  cursor_guest integer not null default 0,
  host_result jsonb,
  guest_result jsonb,
  winner integer check(winner between -1 and 1),
  finish_tick integer check(finish_tick between 1 and 7200),
  closed_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check(host_id<>guest_id),
  check(jsonb_typeof(host_build)='array' and jsonb_array_length(host_build)<=6 and octet_length(host_build::text)<=2400),
  check(guest_build is null or (jsonb_typeof(guest_build)='array' and jsonb_array_length(guest_build)<=6 and octet_length(guest_build::text)<=2400)),
  check(cardinality(host_team) between 1 and 6),
  check(guest_team is null or cardinality(guest_team) between 1 and 6)
);
create index field_league_recent on public.field_league_rooms(updated_at desc);
create table public.field_league_frames (
  room uuid not null references public.field_league_rooms(id) on delete cascade,
  side integer not null check(side in (0,1)),
  batch integer not null check(batch between 0 and 1199),
  inputs jsonb not null check(jsonb_typeof(inputs)='array' and jsonb_array_length(inputs)=6 and octet_length(inputs::text)<=1800),
  primary key(room,side,batch)
);
alter table public.field_league_rooms enable row level security;
alter table public.field_league_frames enable row level security;
revoke all on public.field_league_rooms,public.field_league_frames from public,anon,authenticated;
grant select on public.field_league_rooms to authenticated;
create policy field_league_member_rooms on public.field_league_rooms for select to authenticated using (
 public.is_member() and ((status='lobby' and updated_at>now()-interval '30 minutes') or auth.uid() in (host_id,guest_id))
);
create function public.field_league_room(p_action text,p_room uuid,p_team integer[],p_arena text,p_name text,p_build jsonb default '[]',p_version integer default 2)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.field_league_rooms;
 u uuid:=auth.uid();
 who text:=left(btrim(coalesce(p_name,'')),40);
begin
 if u is null or not coalesce(public.is_member(),false) then raise exception 'Travelers only'; end if;
 if p_action in ('create','join') and (who='' or p_team is null or cardinality(p_team) not between 1 and 6 or array_position(p_team,null) is not null or exists(select 1 from unnest(p_team) v where v not between 1 and 151)) then raise exception 'Invalid team'; end if;
 if p_action in ('create','join') and (p_build is null or jsonb_typeof(p_build)<>'array' or jsonb_array_length(p_build)>cardinality(p_team) or octet_length(p_build::text)>2400) then raise exception 'Invalid build'; end if;
 if p_action in ('create','join') and (p_version is null or p_version<1) then raise exception 'Invalid game version'; end if;
 -- Serializa las transiciones de sala. Una persona no puede unirse a dos duelos a la vez.
 if p_action in ('create','join','leave') then perform pg_advisory_xact_lock(hashtextextended('field-league-lobby',1)); end if;
 if p_action in ('create','join') then
   update public.field_league_rooms set status='closed',updated_at=now()
    where status='playing' and u in (host_id,guest_id) and updated_at<=now()-interval '15 minutes';
   if exists(select 1 from public.field_league_rooms where status='playing' and (p_action='create' or id<>p_room)
     and ((u=host_id and host_result is null) or (u=guest_id and guest_result is null))) then raise exception 'Close the previous duel first'; end if;
 end if;
 if p_action='create' then
   delete from public.field_league_rooms where updated_at<now()-interval '2 days';
   update public.field_league_rooms set status='closed' where host_id=u and status='lobby';
   insert into public.field_league_rooms(host_id,host_name,host_team,host_build,arena,engine_version)
    values(u,who,p_team,p_build,p_arena,p_version) returning * into r;
   return to_jsonb(r);
 end if;
 select * into r from public.field_league_rooms where id=p_room for update;
 if not found then raise exception 'Room unavailable'; end if;
 if p_action='join' and r.status='lobby' and r.host_id<>u then
   if r.updated_at<=now()-interval '30 minutes' then raise exception 'Room expired'; end if;
   if r.engine_version<>p_version then raise exception 'Game version mismatch'; end if;
   if exists(select 1 from public.field_league_rooms where status='playing' and
     ((r.host_id=host_id and host_result is null) or (r.host_id=guest_id and guest_result is null))) then raise exception 'Host is already in a duel'; end if;
   update public.field_league_rooms set status='closed' where host_id=u and status='lobby' and id<>p_room;
   update public.field_league_rooms set guest_id=u,guest_name=who,guest_team=p_team,guest_build=p_build,status='playing',updated_at=now() where id=r.id returning * into r;
 elsif u not in (r.host_id,coalesce(r.guest_id,r.host_id)) then raise exception 'Room unavailable';
 elsif p_action='leave' then
   if r.status in ('lobby','playing') then
    update public.field_league_rooms set status='closed',closed_by=u,
     winner=case when r.status='playing' then case when u=r.host_id then 1 else 0 end else null end,
     updated_at=now() where id=r.id returning * into r;
   end if;
 elsif p_action not in ('join','read') then raise exception 'Invalid action';
 end if;
 return to_jsonb(r);
end
$$;

create function public.field_league_sync(p_room uuid,p_batch integer,p_inputs jsonb,p_after integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.field_league_rooms;
 u uuid:=auth.uid();
 seat integer;
 expected integer;
 f jsonb;
 packet jsonb;
begin
 if u is null or not coalesce(public.is_member(),false) then raise exception 'Travelers only'; end if;
 select * into r from public.field_league_rooms where id=p_room for update;
 if not found or u not in (r.host_id,coalesce(r.guest_id,r.host_id)) then raise exception 'Room unavailable'; end if;
 seat:=case when u=r.host_id then 0 else 1 end;
 expected:=case when seat=0 then r.cursor_host else r.cursor_guest end;
 if p_after is null or p_after not between -1 and 1199 then raise exception 'Invalid cursor'; end if;
 if r.status='playing' and p_batch is not null then
   if p_batch not between 0 and 1199 or p_batch>expected or p_batch>least(r.cursor_host,r.cursor_guest)+4 then raise exception 'Invalid batch'; end if;
   if p_batch=expected then
     if p_inputs is null or jsonb_typeof(p_inputs)<>'array' or jsonb_array_length(p_inputs)<>6 or octet_length(p_inputs::text)>1800 then raise exception 'Invalid input'; end if;
     for f in select value from jsonb_array_elements(p_inputs) loop
       if jsonb_typeof(f)<>'object' or exists(select 1 from jsonb_object_keys(f) k where k not in ('x','y','attack','angle','dodge','mode','switch')) then raise exception 'Invalid input'; end if;
       if (f?'x' and jsonb_typeof(f->'x')<>'number') or (f?'y' and jsonb_typeof(f->'y')<>'number') or
          (f?'attack' and jsonb_typeof(f->'attack')<>'number') or (f?'switch' and jsonb_typeof(f->'switch')<>'number') or
          (f?'angle' and jsonb_typeof(f->'angle')<>'number') or (f?'mode' and jsonb_typeof(f->'mode')<>'string') or
          (f?'dodge' and jsonb_typeof(f->'dodge')<>'boolean') then raise exception 'Invalid input'; end if;
       if coalesce((f->>'x')::numeric,0) not between -1 and 1 or coalesce((f->>'y')::numeric,0) not between -1 and 1 or
          (f?'attack' and ((f->>'attack')::numeric not between 0 and 4 or mod((f->>'attack')::numeric,1)<>0)) or (f?'angle' and (f->>'angle')::numeric not between -3.142 and 3.142) or
          (f?'mode' and f->>'mode' not in ('walk','swim','fly','dig')) or (f?'switch' and ((f->>'switch')::numeric not between 0 and 5 or mod((f->>'switch')::numeric,1)<>0)) then raise exception 'Invalid input'; end if;
     end loop;
     insert into public.field_league_frames values(r.id,seat,p_batch,p_inputs);
     update public.field_league_rooms set cursor_host=cursor_host+case when seat=0 then 1 else 0 end,cursor_guest=cursor_guest+case when seat=1 then 1 else 0 end,updated_at=now()
       where id=r.id returning * into r;
   end if;
 end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.batch,q.side),'[]'::jsonb) into packet from (
   select side,batch,inputs from public.field_league_frames where room=r.id and batch>p_after and batch<=p_after+24 and batch<least(r.cursor_host,r.cursor_guest) order by batch,side
 ) q;
 return jsonb_build_object('status',r.status,'winner',r.winner,'finish_tick',r.finish_tick,'closed_by',r.closed_by,
  'cursor',case when seat=0 then r.cursor_host else r.cursor_guest end,'frames',packet);
end
$$;

-- El resultado se confirma cuando ambos clientes reportan el mismo paso y ganador.
-- El servidor valida el registro disponible, sin ejecutar el motor de combate.
create function public.field_league_finish(p_room uuid,p_winner integer,p_tick integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.field_league_rooms;
 u uuid:=auth.uid();
 result jsonb:=jsonb_build_object('winner',p_winner,'tick',p_tick);
 previous jsonb;
begin
 if u is null or not coalesce(public.is_member(),false) then raise exception 'Travelers only'; end if;
 select * into r from public.field_league_rooms where id=p_room for update;
 if not found or u not in (r.host_id,coalesce(r.guest_id,r.host_id)) then raise exception 'Room unavailable'; end if;
 if p_winner is null or p_winner not between -1 and 1 or p_tick is null or p_tick not between 1 and least(7200,least(r.cursor_host,r.cursor_guest)*6) then raise exception 'Invalid result'; end if;
 previous:=case when u=r.host_id then r.host_result else r.guest_result end;
 if previous is not null and previous<>result then raise exception 'Result already reported'; end if;
 if r.status<>'playing' then return to_jsonb(r); end if;
 update public.field_league_rooms set
  host_result=case when u=r.host_id then result else r.host_result end,
  guest_result=case when u=r.guest_id then result else r.guest_result end,
  updated_at=now() where id=r.id returning * into r;
 if r.host_result is not null and r.guest_result is not null then
  update public.field_league_rooms set status=case when r.host_result=r.guest_result then 'finished' else 'disputed' end,
   winner=case when r.host_result=r.guest_result then p_winner else null end,
   finish_tick=case when r.host_result=r.guest_result then p_tick else null end
   where id=r.id returning * into r;
 end if;
 return to_jsonb(r);
end
$$;
revoke all on function public.field_league_room(text,uuid,integer[],text,text,jsonb,integer),public.field_league_sync(uuid,integer,jsonb,integer),public.field_league_finish(uuid,integer,integer) from public,anon;
grant execute on function public.field_league_room(text,uuid,integer[],text,text,jsonb,integer),public.field_league_sync(uuid,integer,jsonb,integer),public.field_league_finish(uuid,integer,integer) to authenticated;
