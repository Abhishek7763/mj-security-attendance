alter table public.guards add column if not exists archived_at timestamptz;
create or replace function public.set_guard_archive(p_guard uuid,p_location uuid,p_archive boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
 update public.guards set archived_at=case when p_archive then now() else null end where id=p_guard and location_id=p_location and left_on is not null and left_on<=current_date;
 if not found then raise exception 'Only ended guards can be archived or restored'; end if;
end; $$;
revoke all on function public.set_guard_archive(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_guard_archive(uuid,uuid,boolean) to authenticated;


create or replace function public.bulk_guard_archive(p_location uuid,p_guards uuid[],p_archive boolean[])
returns integer language plpgsql security invoker set search_path='' as $$
declare i integer; n integer;
begin
n:=coalesce(cardinality(p_guards),0);
if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
if n<1 or n>500 or cardinality(p_archive) is distinct from n or array_position(p_guards,null) is not null or array_position(p_archive,null) is not null or (select count(distinct x) from unnest(p_guards) x)<>n then raise exception 'Invalid selection'; end if;
for i in 1..n loop
perform public.set_guard_archive(p_guards[i],p_location,p_archive[i]);
end loop;
return n;
end $$;
revoke all on function public.bulk_guard_archive(uuid,uuid[],boolean[]) from public,anon;
grant execute on function public.bulk_guard_archive(uuid,uuid[],boolean[]) to authenticated;

create or replace function public.rejoin_guard(p_guard uuid,p_location uuid,p_date date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare g public.guards%rowtype; result uuid;
begin
if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
select * into strict g from public.guards where id=p_guard and location_id=p_location for update;
if g.left_on is null or g.left_on>current_date or g.archived_at is not null or p_date is null or p_date<=g.left_on then raise exception 'Restore archived guard first and choose a joining date after last duty'; end if;
if exists(select 1 from public.guards where employee_code=g.employee_code and id<>g.id and (left_on is null or left_on>=p_date)) then raise exception 'Employee already has an overlapping duty period'; end if;
insert into public.guards(name,rank,joined_on,location_id,employee_code) values(g.name,g.rank,p_date,p_location,g.employee_code) returning id into result;
return result;
end $$;
revoke all on function public.rejoin_guard(uuid,uuid,date) from public,anon;
grant execute on function public.rejoin_guard(uuid,uuid,date) to authenticated;

-- Fail closed if legacy periods overlap; never rewrite historical rows automatically.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;
alter table public.guards add constraint guard_period_no_overlap
 exclude using gist (employee_code with =, daterange(joined_on,left_on,'[]') with &&);
create unique index guard_name_site_start on public.guards(location_id,lower(btrim(name)),joined_on);

create or replace function private.log_guard_activity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_logs(actor,operation,before_data,after_data,location_id)
 values(auth.uid(),TG_OP,
 case when TG_OP='INSERT' then null else to_jsonb(old)||jsonb_build_object('entity','guard') end,
 case when TG_OP='DELETE' then null else to_jsonb(new)||jsonb_build_object('entity','guard') end,
 case when TG_OP='DELETE' then old.location_id else new.location_id end);
 return null;
end $$;
revoke all on function private.log_guard_activity() from public,anon,authenticated;
create trigger guard_activity after insert or update on public.guards
for each row execute function private.log_guard_activity();

-- A digest binds confirmation to every affected row, not just the row counts.
create or replace function private.guard_deletion_impact(p_guard uuid,p_location uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('guard',to_jsonb(g),'attendance',jsonb_array_length(a.rows),
 'corrections',jsonb_array_length(c.rows),'lockedMonths',l.rows,
 'digest',md5((to_jsonb(g)||jsonb_build_object('attendance',a.rows,'corrections',c.rows,'locks',l.rows))::text))
 from public.guards g
 cross join lateral (select coalesce(jsonb_agg(to_jsonb(x) order by x.duty_date),'[]'::jsonb) rows from public.attendance x where x.guard_id=g.id) a
 cross join lateral (select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) rows from public.correction_requests x where x.guard_id=g.id) c
 cross join lateral (select coalesce(jsonb_agg(x.month_start order by x.month_start),'[]'::jsonb) rows from public.month_locks x where x.location_id=g.location_id and x.locked and x.month_start<=g.left_on and (x.month_start+interval '1 month')::date>g.joined_on) l
 where g.id=p_guard and g.location_id=p_location;
$$;
revoke all on function private.guard_deletion_impact(uuid,uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.guard_deletion_impact(uuid,uuid) to service_role;
create or replace function public.guard_delete_preview(p_guard uuid,p_location uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare impact jsonb;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='super_admin') then
 raise exception using errcode='42501',message='Super Admin required'; end if;
 impact:=private.guard_deletion_impact(p_guard,p_location);
 if impact is null or (impact->'guard'->>'left_on') is null or (impact->'guard'->>'left_on')::date>current_date then raise exception 'Ended guard required'; end if;
 return impact;
end $$;
revoke all on function public.guard_delete_preview(uuid,uuid) from public,anon;
grant execute on function public.guard_delete_preview(uuid,uuid) to authenticated;
-- Retire the older bypass: browser JWTs cannot delete with either signature.
do $$ begin if to_regprocedure('public.delete_ended_guard(uuid,uuid)') is not null then execute 'revoke all on function public.delete_ended_guard(uuid,uuid) from public,anon,authenticated'; end if; end $$;
create or replace function public.delete_guard_verified(p_guard uuid,p_location uuid,p_actor uuid,p_digest text,p_confirmation text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare impact jsonb;
begin
 -- Only the Edge service client may call this, after password reauthentication.
 if current_user not in ('service_role','postgres') then raise exception using errcode='42501',message='Verified server request required'; end if;
 -- Serialize against lock insertion, attendance updates and correction writes.
 lock table public.month_locks,public.guards,public.attendance,public.correction_requests in share row exclusive mode;
 perform 1 from public.profiles where id=p_actor and active and role='super_admin' for share;
 if not found then raise exception using errcode='42501',message='Active Super Admin required'; end if;
 impact:=private.guard_deletion_impact(p_guard,p_location);
 if impact is null or (impact->'guard'->>'left_on') is null or (impact->'guard'->>'left_on')::date>current_date then raise exception 'Ended guard required'; end if;
 if p_confirmation is distinct from ('DELETE '||(impact->'guard'->>'employee_code')) then raise exception 'Exact confirmation required'; end if;
 if jsonb_array_length(impact->'lockedMonths')>0 then raise exception 'Locked months protect this duty period'; end if;
 if p_digest is distinct from impact->>'digest' then raise exception using errcode='40001',message='Records changed. Review a fresh deletion preview'; end if;
 if (impact->>'attendance')::integer>0 or (impact->>'corrections')::integer>0 then raise exception 'History deletion disabled until operational backup is verified'; end if;
 delete from public.correction_requests where guard_id=p_guard and location_id=p_location;
 delete from public.attendance where guard_id=p_guard and location_id=p_location;
 delete from public.guards where id=p_guard and location_id=p_location;
 insert into public.audit_logs(actor,operation,before_data,after_data,location_id)
 values(p_actor,'DELETE',(impact->'guard')||jsonb_build_object('entity','guard','deleted_attendance',impact->'attendance','deleted_corrections',impact->'corrections'),null,p_location);
 return jsonb_build_object('ok',true,'attendance',impact->'attendance','corrections',impact->'corrections');
end $$;
revoke all on function public.delete_guard_verified(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.delete_guard_verified(uuid,uuid,uuid,text,text) to service_role;
