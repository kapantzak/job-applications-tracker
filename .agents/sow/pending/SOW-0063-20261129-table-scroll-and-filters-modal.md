# SOW-0063 - Scroll table rows in place and move filters into a modal

## Status

Status: open

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: decided; starts once SOW-0062 is committed.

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
- Spec `.agents/sow/specs/product-v1.md` table bullets; README table bullets; testing skill "Table toolbars" bullet; AGENTS.md screenshot and demo video notes; `scripts/demo-video/record.mjs` (opens filters in its storyboard).
- Pending SOWs: SOW-0005 (hardening backlog), SOW-0058 (one-time view in a new tab; touches the shared view hook, not the toolbar layout). No overlap with the decided behaviour; SOW-0058 must keep working with the modal (it changes how a view is opened, not how filters are edited).

Current state:

- See Facts.

Risks:

- Changing the page area into a scroll box affects every page (scroll position on navigation, keyboard scrolling, `window.scrollY` in the screenshot procedure).
- Sticky header cells in pinned columns need a higher stacking order than body cells, or rows paint over the header corner.
- Many page tests open filters from the toolbar; keeping the "Filter by <column>" names inside the modal limits the churn.
- The demo video storyboard opens a filter popover; its selectors must follow.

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

## Plan

See Implementation plan.

## Execution Log

### 2026-11-29

- Created while closing SOW-0062, to carry the demo video re-recording and the user's decisions 4A-10A.

## Validation

Acceptance criteria evidence:

- Not started.

Tests or equivalent validation:

- Not started.

Real-use evidence:

- Not started.

Reviewer findings:

- Not started.

Same-failure scan:

- Not started.

Sensitive data gate:

- Not started; plan in the gate.

Artifact maintenance gate:

- Not started.

Specs update:

- Not started.

Project skills update:

- Not started.

End-user/operator docs update:

- Not started.

End-user/operator skills update:

- Not started.

Lessons:

- Not started.

Follow-up mapping:

- Not started.

## Outcome

Pending.

## Lessons Extracted

Pending.

## Followup

None yet.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
