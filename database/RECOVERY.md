# Backup and recovery

Run the backup job on a private Linux runner. The public repository contains only the program, service definitions and synthetic tests. A completed set consists of an encrypted PostgreSQL custom archive, encrypted role definitions, an encrypted configuration archive, SHA256SUMS and a final COMPLETE marker.

## What must be recoverable

- The PostgreSQL archive includes application schemas, public and private functions, attendance, guards, assignments, profiles, correction requests, audit history, locks, viewer link hashes, Auth tables and sequences. Dump with a read account that can see **all** required rows, including RLS-protected data. Verify the grants using a staging rehearsal. Retain schema ownership and ACL metadata.
- The roles archive excludes role passwords. Store custom role credentials in a separate secret manager. Keep the age private key offline with an independently authorized custodian and test recovery of it.
- Maintain the private configuration directory outside the checkout. Include a dated inventory of Auth settings, redirect URLs, OAuth/SMTP references, Realtime publications, scheduled jobs, database extensions, Edge Function source revision, secret-manager references, hosting domains and build settings. Check that the source and versions match the deployed functions. Keep the original credentials in the private secret manager. Back up any Storage object bytes separately; the database contains object metadata. Inventory external integrations before enabling the schedule.
- Viewer PIN hashes in the existing function depend on the service key. A new project may require link rotation and new PINs. Reissue links through the owner UI. Rotate or reconfigure old JWT/session secrets deliberately and validate sign-in and password recovery.

## Configure and schedule

1. Provide a **private** object store with access logging and public access disabled. Give the runner write, list and read/verification rights for one prefix. Use an independent operator for retention, deletion and recovery. Use encryption in transit, provider encryption at rest, immutable versions and a 35-day lifecycle for daily sets, subject to the owner's retention policy. The script performs no pruning. Proposed recovery point is one successful daily backup. Measure recovery time during rehearsal.
2. Install the matching PostgreSQL client major version, age and rclone. Copy the unit files from ops/backup to the private runner, and install the script at its ExecStart path. Use a private mj-backup service account. Set PGHOST, PGPORT, PGDATABASE, PGUSER, PGSSLMODE=verify-full, PGSSLROOTCERT and PGPASSFILE in /etc/mj-attendance/backup.env. Select a direct or session-mode endpoint compatible with pg_dump. Set RCLONE_CONFIG, MJ_BACKUP_REMOTE, MJ_RECOVERY_CONFIG and MJ_AGE_RECIPIENT. Keep private files mode 0600 and limit access to the service account.
3. Configure /etc/mj-attendance/alert.env with MJ_ALERT_CURL_CONFIG pointing to a private curl configuration for the operator's HTTPS POST failure monitor. Keep the endpoint and any authentication material private. Add a separate missed-backup alarm that checks for a fresh COMPLETE marker within 26 hours. Test one deliberate failure and the missed-run alarm.
4. Run one supervised job. Verify ciphertext checksums and restore that set in a separate isolated staging environment. After rehearsal and alert delivery succeed, enable mj-attendance-backup.timer. It schedules a daily 02:15 India-time run with up to five minutes of jitter. Keep a run log, latest restorable timestamp and measured duration privately.

## Rehearse restoration

1. Select a set with COMPLETE. Record the source project ID, target staging project ID and set ID privately. Use an isolated network, disable email/SMS/webhooks and scheduled jobs in staging, and use staging secrets and hosting domains.
2. Download to an encrypted private workspace. Verify SHA256SUMS before decrypting. Inspect the archive list with age --decrypt and pg_restore --list. Review roles and provider-owned schemas against the target's installed versions. Supabase initializes managed schemas on creation. Use its supported migration procedure for the target and selectively restore custom schema, role grants and permitted data. An empty, self-managed PostgreSQL staging database can use pg_restore --single-transaction --exit-on-error. Never run a clean/reset command against a production project.
3. Restore RLS, constraints, indexes, triggers, functions, sequences, Auth data and any separately stored object bytes. Restore the configuration and redeploy reviewed functions to staging with staging-only secrets. Reconcile managed roles, Auth settings and any unavailable project-specific keys.
4. Compare counts for guards, attendance, Auth users, profiles, memberships, locks, corrections, audit and viewer links to the same backup snapshot. Check foreign keys, attendance totals, employee-code sequences, cross-location isolation, login, scoped realtime, PDF and a date-locked save with synthetic test accounts. Confirm containment of all outbound integrations before any functional tests.
5. Record elapsed time, checks, exceptions and incident owner. Treat failed or partial sets as unusable. For production recovery, obtain explicit approval and a separate cutover plan. The legacy business snapshot and reset flow is separate from disaster recovery.

Provider references are the Supabase [backup documentation](https://supabase.com/docs/guides/platform/backups) and [project migration guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

## Independent missed-backup check

Install `ops/backup/check-freshness.py`, the freshness service/timer and the alert service on a monitoring host that stays up when the backup runner is offline. Give its service account read-only access to the encrypted backup prefix. Set `MJ_BACKUP_REMOTE` and `RCLONE_CONFIG` in its private `/etc/mj-attendance/monitor.env`, and configure the operator's HTTPS failure receiver in its private alert configuration. The hourly job requires a COMPLETE marker with matching set ID from the previous 26 hours. Rclone errors also fail the check. Allow up to one additional hour for the hourly check to run.

Exercise the check with a separate QA prefix. Verify a current complete set succeeds, then point the monitor at an empty QA prefix and confirm that the operator receives the alert. Restore the monitored prefix and confirm it is healthy. A rehearsal against a loopback HTTP receiver verifies the delivery command only. Record live receipt and marker age privately before declaring monitoring operational.

## Auth restoration order

For an independently initialized Supabase target, verify it is empty and matches the provider and database versions. Inspect the archive and pre-create any missing application namespaces with their reviewed owner and grants. Schema filtering can omit the namespace definition itself. Restore Auth users before identities that reference them, then the dependent application schemas and data. Generate the ordered restore in private scratch space and execute it in one transaction with stop-on-error and normal foreign-key enforcement. Perform a fresh password sign-in and compare the restored user's ID and location access to the source snapshot.

For hosted recovery, inventory other active Auth factors, providers and Storage before choosing the restore scope. Record source and target identifiers, backup set, duration, data reconciliation, viewer-link/PIN reissue if required, access checks, and private alert receipt. Keep decryption identities, raw dumps, PINs, viewer links and account credentials out of the public test report.
