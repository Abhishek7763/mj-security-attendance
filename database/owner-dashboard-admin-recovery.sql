CREATE OR REPLACE FUNCTION public.owner_dashboard_summary(p_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select jsonb_build_object('sites',coalesce((select jsonb_agg(to_jsonb(x) order by x.company,x.plant) from (
select l.id,c.name company,l.name plant,l.day_target,l.night_target,l.public_attendance,
(select count(*) from public.guards g where g.location_id=l.id and g.joined_on<=p_date and (g.left_on is null or g.left_on>=p_date)) guards,
(select count(*) from public.attendance a where a.location_id=l.id and a.duty_date=p_date and a.day_status='P') day_present,
(select count(*) from public.attendance a where a.location_id=l.id and a.duty_date=p_date and a.night_status='P') night_present,
(select count(*) from public.attendance a where a.location_id=l.id and a.duty_date=p_date and a.day_status='P' and a.night_status='P') overtime,
(select max(changed_at) from public.audit_logs a where a.location_id=l.id) last_activity
from public.locations l join public.companies c on c.id=l.company_id where l.active and c.active) x),'[]'::jsonb),
'activity',coalesce((select jsonb_agg(to_jsonb(x) order by x.changed_at desc) from (select a.location_id,a.changed_at,a.operation,coalesce(p.display_name,'System / former admin') actor,c.name company,l.name plant from public.audit_logs a join public.locations l on l.id=a.location_id join public.companies c on c.id=l.company_id left join public.profiles p on p.id=a.actor order by a.changed_at desc limit 30)x),'[]'::jsonb))
$function$
;
CREATE OR REPLACE FUNCTION public.replace_location_admin(p_old uuid, p_new uuid, p_name text, p_username text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
if p_old=p_new or not exists(select 1 from public.profiles where id=p_old and role='location_admin' and active for update) or not exists(select 1 from public.location_memberships where user_id=p_old and active) then raise exception 'Invalid old admin';end if;
if exists(select 1 from public.location_memberships m join public.locations l on l.id=m.location_id join public.companies c on c.id=l.company_id where m.user_id=p_old and m.active and not(l.active and c.active)) then raise exception 'Inactive assigned location';end if;
insert into public.profiles(id,display_name,username,role,active) values(p_new,p_name,p_username,'location_admin',false);
insert into public.location_memberships(user_id,location_id,active,can_attendance,can_guards,can_corrections) select p_new,location_id,true,can_attendance,can_guards,can_corrections from public.location_memberships where user_id=p_old and active;
update public.profiles set active=false where id=p_old;
update public.location_memberships set active=false where user_id=p_old;
update public.profiles set active=true where id=p_new;
end;$function$
;
CREATE OR REPLACE FUNCTION public.revoke_location_admin_sessions(p_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
if not exists(select 1 from public.profiles where id=p_id and role='location_admin') then raise exception 'Invalid admin';end if;
update auth.refresh_tokens set revoked=true where session_id in (select id from auth.sessions where user_id=p_id);
delete from auth.sessions where user_id=p_id;
get diagnostics n=row_count;return n;
end;$function$
;
revoke all on function public.owner_dashboard_summary(date),public.replace_location_admin(uuid,uuid,text,text),public.revoke_location_admin_sessions(uuid) from public,anon,authenticated;
grant execute on function public.owner_dashboard_summary(date),public.replace_location_admin(uuid,uuid,text,text),public.revoke_location_admin_sessions(uuid) to service_role;