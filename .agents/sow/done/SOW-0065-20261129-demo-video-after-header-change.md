# SOW-0065 - Re-record the demo video after the page header change

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the README links.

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
- SOW-0066 (`c30acd4`) also changed a screen in the path (the Applications table card fills the page); this recording covers both. The user chose to record now rather than wait for further changes ("Do you need to record a new demo video?", answer A).
- `npm run demo:video`: 89.9 s, same storyboard; contact sheet of frames every 6 s and the poster checked: Applications and Dashboard headers with their buttons beside the title, the Applications table card filling the page, invented data only (placeholder CV, `example.com` senders, made-up companies), no Settings → Agent or Data screen, no paths.
- The user uploaded it in a posted GitHub comment; the attachment URL was read from the comment through the GitHub API and fetched anonymously: HTTP 200, `video/mp4`, 2131935 bytes, SHA-256 identical to `docs/video/demo.mp4`. (The comment's reported creation date was 10 days earlier than the recording; the matching hash shows it holds the new file.) Both README attachment links replaced.

## Validation

Acceptance criteria evidence:

- Video and poster re-recorded and checked (Execution Log); upload verified by anonymous fetch and SHA-256; README lines 7 and 12 point to the new attachment, the old link no longer appears.

Tests or equivalent validation:

- No code changed; `git diff` limited to `docs/video/`, `README.md` and this SOW. The last full suite run on this code (SOW-0066): `Tests  1604 passed (1604)`.

Real-use evidence:

- The recording itself drives the built app end to end (CV upload, profile, job search, Jobs, Mark applied, Gmail sync, Review, Dashboard).

Reviewer findings:

- No independent code review: media-only change with no code; the frames were checked against the screens changed by SOW-0064 and SOW-0066.

Same-failure scan:

- `grep user-attachments README.md`: both links point to the new upload.

Sensitive data gate:

- Frames and poster show demo data only; the attachment URL is public by design.

Artifact maintenance gate:

- AGENTS.md: unaffected (procedure unchanged).
- Runtime project skills: unaffected.
- Specs: unaffected (no behaviour change).
- End-user/operator docs: `docs/video/demo.mp4`, `demo-poster.png`, README links.
- End-user/operator skills: none exist.
- SOW lifecycle: `Status: completed`, moved to `done/` with the media; closes SOW-0064's and SOW-0066's video follow-up.

Specs update:

- None needed (no behaviour change).

Project skills update:

- None needed.

End-user/operator docs update:

- Video, poster, README links.

End-user/operator skills update:

- None exist.

Lessons:

- Verify an uploaded attachment by hash, not by the comment's metadata: here the comment's date was misleading while the bytes matched.

Follow-up mapping:

- None open.

## Outcome

The README demo video shows the current UI, including the page header and table card changes of SOW-0064 and SOW-0066.

## Lessons Extracted

See Validation, Lessons.

## Followup

None.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
