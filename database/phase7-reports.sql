create table public.correction_requests(id uuid primary key default gen_random_uuid(),location_id uuid not null references public.locations(id),guard_id uuid not null,duty_date date not null,message text not null check(length(message) between 1 and 1000),status text not null default 'pending' check(status in ('pending','resolved','rejected')),created_at timestamptz not null default now(),created_by uuid default auth.uid(),foreign key(guard_id,location_id) references public.guards(id,location_id));
alter table public.correction_requests enable row level security;
revoke all on public.correction_requests from public,anon,authenticated;
grant select,insert on public.correction_requests to authenticated;
grant update(status) on public.correction_requests to authenticated;
create policy correction_read on public.correction_requests for select to authenticated using(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create policy correction_insert on public.correction_requests for insert to authenticated with check(created_by=auth.uid() and status='pending' and exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create policy correction_update on public.correction_requests for update to authenticated using(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id)) with check(exists(select 1 from public.guards g where g.id=guard_id and g.location_id=correction_requests.location_id));
create index correction_location_status on public.correction_requests(location_id,status,created_at);
