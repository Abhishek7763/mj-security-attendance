-- Empty staging only; execute as a single transaction.
do $$ begin if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r') then raise exception 'Expected empty staging'; end if; end $$;
-- 20261128032447 attendance_core
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null check(role in ('owner','supervisor','guard')), active boolean not null default true);
create table public.guards(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), rank text, joined_on date not null default current_date, left_on date check(left_on>=joined_on));
create table public.attendance(guard_id uuid references public.guards(id) on delete restrict, duty_date date not null, day_status text check(day_status in ('P','A')), night_status text check(night_status in ('P','A')), primary key(guard_id,duty_date));
create index attendance_date_idx on public.attendance(duty_date);
alter table public.profiles enable row level security;
alter table public.guards enable row level security;
alter table public.attendance enable row level security;
revoke all on public.profiles,public.guards,public.attendance from anon,authenticated;
grant select on public.profiles to authenticated;
grant select,insert,update on public.guards,public.attendance to authenticated;
create policy own_profile on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy guard_read on public.guards for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active));
create policy guard_add on public.guards for insert to authenticated with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner'));
create policy guard_edit on public.guards for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner'));
create policy attendance_read on public.attendance for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active));
create policy attendance_add on public.attendance for insert to authenticated with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role in ('owner','supervisor')));
create policy attendance_edit on public.attendance for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role in ('owner','supervisor'))) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role in ('owner','supervisor')));
create view public.daily_totals with(security_invoker=true) as select guard_id,duty_date, (coalesce(day_status='P',false) or coalesce(night_status='P',false))::int as duty,(coalesce(day_status='P',false) and coalesce(night_status='P',false))::int as ot, coalesce((day_status='P')::int,0)+coalesce((night_status='P')::int,0) as total from public.attendance;
revoke all on public.daily_totals from anon,authenticated; grant select on public.daily_totals to authenticated;

-- 20261128033235 public_register_owner_only
grant select on public.guards,public.attendance,public.daily_totals to anon;
create policy public_guard_read on public.guards for select to anon,authenticated using(true);
create policy public_attendance_read on public.attendance for select to anon,authenticated using(true);
alter policy attendance_add on public.attendance with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner'));
alter policy attendance_edit on public.attendance using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='owner'));

-- 20261128033340 attendance_audit_and_owner_limit
create unique index one_owner_only on public.profiles(role) where role='owner';
create table public.audit_logs(id bigint generated always as identity primary key, actor uuid, changed_at timestamptz not null default now(), operation text not null, before_data jsonb, after_data jsonb);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon,authenticated;
grant select on public.audit_logs to authenticated;
create policy owner_audit_read on public.audit_logs for select to authenticated using(exists(select 1 from public.profiles where id=(select auth.uid()) and active and role='owner'));
create schema if not exists private;
create function private.log_attendance() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.audit_logs(actor,operation,before_data,after_data) values(auth.uid(),TG_OP,case when TG_OP='INSERT' then null else to_jsonb(old) end,case when TG_OP='DELETE' then null else to_jsonb(new) end); return null; end $$;
revoke all on function private.log_attendance() from public,anon,authenticated;
create trigger attendance_audit after insert or update or delete on public.attendance for each row execute function private.log_attendance();

-- 20261128040412 phase3_month_lock_realtime
create table public.month_locks(month_start date primary key check(extract(day from month_start)=1), locked boolean not null default true); alter table public.month_locks enable row level security; revoke all on public.month_locks from anon,authenticated; grant select on public.month_locks to anon,authenticated; grant insert,update on public.month_locks to authenticated; create policy month_read on public.month_locks for select using(true); create policy month_owner_insert on public.month_locks for insert to authenticated with check(exists(select 1 from public.profiles where id=auth.uid() and role='owner' and active)); create policy month_owner_update on public.month_locks for update to authenticated using(exists(select 1 from public.profiles where id=auth.uid() and role='owner' and active)) with check(exists(select 1 from public.profiles where id=auth.uid() and role='owner' and active)); create function public.enforce_month_lock() returns trigger language plpgsql security invoker set search_path='' as $$ begin if exists(select 1 from public.month_locks where month_start=date_trunc('month',new.duty_date)::date and locked) then raise exception 'Attendance month is locked'; end if; if TG_OP='UPDATE' then if exists(select 1 from public.month_locks where month_start=date_trunc('month',old.duty_date)::date and locked) then raise exception 'Attendance month is locked'; end if; end if; return new; end $$; revoke execute on function public.enforce_month_lock() from public; create trigger enforce_month_lock before insert or update on public.attendance for each row execute function public.enforce_month_lock(); alter publication supabase_realtime add table public.attendance, public.month_locks;

-- 20261128053338 phase1_multilocation
create table public.companies(id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name))>0),address text,active boolean not null default true);
create table public.locations(id uuid primary key default gen_random_uuid(),company_id uuid not null references public.companies(id),name text not null check(length(trim(name))>0),address text,active boolean not null default true,day_target integer check(day_target>=0),night_target integer check(night_target>=0),unique(company_id,name));
create table public.location_memberships(user_id uuid not null references public.profiles(id),location_id uuid not null references public.locations(id),active boolean not null default true,primary key(user_id,location_id));
alter table public.profiles add column display_name text;
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('owner','supervisor','guard','super_admin','location_admin'));
create unique index single_super_admin on public.profiles((true)) where role in ('owner','super_admin');
do $$ declare c uuid; s uuid; begin insert into public.companies(name) values('Legacy register (rename pending)') returning id into c; insert into public.locations(company_id,name) values(c,'Existing register') returning id into s;
alter table public.guards add column location_id uuid references public.locations(id);
update public.guards set location_id=s;
alter table public.attendance add column location_id uuid references public.locations(id);
update public.attendance a set location_id=g.location_id from public.guards g where a.guard_id=g.id;
alter table public.month_locks add column location_id uuid references public.locations(id);
update public.month_locks set location_id=s;
alter table public.audit_logs add column location_id uuid references public.locations(id);
update public.audit_logs set location_id=s;
end $$;
alter table public.guards alter column location_id set not null;
alter table public.attendance alter column location_id set not null;
alter table public.month_locks alter column location_id set not null;
alter table public.guards add constraint guards_id_location_unique unique(id,location_id);
alter table public.attendance add constraint attendance_guard_location_fk foreign key(guard_id,location_id) references public.guards(id,location_id);
alter table public.month_locks drop constraint month_locks_pkey;
alter table public.month_locks add primary key(location_id,month_start);
create index locations_company_idx on public.locations(company_id);
create index memberships_location_idx on public.location_memberships(location_id);
create index guards_location_idx on public.guards(location_id);
create index attendance_location_date_idx on public.attendance(location_id,duty_date);
create index audit_location_idx on public.audit_logs(location_id);
alter table public.companies enable row level security;
alter table public.locations enable row level security;
alter table public.location_memberships enable row level security;
revoke all on public.companies,public.locations,public.location_memberships from anon,authenticated;
grant select on public.companies,public.locations,public.location_memberships to authenticated;
grant insert,update on public.companies,public.locations,public.location_memberships to authenticated;
create policy memberships_read on public.location_memberships for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin')));
create policy memberships_owner on public.location_memberships for all to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin'))) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin')));
create policy locations_read on public.locations for select to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role in ('owner','super_admin') or (p.role='location_admin' and locations.active and exists(select 1 from public.location_memberships m where m.user_id=p.id and m.location_id=locations.id and m.active)))));
create policy locations_owner on public.locations for all to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin'))) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin')));
create policy companies_read on public.companies for select to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role in ('owner','super_admin') or (companies.active and exists(select 1 from public.locations l where l.company_id=companies.id)))));
create policy companies_owner on public.companies for all to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin'))) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('owner','super_admin')));
do $$ declare pol record; t text; predicate text; begin
for pol in select tablename,policyname from pg_policies where schemaname='public' and tablename in ('guards','attendance','month_locks','audit_logs') loop execute format('drop policy %I on public.%I',pol.policyname,pol.tablename); end loop;
foreach t in array array['guards','attendance','month_locks','audit_logs'] loop
predicate:=format('exists(select 1 from public.locations l join public.companies c on c.id=l.company_id where l.id=%I.location_id and (c.active and l.active or exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in (''owner'',''super_admin''))))',t);
execute format('create policy location_read on public.%I for select to authenticated using (%s)',t,predicate);
if t in ('guards','attendance') then
execute format('create policy location_insert on public.%I for insert to authenticated with check (%s)',t,predicate);
execute format('create policy location_update on public.%I for update to authenticated using (%s) with check (%s)',t,predicate,predicate);
elsif t='month_locks' then
execute format('create policy owner_write on public.%I for all to authenticated using (%s and exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in (''owner'',''super_admin''))) with check (%s and exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in (''owner'',''super_admin'')))',t,predicate,predicate);
end if; end loop; end $$;
revoke all on public.guards,public.attendance,public.month_locks,public.daily_totals from anon;
grant select on public.guards,public.attendance,public.month_locks,public.daily_totals to anon;
alter view public.daily_totals set (security_invoker=true);
create or replace function public.enforce_month_lock() returns trigger language plpgsql security invoker set search_path='' as $$ begin if exists(select 1 from public.month_locks where location_id=new.location_id and month_start=date_trunc('month',new.duty_date)::date and locked) then raise exception 'Attendance month is locked'; end if; if TG_OP='UPDATE' then if old.location_id<>new.location_id or old.guard_id<>new.guard_id or old.duty_date<>new.duty_date then raise exception 'Attendance identity is immutable'; end if; end if; return new; end $$;
create function public.prevent_guard_location_change() returns trigger language plpgsql security invoker set search_path='' as $$ begin if old.location_id<>new.location_id then raise exception 'Use a historical transfer workflow'; end if; return new; end $$;
revoke execute on function public.prevent_guard_location_change() from public;
create trigger guard_location_immutable before update on public.guards for each row execute function public.prevent_guard_location_change();


-- 20261128053354 phase1_audit_location
create or replace function private.log_attendance() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.audit_logs(actor,operation,before_data,after_data,location_id) values(auth.uid(),TG_OP,case when TG_OP='INSERT' then null else to_jsonb(old) end,case when TG_OP='DELETE' then null else to_jsonb(new) end,case when TG_OP='DELETE' then old.location_id else new.location_id end); return null; end $$;
alter table public.audit_logs alter column location_id set not null;
revoke all on public.audit_logs from anon,authenticated;
grant select on public.audit_logs to authenticated;
revoke delete on public.guards,public.attendance,public.month_locks,public.companies,public.locations,public.location_memberships from authenticated;


-- 20261128054227 phase5_guard_identity_transfer
create sequence public.employee_number_seq;
alter table public.guards add column employee_code text;
update public.guards set employee_code='MJ-'||lpad(nextval('public.employee_number_seq')::text,8,'0');
alter table public.guards alter column employee_code set default ('MJ-'||lpad(nextval('public.employee_number_seq')::text,8,'0')), alter column employee_code set not null;
grant usage on sequence public.employee_number_seq to authenticated;
alter table public.guards add constraint employee_code_format check(employee_code ~ '^MJ-[0-9]{8,}$');
create unique index guard_employee_site_start on public.guards(employee_code,location_id,joined_on);
create unique index guard_employee_current on public.guards(employee_code) where left_on is null;
create function public.transfer_guard(p_guard uuid,p_destination uuid,p_date date) returns uuid language plpgsql security invoker set search_path='' as $$ declare g public.guards%rowtype; result uuid; begin
if not exists(select 1 from public.profiles where id=auth.uid() and active and role in ('owner','super_admin')) then raise exception 'Owner required'; end if;
select * into strict g from public.guards where id=p_guard for update;
if g.left_on is not null or p_date<=g.joined_on or p_destination=g.location_id or p_date<current_date then raise exception 'Invalid transfer'; end if;
if not exists(select 1 from public.locations l join public.companies c on c.id=l.company_id where l.id=p_destination and l.active and c.active) then raise exception 'Inactive destination'; end if;
if exists(select 1 from public.attendance where guard_id=g.id and duty_date>=p_date) then raise exception 'Attendance exists on or after transfer date'; end if;
update public.guards set left_on=p_date-1 where id=g.id;
insert into public.guards(name,rank,joined_on,location_id,employee_code) values(g.name,g.rank,p_date,p_destination,g.employee_code) returning id into result;
return result; end $$;
revoke execute on function public.transfer_guard(uuid,uuid,date) from public,anon;
grant execute on function public.transfer_guard(uuid,uuid,date) to authenticated;
create function public.validate_guard_attendance_dates() returns trigger language plpgsql security invoker set search_path='' as $$ declare g public.guards%rowtype; begin select * into strict g from public.guards where id=new.guard_id for share; if new.duty_date<g.joined_on or (g.left_on is not null and new.duty_date>g.left_on) then raise exception 'Outside guard assignment dates'; end if; return new; end $$;
revoke execute on function public.validate_guard_attendance_dates() from public;
create trigger validate_guard_attendance_dates before insert or update on public.attendance for each row execute function public.validate_guard_attendance_dates();


-- 20261128054352 phase6_viewer_links
create table public.viewer_links(location_id uuid primary key references public.locations(id),token_hash text unique not null,pin_hash text,active boolean not null default true,failures integer not null default 0,blocked_until timestamptz);
alter table public.viewer_links enable row level security;
revoke all on public.viewer_links from public,anon,authenticated;
grant select,insert,update on public.viewer_links to service_role;
create function public.viewer_pin_attempt(p_hash text,p_ok boolean) returns boolean language plpgsql security invoker set search_path='' as $$ declare v public.viewer_links%rowtype; begin select * into v from public.viewer_links where token_hash=p_hash and active for update; if not found or v.blocked_until>now() then return false; end if; if p_ok then update public.viewer_links set failures=0,blocked_until=null where token_hash=p_hash; return true; end if; update public.viewer_links set failures=case when v.failures>=4 then 0 else v.failures+1 end,blocked_until=case when v.failures>=4 then now()+interval '15 minutes' else null end where token_hash=p_hash; return false; end $$;
revoke execute on function public.viewer_pin_attempt(text,boolean) from public,anon,authenticated;
grant execute on function public.viewer_pin_attempt(text,boolean) to service_role;

-- 20261128054503 phase7_corrections
create table public.correction_requests(id uuid primary key default gen_random_uuid(),location_id uuid not null references public.locations(id),guard_id uuid not null,duty_date date not null,message text not null check(length(message) between 1 and 1000),status text not null default 'pending' check(status in ('pending','resolved','rejected')),created_at timestamptz not null default now(),created_by uuid default auth.uid(),foreign key(guard_id,location_id) references public.guards(id,location_id));
alter table public.correction_requests enable row level security;
revoke all on public.correction_requests from public,anon,authenticated;
grant select,insert on public.correction_requests to authenticated;
grant update(status) on public.correction_requests to authenticated;
create policy correction_read on public.correction_requests for select to authenticated using(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create policy correction_insert on public.correction_requests for insert to authenticated with check(created_by=auth.uid() and status='pending' and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create policy correction_update on public.correction_requests for update to authenticated using(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id)) with check(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create index correction_location_status on public.correction_requests(location_id,status,created_at);


-- 20261128054628 phase8_guard_integrity
revoke all on public.guards,public.attendance,public.month_locks,public.daily_totals from anon;
create function public.guard_identity_protect() returns trigger language plpgsql security invoker set search_path='' as $$ begin if new.employee_code<>old.employee_code or new.id<>old.id then raise exception 'Employee identity is immutable'; end if; if exists(select 1 from public.attendance a where a.guard_id=old.id and (a.duty_date<new.joined_on or (new.left_on is not null and a.duty_date>new.left_on))) then raise exception 'Assignment dates would exclude recorded attendance'; end if; return new; end $$;
revoke execute on function public.guard_identity_protect() from public;
create trigger guard_identity_protect before update on public.guards for each row execute function public.guard_identity_protect();


-- 20261128055215 admin_username_permissions
alter table public.profiles add column username text unique;
alter table public.location_memberships add column can_attendance boolean not null default true,add column can_guards boolean not null default true,add column can_corrections boolean not null default true;
create function public.can_manage_site(s uuid,k text) returns boolean language sql stable security invoker set search_path='' as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role in ('owner','super_admin') or (p.role='location_admin' and exists(select 1 from public.location_memberships m where m.user_id=p.id and m.location_id=s and m.active and case k when 'attendance' then m.can_attendance when 'guards' then m.can_guards when 'corrections' then m.can_corrections else false end)))) $$;
revoke execute on function public.can_manage_site(uuid,text) from public,anon;
grant execute on function public.can_manage_site(uuid,text) to authenticated;
create policy guard_permission_insert on public.guards as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'guards'));
create policy guard_permission_update on public.guards as restrictive for update to authenticated using(public.can_manage_site(location_id,'guards')) with check(public.can_manage_site(location_id,'guards'));
create policy attendance_permission_insert on public.attendance as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'attendance'));
create policy attendance_permission_update on public.attendance as restrictive for update to authenticated using(public.can_manage_site(location_id,'attendance')) with check(public.can_manage_site(location_id,'attendance'));
create policy correction_permission_insert on public.correction_requests as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'corrections'));
create policy correction_permission_update on public.correction_requests as restrictive for update to authenticated using(public.can_manage_site(location_id,'corrections')) with check(public.can_manage_site(location_id,'corrections'));
create function public.assign_admin_sites(p_id uuid,p_sites uuid[],p_att boolean,p_guards boolean,p_corr boolean) returns void language plpgsql security invoker set search_path='' as $$ begin
if not exists(select 1 from public.profiles where id=p_id and role='location_admin') then raise exception 'Invalid admin'; end if;
if cardinality(p_sites)<1 or cardinality(p_sites)>100 or (select count(*) from public.locations l join public.companies c on c.id=l.company_id where l.id=any(p_sites) and l.active and c.active)<>cardinality(p_sites) then raise exception 'Invalid sites'; end if;
update public.location_memberships set active=false where user_id=p_id;
insert into public.location_memberships(user_id,location_id,active,can_attendance,can_guards,can_corrections) select p_id,s,true,p_att,p_guards,p_corr from unnest(p_sites) s on conflict(user_id,location_id) do update set active=true,can_attendance=excluded.can_attendance,can_guards=excluded.can_guards,can_corrections=excluded.can_corrections;
end $$;
revoke execute on function public.assign_admin_sites(uuid,uuid[],boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.assign_admin_sites(uuid,uuid[],boolean,boolean,boolean) to service_role;

-- 20261128061347 business_backup_reset
create function public.business_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$ select jsonb_build_object('companies',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.companies t),'locations',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.locations t),'guards',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.guards t),'attendance',(select coalesce(jsonb_agg(to_jsonb(t) order by guard_id,duty_date),'[]') from public.attendance t),'profiles',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.profiles t),'memberships',(select coalesce(jsonb_agg(to_jsonb(t) order by user_id,location_id),'[]') from public.location_memberships t),'month_locks',(select coalesce(jsonb_agg(to_jsonb(t) order by location_id,month_start),'[]') from public.month_locks t),'audit_logs',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.audit_logs t),'corrections',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.correction_requests t)) $$;
revoke execute on function public.business_snapshot() from public,anon,authenticated;
grant execute on function public.business_snapshot() to service_role;
create function public.reset_business(p_owner uuid,p_digest text) returns void language plpgsql security invoker set search_path='' as $$ begin
lock table public.companies,public.locations,public.guards,public.attendance,public.profiles,public.location_memberships,public.month_locks,public.audit_logs,public.correction_requests,public.viewer_links in access exclusive mode;
if not exists(select 1 from public.profiles where id=p_owner and active and role='super_admin') then raise exception 'Owner required'; end if;
if md5(public.business_snapshot()::text) is distinct from p_digest then raise exception 'Data changed; download a fresh backup'; end if;
delete from public.correction_requests; delete from public.viewer_links; delete from public.attendance; delete from public.audit_logs; delete from public.month_locks; delete from public.guards; delete from public.location_memberships; delete from public.locations; delete from public.companies; update public.profiles set active=false where id<>p_owner;
end $$;
revoke execute on function public.reset_business(uuid,text) from public,anon,authenticated;
grant execute on function public.reset_business(uuid,text) to service_role;
create function public.backup_business() returns jsonb language sql stable security invoker set search_path='' as $$ select jsonb_build_object('data',s,'digest',md5(s::text)) from (select public.business_snapshot() s) x $$;
revoke execute on function public.backup_business() from public,anon,authenticated;
grant execute on function public.backup_business() to service_role;

-- 20261128064541 restore_backend_service_grants
grant select,insert,update,delete on public.profiles,public.location_memberships,public.companies,public.locations,public.guards,public.attendance,public.month_locks,public.audit_logs,public.correction_requests,public.viewer_links to service_role;

-- 20261128092721 overtime_direction
-- Apply before deploying the new frontend and viewer function.
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS ot_shift text NOT NULL DEFAULT 'night' CHECK (ot_shift IN ('day','night'));
-- Existing dual-present records retain the historical night OT convention.

NOTIFY pgrst, 'reload schema';

-- 20261128130516 attendance_compare_and_swap
-- Additive, invoker-rights API. Existing permissions and records are preserved.
create function public.save_attendance_changes(p_location uuid, p_changes jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  item record;
  written integer;
begin
  if (select auth.uid()) is null or not public.can_manage_site(p_location, 'attendance')
     or not exists (
       select 1 from public.locations l join public.companies c on c.id = l.company_id
       where l.id = p_location and l.active and c.active
     ) then
    raise exception using errcode = '42501', message = 'Attendance access required';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) = 0 then
    raise exception 'Attendance changes required';
  end if;
  if exists (select 1 from jsonb_array_elements(p_changes) x
    group by (x->>'guard_id')::uuid,(x->>'duty_date')::date having count(*) > 1) then
    raise exception 'Duplicate guard and duty date';
  end if;
  -- Stable order keeps overlapping bulk updates from taking locks in reverse order.
  for item in select * from jsonb_to_recordset(p_changes) as v(
    guard_id uuid, duty_date date, expected jsonb, day_status text, night_status text, ot_shift text
  ) order by guard_id, duty_date loop
    if jsonb_typeof(item.expected) is distinct from 'object'
       or not (item.expected ?& array['day_status','night_status','ot_shift'])
       or item.day_status not in ('P','A') or item.night_status not in ('P','A')
       or coalesce(item.ot_shift,'') not in ('day','night')
       or not exists (select 1 from public.guards g where g.id = item.guard_id and g.location_id = p_location
         and item.duty_date >= g.joined_on and (g.left_on is null or item.duty_date <= g.left_on)) then
      raise exception 'Invalid attendance change';
    end if;
    update public.attendance a set day_status = item.day_status, night_status = item.night_status,
      ot_shift = case when item.day_status='P' and item.night_status='P' then item.ot_shift else 'night' end
    where a.location_id = p_location and a.guard_id = item.guard_id and a.duty_date = item.duty_date
      and a.day_status is not distinct from (item.expected->>'day_status')
      and a.night_status is not distinct from (item.expected->>'night_status')
      and (a.day_status is distinct from 'P' or a.night_status is distinct from 'P' or a.ot_shift = item.expected->>'ot_shift');
    get diagnostics written = row_count;
    if written = 0 and item.expected->>'day_status' is null and item.expected->>'night_status' is null then
      insert into public.attendance(location_id,guard_id,duty_date,day_status,night_status,ot_shift)
        values (p_location,item.guard_id,item.duty_date,item.day_status,item.night_status,
          case when item.day_status='P' and item.night_status='P' then item.ot_shift else 'night' end)
        on conflict(guard_id,duty_date) do nothing;
      get diagnostics written = row_count;
    end if;
    if written <> 1 then
      raise exception using errcode = '40001', message = 'Attendance changed. Refresh and review your edit.';
    end if;
  end loop;
end $$;
revoke all on function public.save_attendance_changes(uuid,jsonb) from public, anon;
grant execute on function public.save_attendance_changes(uuid,jsonb) to authenticated;


-- 20261128131204 attendance_fk_indexes
-- Cover existing composite guard references without changing data or permissions.
set local lock_timeout = '1s';
set local statement_timeout = '10s';
create index attendance_guard_location_idx on public.attendance(guard_id,location_id);
create index correction_guard_location_idx on public.correction_requests(guard_id,location_id);

-- Read-only acceptance gate. Run on staging after schema installation.
-- No application rows are read or modified.
do $$
declare
  t text;
  rel oid;
  secured boolean;
begin
  foreach t in array array['attendance','audit_logs','companies','correction_requests','guards','location_memberships','locations','month_locks','profiles','viewer_links'] loop
    select c.oid,c.relrowsecurity into rel,secured
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relkind='r';
    if rel is null or secured is distinct from true then
      raise exception 'Missing table or RLS disabled: %',t;
    end if;
    if has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception 'Unexpected anonymous table privilege: %',t;
    end if;
    if exists(select 1 from pg_attribute a where a.attrelid=rel and a.attnum>0 and not a.attisdropped and has_column_privilege('anon',rel,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')) then
      raise exception 'Unexpected anonymous column privilege: %',t;
    end if;
  end loop;
  if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_attendance_changes' and not p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE')) then
    raise exception 'Atomic attendance RPC missing or incorrectly granted';
  end if;
  foreach t in array array['attendance','month_locks'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      raise exception 'Realtime publication missing: %',t;
    end if;
  end loop;
  raise notice 'Catalog gate passed; hosted Auth and WebSocket tests still required.';
end $$;

-- Catalog parity: production column absent from historical migrations.
alter table public.locations add column public_attendance boolean not null default false;

-- Match production view privileges.
revoke select,insert,update,delete on public.daily_totals from service_role;
