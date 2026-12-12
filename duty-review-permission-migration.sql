-- Build 93: allow the existing scoped reviewer to write the approved duty column.
grant update (approved_mark) on public.correction_requests to authenticated;
revoke update (approved_mark) on public.correction_requests from anon,public;
