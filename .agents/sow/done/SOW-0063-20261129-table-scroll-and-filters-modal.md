# SOW-0063 - Scroll table rows in place and move filters into a modal

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work.

## Requirements

### Purpose

On long tables the page header, toolbar and table header scroll away, and the filter buttons crowd the toolbar (ten on Jobs). The user wants the rows to scroll under a fixed page header and toolbar, and the filters gathered behind one button that says how many are applied.

### User Request

"I want to make the table scrollable in y axis so that the header of the page and the filters stay fixed, and only the rows of the table scroll. Also, I want to hide all filters (right of the search input) into a filters menu. If any filter is applied, the filters accessor should show an indicator like "x filters applied". Opening the filters accessor should show a modal with the filters and an option to clear all filters."

Also: re-record the demo video at the end of this SOW (moved here from SOW-0062 decision 12A at the user's request).

### Assistant Understanding

Facts:

- The browser window scrolls every page; the page area is `SidebarInset` with an inner `mx-auto max-w-6xl px-8 py-6` box (`src/ui/components/Layout.tsx`).
- Tables render in a `Card` (`overflow-hidden`) around shadcn `Table`, whose container scrolls sideways only (`src/ui/components/ui/table.tsx:9`, `overflow-x-auto`); pinned columns are `position: sticky` inside it (`src/ui/components/DataTable.tsx`).
- The toolbar (`TableToolbar`, `src/ui/components/TableView.tsx:231-275`) holds the search box, one `ColumnFilter` popover per filter (two for a date column, "from" and "to"), Reset when searched or filtered (clears search and filters, keeps sort), then the `end` slot (Columns), and "Showing N of M <rows>" under it. Jobs has 10 filter buttons, Runs 7, Applications 6. The Dashboard uses the same toolbar without a table (`DashboardPage.tsx:218`).
- Filter state lives in the URL (and, for Applications and the Dashboard, the saved view) through `useTableView`; `view.filtered` covers search and filters; `view.reset` clears both.
- shadcn `dialog.tsx` is installed; Accordion is not.
- A sticky table header cannot stick to the window while the table sits inside a horizontal scroll box, so a window-scroll design would cost sideways scrolling and pinned columns.

Inferences:

- Making the page area its own scroll box lets table pages size the table card to the remaining height with CSS only.

Unknowns:

- None blocking; layout details are checked in a real browser on every screen.

### Acceptance Criteria

- Jobs, Applications and Runs fill the window: page header, page controls, toolbar and "Showing" line stay in place; only the table's rows scroll, inside the card, with the header row sticky and pinned columns still sticky sideways. The table box is a focusable region named "<Rows> table". Other pages scroll as before inside the page area. Browser pass on every screen.
- In a short window the table box keeps at least about six rows of height and the page scrolls instead. Browser pass.
- The toolbar shows the search box, a Filters button ("Filters", or "1 filter applied" / "<n> filters applied", counting columns, a date range once), Reset as today, and Columns. UI tests.
- The Filters button opens a centered modal dialog with one collapsible section per filter (name and current value in its heading; the existing checklist, text and calendar controls inside; a date column's "from" and "to" side by side), a live "Showing N of M <rows>" line and "Clear all filters", which clears filters and keeps search and sort. Changes apply at once and update the URL and saved views as today. UI tests.
- The Dashboard toolbar gets the same Filters button and modal. UI tests.
- `npm test`, `npm run typecheck`, `npm run build` pass; spec, README, testing skill, AGENTS.md updated; `dashboard.png`, `jobs.png`, `applications.png` re-taken; demo video re-recorded and uploaded by the user.

## Analysis

Sources checked:

- `src/ui/components/TableView.tsx`, `src/ui/hooks/use-table-view.ts`, `src/ui/table-view.ts`, `src/ui/components/DataTable.tsx`, `src/ui/components/ui/table.tsx`, `src/ui/components/Layout.tsx`, `src/ui/pages/{Jobs,Applications,Runs,Dashboard}Page.tsx`.
- Spec `.agents/sow/specs/product-v1.md` table bullets; README table bullets; testing skill "Table toolbars" bullet; AGENTS.md screenshot and demo video notes; `scripts/demo-video/record.mjs` (opens no filter; scrolls the window on the Dashboard scene, lines 474 and 481).
- Pending SOWs: SOW-0005 (hardening backlog), SOW-0058 (one-time view in a new tab; touches the shared view hook, not the toolbar layout). No overlap with the decided behaviour; SOW-0058 must keep working with the modal (it changes how a view is opened, not how filters are edited).

Current state:

- See Facts.

Risks:

- Changing the page area into a scroll box affects every page (scroll position on navigation, keyboard scrolling, `window.scrollY` in the screenshot procedure).
- Sticky header cells in pinned columns need a higher stacking order than body cells, or rows paint over the header corner.
- Many page tests open filters from the toolbar; keeping the "Filter by <column>" names inside the modal limits the churn.
- The demo video script scrolls the window on the Dashboard scene; with the page area as the scroll box that would silently do nothing, so it must scroll `main`. (The SOW draft first said the storyboard opens a filter; it does not, corrected on reading the script.)

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- The page scrolls as a whole (window scroll) and the table's own box scrolls only sideways, so the header and toolbar leave the screen. The toolbar renders one button per filter, which grows with the number of columns.

Evidence reviewed:

- Files listed under Analysis.

Affected contracts and surfaces:

- UI: Jobs, Applications, Runs pages (layout, toolbar); Dashboard toolbar; every page's scroll container (Layout).
- Spec table and sidebar-adjacent layout bullets; README; testing skill; AGENTS.md screenshot note (`window.scrollY` no longer the page scroll); demo video script.
- Tests: Jobs, Applications, Runs, Dashboard page tests; Layout tests.
- New shadcn component: Accordion (registry source, `cn` import fix per AGENTS.md).

Existing patterns to reuse:

- `ValuesFilter`, `TextFilter`, `DateFilter`, `summary` in `TableView.tsx`; `useTableView` state and `reset`; shadcn `Dialog`; the focusable scroll region pattern of the Journey graph (SOW-0052 decision 6); `DataTable` sticky pin styles.

Risk and blast radius:

- Every page's scrolling; table pages' layout; filter interaction in four pages. No server or data change; URL and saved-view formats unchanged.

Sensitive data handling plan:

- Invented test data; screenshots and video from the sandbox and demo data only; never Settings → Agent or Data.

Implementation plan:

1. Layout: page area as a full-height scroll box; table pages opt into a full-height column layout.
2. DataTable: card fills the remaining height (minimum about six rows), the table container scrolls both ways, header row sticky (pinned header cells above pinned body cells), focusable region.
3. TableView: `FiltersDialog` (Accordion sections reusing the controls, live count, Clear all filters), Filters button with the count; toolbar keeps search, Reset, `end`.
4. Tests for all four pages; Layout test for the scroll box.
5. Spec, README, skill, AGENTS.md; screenshots; demo video script and recording; user uploads the video.

Validation plan:

- Page and Layout tests; `npm test`, `npm run typecheck`, `npm run build`.
- Browser pass on every screen at 1440x900 and a short window, both sidebar states, both themes; pinned columns plus sticky header; keyboard scrolling of the table region; filters modal on all four pages.
- Independent reviewer subagent.

Artifact impact plan:

- AGENTS.md: screenshot note (scroll container), shadcn Accordion note if needed.
- Runtime project skills: `project-testing` "Table toolbars" and "Table columns" bullets.
- Specs: `product-v1.md` table toolbar and layout bullets.
- End-user/operator docs: README table bullets; three screenshots; demo video and its two README attachment links.
- End-user/operator skills: none exist.
- SOW lifecycle: carries the demo video from SOW-0062.

Open-source reference evidence:

- None needed; shadcn sources are owned in the repository.

Open decisions:

- None; decisions 4-10 below.

## Implications And Decisions

User answered "All recommended" on 2026-11-29 (numbering continues the list that held SOW-0062's review decisions 1-3).

4. Vertical scroll: A. The page area becomes its own scroll box; Jobs, Applications and Runs fill the window and only the table card's rows scroll, header row sticky, pinned columns kept; the table box is a focusable region. Rejected: B (sticky to the window; breaks sideways scrolling and pins), C (JavaScript-measured height).
5. Short windows: A. The table box keeps a minimum of about six rows; below that the page scrolls.
6. Container: A. A centered modal dialog.
7. Layout inside: A. One collapsible section per filter with its current value in the heading; the existing controls inside; date "from" and "to" side by side; shadcn Accordion.
8. Apply: A. Changes apply at once, with a live "Showing N of M" line in the modal.
9. Clearing: A. "Clear all filters" in the modal clears filters, keeps search and sort; the toolbar's Reset stays as today.
10. Button: A. "Filters" or "<n> filter(s) applied", counting columns (a date range once); the Dashboard toolbar gets the same.

Review decisions (user answered "All recommended" on 2026-11-29):

11. Keyboard scrolling after the review found that, with the page area as the scroll box on every page, keys pressed after clicking a sidebar link scrolled nothing (confirmed on Profile at 600 px: PageDown, Space and ArrowDown left it at 0; after clicking the page, PageDown scrolled 560 px): A. Only `data-fill-page` pages (Jobs, Applications, Runs) make the page area a scroll box; every other page scrolls the window as before. Amends 4A's "other pages scroll inside the box" while keeping its goal. Rejected: B (focus the page area on every navigation), C (accept).
12. Short windows lose the bottom gap below the table card (only when the window cannot fit the 20rem minimum): A. Accepted. Rejected: B (an extra spacer).

Interpretation recorded for 5A: the minimum is a fixed 20rem (`min-h-80`), about six Applications rows or three Jobs rows; six Jobs rows (about 90 px each) would make the Jobs page scroll as a whole even at 900 px. Reported to the user.

## Plan

See Implementation plan.

## Execution Log

### 2026-11-29

- Created while closing SOW-0062, to carry the demo video re-recording and the user's decisions 4A-10A.
- Layout: `Layout.tsx` page area and column; `data-fill-page` on Jobs, Applications and Runs with `min-h-0 flex-1` columns. First browser pass showed the table box growing to its content (999 px) and the page scrolling instead: flex items keep `min-height: auto`; lifted on the way to the table (`has-[[data-fill-page]]:min-h-0`, page and content `min-h-0`).
- `ui/table.tsx`: marked local change, `containerProps` for the scroll container. `DataTable.tsx`: `label` prop, wrapper `min-h-80 flex-1`, card `max-h-full`, scrolling region, sticky header cells (`headClass`, `data-pinned`), header line as a shadow, focus ring on the card.
- `ui/accordion.tsx` from `npx shadcn@4.23.0 view accordion`, `cn` import fixed. `TableView.tsx`: `FilterSection`, `FiltersDialog` replace `ColumnFilter`; `use-table-view.ts`: `clearFilters`.
- Tests: `test/ui/filters.ts` helpers; Jobs, Applications, Runs, Dashboard tests moved to the dialog; new tests for the scroll region, Clear all filters (Applications shared view and Dashboard stored view), the count, Layout classes. Header pin assertions moved from the `sticky` class (now on every header cell) to `data-pinned`.
- Browser pass found empty states stretching to the bottom (shadcn `Empty` is `flex-1`; `flex-none` added) and the table focus ring hidden under the sticky header (moved to the card).
- `scripts/demo-video/record.mjs`: no change needed after decision 11A (the Dashboard scrolls the window again); an interim edit to scroll `main` was reverted.
- Independent review (general-purpose subagent, read-only, given the code and the decisions, not the assistant's conclusions). Findings: (1) keyboard scrolling after a sidebar click broken on pages without a table: confirmed in the browser, decision 11A; (2) "Profile not found" stretched: resolved by 11A; (3) focused controls could scroll under the sticky header: `scroll-pt-10`; (4) focus lost after Clear all filters disabled its button: focus moves to the dialog, test proven able to fail; (5) doubled header line at rest: row border removed; (6) short windows lose the bottom gap: decision 12A (accepted); (7) focus rings clipped in sections: `px-1`; (8) layout chain only class-tested: real-browser evidence below, Dashboard clear-all test added; (9) AGENTS.md owned-file and screenshot notes: updated.
- Decisions 11A and 12A applied; spec, README, AGENTS.md, testing skill updated; `dashboard.png`, `jobs.png`, `applications.png` re-taken; demo video recorded (`npm run demo:video`, 89.9 s, same storyboard).
- The user uploaded the new `demo.mp4` in a posted GitHub comment; the attachment link was read from the comment through the GitHub API, fetched anonymously (HTTP 200, `video/mp4`, 2191875 bytes, SHA-256 identical to `docs/video/demo.mp4`), and both README attachment links were replaced.

## Validation

Acceptance criteria evidence:

- Table pages fill the window, only rows scroll, header sticky, pinned columns kept, focusable region: `JobsPage.test.tsx` "scrolls its rows in a named, focusable box under a sticky header row", `Layout.test.tsx` "lets the main area shrink below its widest content" (page-area classes only for `data-fill-page` pages); pin tests now check `data-pinned`. CSS behaviour is checked in the browser (below), since jsdom has no layout.
- Short windows: browser pass at 560 px (table 20rem, page fits with its gap) and the earlier 560 px run before 11A (page area scrolled by 16 px).
- Filters button and count: Jobs "filters by checked values with counts…" (`Filters`, `1 filter applied`), the Found date test (a range counts once), Applications "filters the Applied date from a day on…", Dashboard "saves the filters…", "drops stored values…".
- Dialog sections, live count, Clear all filters keeping search and sort, saved views: Applications '"Clear all filters" clears and saves the filters, keeping the search and sort' (focus stays in the dialog), Dashboard '"Clear all filters" clears and saves the filters, keeping the search', and every converted filter test in Jobs, Applications, Runs and Dashboard.

Tests or equivalent validation:

- `npm test`: `Test Files  91 passed (91)`, `Tests  1602 passed (1602)`; 0 warning, `act(...)` or stderr lines.
- `npm run typecheck`: clean. `npm run build`: succeeds; main UI chunk 802.01 kB (243.31 kB gzip) against 792.14 kB (240.49 kB gzip) at SOW-0062, the Accordion and dialog code; the 500 kB notice pre-existing.
- Proven able to fail: removing the focus move after Clear all filters fails the Applications clear test.

Real-use evidence:

- `npm run sandbox:mock` in Chromium (Playwright from `.tmp/pw`): at 1440x900 Jobs fits the window (document 900 of 900), the table region scrolls (998 of 658 px), the header row stays while rows scroll, pinned Company and Actions keep their place with the header corner above body cells; Runs' card is as short as its six rows; at 560 px the table keeps 20rem; Profile scrolls the window with PageDown right after a sidebar click (560 px); the Dashboard scrolls the window (1482 of 900) and the dialog's scroll lock holds (wheel outside left it at 0); the filters dialog on Jobs and Dashboard, light and dark: sections with values in headings, date "from" and "to" side by side, live count, "2 filters applied", Clear all filters back to "Showing 11 of 11 jobs"; arrow keys scroll the focused table region (240 px) with the ring on the card; "Profile not found" at its own height; empty states at their own height.
- Demo video watched as a contact sheet of frames every 6 s: all scenes present, new sidebar footer and Filters button visible, invented data only.

Reviewer findings:

- Execution Log 2026-11-29: nine findings, all handled (code fixes with tests, decisions 11A and 12A, browser evidence, docs).

Same-failure scan:

- `rg "window\.scroll|scrollY" src scripts`: only the demo script's Dashboard scene, which scrolls the window and stays correct under 11A. `rg ColumnFilter src`: none. Other `Empty` uses inside `data-fill-page` pages: the three page empties and `NoMatches`, all `flex-none`.

Sensitive data gate:

- Screenshots and video show only sandbox or demo data (invented companies, `example.com` addresses, the placeholder CV); no Settings → Agent or Data screen; checked by eye. The attachment URL is public by design (README). Tests use invented data.

Artifact maintenance gate:

- AGENTS.md: owned shadcn files (`accordion.tsx` registry source, `table.tsx` local change); screenshot note (table pages do not scroll the window).
- Runtime project skills: `.agents/skills/project-testing/SKILL.md` Filters dialog bullet and the rewritten Table toolbars bullet.
- Specs: `.agents/sow/specs/product-v1.md` page area and table scrolling bullet, toolbar and filters text, date sections, value checklist width.
- End-user/operator docs: README table bullets; `docs/images/{dashboard,jobs,applications}.png`; `docs/video/demo.mp4` and `demo-poster.png`; both README attachment links. Other images do not show a table toolbar or a table page.
- End-user/operator skills: none exist.
- SOW lifecycle: `Status: completed`, moved to `done/` in the work commit; carries SOW-0062's video follow-up, now done.

Specs update:

- Updated, see above.

Project skills update:

- Updated, see above.

End-user/operator docs update:

- README, three screenshots, video and links.

End-user/operator skills update:

- None exist.

Lessons:

- Making a non-window element the page's scroll box breaks keyboard scrolling from focus outside it (the sidebar); keep the window as the scroll container unless a page needs its own.
- A chain of flex items keeps `min-height: auto`; a child that should scroll needs `min-h-0` on every flex ancestor up to the sized one, and only a browser shows whether it worked.
- shadcn `Empty` carries `flex-1`; it stretches as soon as a parent becomes a flex column.
- A disabled-on-success button drops focus to the body inside a modal; move focus before it turns off.

Follow-up mapping:

- No deferred items. SOW-0062's demo video follow-up is implemented here.

## Outcome

On Jobs, Applications and Runs only the table's rows scroll, under a sticky header row, with the page header and toolbar in place. Filters moved behind one button that counts them and opens a dialog with a section per filter, a live count and Clear all filters, also on the Dashboard. README media, including the demo video, show both this and the collapsible sidebar.

## Lessons Extracted

See Validation, Lessons; the testing skill and AGENTS.md carry the reusable parts.

## Followup

None.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
