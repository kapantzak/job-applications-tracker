# SOW-0064 - Keep page header actions beside the title

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work. The demo video is tracked in SOW-0065.

## Requirements

### Purpose

On Applications (and the Dashboard) the header buttons sit on a line of their own under the title, which wastes height on pages whose table now fills the window (SOW-0063). The user wants title and subtitle on the left and the buttons on the right, on the same line.

### User Request

"In applications page, the "Sync from Gmail" and "Add application" buttons occupy a new line. Can we place them at the same line as the "Applications" header and it's subheader so that the title and subtitle are on the left and the buttons on the right?"

### Assistant Understanding

Facts:

- `PageHeader` (`src/ui/components/PageHeader.tsx:11-18`) is `flex flex-wrap justify-between`: the title block, then the actions block (`ml-auto flex flex-wrap justify-end`).
- Flex line breaking uses each item's hypothetical size; with `flex-basis: auto` that is the max-content width: the title block's is its subtitle on one line.
- Applications' and the Dashboard's actions end with `SyncScopeNote` (`src/ui/components/SyncScopeNote.tsx:29`, `basis-full`): it goes on its own line inside the actions block, but its one-line sentence still counts in the actions block's max-content width, so the two blocks together exceed the page width and the actions wrap. Jobs has no note and fits.
- `docs/images/dashboard.png` shows the Dashboard buttons on their own line too.

Inferences:

- A title block with `flex-1` (basis 0) and a floor, plus a note that adds no intrinsic width (`contain: inline-size`), keeps both on one line whenever the buttons and 16rem of title fit.

Unknowns:

- None.

### Acceptance Criteria

- At 1440 px, Applications and the Dashboard show title and subtitle on the left and the buttons on the right of the same line, the scope note right-aligned under the buttons, wrapping within their width. Browser check and re-taken screenshots.
- Pages whose actions already fit (Jobs, Review, profiles screen, Run, Application details, Profile) look as before. Browser check.
- In a narrow page area (title below 16rem), the actions still wrap under the title, right-aligned. Browser check.
- `npm test`, `npm run typecheck`, `npm run build` pass.

## Analysis

Sources checked:

- `src/ui/components/PageHeader.tsx`, `src/ui/components/SyncScopeNote.tsx`, `test/ui/SyncScopeNote.test.tsx`, every `PageHeader` use in `src/ui/pages/`.
- Spec `.agents/sow/specs/product-v1.md` (SyncScopeNote placement text), README screenshots, AGENTS.md media notes.
- Pending SOWs SOW-0005, SOW-0058: no overlap.

Current state:

- See Facts.

Risks:

- Every page uses `PageHeader`; the title block now grows, which must not move anything on pages whose actions fit.
- `contain: inline-size` makes the note's width come only from its container; if the container had no other content the note would collapse, but it always follows the buttons.

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- The scope note's one-line width counts toward the actions block's intrinsic width, and the title block's basis is its full subtitle width, so flex wrapping puts the actions on a new line although they would fit beside a wrapped subtitle.

Evidence reviewed:

- Files listed under Analysis.

Affected contracts and surfaces:

- UI: every page header (layout only); Applications and Dashboard visibly.
- Spec text on the scope note's placement, if it says "own line".
- Screenshots `applications.png`, `dashboard.png`; demo video (tracked in SOW-0065, decision 3B).

Existing patterns to reuse:

- Tailwind arbitrary properties as used elsewhere (`[scrollbar-width:thin]`, SOW-0062).

Risk and blast radius:

- Layout of the header row on every page; no logic, data or API change.

Sensitive data handling plan:

- Screenshots from `npm run sandbox:mock` invented data only.

Implementation plan:

1. `PageHeader.tsx`: title block `min-w-64 flex-1`.
2. `SyncScopeNote.tsx`: `[contain:inline-size]` so it wraps within the buttons' width.
3. Class assertions in `test/ui/SyncScopeNote.test.tsx` and a `PageHeader` test.
4. Browser check of every page with `PageHeader`, wide and narrow; re-take two screenshots; spec; SOW-0065 for the video.

Validation plan:

- Unit tests (classes only; jsdom has no layout), full suite, typecheck, build; Playwright pass; independent reviewer.

Artifact impact plan:

- AGENTS.md: unaffected (no new command, rule or owned-file change); recorded at close.
- Runtime project skills: unaffected unless tests need a new pattern.
- Specs: `product-v1.md` where it describes the header or scope note placement.
- End-user/operator docs: `docs/images/applications.png`, `dashboard.png`; README text unaffected (it does not describe the header layout).
- End-user/operator skills: none exist.
- SOW lifecycle: SOW-0065 (pending) tracks the demo video re-recording.

Open-source reference evidence:

- None needed.

Open decisions:

- None; decisions 1-3 below.

## Implications And Decisions

User answered "All recommended" on 2026-11-29.

1. Scope: A. Fix the shared `PageHeader` and `SyncScopeNote`: Applications and the Dashboard both change; other pages look the same.
2. Note: A. The scope note stays under the buttons, right-aligned, wrapping within their width.
3. Media: B. Re-take `applications.png` and `dashboard.png` now; the demo video is re-recorded together with the next change that touches its screens, tracked in SOW-0065.

## Plan

See Implementation plan.

## Execution Log

### 2026-11-29

- Created; SOW-0065 created in `pending/` for the video.
- `PageHeader.tsx`: title block `min-w-64 flex-1`; `SyncScopeNote.tsx`: `[contain:inline-size]`; class tests in `test/ui/SyncScopeNote.test.tsx` (no PageHeader test file exists).
- Independent review (general-purpose subagent, read-only, given the code and the decisions). Findings: (1) low-medium, `min-w-64` replaces the title's automatic minimum, so an unbroken word in a user-data title (Application details, `{company} - {role}`) could paint over the status badge: fixed with `[overflow-wrap:anywhere]` on the h1, class test added, checked in the browser with a 66-character unbroken company name at 1024 px (wraps inside 628 px, ends 16 px before the badge); (2) low, at mid widths other pages change too (Jobs and Run at 1024 px keep their buttons beside a two-line subtitle where the buttons used to drop under it): consistent with the request, reported to the user; (3) cosmetic, the note's line box is 8 px wider than the buttons (the gap before it), invisible with right alignment: no change.

## Validation

Acceptance criteria evidence:

- Playwright measurement of every page with `PageHeader` (`.tmp/pw/headers.mjs`): at 1440 px the actions share the title's line on the profiles screen, Dashboard, Jobs, Applications, Run and Application details (header 56-60 px tall); pages without actions are unchanged. At 900 px Dashboard and Applications wrap their actions under the title, right-aligned (their actions are about 350 px; the 580 px page area cannot also hold 16rem of title), the others stay on one line. Screenshots of Applications and Dashboard at both widths checked.
- Note right-aligned under the buttons, wrapping within their width: screenshots.

Tests or equivalent validation:

- `npm test`: `Test Files  91 passed (91)`, `Tests  1604 passed (1604)`; 0 warning, `act(...)` or stderr lines. `npm run typecheck`: clean. `npm run build`: succeeds.
- Class tests fail if `min-w-64`, `flex-1`, `[overflow-wrap:anywhere]`, `basis-full` or `[contain:inline-size]` is removed (token checks); layout itself is browser-checked.

Real-use evidence:

- `npm run sandbox:mock` in Chromium: as above, plus the long unbroken title at 1024 px and Jobs at 1024 px.

Reviewer findings:

- Execution Log: three findings; one fixed with a test and a browser check, one reported to the user, one cosmetic left.

Same-failure scan:

- Other actions blocks with a full-width child: only `SyncScopeNote` (Applications, Dashboard). Other titles from user data: Application details (`{company} - {role}`) and Run (fixed "Run"); the profile name is in the sidebar, not a `PageHeader`.

Sensitive data gate:

- Screenshots from invented sandbox data; the long test company was invented and deleted after the check.

Artifact maintenance gate:

- AGENTS.md: unaffected; no command, rule, owned shadcn file or media procedure changed.
- Runtime project skills: unaffected; the tests use existing patterns.
- Specs: unaffected; `product-v1.md` does not describe the header layout or the note's placement (searched for `SyncScopeNote`, `basis-full`, "own line").
- End-user/operator docs: `docs/images/applications.png`, `dashboard.png` re-taken; README text does not describe the header layout. Demo video: SOW-0065 (decision 3B).
- End-user/operator skills: none exist.
- SOW lifecycle: `Status: completed`, moved to `done/` with the work; SOW-0065 open in `pending/`.

Specs update:

- None needed (reason above).

Project skills update:

- None needed (reason above).

End-user/operator docs update:

- Two screenshots; video tracked in SOW-0065.

End-user/operator skills update:

- None exist.

Lessons:

- Flex wrapping decides from max-content sizes; a full-width child of a wrapping item still adds its one-line width. `contain: inline-size` takes such a child out of its parent's intrinsic width.
- A fixed `min-width` on a flex item drops its automatic content minimum; text from user data then needs its own word breaking.

Follow-up mapping:

- Demo video: SOW-0065 (pending). Nothing else open.

## Outcome

Page header actions sit beside the title and subtitle whenever 16rem of title fits beside them; the Sync scope note wraps under the buttons. Applications and the Dashboard no longer give their buttons a line of their own at desktop widths.

## Lessons Extracted

See Validation, Lessons.

## Followup

- Demo video: SOW-0065 (pending).

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
