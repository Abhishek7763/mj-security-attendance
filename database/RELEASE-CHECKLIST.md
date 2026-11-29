# v1.0.0 acceptance checklist

- [x] Run attendance/OT, shift target, browser and direct-PDF regressions against the integrated frontend.
- [x] Verify account location caching, unsaved draft protection and current-month reopening.
- [x] Test atomic conflicts, rollback, RLS isolation, PIN lockout and month locks with synthetic PostgreSQL records.
- [x] Restore an encrypted synthetic backup into a separate database and compare contents, roles, configuration and grants.
- [x] Audit fetched Git history, production schema metadata, Edge Function source and dependencies.
- [ ] Verify actual owner/admin sign-in, account lifecycle, cross-location read/write isolation and concurrent sessions on hosted staging.
- [ ] Verify scoped WebSocket delivery, reconnect and logout with two actual staging browser sessions.
- [ ] Complete staging guard import/transfer, account reassignment, viewer PIN/revocation/QR, correction and report acceptance.
- [ ] Verify private scheduled backup delivery, alerts, retention and hosted Auth/configuration recovery.
- [ ] Confirm Auth password protection and applicable rate limits.
- [ ] Record final production hosting, CI and all outstanding acceptance results before publishing stable release notes and the v1.0.0 tag.

The workflow and evidence for each item are in DEVELOPMENT-HANDOVER.md, database/STABLE-RELEASE-AUDIT.md and database/RECOVERY.md.
