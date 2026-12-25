-- Depende de juego_field_league. Habilita el protocolo táctico 3.
-- Las salas de versiones anteriores conservan las entradas originales.
-- Sin esta parte, el cliente continúa creando salas de versión 2.
alter table public.field_league_rooms add column tactical_ready boolean not null default true;

create or replace function public.field_league_sync(p_room uuid,p_batch integer,p_inputs jsonb,p_after integer)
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
       if jsonb_typeof(f)<>'object' or exists(select 1 from jsonb_object_keys(f) k where k not in ('x','y','attack','angle','dodge','mode','switch') and not (r.engine_version>=3 and k in ('jump','struggle','cancel'))) then raise exception 'Invalid input'; end if;
       if (f?'x' and jsonb_typeof(f->'x')<>'number') or (f?'y' and jsonb_typeof(f->'y')<>'number') or
          (f?'attack' and jsonb_typeof(f->'attack')<>'number') or (f?'switch' and jsonb_typeof(f->'switch')<>'number') or
          (f?'angle' and jsonb_typeof(f->'angle')<>'number') or (f?'mode' and jsonb_typeof(f->'mode')<>'string') or
          (f?'dodge' and jsonb_typeof(f->'dodge')<>'boolean') or (f?'jump' and jsonb_typeof(f->'jump')<>'boolean') or (f?'struggle' and jsonb_typeof(f->'struggle')<>'boolean') or (f?'cancel' and jsonb_typeof(f->'cancel')<>'boolean') then raise exception 'Invalid input'; end if;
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
