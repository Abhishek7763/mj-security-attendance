-- Reproducible production duty request migration.
alter table public.correction_requests add column if not exists requested_mark text check(requested_mark in ('day','night','day_ot','night_ot','absent','clear')), add column if not exists expected_state jsonb, add column if not exists approved_mark text check(approved_mark in ('day','night','day_ot','night_ot','absent','clear'));
create unique index if not exists mj_pending_structured_request on public.correction_requests(guard_id,duty_date) where status='pending' and requested_mark is not null;
create table if not exists private.mj_guard_request_pin(guard_id uuid primary key references public.guards(id) on delete cascade,pin_hash text not null,failures integer not null default 0,blocked_until timestamptz,window_start timestamptz not null default now(),calls integer not null default 0);
alter table private.mj_guard_request_pin enable row level security;
revoke all on private.mj_guard_request_pin from public,anon,authenticated;
create policy mj_correction_scope_read on public.correction_requests as restrictive for select to authenticated using(public.can_manage_site(location_id,'corrections'));
create policy mj_correction_scope_insert on public.correction_requests as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'corrections') and status='pending' and requested_mark is null and expected_state is null);
create policy mj_correction_scope_update on public.correction_requests as restrictive for update to authenticated using(public.can_manage_site(location_id,'corrections')) with check(public.can_manage_site(location_id,'corrections'));
CREATE OR REPLACE FUNCTION private.mj_set_request_pin(p_guard uuid, p_pin text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare loc uuid;
begin
 select g.location_id into loc from public.guards g join public.locations l on l.id=g.location_id join public.companies c on c.id=l.company_id where g.id=p_guard and g.archived_at is null and l.active and c.active;
 if loc is null or not public.can_manage_site(loc,'guards') or auth.uid() is null then raise exception 'Guard management access required' using errcode='42501'; end if;
 if p_pin is null or p_pin !~ '^[0-9]{8}$' then raise exception 'Use an eight digit request PIN'; end if;
 insert into private.mj_guard_request_pin(guard_id,pin_hash) values(p_guard,extensions.crypt(p_pin,extensions.gen_salt('bf',10))) on conflict(guard_id) do update set pin_hash=excluded.pin_hash,failures=0,blocked_until=null,window_start=now(),calls=0;
end $function$
;
CREATE OR REPLACE FUNCTION public.mj_set_request_pin(p_guard uuid, p_pin text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.mj_set_request_pin(p_guard,p_pin) $function$
;
CREATE OR REPLACE FUNCTION public.mj_guard_duty_request(p_site uuid, p_guard uuid, p_pin text, p_month date, p_changes jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare secret private.mj_guard_request_pin%rowtype; g public.guards%rowtype; item record; existing public.attendance%rowtype; expected jsonb; today date:=(now() at time zone 'Asia/Kolkata')::date; n integer:=0; history jsonb;
begin
 if p_month is null or extract(day from p_month)<>1 or p_month>date_trunc('month',today)::date or p_month<date '2000-01-01' or p_pin is null or p_pin !~ '^[0-9]{8}$' then return jsonb_build_object('ok',false,'error','Invalid request or PIN'); end if;
 select a.* into g from public.guards a join public.locations l on l.id=a.location_id join public.companies c on c.id=l.company_id where a.id=p_guard and a.location_id=p_site and a.archived_at is null and l.active and c.active and l.public_attendance;
 if not found then return jsonb_build_object('ok',false,'error','Request unavailable'); end if;
 select * into secret from private.mj_guard_request_pin where guard_id=p_guard for update;
 if not found then return jsonb_build_object('ok',false,'error','Ask your admin for your personal Request PIN'); end if;
 if secret.blocked_until>now() then return jsonb_build_object('ok',false,'error','Too many attempts. Try again in 15 minutes'); end if;
 if secret.blocked_until is not null then secret.failures:=0; end if;
 if secret.window_start<now()-interval '1 day' then secret.window_start:=now();secret.calls:=0; end if;
 if secret.calls>=100 then return jsonb_build_object('ok',false,'error','Daily request limit reached'); end if;
 if extensions.crypt(p_pin,secret.pin_hash) is distinct from secret.pin_hash then
  update private.mj_guard_request_pin set failures=secret.failures+1,blocked_until=case when secret.failures+1>=5 then now()+interval '15 minutes' else null end,window_start=secret.window_start,calls=secret.calls+1 where guard_id=p_guard;
  return jsonb_build_object('ok',false,'error','Incorrect Request PIN');
 end if;
 update private.mj_guard_request_pin set failures=0,blocked_until=null,window_start=secret.window_start,calls=secret.calls+1 where guard_id=p_guard;
 if p_changes is not null then
  if jsonb_typeof(p_changes) is distinct from 'array' then raise exception 'Invalid changes'; end if;
  if jsonb_array_length(p_changes) not between 1 and 31 or octet_length(p_changes::text)>12000 then raise exception 'Select 1–31 dates'; end if;
  if exists(select 1 from public.month_locks where location_id=p_site and month_start=p_month and locked) then raise exception 'Month locked. Contact your admin'; end if;
  if exists(select 1 from jsonb_to_recordset(p_changes) as v(duty_date date,mark text) group by duty_date having count(*)>1) then raise exception 'Duplicate date'; end if;
  for item in select * from jsonb_to_recordset(p_changes) as v(duty_date date,mark text) order by duty_date loop
   if item.duty_date is null or item.mark is null or item.mark not in ('day','night','day_ot','night_ot','absent','clear') or item.duty_date<p_month or item.duty_date>=p_month+interval '1 month' or item.duty_date>today or item.duty_date<g.joined_on or (g.left_on is not null and item.duty_date>g.left_on) then raise exception 'Invalid date or duty type'; end if;
   select * into existing from public.attendance where guard_id=p_guard and location_id=p_site and duty_date=item.duty_date;
   expected:=jsonb_build_object('day_status',existing.day_status,'night_status',existing.night_status,'ot_shift',coalesce(existing.ot_shift,'night'));
   insert into public.correction_requests(location_id,guard_id,duty_date,message,requested_mark,expected_state,created_by)
    values(p_site,p_guard,item.duty_date,'Guard duty correction: '||item.mark,item.mark,expected,null)
    on conflict(guard_id,duty_date) where status='pending' and requested_mark is not null do nothing;
   if not found then raise exception 'A pending request already exists for %',item.duty_date; end if;
   n:=n+1;
  end loop;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',r.duty_date,'mark',r.requested_mark,'status',r.status,'approved_mark',r.approved_mark) order by r.created_at desc),'[]'::jsonb) into history from (select duty_date,requested_mark,status,created_at,approved_mark from public.correction_requests where guard_id=p_guard and location_id=p_site and requested_mark is not null and duty_date>=p_month and duty_date<p_month+interval '1 month' order by created_at desc limit 100) r;
 return jsonb_build_object('ok',true,'submitted',n,'history',history);
end $function$
;
CREATE OR REPLACE FUNCTION public.mj_review_duty_request(p_request uuid, p_approve boolean, p_mark text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r public.correction_requests%rowtype; mark text; ds text; ns text; ots text:='night'; today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
 select * into r from public.correction_requests where id=p_request for update;
 if not found or r.status<>'pending' or r.requested_mark is null or p_approve is null or not public.can_manage_site(r.location_id,'corrections') then raise exception 'Pending request or correction access required'; end if;
 if p_approve then
  if not public.can_manage_site(r.location_id,'attendance') then raise exception 'Attendance permission required'; end if;
  if r.duty_date>today or exists(select 1 from public.month_locks where location_id=r.location_id and month_start=date_trunc('month',r.duty_date)::date and locked) then raise exception 'Future or locked date'; end if;
  mark:=coalesce(p_mark,r.requested_mark);
  case mark when 'day' then ds:='P'; when 'night' then ns:='P'; when 'day_ot' then ds:='P';ns:='P'; when 'night_ot' then ds:='P';ns:='P';ots:='day'; when 'absent' then ds:='A';ns:='A'; when 'clear' then ds:=null;ns:=null; else raise exception 'Invalid duty type'; end case;
  perform public.save_attendance_changes(r.location_id,jsonb_build_array(jsonb_build_object('guard_id',r.guard_id,'duty_date',r.duty_date,'day_status',ds,'night_status',ns,'ot_shift',ots,'expected',r.expected_state)));
 end if;
 update public.correction_requests set status=case when p_approve then 'resolved' else 'rejected' end,approved_mark=case when p_approve then mark else null end where id=p_request and status='pending';
 if not found then raise exception 'Request already reviewed'; end if;
end $function$
;
revoke all on function private.mj_set_request_pin(uuid,text),public.mj_set_request_pin(uuid,text),public.mj_guard_duty_request(uuid,uuid,text,date,jsonb),public.mj_review_duty_request(uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.mj_set_request_pin(uuid,text),public.mj_set_request_pin(uuid,text),public.mj_review_duty_request(uuid,boolean,text) to authenticated;
grant execute on function public.mj_guard_duty_request(uuid,uuid,text,date,jsonb) to anon,authenticated;
