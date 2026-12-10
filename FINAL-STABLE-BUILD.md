# Final maintenance / UI freeze — Build 72 candidate

Approved baseline: Build 71 (29ad301eaf8cd37e1f7190bf459ba72d7eee2922).
- Freeze homepage, login, Excel register, admin workspace and all four duty modes; no feature additions. Existing HTML unchanged except app cache-busting version.
- Remove five unreferenced historical logo exports (mj-logo-full(1).png, mj-logo-full.png, mj-security-logo(2).webp, mj-shield-192(1).png, mj-shield-512(1).png), 726,544 bytes from the current tree. Keep all live/PWA/PDF/staging logos. Original files remain recoverable from Git history. No history rewriting.
- Optimize register-side remembered-ID reads and admin summary DOM reuse; update only affected duty rows (including deselected bulk rows); avoid redundant disabled-state mutations. Preserve save RPC, OT mapping, copy and bulk confirmation, permissions, date handling, manual save and autosave.
- Keep tests, staging, SQL/migrations, recovery/backup scripts, previous handovers and CSS cascade intact. No schema or production records changed. No third-party dependency changes.
- Run full Attendance checks, benchmark against Builds 57 and 71, check unchanged-row mutation regression and verify Pages deployment before declaring stable. Synthetic Chromium timing is not physical mobile/network timing. The user reported slowness; exact live network cause not established.
- Rollback: revert this maintenance merge; baseline Git commit and assets are retained.
