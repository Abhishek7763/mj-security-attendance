# MJ Security Services Attendance System — v1.0.0 release candidate
Date: 2026-11-29
Application build: 20261129-27. Feature development frozen at owner's request. This is a release-candidate checkpoint, not a stable release tag.

## Acceptance evidence
- Prior development reports: synthetic browser, PDF, database isolation, concurrency, correction, transfer, month lock, local encrypted restore and security checks; see DEVELOPMENT-HANDOVER.md and database/STABLE-RELEASE-AUDIT.md.
- Hosted staging schema and Edge source parity verified in prior checkpoints.
- User-assisted hosted Super Admin and Location Admin login verified; 13 synthetic attendance rows and audit attribution independently read back.
- Realtime: user-reported confirmation; independent WebSocket transport evidence not collected.
- Viewer: database lockout previously tested; hosted HTTP harness added but not executed.
- Backup: encryption and local synthetic recovery previously tested; Google Drive destination folder created, no actual production backup uploaded.

## Outstanding mandatory gates
- Hosted logout, independent concurrent editing, scoped Realtime and viewer HTTP/browser acceptance.
- Private runner, Drive authorization and permission verification, offline recovery key, retention protection, failure and missed-run alert delivery, hosted recovery.
- Final Auth security setting review, performance and exact deployed revision/CI verification.
- Stable v1.0.0 tag only after these gates pass. Owner requested final build without further feature work; unexecuted tests remain unverified, not passed.

## Operational boundaries
No production database writes, credentials committed, paid service activation or production data export in this checkpoint. Existing application version and UI unchanged. Resume using the handover and recovery documentation.
