# Production verification — Build 36

Reviewed revision 1038602e2ce819bee4d7bcf4b1633107786043b7.

- All 10 public tables have RLS enabled; anon has no direct SELECT or INSERT/UPDATE/DELETE privileges.
- Guard deletion RPC executable only by service_role among checked API roles. Preview denies anon and checks active super_admin in function body.
- Advisor: viewer_links intentionally has no policies; preview SECURITY DEFINER warning reviewed; leaked password protection disabled, not changed.
- Vercel combined status for Build 35: success.
- app.js: syntax passed
- attendance-pdf.js: syntax passed
- Autosave ID count: 1

Not verified: actual hosted authenticated browser sessions, PDF rendering, offline recovery, private encrypted backup and hosted restore. No stable release tag. No production database changes.
