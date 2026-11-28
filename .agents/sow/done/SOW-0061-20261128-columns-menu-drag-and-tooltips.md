# SOW-0061 - Drag to reorder columns and explain the pin arrows

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work.

## Requirements

### Purpose

The Columns menu (SOW-0060) reorders columns with Up/Down arrow buttons, one step per click, and its pin arrows carry no visible explanation. The user wants a direct way to put a column where they want it, and pin controls whose meaning is clear on sight.

### User Request

"In the table columns menu, I want to remove the up/down arrows (that reorder the columns) and let users drag and drop each column to their desired order (within the menu). Also, add tooltips to the left and right arrows that let users to pin the columns, explaining what each arrow does." The same request asked for a collapsible sidebar, which is SOW-0062 (decision 1A).

### Assistant Understanding

Facts:

- The menu is `ColumnsMenu` in `src/ui/components/DataTable.tsx:131-251`: per row a "Show <label>" checkbox, the label, "Move <label> up"/"down" buttons, "Pin <label> to the left"/"to the right" toggles, then "Reset columns".
- Reordering is pure logic in `src/ui/column-layout.ts:70-92` (`canMove`, `moveColumn`): one step, inside the column's region (pinned left, unpinned, pinned right). `order` holds every column; pinned ones keep their slot so unpinning returns them there.
- `DataTable.tsx:138-156` restores keyboard focus after a move or pin, because React re-parents or reorders the row's node and drops focus to `<body>`.
- The shadcn Tooltip (`src/ui/components/ui/tooltip.tsx`) is installed; Radix Tooltip needs a `TooltipProvider`, which `JourneyCard` adds itself (`src/ui/components/dashboard/JourneyCard.tsx:197`). Page tests render without `Layout`, whose `SidebarProvider` also provides one.
- `@dnd-kit/core` 6.3.1's `KeyboardSensor` listens for `keydown` on the document in the bubble phase (`dist/core.esm.js:1147,1158`); Radix's dismissable layer handles Escape on the document in the capture phase, so it sees Escape first and would close the popover during a keyboard drag.
- `sortableKeyboardCoordinates` only considers enabled droppables (`@dnd-kit/sortable` `dist/sortable.esm.js:677`), and `useSortable` accepts `disabled: { draggable, droppable }`.

Inferences:

- Disabling the droppables of the other regions while a drag is active gives "drag stays in its region" for pointer and keyboard alike, without a custom collision detector.

Unknowns:

- None blocking. jsdom has no layout, so keyboard dragging in tests needs element rects stubbed; real pointer dragging is checked in a browser.

### Acceptance Criteria

- The menu has no "Move <label> up/down" buttons; each row has a drag handle "Reorder <label>" (grip icon). Verified by UI tests.
- Dragging a handle (pointer) or Space, arrows, Space (keyboard) moves the column within its region; the table and the saved layout follow; Escape cancels the drag and keeps the popover open. UI tests drive the keyboard path with stubbed rects; a real-browser check drives the pointer path.
- A column cannot be dragged into another region: other regions' rows do not move and a drop there leaves the order unchanged. Unit test on the pure function plus a real-browser check.
- When any column is pinned, the list shows the label "Pinned left" above the left-pinned rows and "Pinned right" above the right-pinned rows, with separators between regions. UI tests.
- The pin arrows show tooltips: unpinned left "Pin to the left: keeps this column at the left edge while the table scrolls sideways.", pinned left "Unpin: this column scrolls with the others again.", and the same for the right edge. Their accessible names stay "Pin <label> to the left|right". UI tests.
- Keyboard focus stays on the handle after a keyboard drop and on the pin toggle after a pin. UI tests.
- `npm test`, `npm run typecheck` and `npm run build` pass; spec, README and testing skill updated.

## Analysis

Sources checked:

- `src/ui/components/DataTable.tsx`, `src/ui/column-layout.ts`, `src/ui/hooks/use-data-table.ts`, `src/ui/components/ui/tooltip.tsx`, `src/ui/components/dashboard/JourneyCard.tsx`.
- Tests: `test/ui/column-layout.test.ts`, `test/ui/JobsPage.test.tsx:688-815`, `test/ui/ApplicationsPage.test.tsx:650-720`, `test/ui/RunsPage.test.tsx:357-375`.
- `.agents/sow/specs/product-v1.md:194` (table columns), `README.md` table section, `.agents/skills/project-testing/SKILL.md` (Table columns bullet).
- Pending SOWs: SOW-0005 (hardening backlog; no column items), SOW-0058 (one-time view in a new tab; touches the shared view hook, not columns). No overlap.
- npm: `@dnd-kit/core` 6.3.1 and `@dnd-kit/sortable` 10.0.0 (peer `react >=16.8`), last published December 2024.

Current state:

- Reordering a column across the table takes one click per step; pin arrows are explained only by their accessible names.

Risks:

- Escape during a keyboard drag would close the popover (see Facts); handled with `onEscapeKeyDown`.
- A pinned row moves to another list when pinned, which remounts it; the existing focus-restore effect must keep covering that.
- Tooltips open on focus, so a restored focus after a pin shows the new tooltip; acceptable, it states the new effect of the button.

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- Reordering is a step function (`moveColumn`, `column-layout.ts:84-92`) bound to Up/Down buttons (`DataTable.tsx:185-208`); there is no move-to-position operation and no drag interaction. The pin toggles (`DataTable.tsx:209-232`) have no visible description.

Evidence reviewed:

- The files, tests, spec lines and npm packages listed under Analysis; dnd-kit dist sources in `node_modules` for listener phase, `restoreFocus` and enabled-droppable filtering.

Affected contracts and surfaces:

- UI: Columns popover controls and their accessible names (spec `product-v1.md:194`).
- `src/ui/column-layout.ts` exports (`canMove`/`moveColumn` replaced by `moveColumnTo`), `src/ui/hooks/use-data-table.ts` `move` signature.
- Saved layout format `{order, hidden, start, end}`: unchanged.
- `package.json` devDependencies (`@dnd-kit/core`, `@dnd-kit/sortable`), bundled into `dist/ui` only.
- Tests listed above; README; testing skill; AGENTS.md devDependency list.

Existing patterns to reuse:

- Region model and slot-preserving `order` from `column-layout.ts`; focus-restore effect in `ColumnsMenu`; shadcn `Button`, `Tooltip`, `Separator`; `localStorage` seeding in tests; `TooltipProvider` per component as in `JourneyCard`.

Risk and blast radius:

- Limited to the Columns popover of Jobs, Applications and Runs and the layout helper. Stored layouts stay valid. Bundle grows by dnd-kit (about 50 kB unminified; checked in the build output). No server, API or data change.

Sensitive data handling plan:

- No personal data involved; tests use the existing invented companies (Acme, Globex). Browser checks run on `npm run sandbox:mock` invented data.

Implementation plan:

1. `column-layout.ts`: add `moveColumnTo(layout, id, overId)` (same region only, slot-preserving for unpinned) and `regionOf`; remove `canMove`/`moveColumn`; unit tests first.
2. `use-data-table.ts`: `move(id, overId)`.
3. `DataTable.tsx` `ColumnsMenu`: `DndContext` with pointer and keyboard sensors, one `SortableContext` per region, rows via `useSortable` with a grip handle, other regions' droppables disabled during a drag, vertical-only modifier, label-based announcements, Escape kept from closing the popover while dragging, region labels and separators, pin tooltips, focus restore for handle and pins.
4. Page tests: replace Move tests with keyboard drag tests (rects stubbed), add tooltip and region-label tests.
5. Spec, README, testing skill, AGENTS.md package list.

Validation plan:

- `npx vitest run` on the touched files, then `npm test`, `npm run typecheck`, `npm run build`.
- Real browser on `npm run sandbox:mock` (Playwright from `.tmp/`): pointer drag in Jobs, a drag toward a pinned row that must not cross, keyboard drag with Escape, tooltips in light and dark.
- Independent reviewer subagent on the diff.
- Same-failure search for `moveColumn`, `canMove`, `Move .* up` across `src`, `test`, docs.

Artifact impact plan:

- AGENTS.md: add `@dnd-kit/core` and `@dnd-kit/sortable` to the UI-only devDependency list.
- Runtime project skills: `project-testing` Table columns bullet (controls, keyboard drag with stubbed rects).
- Specs: `product-v1.md:194` Columns popover controls.
- End-user/operator docs: README table columns text.
- End-user/operator skills: none exist (AGENTS.md "Output/reference skills: none").
- SOW lifecycle: this SOW, then SOW-0062 for the sidebar (decision 1A).

Open-source reference evidence:

- No mirrored repositories checked; the dnd-kit behaviour was read from the installed npm packages (`@dnd-kit/core` 6.3.1 `dist/core.esm.js`, `@dnd-kit/sortable` 10.0.0 `dist/sortable.esm.js`).

Open decisions:

- None; decisions 1-6 below.

## Implications And Decisions

User answered "All recommended" on 2026-11-28 to the decisions below.

1. Split: A. Two SOWs, this one for the Columns menu, SOW-0062 for the sidebar, done in sequence.
2. Library: A. `@dnd-kit/core` 6.3.1 plus `@dnd-kit/sortable` 10.0.0 as devDependencies; stable, built-in keyboard sensor and announcements. Risk accepted: slow release cadence.
3. Keyboard: A. A focusable drag handle: Space picks up, arrows move, Space drops, Escape cancels, with screen-reader announcements.
4. Regions: A. A drag stays inside its region (pinned left, unpinned, pinned right); a drop elsewhere snaps back; labels "Pinned left" and "Pinned right" show when anything is pinned.
5. Affordance: A. A grip handle at the left of each row; only the handle starts a drag.
Review decisions (independent review, 2026-11-29; user answered "1B 2A"):

- R1 (finding: closing the popover during a keyboard drag left dnd-kit listening on the document, so the next Space or Enter anywhere dropped the column and saved the order; reproduced in jsdom and in Chromium): B. Closing the popover (or leaving the page) cancels the drag, through `ColumnKeyboardSensor`, a subclass of dnd-kit's `KeyboardSensor` whose static `setup()` teardown cancels the live drag when the `DndContext` unmounts. Risk accepted: it calls `handleCancel`, private in dnd-kit's typings; a regression test guards it. Rejected: A (block dismissal while dragging; leaves navigation uncovered), C (both).
- R2 (finding: focus restored after a mouse pin opened the new "Unpin" tooltip away from the pointer): A. Focus follows the moved row only when the pin was pressed with Enter or Space (`click` with `detail === 0`). Rejected: B (keep).

6. Tooltips: A. State-aware text: "Pin to the left: keeps this column at the left edge while the table scrolls sideways." / "Pin to the right: keeps this column at the right edge while the table scrolls sideways." when unpinned, "Unpin: this column scrolls with the others again." when pinned on that side. Accessible names unchanged.

## Plan

1. Pure layout function and unit tests.
2. Hook signature.
3. ColumnsMenu rewrite.
4. Page tests.
5. Artifacts, review, browser check, close.

## Execution Log

### 2026-11-28

- Installed `@dnd-kit/core@^6.3.1` and `@dnd-kit/sortable@^10.0.0` as devDependencies.
- `src/ui/column-layout.ts`: `moveColumnTo` and `regionOf` replace `canMove`/`moveColumn`; `displayOrder` shares the `unpinned` helper. `src/ui/hooks/use-data-table.ts`: `move(id, overId)`.
- `src/ui/components/DataTable.tsx`: `ColumnsMenu` rewritten with `DndContext`, one `SortableContext` per group, `ColumnRow` with a grip handle, other groups' droppables disabled while dragging, a vertical-only modifier, label-based announcements, Escape kept from closing the popover mid-drag, group headings and separators, pin tooltips.
- Tests: `test/ui/columns-drag.ts` (row rect stub and keyboard drag helper); Jobs, Applications, Runs page tests and `column-layout` unit tests rewritten for drag.
- Browser pass found that a pin tooltip (shown above its arrow) covered the next row's arrows and stayed open while the pointer moved onto it, blocking that row's tooltip; fixed with `disableHoverableContent` on the menu's `TooltipProvider`.
- Independent review (general-purpose subagent, read-only, given the code and the decisions, not the assistant's conclusions). Findings: (1) high, close mid-drag leaves the drag live: fixed per R1 with a regression test; (2) low-medium, mouse pin opens a tooltip: fixed per R2 with a test; (3) low, no group heading when every column is pinned to one side, against decision 4A: fixed (`grouped` now follows any pin) with a Runs test; (4) pointer drag has no automated coverage: covered by the browser pass below; (5) docs named Space only, dnd-kit also takes Enter (pick up, drop) and Tab (drop): README and spec updated.
- Exception to "one SOW at a time": while this SOW waited for its review, the user asked to start SOW-0062; its files are kept out of this SOW's commit.

### 2026-11-29

- R1 and R2 implemented; spec and testing skill updated.

## Validation

Acceptance criteria evidence:

- No "Move <label> up/down" buttons; "Reorder <label>" handles: `JobsPage.test.tsx` "drags a column and its cells into place, and saves the order" (asserts no `^Move ` button).
- Keyboard drag moves within the group, the table and saved layout follow, focus stays on the handle: same test plus `ApplicationsPage.test.tsx` "keeps keyboard focus in the Columns popover while dragging and pinning", `RunsPage.test.tsx` "hides and drags columns". Escape cancels and keeps the popover open: "cancels a keyboard drag with Escape and keeps the popover open". Closing the popover cancels: "cancels a keyboard drag when the popover closes, so later keys reach the page".
- Groups: `moveColumnTo` unit tests ("moves inside a pinned list and never across into another region", slot-preserving unpinned moves); the live region reads "Found is at position 1 of 1." mid-drag in the pin test; headings "Pinned left"/"Pinned right" and list names in the pin test and the Runs all-pinned test.
- Tooltips: "explains a pin arrow in a tooltip on hover", "says what each pin arrow does now, pinned or not", "opens no tooltip after a pin by mouse, and keeps focus after a pin by keyboard".

Tests or equivalent validation:

- `npm test`: `Test Files  91 passed (91)`, `Tests  1598 passed (1598)`; no warnings, `act(...)` or stderr lines (counted 0). This run includes SOW-0062's work in the tree; the SOW-0061 commit alone is re-tested from a clean export after committing (recorded in the commit report).
- `npm run typecheck`: clean. `npm run build`: succeeds; main UI chunk 792.07 kB (240.47 kB gzip) against 743.76 kB (224.83 kB gzip) at SOW-0060; dnd-kit and the SOW-0062 sidebar code account for the difference. The 500 kB chunk notice was already there.
- Tests proven able to fail: removing the Escape guard fails the Escape test; enabling other groups' droppables fails the pin test ("1 of 6"); using the stock `KeyboardSensor` fails the close-mid-drag test.

Real-use evidence:

- `npm run sandbox:mock` data in Chromium (Playwright `playwright-core` from `.tmp/pw`, cached Chromium), Jobs at 1100 and 1440 px: pointer drag Location onto Company reorders and keeps the popover open; pointer drag of a pinned-left column onto an unpinned row changes nothing; keyboard pick up, Escape (popover stays), second drag +2 lands and focus stays on the handle; tooltips correct in light and dark; closing the popover mid-drag then typing Space in search types a space and leaves the order unsaved; clicking the sidebar Applications link mid-drag does the same; a mouse pin opens no tooltip. Screenshots in `.tmp/shots/` (not committed).
- Playwright key presses sent with no pause dropped a keyboard-drag step (the sensor attaches its key listener in a `setTimeout`); with 200 ms between presses every step lands. Recorded in the testing skill.

Reviewer findings:

- See Execution Log 2026-11-28: five findings, all handled (three fixed in code with tests, one by the browser pass, one in docs).

Same-failure scan:

- `rg "canMove|moveColumn\b|Move .* (up|down)" src test scripts`: no matches (the `JobsPage.test.tsx` check that no "Move" button exists uses `/^Move /`).
- Other dnd-kit uses: none (`rg "@dnd-kit" src` lists only `DataTable.tsx`). Other tooltips inside popovers with neighbouring triggers: none besides this menu; sidebar icon tooltips get the same `disableHoverableContent` in SOW-0062.

Sensitive data gate:

- Tests and screenshots use invented companies (Acme, Globex, the sandbox seed). No logs, paths or personal data in durable artifacts.

Artifact maintenance gate:

- AGENTS.md: UI-only devDependency list gains `@dnd-kit/core` and `@dnd-kit/sortable`.
- Runtime project skills: `.agents/skills/project-testing/SKILL.md` Table columns bullet (controls, keyboard drag helper, group-limit observation, tooltip testing, Playwright key timing, close-mid-drag guard, keyboard vs mouse pin).
- Specs: `.agents/sow/specs/product-v1.md` Table columns bullet.
- End-user/operator docs: `README.md` table columns line. No screenshot shows the Columns popover (`docs/images/*.png` checked in SOW-0060's list), so none re-taken; the toolbar is unchanged.
- End-user/operator skills: none exist (AGENTS.md "Output/reference skills: none").
- SOW lifecycle: `Status: completed`, moved to `done/` in the same commit as the work.

Specs update:

- Updated, see above.

Project skills update:

- Updated, see above.

End-user/operator docs update:

- README updated; images unaffected (reason above).

End-user/operator skills update:

- None exist.

Lessons:

- A third-party drag library inside a dismissable popover must be tested for dismissal mid-drag: the library's listeners outlive its React tree.
- Radix tooltips with hoverable content block neighbouring tooltips in dense lists; label-only tooltips there need `disableHoverableContent`.
- A test of a guard duplicated in a pure function (group limit) must observe the UI-level effect, or it passes when the UI guard is removed.

Follow-up mapping:

- No deferred items. Pending-word scan of this SOW: "pending" appears only in historical text; nothing left open.

## Outcome

The Columns popover reorders by drag and drop (pointer and keyboard) inside each group, shows group headings when anything is pinned, and explains each pin arrow in a state-aware tooltip. Closing the popover cancels an unfinished keyboard drag.

## Lessons Extracted

See Validation, Lessons; the testing skill carries the reusable parts.

## Followup

None.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
