# SOW-0060 - Show, hide, pin and reorder table columns

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work after the user's approval.

## Requirements

### Purpose

Tables with many columns, like Jobs, are hard to scan. The user wants to choose which columns a table shows, keep chosen columns in view while the table scrolls sideways, and put columns in the order they prefer.

### User Request

GitHub issue #51 "Tables columns": "Some tables have many columns, like the `/jobs` table. Users should be able to toggle column visibility, pin and reorder columns." The user asked to implement the issue.

### Assistant Understanding

Facts:

- Three list tables exist: Jobs (`src/ui/pages/JobsPage.tsx`, 7 data columns plus Actions), Applications (`src/ui/pages/ApplicationsPage.tsx`, a Select checkbox, 4 data columns, Actions) and Runs (`src/ui/pages/RunsPage.tsx`, 5 data columns plus Actions). The Dashboard has the Applications toolbar but no table.
- Search, sort and filters live in `src/ui/table-view.ts`, `src/ui/hooks/use-table-view.ts` and `src/ui/components/TableView.tsx` (SOW-0029, 0040, 0046, 0054, 0057). Every page writes its header and cell markup by hand; `pl-4`/`pr-4` sit on the first and last cell.
- Some `ColumnDef`s are filter-only with no table column (Jobs `run` and `application`, Applications `reached`).
- The table container scrolls sideways (`overflow-x-auto`, `src/ui/components/ui/table.tsx:9`).
- `@tanstack/react-table` latest is 9.3.1 (npm dist-tag `latest`). v9 features are opt-in (`tableFeatures`); pin regions are `start` and `end`; pinned columns display in `columnPinning.start`/`end` order before and after the unpinned columns in `columnOrder` order (`table-core/dist/features/column-pinning/orderByColumnPinning.js`); `column.getStart('start')`/`getAfter('end')` sum the numeric sizes in `columnSizing` state, not rendered widths (`columnSizingFeature.types.d.ts`, TanStack docs `guide/column-sizing.md`).

Inferences:

- Pinning only shows an effect when a table is wider than its card; hiding columns also reduces the need for it.

Unknowns:

- None blocking. Whether Jobs overflows at common widths is checked in the real-browser pass.

### Acceptance Criteria

- Jobs, Applications and Runs each have a "Columns" button in the toolbar that opens a popover listing that table's columns in display order, each with a Show checkbox, Move up / Move down buttons and Pin left / Pin right toggles, plus "Reset columns". Verified by UI tests.
- Hiding a column removes its header and cells; moving changes header and cell order; pinning moves the column to the start or end and makes its header and cells sticky with offsets from measured widths. Verified by UI tests (order, classes) and a real-browser check (offsets while scrolling).
- Actions cannot be hidden but can be moved and pinned; the Applications Select column is not listed, stays first, and is sticky whenever any column is pinned left; the last visible data column cannot be hidden. UI tests.
- Hiding the sorted column clears the sort; search and filters are unchanged by visibility. UI tests (URL and storage assertions).
- The layout is saved in `localStorage` under `table-columns:<table>` (`jobs`, `applications`, `runs`), the same for every profile, read back on load; stale ids are dropped and new columns appear visible at the end; a layout equal to the default removes the key. Unit tests on the layout parser and UI tests.
- With nothing stored, every table looks as before (all visible, current order, nothing pinned). Existing page tests pass unchanged in behaviour.
- `npm test` and `npm run typecheck` pass; `npm run build` succeeds; README, spec and screenshots updated; demo video re-recorded.

## Analysis

Sources checked:

- `src/ui/table-view.ts`, `src/ui/hooks/use-table-view.ts`, `src/ui/components/TableView.tsx`, `src/ui/view-storage.ts`, `src/ui/application-view.ts`.
- `src/ui/pages/JobsPage.tsx`, `ApplicationsPage.tsx`, `RunsPage.tsx`, `DashboardPage.tsx`.
- `src/ui/components/ui/table.tsx`.
- `.agents/sow/specs/product-v1.md` (User interface, table bullet), `README.md:331`.
- Pending SOWs: SOW-0005 (focus after row removal; no overlap with columns), SOW-0058 (one-time views in a new tab; touches `useSharedTableView`, not columns).
- TanStack Table v9 docs (Context7 `/tanstack/table`) and the installed `@tanstack/table-core` 9.3.1 type definitions.

Current state:

- No column configuration exists; header and cell markup are duplicated per page.

Risks:

- Refactoring the three pages' table markup can break existing page tests or the merge selection; tests query by role and catch it.
- Sticky cells need opaque backgrounds in both themes and the row hover tint.
- jsdom has no layout, so pin offsets are checked only in a real browser.
- A URL or saved view can carry a sort on a column hidden in the stored layout (for example a saved Applications view sorted by Applied with Applied hidden); decision 6B covers hiding, not arrival. Reported to the user as a residual edge.

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- Tables render a fixed column set written by hand in each page, so there is no place to apply a per-user column layout. The fix makes the tables column-driven through TanStack Table (decision 2B) for columns only (decision 10A), with the layout kept in `localStorage`.

Evidence reviewed:

- See Analysis. TanStack facts from the installed package `node_modules/@tanstack/table-core/dist/features/column-{pinning,ordering,visibility,sizing}/*.d.ts` and `orderByColumnPinning.js`.

Affected contracts and surfaces:

- UI: Jobs, Applications, Runs tables and toolbars; new `localStorage` keys `table-columns:jobs|applications|runs`.
- No server, API, schema, prompt or agent change.
- `package.json` / `package-lock.json`: `@tanstack/react-table` in `devDependencies` (AGENTS.md rule for UI-only packages).
- Spec `product-v1.md` User interface; README table bullet; `docs/images/jobs.png`, `applications.png`; demo video.

Existing patterns to reuse:

- `TableView` (search, sort, filters) stays the row engine; TanStack gets `view.visible` as its data.
- `SortableHead` sort button and `aria-sort`; the toolbar layout in `TableToolbar`; storage error handling from `view-storage.ts` (storage may throw).
- shadcn `Popover`, `Checkbox`, `Button`, `Label` already used by the filters.

Risk and blast radius:

- UI-only; regressions limited to the three tables. Bundle grows by the TanStack table-core features used; recorded at build.
- Stored layout is untrusted JSON; parsed defensively and never breaks a page.

Sensitive data handling plan:

- No personal data involved. Tests use invented companies (Acme, Globex) and `example.com`. Screenshots and video come from `sandbox:mock` invented data and are checked before commit.

Implementation plan:

1. `src/ui/column-layout.ts`: pure layout model (state shape, parse/sanitize stored JSON, default detection, move within region, pin, visibility rules). Unit tests.
2. `src/ui/hooks/use-column-layout.ts` / `src/ui/components/DataTable.tsx`: TanStack `useTable` with visibility, ordering, pinning and sizing features; controlled state from storage; measured widths for pinned columns via `ResizeObserver`; sticky styles; position-based padding; generic header (sort button from `TableView`) and cell rendering; `ColumnsMenu` popover. Hiding the sorted column clears the sort (`TableView.clearSort`).
3. Migrate Jobs, Applications (Select column fixed first) and Runs to column definitions; add the Columns button to their toolbars.
4. Tests: page tests for hide/move/pin/reset/persistence/sort-clear; existing tests still pass.
5. Real-browser check with `npm run sandbox:mock`; screenshots; spec and README; demo video re-recorded.

Validation plan:

- `npx vitest run` on new and touched files, then `npm test`, `npm run typecheck`, `npm run build`.
- Real browser: pin columns on a narrow viewport and scroll sideways in light and dark themes.
- Independent reviewer once per SOW (project override).
- Same-failure search: every `<Table` usage in `src/ui`.

Artifact impact plan:

- AGENTS.md: add `@tanstack/react-table` to the UI-only devDependency list.
- Runtime project skills: `project-testing` gains the Columns popover testing notes (names, portal, storage key cleanup).
- Specs: `product-v1.md` User interface gets a columns bullet.
- End-user/operator docs: README table bullet; `docs/images/jobs.png`, `applications.png` retaken.
- End-user/operator skills: none exist (AGENTS.md "Output/reference skills: none").
- SOW lifecycle: this SOW moves to `done/` with the work in one commit.

Open-source reference evidence:

- No mirrored repositories were used; TanStack evidence comes from the installed npm package 9.3.1 and its published docs.

Open decisions:

- None; decisions 1-11 below.

## Implications And Decisions

Recorded 2026-11-28 from the user's replies.

1. Tables: **A** - Jobs, Applications and Runs through one shared component.
2. Engine: **B** - adopt TanStack Table (assistant recommended A, extending the local engine; the user chose B).
3. Reorder interaction: **A** - a "Columns" popover in the toolbar with Show checkbox, Move up/Move down, pin control and Reset columns; no drag and drop.
4. Pin: **A** - pin left or right; left-pinned columns move to the start, right-pinned to the end, sticky while the table scrolls sideways.
5. Fixed columns: **A** - Actions can be moved and pinned but never hidden; the Applications Select checkbox is not configurable, stays first, and is sticky whenever anything is pinned left; at least one data column stays visible.
6. Hidden columns: **B** - display only for search and filters; hiding the sorted column clears the sort.
7. Persistence: **A** - `localStorage`, one key per table, the same for every profile.
8. Media: **A** - retake `jobs.png` and `applications.png` and re-record the demo video in this SOW (the user uploads the new video).
9. Default layout: **A** - unchanged: all visible, current order, nothing pinned.
10. TanStack reach: **A** - columns only (definitions, visibility, order, pinning, rendering); `table-view` keeps search, sort, filters and the URL/storage view and passes the processed rows.
11. Pin offsets: **A** - measure rendered widths with `ResizeObserver` into `columnSizing`, so layout stays as today.
12. Sort arriving on a hidden column (after the review): **A** - leave it applied, as today (assistant recommended A, surgical); hiding clears the sort (6B), but a URL or saved view that sorts on a column hidden in the stored layout keeps that order, and the sort shows again once the column is shown. Recorded in the spec.

## Plan

See Pre-Implementation Gate, Implementation plan.

## Execution Log

### 2026-11-28

- Installed `@tanstack/react-table@9.3.1` as a devDependency.
- Added `src/ui/column-layout.ts` (layout model and storage), `src/ui/hooks/use-data-table.ts` (TanStack `useTable` with visibility, ordering, pinning and sizing features over `view.visible`), `src/ui/components/DataTable.tsx` (`DataTable` and `ColumnsMenu`).
- `TableView.tsx`: `SortableHead` split into `SortButton` and `ariaSort` (the header cell is now rendered by `DataTable`); `TableToolbar` gained an `end` slot outside the filter group. `use-table-view.ts`: `clearSort`.
- Jobs, Applications (Select as the fixed `lead` column) and Runs moved to `TableColumn` definitions; classes, titles and sr-only headers carried over; `pl-4`/`pr-4` now follow the displayed first and last column.
- Real-browser check found the opaque pinned header painting over the card's rounded corner; fixed with `overflow-hidden` on the table card.
- Bundle: `dist/ui` main chunk 743.0 kB (224.1 kB gzip) against 686.6 kB (206.1 kB gzip) in the published 0.5.1; the difference also includes SOW-0057 and SOW-0059, so TanStack accounts for at most about 56 kB (18 kB gzip). The 500 kB chunk warning already appeared at 0.5.1 size.
- Re-took `docs/images/jobs.png` and `applications.png`; re-recorded `docs/video/demo.mp4` and `demo-poster.png` (`npm run demo:video`, 90.2 s).
- Independent review (general-purpose subagent, read-only, given the code and the decisions, not the assistant's conclusions). Findings and handling:
  1. High, confirmed: TanStack v9 `flexRender` calls `React.createElement` on any function, and the cell renderers were rebuilt every render, so every cell remounted on every page render (Runs lost "Cancelling…" while polling; Applications row checkboxes, status selects and Jobs buttons lost focus). Fixed: TanStack column defs are id-only and memoised on the ids; `DataTable` renders `TableColumn.cell` directly. Tests added first and seen failing: Runs "keeps showing Cancelling… while a refreshed list still has the run running" (fresh array per poll), Applications "keeps focus on a row control after it changes the page state".
  2. Medium, confirmed in jsdom and Chromium: Move down, pinning and Reset dropped keyboard focus out of the Columns popover (React moves the row's node; an arrow at the end of its region turns off). Fixed: the pressed control is refocused after the layout changes, falling back to the other arrow, then to the first enabled control. Test added first and seen failing ("keeps keyboard focus in the Columns popover while moving and pinning"); Chromium check pressed Enter six times on "Move Kind down" and focus stayed on the arrows.
  3. Low: widths measured in `useEffect` gave one frame at TanStack's default 150 px offsets. Fixed with `useLayoutEffect`.
  4. Low: pinned header cells missed the header row hover tint. Fixed with `group/row` on the header row.
  5. Low: `setHidden` cleared the sort even when hiding was refused. Fixed: refused hides return before clearing.
  6. Low: long labels in the popover did not truncate (text node in a flex label). Fixed with a `truncate` span.
- The user decided the residual edge (decision 12A): no code change.
- The user uploaded the re-recorded `docs/video/demo.mp4` in a posted issue comment; the attachment downloads anonymously and is byte-identical to the committed file (same SHA-256). Both README attachment links (the bare link and the poster link) now point to it.

## Validation

Acceptance criteria evidence:

- Columns popover with Show / Move / Pin / Reset on all three tables: `test/ui/JobsPage.test.tsx` "JobsPage columns (SOW-0060)" (6 tests), `test/ui/ApplicationsPage.test.tsx` "ApplicationsPage columns (SOW-0060)" (5 tests), `test/ui/RunsPage.test.tsx` "RunsPage columns (SOW-0060)".
- Hide removes header and cells; move changes header and cell order; pin moves to the edge with `sticky` header and cells: Jobs tests. Sticky offsets from measured widths: Chromium at 1100x800 with Company and Title pinned left and Actions pinned right, scrolled 200 px: Company 289-461 at the container's left edge (289), Title from 461, Actions ending at the right edge (1067), light and dark.
- Actions never hidden, last data column never hidden, Select first and not listed and sticky when a column is pinned left: Jobs and Applications tests; Chromium Applications check (Select 289-321, Company from 321 while scrolled).
- Hiding the sorted column clears the sort (URL for Jobs; URL and `application-filters:pf1` for Applications); hiding another column leaves the URL alone; search still matches the hidden Location: Jobs and Applications tests.
- Storage: `table-columns:<table>`, shared by profiles, stale ids dropped, key removed at default: `test/ui/column-layout.test.ts` (12 tests) and page tests.
- Default layout unchanged: existing page tests pass untouched; the re-taken screenshots match the previous ones except for the Columns button and seed dates.
- Sabotage runs: disabling the sort clearing and the lead pinning made 3 tests fail; the review-driven tests failed before their fixes.

Tests or equivalent validation:

- `npm run typecheck`: clean.
- `npm test`: `Test Files  90 passed (90)`, `Tests  1582 passed (1582)`; no `act(...)` warnings.
- `npm run build`: succeeds; main UI chunk 743.76 kB (224.83 kB gzip).

Real-use evidence:

- `npm run sandbox:mock -- --no-open --port 0` with scratch `playwright-core@1.58.0` under `.tmp/shots` (cached headless Chromium): pin offsets (above), card corners after the `overflow-hidden` fix, Applications Select stickiness, keyboard focus in the popover. Server stopped by its saved PID each time.

Reviewer findings:

- See Execution Log: 6 findings, all fixed; the reviewer's "checked and fine" list covered the layout model, TanStack controlled state, render-time state reset, lead pinning, edge lines, carried-over classes and aria, dark-mode tints, docs and tests.

Same-failure scan:

- `grep -rn -e "<Table\b" -e "<TableHead" -e "SortableHead" src/ui` outside `components/ui/`: only `DataTable.tsx`; no hand-written list table is left.
- Function-valued TanStack renderers: `grep -rn "flexRender\|columnDef.cell\|columnDef.header" src/ui`: none left.

Sensitive data gate:

- Tests use invented companies (Acme, Globex) and ids; screenshots and the video come from the `sandbox:mock` / demo seed (invented companies, `example.com`); video frames checked on a contact sheet. No paths, emails or personal data in durable artifacts.

Artifact maintenance gate:

- AGENTS.md: updated (UI-only devDependency list; list tables go through `DataTable` on TanStack v9).
- Runtime project skills: `.agents/skills/project-testing/SKILL.md` gained the Columns popover testing notes.
- Specs: `.agents/sow/specs/product-v1.md` "Table columns (SOW-0060" bullet.
- End-user/operator docs: README bullet; `docs/images/jobs.png`, `applications.png`; `docs/video/demo.mp4`, `demo-poster.png`. Both README attachment links replaced with the new upload, checked anonymously.
- End-user/operator skills: none exist (AGENTS.md "Output/reference skills: none").
- SOW lifecycle: `Status: completed`, moved to `done/`, committed with the work in one commit.

Specs update:

- `product-v1.md` User interface, new bullet.

Project skills update:

- `project-testing` (Columns popover, storage key, jsdom limits, sandbox profiles, restart after build).

End-user/operator docs update:

- README, screenshots, demo video.

End-user/operator skills update:

- None exist.

Lessons:

- TanStack Table v9 `flexRender` treats any function as a component type: never hand it renderers rebuilt per render. Recorded in the hook's comment; the AGENTS.md rule points every list table at `DataTable`.
- A test whose mock returns the same array reference cannot catch remount bugs (`setState` bails out); polling tests should return fresh arrays.

Follow-up mapping:

- Residual edge (a sort that arrives on a hidden column still applies): rejected as a change by the user's decision 12A; current behaviour recorded in the spec.
- Video attachment link replacement: implemented in this SOW.

## Outcome

Delivered. Jobs, Applications and Runs render through `DataTable` on TanStack Table v9 with a Columns popover to show, move and pin columns (left or right, sticky) and reset them; the layout is saved per table in `localStorage`. Screenshots and the demo video are re-taken and the README links the new video attachment.

## Lessons Extracted

See Validation, Lessons: TanStack v9 `flexRender` remounts function renderers rebuilt per render, and polling tests need fresh arrays to catch remounts.

## Followup

None: every item is mapped in Validation, Follow-up mapping.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
