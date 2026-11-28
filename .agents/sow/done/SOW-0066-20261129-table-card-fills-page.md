# SOW-0066 - Table card fills the page whatever the row count

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work. The demo video is tracked in SOW-0065.

## Requirements

### Purpose

Table pages should end at the same bottom edge. With few rows the Applications (and Runs) card stopped early and left empty page below it, unlike Jobs.

### User Request

"Now, Applications table has a bigger gap below than the table on the Jobs page." The user then chose decision 13A.

### Assistant Understanding

Facts:

- SOW-0063 sized the table card `max-h-full` inside a wrapper that fills the page (`src/ui/components/DataTable.tsx`), so the card hugged its rows. Decision 4A as presented to the user said the card "takes the remaining height"; the hugging was an implementation choice recorded only in the spec, not raised with the user.
- At 1440x900 (`docs/images/` from SOW-0063/0064): Jobs' card ends about 875 px (24 px page padding below), Applications' about 665 px (9 rows), Runs' shorter still (6 rows).

Inferences:

- `flex-1 min-h-0` on the card (instead of `max-h-full`) makes it fill the wrapper; the scroll container already fills the card.

Unknowns:

- None.

### Acceptance Criteria

- Jobs, Applications and Runs cards end 24 px above the window bottom at 1440x900 whatever the row count; empty card area below few rows; header row at the top; rows still scroll when they do not fit; 20rem minimum kept. Browser check.
- `npm test`, `npm run typecheck`, `npm run build` pass; spec and `applications.png` updated.

## Analysis

Sources checked:

- `src/ui/components/DataTable.tsx`, spec page area bullet, SOW-0063 decisions.

Current state:

- See Facts.

Risks:

- Pinned column edge lines and the header line end at the last row; the empty area below is plain card. Checked in the browser.

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- `max-h-full` caps the card at the wrapper's height but lets it stay shorter.

Evidence reviewed:

- `DataTable.tsx`, screenshots, spec.

Affected contracts and surfaces:

- Table pages' layout; spec; `applications.png`; demo video (SOW-0065).

Existing patterns to reuse:

- SOW-0063 flex chain.

Risk and blast radius:

- The three table pages only; CSS only.

Sensitive data handling plan:

- Screenshot from invented sandbox data.

Implementation plan:

1. Card `min-h-0 flex-1`; comment; class test; spec.
2. Browser check of the three pages; re-take `applications.png`.

Validation plan:

- Tests, typecheck, build; Playwright measurements; independent reviewer.

Artifact impact plan:

- AGENTS.md, skills: unaffected. Spec: page area bullet. Docs: `applications.png` (Jobs fills already; Runs has no README image). Video: SOW-0065. SOW lifecycle: this SOW.

Open-source reference evidence:

- None needed.

Open decisions:

- None; decision 13A.

## Implications And Decisions

13. Card height when rows do not fill the window: A (user, 2026-11-29). The card always fills the remaining height, as decision 4A of SOW-0063 said; every table page ends at the same edge. Rejected: B (card hugs its rows).

## Plan

See Implementation plan.

## Execution Log

### 2026-11-29

- `DataTable.tsx`: card `min-h-0 flex-1` instead of `max-h-full min-h-0`; class assertion in `JobsPage.test.tsx`; spec page area bullet.
- Independent review (general-purpose subagent, read-only). No significant finding. Minor: (1) on a short table the last row has no bottom border (shadcn `[&_tr:last-child]:border-0`) and a pinned column's edge line stops at the last row, so the end of the rows is not marked against the empty card: reported to the user as an option, not changed; (2) with always-visible scrollbars a sideways scrollbar now sits at the card's bottom, away from few rows: inherent to 13A, reported; (3) the test covered only the card: extended to the wrapper (`flex-1`, `min-h-80`) and the scroll container (`flex-1`, `min-h-0`); (4) comment rewrapped, an indentation fixed. The reviewer's untested note on very short windows is decision 12A of SOW-0063 (accepted).

## Validation

Acceptance criteria evidence:

- Playwright on `npm run sandbox:mock` (reseeded) at 1440x900: Jobs, Applications and Runs cards end at 876 px, 24 px above the window bottom, no page overflow; Jobs' rows scroll (998 of 658 px), Applications (9 rows) and Runs (6 rows) fit with empty card below, header row at the top (screenshots). At 1440x560 the Runs table keeps its minimum (354 px region).

Tests or equivalent validation:

- `npm test`: `Test Files  91 passed (91)`, `Tests  1604 passed (1604)`; 0 warning, `act(...)` or stderr lines. `npm run typecheck`: clean. `npm run build`: succeeds.
- The class test fails if the card, wrapper or container loses its sizing classes; layout itself is browser-checked.

Real-use evidence:

- As above.

Reviewer findings:

- Execution Log: no significant finding; minor ones fixed or reported.

Same-failure scan:

- `DataTable` is used only on Jobs, Applications and Runs, all `data-fill-page` pages, so `flex-1` cannot stretch it elsewhere.

Sensitive data gate:

- `applications.png` from invented sandbox data.

Artifact maintenance gate:

- AGENTS.md: unaffected (no command, rule, owned file or procedure change).
- Runtime project skills: unaffected (existing test patterns).
- Specs: `.agents/sow/specs/product-v1.md` page area bullet (card fills the remaining height).
- End-user/operator docs: `docs/images/applications.png` re-taken; `jobs.png` unchanged (its rows already filled the card); Runs has no README image; README text does not describe the card height. Demo video: SOW-0065.
- End-user/operator skills: none exist.
- SOW lifecycle: `Status: completed`, moved to `done/` with the work; SOW-0065 open in `pending/`.

Specs update:

- Updated, see above.

Project skills update:

- None needed (reason above).

End-user/operator docs update:

- One screenshot; video in SOW-0065.

End-user/operator skills update:

- None exist.

Lessons:

- When presenting a layout decision, the implementation must follow its wording ("takes the remaining height"); an implementation choice that changes a visible outcome goes back to the user before it ships, not only into the spec.

Follow-up mapping:

- Demo video: SOW-0065 (pending). Last-row border on short tables: offered to the user, not implemented. Nothing else open.

## Outcome

Jobs, Applications and Runs tables fill the page to the same bottom edge whatever their row count.

## Lessons Extracted

See Validation, Lessons.

## Followup

- Demo video: SOW-0065 (pending).

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
