CREATE OR REPLACE FUNCTION public.mj_admin_restore_v2(p_target uuid, p_backup jsonb, p_preview boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ids uuid[]; result jsonb; n int; locked_rows int; 
begin
if not exists(select 1 from public.profiles where id=p_target and role='location_admin') then raise exception 'Invalid target admin';end if;
if jsonb_typeof(p_backup->'locations') is distinct from 'array' or jsonb_typeof(p_backup->'guards') is distinct from 'array' or jsonb_typeof(p_backup->'attendance') is distinct from 'array' then raise exception 'Invalid backup';end if;
select array_agg(distinct x.id order by x.id) into ids from jsonb_to_recordset(p_backup->'locations') x(id uuid,company_id uuid) join public.locations l on l.id=x.id and l.company_id=x.company_id join public.companies c on c.id=l.company_id where l.active and c.active;
if coalesce(cardinality(ids),0)=0 or cardinality(ids)<>jsonb_array_length(p_backup->'locations') or ids is distinct from (select array_agg(location_id order by location_id) from public.location_memberships where user_id=p_target and active) then raise exception 'Target must have exactly the original locations';end if;
if exists(select 1 from jsonb_populate_recordset(null::public.guards,p_backup->'guards') g where g.location_id is null or not(g.location_id=any(ids))) or exists(select 1 from jsonb_populate_recordset(null::public.attendance,p_backup->'attendance') a where a.location_id is null or not(a.location_id=any(ids))) then raise exception 'Backup scope mismatch';end if;
select count(*) into locked_rows from jsonb_populate_recordset(null::public.attendance,p_backup->'attendance') a join public.month_locks l on l.location_id=a.location_id and l.month_start=date_trunc('month',a.duty_date)::date and l.locked where not exists(select 1 from public.attendance e where e.guard_id=a.guard_id and e.duty_date=a.duty_date);
if p_preview then return jsonb_build_object('guards',(select count(*) from jsonb_populate_recordset(null::public.guards,p_backup->'guards') g where not exists(select 1 from public.guards e where e.id=g.id or e.employee_code=g.employee_code)), 'attendance',(select count(*) from jsonb_populate_recordset(null::public.attendance,p_backup->'attendance') a where not exists(select 1 from public.attendance e where e.guard_id=a.guard_id and e.duty_date=a.duty_date)), 'locked_rows',locked_rows,'contacts_in_file',jsonb_array_length(coalesce(p_backup->'guard_contact_profiles','[]'::jsonb)));end if;
if locked_rows>0 then raise exception 'Restore contains missing attendance in locked months';end if;
result:=public.restore_admin_missing(p_target,p_backup);
insert into public.guard_contact_profiles(employee_code,mobile,email,photo_webp,share_contact,share_photo)
select r.employee_code,r.mobile,r.email,r.photo_webp,false,false from jsonb_populate_recordset(null::public.guard_contact_profiles,coalesce(p_backup->'guard_contact_profiles','[]'::jsonb)) r where exists(select 1 from public.guards g where g.employee_code=r.employee_code and g.location_id=any(ids)) and not exists(select 1 from public.guards g where g.employee_code=r.employee_code and not(g.location_id=any(ids))) on conflict do nothing;
get diagnostics n=row_count;return result||jsonb_build_object('contacts',n);
end;$function$
;
revoke all on function public.mj_admin_restore_v2(uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.mj_admin_restore_v2(uuid,jsonb,boolean) to service_role;