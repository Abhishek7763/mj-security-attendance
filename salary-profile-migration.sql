-- Production migration applied as mj_profile_salary_estimates on 2026-12-11.
create table public.mj_salary_rates (location_id uuid not null references public.locations(id) on delete cascade,effective_month date not null check(extract(day from effective_month)=1),duty_rate numeric(12,2) not null default 550 check(duty_rate between 0 and 100000),ot_rate numeric(12,2) not null default 550 check(ot_rate between 0 and 100000),food_mode text not null default 'monthly' check(food_mode in ('monthly','daily')),food_rate numeric(12,2) not null default 3000 check(food_rate between 0 and 100000),primary key(location_id,effective_month));
create table public.mj_salary_deductions (location_id uuid not null references public.locations(id) on delete cascade,guard_id uuid not null references public.guards(id) on delete cascade,salary_month date not null check(extract(day from salary_month)=1),items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array' and jsonb_array_length(items)<=50 and octet_length(items::text)<=12000),primary key(location_id,guard_id,salary_month));
alter table public.mj_salary_rates enable row level security;
alter table public.mj_salary_deductions enable row level security;
create function private.mj_salary_public_location(s uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.locations l join public.companies c on c.id=l.company_id where l.id=s and l.active and c.active and l.public_attendance) $$;
revoke all on function private.mj_salary_public_location(uuid) from public;
grant execute on function private.mj_salary_public_location(uuid) to anon, authenticated;
revoke all on public.mj_salary_rates,public.mj_salary_deductions from anon,authenticated;
grant select on public.mj_salary_rates to anon,authenticated;
grant insert,update on public.mj_salary_rates to authenticated;
grant select,insert,update on public.mj_salary_deductions to authenticated;
create policy salary_rates_public on public.mj_salary_rates for select to anon,authenticated using (private.mj_salary_public_location(location_id));
create policy salary_rates_admin_read on public.mj_salary_rates for select to authenticated using (public.can_manage_site(location_id,'guards'));
create policy salary_rates_admin_insert on public.mj_salary_rates for insert to authenticated with check (public.can_manage_site(location_id,'guards'));
create policy salary_rates_admin_update on public.mj_salary_rates for update to authenticated using (public.can_manage_site(location_id,'guards')) with check (public.can_manage_site(location_id,'guards'));
create policy salary_deductions_read on public.mj_salary_deductions for select to authenticated using (public.can_manage_site(location_id,'guards') and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=mj_salary_deductions.location_id));
create policy salary_deductions_insert on public.mj_salary_deductions for insert to authenticated with check (public.can_manage_site(location_id,'guards') and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=mj_salary_deductions.location_id));
create policy salary_deductions_update on public.mj_salary_deductions for update to authenticated using (public.can_manage_site(location_id,'guards') and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=mj_salary_deductions.location_id)) with check (public.can_manage_site(location_id,'guards') and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=mj_salary_deductions.location_id));