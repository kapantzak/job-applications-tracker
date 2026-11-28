# SOW-0065 - Re-record the demo video after the page header change

## Status

Status: open

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: waiting for the next change that touches the video's screens (user decision 3B in SOW-0064).

## Requirements

### Purpose

The README demo video (`docs/video/demo.mp4`, recorded in SOW-0063) shows the Applications and Dashboard headers with the buttons on their own line. SOW-0064 puts them beside the title. AGENTS.md asks for a re-recording when a screen in the video's path changes; the user chose to batch it with the next such change.

### User Request

SOW-0064 decision 3B: "Re-take both screenshots now, and track the video in a pending SOW, to be recorded together with your next change that touches the video's screens."

### Assistant Understanding

Facts:

- `npm run demo:video` records the video (AGENTS.md); the user uploads it from a posted GitHub comment; both README attachment links are then replaced and checked anonymously.

Inferences:

- None.

Unknowns:

- Which change comes next; this SOW is picked up then, or on its own if the user asks.

### Acceptance Criteria

- `docs/video/demo.mp4` and `demo-poster.png` re-recorded with the current UI, frames checked for personal data, uploaded by the user, both README links replaced and checked anonymously.

## Analysis

Sources checked:

- AGENTS.md demo video bullet; SOW-0063 Execution Log (upload and link check procedure).

Current state:

- Video from SOW-0063 (`b0c8e55`), before SOW-0064's header change.

Risks:

- None beyond a slightly stale header in the video until then.

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- The README video predates SOW-0064's header layout.

Evidence reviewed:

- SOW-0064, SOW-0063, AGENTS.md.

Affected contracts and surfaces:

- `docs/video/demo.mp4`, `docs/video/demo-poster.png`, README lines 7 and 12.

Existing patterns to reuse:

- SOW-0063's recording, frame check and link verification.

Risk and blast radius:

- Docs media only.

Sensitive data handling plan:

- Demo data only; frames checked before commit.

Implementation plan:

1. `npm run demo:video`; check frames and poster.
2. User uploads; verify the link anonymously and by hash; replace README links.

Validation plan:

- Frame contact sheet; anonymous fetch with matching SHA-256.

Artifact impact plan:

- AGENTS.md, skills, specs: unaffected (procedure unchanged). End-user docs: video, poster, README links. SOW lifecycle: closes with the change it is batched with or on its own.

Open-source reference evidence:

- None needed.

Open decisions:

- None.

## Implications And Decisions

- SOW-0064 decision 3B (user, 2026-11-29).

## Plan

See Implementation plan.

## Execution Log

### 2026-11-29

- Created from SOW-0064.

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

- Not started.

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
