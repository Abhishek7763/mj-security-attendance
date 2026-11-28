# Production release gates

Never store database exports, credentials, or private attendance data in this public repository or Actions artifacts.

Backup: configure a private encrypted destination and restricted database backup credentials; test restoration in a separate project before enabling a schedule. Existing business snapshot excludes Auth and viewer links and is not a full disaster recovery backup.

Release: require passing attendance-checks workflow, test both hosting origins, verify cross-site permissions with two test admins, verify bulk undo, print margins, and restore. Do not mark stable before all checks pass.

Concurrency: existing upsert is last-write-wins. Implement atomic compare-and-swap with RLS and transaction tests before changing live write path.
