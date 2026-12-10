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
