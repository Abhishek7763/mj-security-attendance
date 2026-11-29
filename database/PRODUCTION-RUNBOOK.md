# Production release gates

Never store database exports, credentials, or private attendance data in this public repository or Actions artifacts.

Backup: configure a private encrypted destination and restricted database backup credentials; test restoration in a separate project before enabling a schedule. Existing business snapshot excludes Auth and viewer links and is not a full disaster recovery backup.

Release: require passing attendance-checks workflow, test both hosting origins, verify cross-site permissions with two test admins, verify bulk undo, print margins, and restore. Do not mark stable before all checks pass.

The new register uses save_attendance_changes for conditional transactional writes. Previously loaded clients may still use their legacy upsert path. Ask administrators to finish current edits and use the update prompt before testing simultaneous editing.

Use database/RECOVERY.md for backup setup, private credentials, alerts, retention and staging rehearsal. Record deployment and release gates in DEVELOPMENT-HANDOVER.md.
