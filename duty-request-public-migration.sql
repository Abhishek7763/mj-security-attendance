alter table public.correction_requests add column if not exists request_batch uuid;
create index if not exists mj_request_site_created on public.correction_requests(location_id,created_at) where requested_mark is not null;
CREATE OR REPLACE FUNCTION private.mj_submit_public_duty_request(p_site uuid, p_guard uuid, p_month date, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g public.guards%rowtype; item record; existing public.attendance%rowtype; expected jsonb; today date:=(now() at time zone 'Asia/Kolkata')::date; batch uuid:=gen_random_uuid(); n integer:=0;
begin
 if p_month is null or extract(day from p_month)<>1 or p_month>date_trunc('month',today)::date or p_month<date '2000-01-01' then raise exception 'Invalid month'; end if;
 if jsonb_typeof(p_changes) is distinct from 'array' then raise exception 'Select dates first'; end if;
 if jsonb_array_length(p_changes) not between 1 and 31 or octet_length(p_changes::text)>16000 then raise exception 'Select 1–31 dates'; end if;
 select a.* into g from public.guards a join public.locations l on l.id=a.location_id join public.companies c on c.id=l.company_id where a.id=p_guard and a.location_id=p_site and a.archived_at is null and l.active and c.active and l.public_attendance;
 if not found then raise exception 'Request unavailable'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_site::text,9201));
 if (select count(*) from public.correction_requests where location_id=p_site and requested_mark is not null and created_at>now()-interval '1 day')+jsonb_array_length(p_changes)>1000 then raise exception 'Location request limit reached. Contact Admin'; end if;
 if (select count(*) from public.correction_requests where location_id=p_site and guard_id=p_guard and requested_mark is not null and created_at>now()-interval '1 day')+jsonb_array_length(p_changes)>62 then raise exception 'Daily request limit reached for this guard'; end if;
 if exists(select 1 from public.month_locks where location_id=p_site and month_start=p_month and locked) then raise exception 'Month locked. Contact your admin'; end if;
 if exists(select 1 from jsonb_to_recordset(p_changes) as v(duty_date date,mark text) group by duty_date having count(*)>1) then raise exception 'Duplicate date'; end if;
 for item in select * from jsonb_to_recordset(p_changes) as v(duty_date date,mark text,expected jsonb) order by duty_date loop
  if item.duty_date is null or item.mark is null or item.mark not in ('day','night','day_ot','night_ot','absent','clear') or item.duty_date<p_month or item.duty_date>=p_month+interval '1 month' or item.duty_date>today or item.duty_date<g.joined_on or (g.left_on is not null and item.duty_date>g.left_on) then raise exception 'Invalid date or duty type'; end if;
  select * into existing from public.attendance where guard_id=p_guard and location_id=p_site and duty_date=item.duty_date;
  expected:=jsonb_build_object('day_status',existing.day_status,'night_status',existing.night_status,'ot_shift',case when existing.day_status='P' and existing.night_status='P' then coalesce(existing.ot_shift,'night') else 'night' end);
  if item.expected is distinct from expected then raise exception 'Attendance changed for %. Refresh and review.',item.duty_date using errcode='40001'; end if;
  if (item.mark='day' and existing.day_status='P' and existing.night_status is null) or (item.mark='night' and existing.night_status='P' and existing.day_status is null) or (item.mark='day_ot' and existing.day_status='P' and existing.night_status='P' and coalesce(existing.ot_shift,'night')='night') or (item.mark='night_ot' and existing.day_status='P' and existing.night_status='P' and existing.ot_shift='day') or (item.mark='absent' and existing.day_status='A' and existing.night_status='A') or (item.mark='clear' and existing.day_status is null and existing.night_status is null) then continue; end if;
  insert into public.correction_requests(location_id,guard_id,duty_date,message,requested_mark,expected_state,created_by,request_batch) values(p_site,p_guard,item.duty_date,'Public duty correction (unverified sender): '||item.mark,item.mark,expected,null,batch) on conflict(guard_id,duty_date) where status='pending' and requested_mark is not null do nothing;
  if not found then raise exception 'A pending request already exists for %',item.duty_date; end if;
  n:=n+1;
 end loop;
 if n=0 then raise exception 'No attendance changes selected'; end if;
 return jsonb_build_object('ok',true,'submitted',n,'batch',batch);
end $function$
;
CREATE OR REPLACE FUNCTION public.mj_submit_public_duty_request(p_site uuid, p_guard uuid, p_month date, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.mj_submit_public_duty_request(p_site,p_guard,p_month,p_changes) $function$
;
CREATE OR REPLACE FUNCTION public.mj_review_duty_batch(p_batch uuid, p_approve boolean, p_changes jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item record; n integer:=0;
begin
 if p_batch is null or p_approve is null or jsonb_typeof(p_changes) is distinct from 'array' then raise exception 'Invalid review'; end if;
 if jsonb_array_length(p_changes) not between 1 and 31 then raise exception 'Select 1–31 requests'; end if;
 if exists(select 1 from jsonb_to_recordset(p_changes) as v(id uuid,mark text) group by id having count(*)>1) then raise exception 'Duplicate request'; end if;
 for item in select v.id,v.mark from jsonb_to_recordset(p_changes) as v(id uuid,mark text) left join public.correction_requests r on r.id=v.id order by r.duty_date,v.id loop
  if not exists(select 1 from public.correction_requests r where r.id=item.id and r.request_batch=p_batch and r.status='pending' and r.requested_mark is not null) then raise exception 'Request already reviewed or unavailable'; end if;
  perform public.mj_review_duty_request(item.id,p_approve,item.mark); n:=n+1;
 end loop;
 return n;
end $function$
;
revoke all on function private.mj_submit_public_duty_request(uuid,uuid,date,jsonb),public.mj_submit_public_duty_request(uuid,uuid,date,jsonb),public.mj_review_duty_batch(uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function private.mj_submit_public_duty_request(uuid,uuid,date,jsonb),public.mj_submit_public_duty_request(uuid,uuid,date,jsonb) to anon,authenticated;
grant execute on function public.mj_review_duty_batch(uuid,boolean,jsonb) to authenticated;
