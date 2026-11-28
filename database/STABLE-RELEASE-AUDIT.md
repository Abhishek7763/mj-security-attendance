# v1.0.0 release gate

Status: NOT APPROVED for stable release.

Verified 2026-11-28: four frontend modules parse; ten public tables have RLS enabled and no direct anonymous read/write grants; attendance totals 3 normal duties, 1 OT. Public refresh avoids unchanged register redraws and retains same-scope data only on network failure.

Open gates: authenticated cross-company isolation tests, login and write browser E2E, backup restore rehearsal, leaked password protection, mobile regression tests. Performance advisor flags two missing FK indexes and RLS initialization overhead. Do not tag stable until verified. Existing business data unchanged by audit.
