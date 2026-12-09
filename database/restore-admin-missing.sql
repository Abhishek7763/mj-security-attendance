CREATE OR REPLACE FUNCTION public.restore_admin_missing(p_target uuid, p_backup jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ids uuid[]; ng int; na int; nl int; nc int;
begin
if not exists(select 1 from public.profiles where id=p_target and role='location_admin') then raise exception 'Invalid target admin'; end if;
if jsonb_typeof(p_backup->'locations') is distinct from 'array' or jsonb_typeof(p_backup->'guards') is distinct from 'array' or jsonb_typeof(p_backup->'attendance') is distinct from 'array' then raise exception 'Invalid backup'; end if;
select array_agg(distinct x.id order by x.id) into ids from jsonb_to_recordset(p_backup->'locations') as x(id uuid,company_id uuid) join public.locations l on l.id=x.id and l.company_id=x.company_id join public.companies c on c.id=l.company_id where l.active and c.active;
if coalesce(cardinality(ids),0)=0 or cardinality(ids)<>jsonb_array_length(p_backup->'locations') then raise exception 'Original locations required'; end if;
if ids is distinct from (select array_agg(location_id order by location_id) from public.location_memberships where user_id=p_target and active) then raise exception 'Target must have exactly the original locations'; end if;
if exists(select 1 from jsonb_populate_recordset(null::public.guards,p_backup->'guards') g where g.location_id is null or not(g.location_id=any(ids))) or exists(select 1 from jsonb_populate_recordset(null::public.attendance,p_backup->'attendance') a where a.location_id is null or not(a.location_id=any(ids))) then raise exception 'Backup scope mismatch'; end if;
insert into public.guards(id,name,rank,joined_on,left_on,location_id,employee_code,archived_at)
select g.id,g.name,g.rank,g.joined_on,g.left_on,g.location_id,g.employee_code,g.archived_at from jsonb_populate_recordset(null::public.guards,p_backup->'guards') g where not exists(select 1 from public.guards e where e.id=g.id) and not exists(select 1 from public.guards e where e.employee_code=g.employee_code) on conflict do nothing;
get diagnostics ng=row_count;
insert into public.attendance(guard_id,duty_date,day_status,night_status,location_id,ot_shift)
select a.guard_id,a.duty_date,a.day_status,a.night_status,a.location_id,coalesce(a.ot_shift,'night') from jsonb_populate_recordset(null::public.attendance,p_backup->'attendance') a join public.guards g on g.id=a.guard_id and g.location_id=a.location_id where not exists(select 1 from public.attendance e where e.guard_id=a.guard_id and e.duty_date=a.duty_date) on conflict do nothing;
get diagnostics na=row_count;
insert into public.month_locks(location_id,month_start,locked)
select l.location_id,l.month_start,l.locked from jsonb_populate_recordset(null::public.month_locks,coalesce(p_backup->'month_locks','[]'::jsonb)) l where l.location_id=any(ids) on conflict do nothing;
get diagnostics nl=row_count;
insert into public.correction_requests(id,location_id,guard_id,duty_date,message,status,created_at,created_by)
select r.id,r.location_id,r.guard_id,r.duty_date,r.message,r.status,r.created_at,null from jsonb_populate_recordset(null::public.correction_requests,coalesce(p_backup->'corrections','[]'::jsonb)) r join public.guards g on g.id=r.guard_id and g.location_id=r.location_id where r.location_id=any(ids) on conflict do nothing;
get diagnostics nc=row_count;
return jsonb_build_object('guards',ng,'attendance',na,'month_locks',nl,'corrections',nc);
end; $function$
;
revoke all on function public.restore_admin_missing(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.restore_admin_missing(uuid,jsonb) to service_role;
