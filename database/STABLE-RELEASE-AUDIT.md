# Stable release audit • 29 November 2026

**The v1.0.0 release is gated on hosted staging and operational recovery.**

| Check | Evidence |
| --- | --- |
| Source history | Gitleaks 8.24.3 scanned all fetched remote branches and tags with redaction. No findings. Historical filename inspection found no private attendance export or backup archive. |
| Dependencies | npm audit reported zero known vulnerabilities for the resolved tree containing pdfmake 0.3.15, Supabase JS 2.89.0, QRCode 1.5.4 and the official SheetJS 0.20.3 package. Browser PDF components are SHA-384 pinned. |
| Production RLS | All ten public application tables have RLS enabled and no direct anonymous CRUD privileges. The viewer link table is service-only. The save function uses invoker rights. Authenticated callers have EXECUTE and anonymous callers do not. |
| Authorization and concurrency | PostgreSQL 17.12 synthetic tests used two independent connections, the repository's policies, and assignment/month-lock triggers. They covered scoped reads, denied writes, missing permissions, conflict/rollback and undo. Browser tests used simulated Auth and Realtime. |
| Edge Functions | The retrieved source of both deployed functions matched the repository. Tests exercised server handlers using synthetic identities, including inactive and wrong-role denials, privileged actions and filtering for published sites. The service-side viewer PIN routine refused further attempts after its configured threshold. |
| Performance | A local Chromium register with 100 synthetic guards and 6,200 shift cells rendered in 279 ms on one run. Nine filter changes including layout had a median of 64.8 ms and maximum of 119 ms. These figures describe this test machine. Production catalog verification found both added FK indexes valid. |
| Recovery | Encrypted database, role and configuration artifacts passed checksum verification and restored into a separate local database. Every synthetic table matched. A failed dump left no new completed set. |

Supabase still reports disabled compromised-password protection, RLS initialization-plan advisories and multiple permissive policies. The service-only viewer_links table has RLS and no user policy by design. Unused-index findings depend on observed workload. Review policy changes against hosted two-user authorization before changing production semantics.

Outstanding acceptance includes hosted Auth and Realtime delivery, private off-site backup and alerts, a hosted restore rehearsal and gateway throttling verification. Deployment-specific evidence belongs in DEVELOPMENT-HANDOVER.md.
