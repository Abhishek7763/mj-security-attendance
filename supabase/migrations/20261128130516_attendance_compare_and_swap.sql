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
