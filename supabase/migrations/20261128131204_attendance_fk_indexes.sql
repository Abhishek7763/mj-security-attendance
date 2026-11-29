-- Cover existing composite guard references without changing data or permissions.
set local lock_timeout = '1s';
set local statement_timeout = '10s';
create index attendance_guard_location_idx on public.attendance(guard_id,location_id);
create index correction_guard_location_idx on public.correction_requests(guard_id,location_id);
