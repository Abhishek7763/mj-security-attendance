# Final UI and feature freeze — Build 76 candidate

Approved baseline: Build 75 (63ed02a8230407101fe1a414181d9c6f107c9989). No additional features or layout redesign. Preserve homepage, login, Excel register with daily/week/month/summary, four duty modes, admin, light/dark themes and PDF. Maintenance changes: reuse month record lookups within render, skip pick key construction when no selection, preserve cross-highlight and hover class across no-op updates, avoid replacing unchanged search emphasis, correct daily hours footer label and active-guard daily shift strength; Fit leaves zoom preference unchanged in fixed-width views. No data, schema, auth or save/OT rule changes. Compare exact candidate with Build 75 in synthetic Chromium; verify full CI and Pages deployment before calling stable. Physical-device and live-auth/network verification remain separate. Preserve previous freeze and rollback history; no technical branch protection changes. Future changes only for confirmed bugs, security, dependency, backup and performance maintenance. Rollback by reverting maintenance merge to Build 75. Keep tests and encrypted recovery procedures; verify actual backup freshness separately.

## Prior freeze record
# Final maintenance / UI freeze — Build 72 candidate

Approved baseline: Build 71 (29ad301eaf8cd37e1f7190bf459ba72d7eee2922).
- Freeze homepage, login, Excel register, admin workspace and all four duty modes; no feature additions. Existing HTML unchanged except app cache-busting version.
- Remove five unreferenced historical logo exports (mj-logo-full(1).png, mj-logo-full.png, mj-security-logo(2).webp, mj-shield-192(1).png, mj-shield-512(1).png), 726,544 bytes from the current tree. Keep all live/PWA/PDF/staging logos. Original files remain recoverable from Git history. No history rewriting.
- Optimize register-side remembered-ID reads and admin summary DOM reuse; update only affected duty rows (including deselected bulk rows); avoid redundant disabled-state mutations. Preserve save RPC, OT mapping, copy and bulk confirmation, permissions, date handling, manual save and autosave.
- Keep tests, staging, SQL/migrations, recovery/backup scripts, previous handovers and CSS cascade intact. No schema or production records changed. No third-party dependency changes.
- Run full Attendance checks, benchmark against Builds 57 and 71, check unchanged-row mutation regression and verify Pages deployment before declaring stable. Synthetic Chromium timing is not physical mobile/network timing. The user reported slowness; exact live network cause not established.
- Rollback: revert this maintenance merge; baseline Git commit and assets are retained.


## Consolidated historical design notes (Build 95 cleanup)
These four superseded standalone candidate notes are preserved here verbatim and in Git history; no runtime, recovery or test files removed.

### Former file: ADMIN-EXPERIENCE-V2.md

# Admin Experience V2 — candidate

Existing daily entry, autosave, date navigation, pending filter, row buttons, bulk replace, copy and optimistic concurrency RPC retained. Quick entry selects exact duty/OT direction, taps a guard or applies to selected/pending with confirmation. Copy defaults to pending only. Guard rank/ID, search, last draft undo, location/date context, accessible controls and a prominent duty CTA. Existing homepage, login, register, RLS, backend and authentication are unchanged. No persistent offline storage added; in-dialog failed drafts retained. Production candidate until exact CI passes. Tests use synthetic data, not real credentials. Physical-device and production deployment verification separate. No paid services.


### Former file: COMPACT-DUTY-WORKSPACE.md

# Compact Duty Workspace — Build 71 candidate

Four modes: List (per-guard dropdown), Buttons (D/N/OT/A/Clear), Quick (select duty then tap a guard), Bulk (select guards without changing attendance until confirmed apply). Same existing draft, date, save, and OT logic. Mobile full viewport, desktop wide dialog, compact toolbar, settings popover, fixed save/undo footer. Manual save remains default. Copy yesterday and explicit replacement preserved. Browser checks verify mode isolation and roster height. No production data, schema, permission or public UI changes. Promote after exact CI passes; real-device verification separate.


### Former file: FINAL-DESIGN-V1.md

# Final Design V1.0 — UI freeze candidate

Date: 2026-12-10

Approved visual direction: premium blue-green public homepage, navy-blue and white login, existing Excel/Sheets register and admin workspace. The owner requested only minor final spacing and developer-credit visibility corrections. No new features.

## Scope
- Public homepage: reduce vertical spacing modestly on mobile and desktop, retaining company list, search, favourites, swipe view, recent location, help, theme, existing branding and wave background.
- Login: keep approved styling and authentication logic unchanged.
- Register, admin, data, backend, reports, existing JavaScript and all element IDs unchanged.
- Add browser regression checks for login layout at 320–1440 CSS pixels, password visibility, back/cancel clearing the password, theme and credit above the fold at 390x650 with two fixture locations.
- No production data writes, no new dependencies, no paid services.

## Freeze / promotion gate
This is a UI freeze candidate until the exact candidate commit passes Attendance checks. CI uses synthetic records, not live credentials. A passed CI run does not imply physical-device or real production account authentication testing. The developer credit may require normal scrolling on smaller screens, larger font settings or longer company lists; do not overlay content or shrink text to force it on screen.
After successful CI, promote the candidate to main and verify Pages deployment. Preserve the approved visual direction; do not add new visual features unless the owner explicitly requests them. Bug fixes remain allowed with regression checks. This freeze is a documented development convention, not a GitHub branch lock or the overall application stable release.
Rollback: revert the candidate change on main if a verified regression occurs.


### Former file: SIMPLE-DUTY-ENTRY.md

# Simple Duty Entry — Build 70 candidate

Default: date, search, one duty dropdown per guard, manual Save. Autosave remains available and visible, initially off to avoid interruptions. Full OT direction is shown in status text; previous P/P, A/A and clear semantics and existing RPC are unchanged. Bulk/quick and legacy row buttons are available under Bulk & more; no feature removed. Tests cover simple roster visibility, manual-save behavior, individual OT directions, undo, 320–1440px layout, existing bulk and safety checks. No database or production attendance changes. Promote after verified CI; physical device validation separate.
