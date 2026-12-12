# MJ Security Attendance — development handover

## Current state, 29 November 2026

The Excel-style register, original loading ring, English UI and both hosting base paths remain. Each shift is 12 hours. One present shift earns one duty. Two present shifts earn one duty and one OT, with direction stored in ot_shift. Blank shifts remain unmarked.

| Phase | Implementation and evidence | Commit |
| --- | --- | --- |
| 1 | Public scope switching, delayed responses, reconnect and draft protection. Synthetic Chromium exercised 320/360/390/430/1280px, register controls, login UI and bulk undo/redo. | aabc352 |
| 2 | Eight actual landscape register and portrait personal PDFs passed structural and page-boundary checks. | bd847ac |
| 3 | Configured shift targets, pending marks, actionable missing dates, saved-name shortcuts and corrections. Six manpower cases and the browser correction flow passed. | 6fb762a |
| 4 | Per-account location selection, update notification, reduced motion and edit protection. Latest main also resets the register to the user's current local calendar month. The integrated browser suite checks reopening with a stale saved month and selecting another month manually. | 7e4a24d, 0997bde |
| 5 | Location-scoped INSERT/UPDATE subscriptions on attendance and locks, polling fallback and invoker-rights atomic saves. The database suite tested two independent connections and conflicting writes. Hosted authenticated WebSocket delivery is an open gate. | 1d8f9bf |
| 6 | Encrypted backup runner, schedule and alert unit. A separate local PostgreSQL database passed the synthetic restore rehearsal. Off-site operation and hosted recovery need the inputs below. | ac9e664 |
| 7 | Full reachable branch-history scan, Edge authorization tests, live catalog verification, dependency audit, performance measurement and two supporting FK indexes. Remaining gates are listed below. | See the integration commit in Git history |

## Continue from these release gates

1. Use a separate Supabase staging project with synthetic owner and location-admin accounts. Run end-to-end Auth and WebSocket tests with two browsers. Exercise actual save, undo, logout, revoked assignment, reassignment, month lock, guard import/transfer, viewer PIN/link rotation and correction review. Keep production data and credentials out of test fixtures.
2. Configure the private backup runner, encrypted destination, independently held recovery key and private failure recipient. Verify retention and missed-run monitoring, deliver a test alert, and rehearse recovery of Auth, settings, viewer links and application data in hosted staging. See database/RECOVERY.md.
3. Complete the Auth compromised-password setting and gateway rate-limit review with the project owner. The deployed viewer PIN database lockout passed on synthetic fixtures. See database/STABLE-RELEASE-AUDIT.md.
4. Verify both live origins against the final revision and inspect the exact main Actions run. Keep v1.0.0 pending until every mandatory gate passes.

Production received only the additive invoker-rights save function (migration 20261128130516) and two indexes (20261128131204). Both indexes were valid on 29 November. App development and verification used synthetic writes. No live business or Auth rows were written or exported by this work.

## Development branch verification, 28 November 2026
Base main a4271e4. Phase 1 changes clear previous public scope immediately, reject superseded results, preserve same-scope rows only on transport failure, and funnel reconnect, polling and database notifications through the edit guard. Removed an obsolete inline mobile footer override. The original rotating ring and Excel register remain.
- Both production URLs returned HTTP 200 and reached “Attendance updated” in Chromium with no page exceptions. Pages served the v20 entry point. Vercel served v19 and reported production READY at 048d910.
- Local Chromium, synthetic transport: 320/360/390/430/1280px, footer geometry, dark mode, month/week/Today/summary, filters, personal calendar, remembered guard, WhatsApp message construction, racing month/location responses, admin sign-in UI, bulk save/undo/redo and open-draft refresh suppression passed. Node syntax and six attendance cases passed. These are simulated backend tests; staging Auth, RLS and full production parity remain open.

### Phase 2 — Direct PDFs
Phase 1 commit aabc352. Register PDF downloads in A4 landscape and personal PDF in A4 portrait. The original logo, embedded Roboto fonts, shift legend, repeating headings, page totals and numbering are included. The month register exports all guards regardless of screen filters. Browser print remains available. Pdfmake 0.3.15 and its fonts load on demand with SHA-384 integrity checks. Local npm audit of the resolved pdfmake and existing Supabase client dependencies reported zero findings.
- Chromium downloaded eight actual PDFs across 28/29/30/31-day months using 48 synthetic guards, including a long name. PyMuPDF verified A4 orientation, page counts, headings, totals labels, day coverage, images, embedded fonts and all extracted word bounds. Browser suite used identical hash-checked npm assets. Release still requires deployed hosting and staging checks.

### Phase 3 — Dashboard and corrections
PDF commit bd847ac. The selected site's configured Day/Night targets now drive the admin overview and reports. Confirmed shortage is the part of the target that even all remaining unmarked guards could not fill. The report marks future dates as upcoming. Past missing/partial dates open Daily attendance for that date. Saved guard shortcuts remain opt-in. Admins can file a date-specific correction from a guard calendar and review pending requests by month/location. Public viewers use explicit sharing. This uses the existing target columns, correction table and permissions.
- Local Node: six manpower cases plus the existing six duty/OT cases passed. Local Chromium with synthetic data: missing-date drilldown, date-specific correction creation, scoped inbox and resolution passed alongside the Phase 1 browser suite.

### Phase 4 — Location and app updates
Dashboard commit 6fb762a. Location preference is namespaced by Auth user ID and resolved only against fresh authorized locations. Location admins reopen an available remembered location; owners keep their management home with a last-location button. The home location list is built even for a single assignment. A version manifest prompts for an explicit reload; open editors and selections defer the action. The loading skeleton complements the original rotating ring. Changed statistics animate once per changed value.
- Chromium verified sign-out/sign-in with remembered location, revoked saved assignment falling back to an authorized site, blocked update in the daily editor, and disabled skeleton/ring animations under reduced motion. Existing UI and Node tests passed.

### Phase 5 — Realtime scope and atomic saves
Phase 4 commit 7e4a24d. Production metadata confirmed attendance and month_locks are in supabase_realtime. Authenticated register sessions now subscribe to both using location filters. Leaving a site, signing out or changing accounts removes the channel and cancels its timer. Public viewing keeps scoped endpoint polling. All editor paths, including undo/redo, now submit the expected prior shift values. A conflicting row cancels the whole batch.
- Isolated PostgreSQL 17.12 ran the repository policies and triggers on synthetic fixtures. Separate-admin read/write boundaries, guard eligibility, write permission flags, closed month, concurrent first insert and existing-row edits, atomic bulk rollback, undo, audit logging, anonymous denial and viewer PIN lockout passed. Chromium checked zero public channels, the two per-site filters, location switching and teardown.
- Applied only the additive invoker-rights RPC to production as migration 20261128130516. Metadata confirmed authenticated EXECUTE, no anon EXECUTE, and existing attendance RLS/policies/triggers. No production attendance, guard, account, permission or assignment writes. Existing clients remain compatible. During rollout, old clients can still perform their legacy upserts. Hosted two-session Auth/WebSocket testing remains pending.
- UI PR #1 passed its Attendance checks workflow (run 46147515787). Vercel reported a build-rate-limit failure for its preview. Keep deployment parity as a release gate.

### Phase 6 — Private backup runner and recovery rehearsal
Atomic-save commit 1d8f9bf. ops/backup contains a private-runner job, daily systemd timer and failure-notification unit. The runner encrypts the database, roles and configuration before transfer, verifies remote checksums and publishes COMPLETE last. database/RECOVERY.md covers permissions, retention, Auth, viewer secrets, provider configuration, Storage and restoration.
- Ran an encrypted PostgreSQL 17.12 backup with synthetic records, age 1.2.1 and a private local rclone test destination. Recovered into a separate empty database. Verified exact table contents, role archive, configuration, FK validation, RLS and RPC grants. A failed dump returned nonzero without marking a new set complete. Validated the 02:15 Asia/Kolkata timer expression.
- Live scheduling, off-site retention, alert delivery and a hosted Supabase Auth/Storage recovery rehearsal need private destination credentials, an alert destination and a separate staging project. Only the production project is connected. No production data was exported.

### Integration verification, 29 November
Integrated current-month changes through 0997bde in audit commit 009496b. Re-ran the browser suite, eight PDF downloads, Edge checks and PostgreSQL encrypted restore successfully in the development environment. Both public origins also loaded real published data and passed five viewport checks, demo register controls, sample WhatsApp message construction, both sample PDF downloads and the sign-in form. The pre-integration production builds were v26 on Pages and v24 on Vercel.
The initial integration CI run 46206056075 passed the PostgreSQL tests but could not install postgresql-client-17 on the hosted runner. The workflow now uses the same official PostgreSQL image for server and recovery tools.

### Staging provisioning and continuation — 29 November 2026
- A separate hosted Supabase staging project was provisioned in the existing organization in Tokyo at a quoted $0/month, and its status was verified ACTIVE_HEALTHY. Production remains unchanged. The earlier statement that only production is connected is superseded.
- Production catalog read-only verification confirmed RLS enabled and no direct anonymous CRUD privileges on all ten public application tables. The security advisor still reports disabled leaked-password protection and the intentional service-only viewer_links policy notice.
- Production has 16 registered migrations; staging had none at provisioning. The oldest migration was not found at its expected repository path. tests/postgres-base.sql is a disposable local fixture, not a hosted bootstrap: it creates auth.users and auth.uid(), which already exist in hosted Supabase. Do not execute it verbatim there.
- Next: reconstruct and review a schema-only bootstrap against production catalog definitions (columns, constraints, functions, triggers, grants, policies, publications), install only on staging, compare catalogs, then create synthetic Auth accounts and exercise the hosted acceptance gates above. Never copy production rows, credentials or Auth identities into staging. Keep production frontend configuration unchanged.
- GitHub reported a successful Vercel commit status for integration merge 331bcad; exact main Actions run and live origin parity remain unverified. No stable tag yet. No new application code or hosted schema changes were made in this continuation.

### Hosted catalog acceptance gate
Commit 0abe892 adds database/staging-acceptance.sql. Executed the read-only gate against production: passed without SQL error. Executed against empty staging: correctly rejected missing attendance table (P0001). This verifies positive and negative catalog checks, not hosted user sessions. Next implement the schema-only bootstrap; do not treat the local mock Auth fixture as a hosted migration. No production rows accessed or modified.

### Hosted staging bootstrap completed
Recovered all 16 historical SQL migrations from production migration metadata and applied them as one staging-only migration with the catalog gate. Commit 9141fcd contains the bootstrap. Catalog comparison found one undocumented production column, locations.public_attendance boolean not null default false; added to staging and bootstrap in 6cb1eea. Matching definition digests: 65 columns, 41 constraints, 13 functions, 25 policies, 5 triggers. Staging acceptance gate passed again. No production business rows copied or modified. Next: verify remaining indexes/grants/view definitions, deploy staging Edge Functions, configure isolated test frontend and synthetic Auth accounts, run hosted two-session tests. Backup activation and stable release remain pending.

### Staging Edge deployment and additional parity
Compared public indexes (27) and view definitions (1), matching production digests. Found four extra service_role grants on staging daily_totals; revoked them and updated bootstrap in 03b0c5d. Deployed repository manage-admins and view-attendance Edge Functions to staging only; both ACTIVE and deployment SHA256 hashes match production. Preserved existing verify_jwt=false configuration because functions implement their own authorization or public viewer flow. Hosted endpoint/auth tests and isolated frontend/dummy accounts remain pending. No production changes.

### Synthetic staging fixtures
Created and verified one QA company, QA Site A/B and two synthetic guards per site on staging only. Fixture SQL committed in 20c8e21. Added isolated Node staging Auth smoke script with public publishable key and private environment credentials. Auth accounts not provisioned: available Supabase connector does not expose Auth Admin user creation. Smoke script not executed; actual login, concurrent save and two-browser Realtime remain pending. Provision confirmed QA users via Auth dashboard or trusted Admin API, assign profiles and memberships, then run tests. Never commit passwords or service keys.

### Staging account roles and hosted SQL test
With owner approval assigned existing staging Auth identities: one Super Admin, three Location Admins (two at QA Site A, one at QA Site B). Verified all four active. Executed hosted SQL transaction impersonating an authenticated Site A admin using request JWT subject: verified Site B not visible, saved synthetic attendance through save_attendance_changes, verified saved row, and rejected stale expected-state write with SQLSTATE 40001. Transaction rolled back. This is database-level authorization and stale-write testing, not actual password login or simultaneous browser sessions. No production changes. Next: isolated frontend and real Auth/Realtime tests using privately entered credentials.

### Isolated staging frontend
Added staging/index.html and staging/app.js with staging-only Supabase URL and publishable key, visible test-data banner, no staging service-worker registration or manifest, and namespaced browser preferences. Shared production UI modules are referenced from parent directory and checked for hardcoded production project reference. Production root files unchanged. Staging entrypoint expected at GitHub Pages /staging/ after publication; live deployment and browser tests not verified. Existing root service worker only claims clients and has no fetch handler. Next verify published entrypoint, private credential login and two-session Realtime; staging app snapshot must be refreshed when production app changes.

### Deployment verification attempt
GitHub combined status for 79bcec6 reports Vercel success. Direct Pages URL retrieval failed in available web access; no HTTP status established. Repository inspection confirms distinct staging/production project references and staging-prefixed preferences. Added tests/staging-isolation.mjs for automated asset and config regression checks; Node execution not performed in this turn. Browser authentication and two-session Realtime still require interactive browser and private credentials. Production unchanged.

### Hosted correction, lock and transfer acceptance
On staging only, executed a rollback-only transaction under authenticated Super Admin JWT-subject simulation. Inserted a synthetic correction and resolved it; verified resolved status. Locked current month and verified attendance insert rejected with expected lock error. Transferred a synthetic guard to QA Site B effective tomorrow and verified preserved employee code and prior assignment end date. All assertions passed. Browser connector returned originating browser context required; actual password login, Pages deployment, Node isolation script and two-browser WebSocket tests remain unverified. No production changes.

### Viewer database acceptance and isolation recheck
Staging rollback-only SQL verified five incorrect PIN attempts trigger lockout, correct PIN cannot bypass lockout, replacement token hash invalidates previous hash and accepts new hash, and revoked token is rejected. This tests database behavior with synthetic hashes, not Edge HTTP rotation or cryptographic PIN validation. Six connector-based frontend isolation assertions passed. Full Node regression script remains unexecuted: runtime DNS cannot resolve GitHub or Pages; binary asset fetch through connector fails UTF-8 decoding. Staging security advisor reports intentional viewer_links service-only RLS notice and disabled leaked-password protection. Private backup infrastructure and interactive browser gates remain blocked. No production changes or release tag.

### Work-session checkpoint
Recovered commit 7460151 from the interrupted Work session. It fixes staging startup version detection using import.meta.url, versions the staging entrypoint, adds staging isolation to CI, and extends browser tests. GitHub combined status reports Vercel success for this commit. Actual hosted authenticated sessions and backup activation remain unverified; do not repeat startup implementation. Next bounded task: hosted login and Realtime using two privately authenticated staging sessions, then record evidence before proceeding to backup. No production source changes in this checkpoint.

### User-assisted hosted browser verification
29 November 2026, 12:31 IST: user confirmed staging Super Admin login and supplied a mobile browser screenshot showing STAGING — TEST DATA ONLY, three active location admins and QA Site A/B. This is user-assisted live deployment and Super Admin dashboard evidence, not automated authentication, logout or Realtime verification. Next test a synthetic attendance save at QA Site A, then independent Location Admin sessions. No production changes.

### User-assisted Location Admin save verification
User reported saving attendance via a staging Location Admin assigned QA Site A. Read-only hosted staging query verified 13 synthetic attendance rows across both guards, with day/night P marks, and audit INSERT entries attributed to that admin at 2026-11-29 07:14:20 UTC. Live user-assisted Location Admin save verified. Two independent session Realtime delivery, conflict UI and logout remain pending. No production changes.

### Hosted viewer acceptance harness
User gave a brief affirmative response to the two-browser Realtime question; recorded as user-reported, not independently observed WebSocket evidence. Added tests/staging-viewer.mjs, an opt-in Node test pinned to staging QA Site A, covering anonymous rotation denial, PIN gate, correct PIN, five wrong attempts, lockout, rotation, revocation and logout. It rotates/revokes the QA Site A viewer link, so use only disposable QA links. Requires private QA_EMAIL and QA_PASSWORD for staging owner; never commit credentials. Script not executed against hosted endpoints in this session. Backup activation still requires private runner, destination, key and alert channel. Production unchanged.

### Backup destination checkpoint
Owner selected Google Drive; dedicated empty folder created and read back through Drive connector. Folder identifier kept out of public repository. No sharing changes or production data export. Freshness monitor added in 0e07954 and recovery instructions in f47238d. Private runner provisioning and secret installation are not supported by current GitHub connector; require owner-side setup or authorized browser workflow. Verify Drive permissions, independent recovery key, retention and failure alert before enabling. No stable release until hosted restore and remaining browser/security gates pass.

### Final feature-freeze checkpoint
Owner requested final build and no further feature work. See database/RELEASE-CANDIDATE.md for acceptance evidence and remaining gates. Existing application build 20261129-27 retained; this is a documentation-only release candidate checkpoint, not a stable tag or claim of unexecuted tests passing. Resume only outstanding verification and private backup activation. No production changes.

### Admin redesign Phase 1 checkpoint
Staging-only guard manager module added (6028c26), archive column and invoker archive/restore RPC added (d5211c2), archived filter and name/ID search added (0c04b30), deletion RPC restricted to active super_admin (8b4a955). Catalog checks confirm archive column and authenticated archive execute, no anonymous archive/delete execute, and super-admin check in deletion definition. No actual mutation acceptance or mobile browser test performed in this checkpoint. Existing FK constraints protect attendance and correction history; destructive deletion with history, affected-row preview, reauthentication, rejoining periods, bulk actions, duplicate detection and compact action menu remain pending. Do not mark Phase 1 complete until tested. Phase 2 mobile admin dashboard, Phase 3 fast daily entry, Phase 4 permissions/activity, Phase 5 optimization and deployment follow. Production unchanged. Earlier backup/release blockers remain open.


## Admin redesign — staging checkpoint
Guard manager v11: status filters, archive/restore RPC, bulk sequential archive/restore, delete impact preview and exact-name confirmation, status counts, client duplicate checks, paginated roster, single-write protection and retained filters after edits. Staging rollback fixture tested archive, restore and deletion of history-free guard; no browser acceptance yet. History-bearing permanent deletion, server-side reauthentication, rejoining periods, atomic bulk actions, permission regression and mobile browser tests remain open. Production unchanged. Continue with these gates and then dashboard/daily attendance improvements. Do not claim stable release.

## Build 14 — 1 December 2026

Supersedes the Build 11 text above; base is Build 13 / 4d5a69a. Implemented staging password-verified, digest-bound permanent deletion including attendance/corrections, locked-period protection, transactional deletion and attributed audit. Direct browser delete RPC access is revoked. Added GiST employment-period exclusion and database duplicate-name/start prevention. Existing data must pass constraints; migration fails without rewriting it if legacy conflicts exist. Added guard activity/profile, 50-row display pagination and date shortcuts; fixed Excel import row-shadowing bug.

Staging mobile Home/Duty/Guards/Reports/More navigation and today summary reuse the existing register, reports and branding. Daily entry now has Day/Night/OT/Absent/Clear, bulk Day/Night, confirmed yesterday copy, pending filter, autosave, retained failed drafts and safe undo through the existing compare-and-swap RPC. Staging now has its own version manifest so production updates are not implied.

Hosted rollback suite and targeted local/cloud-browser checks passed as detailed in database/BUILD-14-TEST-REPORT.md. New staging manage-guards Edge v1 is active. Production database/frontend were not promoted because authenticated hosted acceptance and operational backups remain blocked by private credentials/infrastructure. Existing Drive destination is private and empty. Do not claim stable release or request duplicate implementation.

Exact continuation: provide private staging account sessions to existing tests/staging-auth-smoke.mjs and tests/staging-viewer.mjs; verify two independent hosted browser/WebSocket sessions and new delete password flow using disposable guards. Provision the private runner per RECOVERY.md, verify encrypted Drive upload/retention/alerts and hosted recovery. After those gates pass, preflight production for duplicate/overlapping guard periods, apply the consolidated lifecycle migration (do not apply staging-bootstrap), deploy manage-guards, port staging app using production config and non-staging preference keys, run full acceptance and then release. Never copy staging URLs or test credentials into production.


### Build 14 continuation — production preflight
Read-only production aggregate checks on 1 December returned zero duplicate normalized name/location/start groups, zero overlapping employee duty-period pairs and zero invalid reversed duty periods. Re-run immediately before migration. GitHub combined status for 940f2a5 reports Vercel success; this does not establish full CI or live revision parity. No production writes. Hosted authenticated acceptance and private operational backup remain open; do not promote yet.

### Production Build 15
Owner approved direct production rollout and waived repeated UI testing. Applied consolidated lifecycle migration with server-side history-deletion block until backup verified; deployed manage-guards v1. Ported staging dashboard and guard manager to production configuration. History-free ended guards can be deleted by password-verified Super Admin; history-bearing guards remain archive-only. Live authenticated acceptance and backup still open. No real guard deleted. Not stable v1.0.0.

## Build 33 — reconnect and draft protection
Daily autosave resumes on reconnect only for the open, same-location draft using the existing conflict-checked writer. Browser unload warning protects pending daily edits; no persistent private cache added. Client validates scope, date and allowed marks before save. Syntax checked; hosted browser and recovery tests pending. Builds 32 and 34–37 remain open; no stable release claimed.

## Build 34 — visible autosave control
Moved the existing checked dailyAuto control outside bulk settings; no change to save logic. Static markup checked for unique ID and container closure. Live mobile verification pending. Stable release gates remain open.

## Build 35 — native typography
Use platform system fonts and tabular attendance numerals without external font requests. No database or attendance logic change. Backup and stable release gates remain open; build number is not proof of backup completion.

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

## Build 37 — register rendering optimization
Avoid repeated per-guard DOM reads, date-list allocation and quadratic indexOf for serial numbering. JS syntax and 45 synthetic filter parity comparisons passed. Actual mobile timing, PDF rendering and backup recovery remain unverified.

## Build 38 — compact public register
Today moved beside month; search, personal attendance and settings share a row in viewer mode, restored to original toolbar on exit. Compact mobile header and filters. Syntax and unique control IDs checked; live viewport rendering not verified. No database changes.

## Build 39 — startup hotfix
Move viewerControlHomes initialization before startup; constrain compact viewer flex widths. Syntax and six simulated control relocation transitions passed. Live browser verification pending.

## Build 41 — designation and loading animation
Reuse existing guards.rank field; editable custom rank and list-only column. Public rank display depends on viewer payload; not verified. Restore three shimmer lines and indeterminate top progress. Syntax passed; live rendering and PDF/Excel rank integration pending.

## Build 42 — rank before guard name in both register modes
Rank column now follows serial and precedes name, including sticky register offsets. Syntax and source order checked. Public payload and live layout not verified.

## Build 43 — public rank and matching cells
Production view-attendance Edge v4 active; both public_read and authorized link read now select existing rank, no auth changes. Deployed source retrieved and verified. Rank body cells match name background. Live HTTP and mobile rendering not tested. No business data writes.

## Build 44 — rank background specificity fix
Removed gray fallback from higher-specificity monthly rank rule and explicitly matched body/header/selection backgrounds in both modes and themes. CSS source checked; browser rendering not verified. No database or JS changes.

## Build 45 — register visual finishing
CSS-only native touch scrolling, horizontal overscroll containment, restrained status palette, clearer typography and grid lines, dark mode preserved. No new features or data changes. Live scrolling and rendering not measured.

## Build 46 — update banner version alignment
Builds 44–45 changed manifest but left app entrypoint at 43, causing persistent update notification. Align entrypoint and manifest at 46; static equality check passed. Live cache behavior not verified.

## Build 47 — background refresh optimization
Skip automatic background refresh when navigator.onLine is false; existing online event resumes refresh. Reuse local date and date key in register headers. Four simulated online/busy combinations passed; hosted browser and full CI remain unverified. No database changes.

## Build 48 — lightweight status and version checks
Avoid repeated identical status DOM writes and skip version checks while offline. Eight simulated condition checks passed; full CI and live browser verification pending. No database changes. Duplicate CSS cleanup deferred until visual regression tests.

## Build 48 — user acceptance and feature freeze
Owner reported successful attendance save, offline/reconnect, Realtime, admin permission, report, and mobile/desktop testing. These are user-reported acceptance results, not independently instrumented tests. Feature freeze requested. Remaining gates: exact CI/deployment verification, final security review, private encrypted backup activation, hosted recovery and failure notification. No stable release claimed.


## Build 55 — Guard contact profile activation (2026-12-07)
- Separate RLS profile table keyed by employee code, optional phone/email and compressed photo, public sharing opt-in; existing attendance register payload unchanged.
- Staging and production migration/Edge Function deployed; hosted staging synthetic privacy tests passed; test fixtures removed. Production 27 guards and 835 attendance rows unchanged at activation. Full live browser verification and legacy regression remain pending. See `database/BUILD-55-PROFILE-NOTES.md` for evidence and limitations.


## Build 56 — Profile stability polish (2026-12-07)
- No schema/backend changes or new data fields. Photo encode/decode failures prevent accidental saving; old image stays untouched until successful save. Reconfirm consent if shared content changes; empty fields clear corresponding consent. Save feedback, duplicate click guard, cancel confirmation, mobile input/preview/accessibility polish and small-image no-upscale optimization. Staging legacy test opens location before checking loaded status. Candidate CI and live verification reported separately.


## Build 57 — UI and performance refinement
- Profile name/rank/contact/month hierarchy, sticky close, larger on-demand image, accessible inline icons, reduced-motion skeleton, scoped retry. No new database fields, no logo replacement, no third-party fonts. Retain profile DOM only during same open dialog and exact account/site/guard/connection scope; discard on close. Coalesce simultaneous public location-list requests without caching publication status. Version check generation guards and UI message reset. Legacy PDF verification adjusted to current visible report labels and human-readable period while retaining page/embedded font/last date/geometry assertions. Full regression and live performance measurements must be verified separately.


## Build 58 candidate — incremental register and read cancellation
- Preserve table and visible row/cell identity on same scope/month/day layout; update text/classes only when changed. Delegated click and keyboard handlers use current guard records; no per-cell closures. Cross-scope rebuild retains isolation. Abort superseded public attendance reads, profile reads and version fetches; one bounded retry only for public attendance transport failure, never writes/PIN/auth errors. Adaptive animation and layout polish, async photo decoding and smaller canvas lifetime. Existing lazy module loading, preconnect and privacy defaults retained. No DB or logo change. Comparative Chromium benchmark and full CI required before main promotion; physical device and real network timing separate.


## Build 72 — final maintenance candidate (2026-12-10)
See `FINAL-STABLE-BUILD.md`. Preserve approved Build 71 UI and all functions. Stable promotion requires full CI and deployment verification. No new features or production data changes.


## Build 73 — register readability (candidate)
Owner-approved exception to UI freeze, limited to monthly register. Weekday labels, distinct D/N header tones, date-pair dividers, today column borders and blank shading, stronger P/O/A and totals, clearer names, not-marked legend. Both themes and screen sizes; unchanged register geometry settings, permissions, attendance rules, data, four duty modes and PDF generator. Full CI and real-device verification separate.


## Build 74 — reading navigation polish (candidate)
Wrapped guard names, persistent selected-row boundary without changing P/O/A colors, mobile and desktop Today jump respecting actual frozen name width and zoom, no unnecessary current-month fetch, correct weekly navigation and return from summary. Preserve all four duty modes and write logic. Build 73 CI passed; combined candidate must pass before release.


## Build 75 — register reading tools candidate
Single-day date range with within-month previous/next, daily hours, all-active-guard summary (shift totals include OT; absent means both A; unmarked means neither recorded), date-range filters and rank/code search, persistent selected date cross-highlight, compact focus toolbar for mobile/desktop/admin. Daily mode fits width and preserves monthly footer statistics. No new writes or backend changes. Native scrolling, no per-cell animations; full CI and physical device verification required before declaring stable.


## Build 76 — final speed and stability candidate
See FINAL-STABLE-BUILD.md. Preserve approved Build 75 user experience. Full CI and live deployment verification required. No new feature or backend changes.


## Build 77 — Super Admin company-management safety fix
Admin deletion intentionally retains company and attendance. Manage Data now explicitly offers Remove from website (archive), Edit company name, Restore company, and permanent delete only for archived unused companies after metadata download, typed confirmation, and verified Super Admin password. Transactional backend denies any guard, attendance, audit, lock, correction, viewer link or membership dependencies. No real data deletion during rollout. Approved Build 76 register/UI unchanged. Deploy migration and edge update before frontend.


## Build 87 — permanent update lifecycle
- Production shell requests bypass stale HTTP caches using scoped network-only service-worker handling and Vercel no-store headers. API/auth/staging remain untouched.
- Each new build is acknowledged only when the running module has actually reached that version. A normal reload after a notice can self-correct once; a failed cache-busting reload gets one bounded retry, then an explicit retry state rather than a recurring timed notification. No forced reload during active edits. Keep HTML entry/preload and version.json aligned for each release (CI checks consistency).
- Added update lifecycle unit and Chromium scenarios; existing viewport search test waits for the mobile input to move before typing. Previous Build 86 viewer test failed on that search assertion; full new CI and live mobile acceptance still required.


## Build 88 — operation feedback
Shared lightweight accessible operation feedback for owner mutations, guard management, attendance writes, corrections, salary deductions, profile saves, sharing and report actions. Confirmed writes only show success; cancellation never reports a save, errors and refresh failures are distinct. No database changes or new dependencies. Build 87's synthetic update test had a premature URL assertion; now waits for URL and app readiness. Full CI and mobile verification required.


## Build 89 — owner deletion clarity and latency
Company delete prerequisites now visible and update as entered, backup initiation enables the button, metadata backup state survives in-session rerenders when company/location metadata is unchanged. Persistent local outcome and busy button feedback complement toasts. Owner independent reads are concurrent; confirmed writes report immediately while lists refresh. Existing backend deletion safeguards unchanged. Added synthetic Chromium failure and success deletion tests. No live deletion performed.


## Build 90 — archive lifecycle
Active/Archive lists for admins and company data; admin archive atomically disables login, revokes sessions and deactivates exclusive assigned locations. Shared locations remain active. Restore reactivates only locations hidden by this workflow whose company is active. Company permanent deletion retains empty-only backend checks, automatically starts metadata download and requires password plus confirmation. Admin permanent deletion is exposed only in Archive, preserves attendance and hides exclusive locations first. Production migration applied; staging and live end-to-end tests not verified. No actual admin or company archived or deleted during development.


## Build 91 — guard duty requests
Public register and profile now offer PIN-protected date and monthly structured requests. Only public published live locations; private token links excluded for now. Admin issues an eight-digit PIN from guard profile. Request inbox shows recorded state at submission and requested state, supports approve/edit/reject through atomic server review using existing attendance compare-and-swap. No new polling; history loads on demand. Production database migrations applied; staging and full end-to-end testing remain unverified.


## Build 92 — public monthly draft
No PIN in UI; public submissions explicitly unverified. Calendar draft supports all eligible dates, preview, and one batch submit. Server validates public site, employment, date, lock, duplicate, snapshot and bounded request counts. Admin can select, edit, approve or reject grouped dates atomically. No public request history in this build to avoid disclosing review metadata to unauthenticated users. Old PIN endpoints retained temporarily for older cached builds. No polling or new dependencies. Production migration applied; full browser and staging testing pending.

Public wrapper permission follow-up: anonymous role cannot look up private schema, so narrow public wrapper is security definer with empty search path; private implementation execution revoked for clients. Anonymous validation reached and rejected empty submission; anonymous approval and attendance UPDATE grants absent.


## Build 93 — review permission and Super Admin inbox
Production grant UPDATE(approved_mark) to authenticated corrects approval/rejection failure while retaining correction RLS and attendance permissions; anon cannot review or update attendance. Synthetic transactional test under actual anon/authenticated roles passed public submission, location-admin two-date approval with adjusted OT, denial of cross-location read/review, Super Admin rejection, and rollback. Three real pending rows remained unchanged. Owner dashboard count is loaded on entry/return and after reviews; central inbox defaults to all months, displays company/location, and uses a paginated RLS-scoped request read. No new timer. Synthetic Chromium inbox regression added; full CI and live browser verification pending.


## Build 94 — compact Super Admin overview
Recent company activity is collapsed by default and its rows are created only on expansion. Displays eight recent entries at a time, with Show more, company filtering and plant-specific shortcuts. Closing history removes rendered rows. Existing dashboard activity payload and full reports are preserved. No new network requests, timer, dependency or database migration. Compact overview header, KPI spacing and responsive navigation. Added synthetic Chromium regression for collapsed history, pagination, company filtering and plant shortcut. Build 93 full CI passed; Build 94 full CI/live mobile validation pending.


## Build 95 — final maintenance and cleanup
Build 94 exact CI passed. Only the visible Super Admin tab now constructs its DOM; removed discarded quick-action controls and duplicate rendering/search work. Register shares matched guard lists, precomputes filter date keys and avoids repeated date formatting for missing attendance checks; duty draft unused state removed. Four obsolete standalone design candidate notes consolidated into FINAL-STABLE-BUILD.md (originals recoverable from Git). Runtime assets, staging, migration, security and recovery files retained. No schema, attendance, salary, request approval, permissions or cache-policy changes. No dependencies added. Added synthetic browser assertion for zero hidden management inputs created on overview, plus filtered-register unit checks. Full candidate CI and live device verification pending; no measured speed claim until benchmark completes.
