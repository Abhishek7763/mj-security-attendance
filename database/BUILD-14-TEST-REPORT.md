# Build 14 verification — 1 December 2026

Base: main 4d5a69a. Scope: staging frontend and staging database. Production files, records and identities were not changed. Stable v1.0.0 is withheld.

## Executed

- Hosted staging `tests/staging-guard-lifecycle.sql`: passed inside a transaction ending in ROLLBACK. Covers deletion impact counts, both browser RPC bypass denials, invalid atomic bulk rollback, archive/restore, same Employee ID across rejoining and transfers, history preservation, cross-location overlapping period rejection, duplicate name/start rejection, recorded-date protection, Location Admin denial, wrong confirmation, locked-month refusal, stale preview, history-bearing deletion, retained subsequent duty period and attributed deletion audit.
- Staging migration `guard_lifecycle_safety` applied; manage-guards Edge v1 ACTIVE. Unauthenticated HTTP call returned 401 with Unauthorized.
- Node: six attendance cases, six manpower cases, existing Edge authorization tests, nine new deletion Edge cases, staging asset/config isolation, JS syntax and whitespace checks passed. Password and identity checks use synthetic transports; successful hosted password reauthentication has NOT been observed.
- Cloud Chromium with local synthetic transport: dashboard statistics, Night duty then Day OT, Day duty then Night OT, autosave success, undo, pending filter, all-Day action and copy-yesterday direction preservation passed. Daily dialogs fit 320/360/390/430px frames without internal horizontal overflow. Guard action menu and 50-row paging controls rendered. This is UI verification, not authenticated hosted backend evidence.
- Backup freshness six-case self-test passed. Existing Google Drive backup folder metadata reports shared=false and no child backup files.
- Gitleaks working-tree scan: two findings, both existing staging publishable API keys in test scripts, which are public client configuration; no secret keys found. Prior history audit is reused for unchanged history.
- Security advisor completed: leaked-password protection disabled; guarded Super Admin preview is an intentional read-only SECURITY DEFINER entry point. Old destructive authenticated SECURITY DEFINER entry point revoked. Supabase documents leaked-password protection as Pro-only; no paid feature enabled.

## Release gates still open

Real password/login/logout, independent hosted Realtime sessions, conflict UI and viewer PIN/rotation HTTP suite need privately authenticated staging accounts. Do not reset existing user accounts to obtain credentials. Private scheduled backup execution, runner credentials, independent recovery key, retention enforcement, alert delivery and hosted recovery remain unverified. A private Drive folder is not an active backup.

New frontend remains in /staging/. Do not promote to production or tag v1.0.0 until these gates and final CI pass. Production root entrypoint is unchanged. Deployment and CI results are appended after publication.
