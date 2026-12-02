# Job Applications Tracker

## Goals

A local, npm-installable web app for job seekers. One command starts a server on localhost and opens a browser UI. The app finds job openings matching the user's profile and tracks the state of each application using replies that arrive in the user's Gmail. All AI work (web search, reading mail, judging what an email means) is delegated to an agent CLI the user already has; the app holds no model keys. Data stays on the user's disk. No status changes without the user confirming a proposal.

Success for v1: a user installs the package, picks their agent, fills a profile, gets a list of verified job links, marks applications, syncs Gmail, and accepts or rejects status proposals, without any cloud component or manual config editing on the Claude Code path.

Current product contract: `.agents/sow/specs/product-v1.md`. Original v1 design, kept as history: `docs/superpowers/specs/2026-11-05-job-applications-tracker-design.md` (approved 2026-11-05) and its implementation plan `docs/superpowers/plans/2026-11-05-job-applications-tracker.md`; they predate profiles and every later feature (SOW-0047, user decision 4A).

## SOW System

This project uses a local Statement of Work system.

The SOW system is self-contained in this repository. Normal SOW work must not depend on `~/.agents`, `~/.AGENTS.md`, global skills, global templates, or global scripts. Use this `AGENTS.md`, project-local SOW files, project-local specs, project-local skills, and the active SOW.

### Roles

- **User responsibilities:** purpose, scope decisions, design forks, risk acceptance, destructive approvals, and final product judgment.
- **Assistant responsibilities:** investigation, evidence, implementation, tests or equivalent validation, reviews, documentation, memory updates, and concise reporting.

### Required First Checks

Before creating a SOW or starting non-trivial implementation:

1. Confirm the user has requested implementation.
2. Inspect code/docs/data to establish whether a change is needed.
3. Read pending/current SOWs for overlap, contradictions, and existing decisions.
4. Read relevant specs under `.agents/sow/specs/`.
5. Inspect `.agents/skills/project-*/SKILL.md` and load every runtime project skill whose trigger matches the work.
6. Ask the user only for irreducible product/design/risk decisions.

### Git Worktrees

Assistants must not create git worktrees on their own. Create a git worktree only when the user explicitly asks for it or approves it.

### Sensitive Data In Durable Artifacts

SOWs, specs, documentation, project skills, agent instructions, and code comments are commit-ready artifacts. Treat them as public unless a repository-specific policy explicitly says otherwise.

CRITICAL: Never write raw sensitive data to durable artifacts. This includes passwords, API keys, bearer tokens, SNMP communities, private keys, connection strings with embedded credentials, session cookies, community member names, customer names, customer identifiers, personal data, non-private IP addresses that can identify customers, private endpoints, account IDs, and proprietary incident details.

Write only sanitized evidence:

- use placeholders such as `[REDACTED_SECRET]`, `[CUSTOMER]`, `[ACCOUNT]`, `[PRIVATE_ENDPOINT]`;
- use stable aliases such as `customer-a` only when the real mapping is not stored in the repository;
- cite file paths, line numbers, command names, schema fields, or error classes instead of copying sensitive values;
- summarize logs and traces; include only minimal redacted snippets.

If sensitive data is required to continue, stop and ask the user for a secure handling path. If sensitive data is found in a durable artifact, sanitize it before any commit. If sensitive data was already committed, tell the user and do not rewrite history without explicit approval.

Project-specific note: this app reads the user's Gmail through their agent. Test fixtures, SOWs, specs and docs must use invented companies, invented message ids and invented email addresses only. Never paste real run logs from `~/.job-applications-tracker/runs/` into durable artifacts.

### Open-Source Reference Evidence

When a SOW uses external open-source repositories as evidence, record the upstream repository identity and checked commit, not the workstation mirror path.

For local mirrored or cloned open-source repositories, cite evidence in this form:

```text
owner/repo @ commit
relative/path/inside/repo:line
```

Rules:

- Never use workstation absolute paths for external open-source evidence in SOWs.
- Resolve `owner/repo` from the repository remote, not only from the local directory name.
- Record the commit with `git -C <repo> rev-parse --short=12 HEAD` or the full hash when precision matters.
- Use paths relative to the upstream repository root after the `owner/repo @ commit` line.
- If multiple repositories were checked, list each repository and commit separately.

### Pre-Implementation Gate

Implementation covered by a SOW must not begin until the SOW contains a concrete `## Pre-Implementation Gate` section. Before moving a SOW from `pending/open` to `current/in-progress`, or before continuing implementation in an existing current SOW that lacks this section, fill the gate.

The gate must record:

- Problem / root-cause model: what is happening, why it is happening, and what evidence supports that model.
- Evidence reviewed: specs, code, docs, tests, logs, traces, prior SOWs, issues, or external references checked. Open-source references from local mirrors or clones must be cited as `owner/repo @ commit` plus repository-relative paths, never as workstation absolute paths.
- Affected contracts and surfaces: APIs, schemas, files, commands, UI, docs, specs, skills, tests, integrations, operators, users.
- Existing patterns to reuse: local modules, helpers, conventions, tests, and docs that should shape the implementation.
- Risk and blast radius: regressions, compatibility, performance, security, data loss, migration, rollout, and operational risks.
- Sensitive data handling plan: whether the work may expose secrets, credentials, bearer tokens, SNMP communities, community/customer data, personal data, non-private customer-identifying IPs, private endpoints, or proprietary incident details; how evidence will be redacted in SOWs, specs, docs, skills, instructions, and code comments.
- Implementation plan: ordered chunks with scope, dependencies, and files or modules likely to change.
- Validation plan: tests, fixtures, manual checks, real-use evidence, review passes, and same-failure searches.
- Artifact impact plan: expected updates to `AGENTS.md`, runtime project skills, specs, end-user/operator docs, end-user/operator skills, and SOW lifecycle.
- Open decisions: resolved decisions or numbered options for the user; unresolved decisions block implementation.

Generic placeholders such as `TBD`, `N/A`, or "to be checked later" are invalid unless the SOW explains why the item truly does not apply. If the gate exposes an unknown that cannot be resolved by investigation, stop and ask the user before implementation.

### When A SOW Is Required

Create or reuse a SOW only after the user requests implementation and preliminary analysis confirms a non-trivial change is needed.

Questions, discussions, reviews, status reports, and read-only investigation do not need a SOW. Trivial implementation such as typo or formatting-only fixes does not need one.

When unsure whether a change is needed, investigate first. When an authorized change has unclear risk, treat it as non-trivial.

### SOW Locations

- Pending: `.agents/sow/pending/`
- Current: `.agents/sow/current/`
- Done: `.agents/sow/done/`
- Specs: `.agents/sow/specs/`
- Template for new SOWs: `.agents/sow/SOW.template.md`
- Local audit: `.agents/sow/audit.sh`

Create new SOW files from `.agents/sow/SOW.template.md`. The template is project-local and may be customized for this repository.

Empty SOW directories must contain `.gitkeep` or `.keep` so the committed repository preserves the full SOW layout after clone/checkout.

Filename:

```text
SOW-NNNN-YYYYMMDD-{slug}.md
```

Status and directory must agree:

- `open` lives in `pending/`
- `in-progress` lives in `current/`
- `paused` lives in `current/`
- `completed` lives in `done/`
- `closed` lives in `done/`

### SOW Completion And Commit

The successful terminal SOW status is `completed`. `done` is a directory name, not a status value. Never write `Status: done` or `Status: complete`.

When a SOW's work is ready to close:

1. Finish implementation, docs, specs, skills, validation, and follow-up mapping.
2. Update the SOW to `Status: completed`.
3. Move the SOW file to `.agents/sow/done/`.
4. Commit the work, artifact updates, SOW status change, and SOW move together as one commit, unless the user explicitly requested a different commit split.

Do not create a separate commit just to mark or move the SOW. Do not claim a SOW is completed while the implementation and the SOW lifecycle change live in separate uncommitted or separately committed states.

### One SOW At A Time

Never execute multiple SOWs as one batch.

If work overlaps:

- merge or consolidate before implementation; or
- split into separate SOWs and complete one before starting the next.

Progress reports are not stop points. Once a SOW is in progress, continue until it is delivered, failed with evidence, blocked on a real user decision/approval, or superseded by newer user instructions.

### User Decisions

When user decisions are needed:

1. Present concrete evidence with files/lines or source references.
2. Provide numbered options.
3. Explain pros, cons, implications, and risks.
4. Recommend one option with reasoning.
5. Record the user's decision in the SOW before implementation.

Apply the global **minimal-complete** rule to every approved **surgical** or **long-term-best** recommendation.

### Followup Discipline

"Deferred" is not a terminal outcome.

Before a SOW can close, every valid deferred item must be:

- implemented in the current SOW; or
- explicitly rejected as not worth doing, with evidence; or
- represented by a real pending/current SOW file.

Pre-close, search the SOW for:

```text
defer|later|follow-up|future|TODO|pending
```

Map every remaining item to implemented, rejected, or tracked.

### Regressions

A regression is discovered after a SOW was considered completed or closed, later testing or use finds broken behavior, and the original SOW's claimed outcome is no longer true.

When behavior that a completed SOW claimed working stops working:

1. Find the original SOW in `done/`.
2. Move it back to `current/`.
3. Mark it `in-progress` with a regression note in `## Status`.
4. Append a new dated `## Regression - YYYY-MM-DD` section at the end of the file, after the original outcome, lessons, and follow-up content.
5. In that appended section, record what broke, evidence, why previous validation missed it, the repair plan, validation, and updates needed to specs, skills, docs, audits, or follow-up SOWs.
6. Fix and validate there.

Never prepend regression content above the original SOW narrative. The original requirements, analysis, plan, validation, outcome, lessons, and follow-up must remain readable first.
Do not create a new SOW for a true regression.

### Validation Gate

A SOW cannot be completed until Validation records:

- acceptance criteria evidence;
- tests or equivalent validation;
- real-use evidence when a runnable path exists;
- reviewer findings and how they were handled;
- same-failure search results;
- sensitive data gate: durable artifacts contain no raw secrets, credentials, bearer tokens, SNMP communities, community member names, customer names, personal data, non-private customer-identifying IPs, private endpoints, or proprietary incident details;
- artifact maintenance gate for `AGENTS.md`, runtime project skills, specs, end-user/operator docs, end-user/operator skills, and SOW lifecycle;
- SOW status/directory consistency;
- spec update or specific reason no spec update was needed;
- project skill update or specific reason no skill update was needed;
- end-user/operator docs update or evidence-backed reason none were affected;
- end-user/operator skill update or evidence-backed reason none were affected by docs/spec changes;
- lessons extracted or specific reason there were none;
- follow-up mapping.

Generic "N/A" is invalid.

### Artifact Maintenance Gate

Every SOW close must explicitly record whether each durable artifact class was updated or why no update was needed:

- `AGENTS.md` - workflow, responsibility, local framework, project-wide guardrails.
- Runtime project skills - `.agents/skills/project-*/SKILL.md` for HOW to work here.
- Specs - `.agents/sow/specs/` for WHAT the project does.
- End-user/operator docs - README, docs site, runbooks, published guides, help text, or other human-facing documentation.
- End-user/operator skills - output/reference skills copied or consumed outside normal repo work.
- SOW lifecycle - split, merge, status, directory, deferred work, regression reopening, and follow-up mapping.

This is an assistant responsibility. If a SOW changes behavior, docs, specs, commands, schemas, defaults, workflows, examples, or operating procedure, the assistant must update every affected artifact in the same SOW, or record the evidence-backed reason an artifact is unaffected.

### Specs

Specs are memory of WHAT this project does.

Update specs when shipped work changes:

- product behavior;
- public contracts;
- data formats;
- UX rules;
- business logic;
- operational guarantees;
- known edge cases.

Specs describe current reality, not aspiration. If specs and code disagree, record the discrepancy in the active SOW and resolve or track it.

Project-specific note: `.agents/sow/specs/product-v1.md` records the shipped contracts (reconciled at SOW-0001 close and again in SOW-0047). Every SOW that changes behaviour updates it; the `docs/superpowers/` documents are history and are not updated.

### Project Skills

Project skills are memory of HOW to work here.

Runtime input project skills should live under `.agents/skills/project-*/SKILL.md`. The `project-` prefix is the generic hook meaning "agents working in this repo must consider this skill." Before non-trivial implementation, inspect those skill descriptions and load every matching runtime skill. Skill descriptions are mandatory hooks, not suggestions.

Do not create generic `project-*` skills only to make the framework look complete. If this project intentionally grows project skills incrementally, record that in the active SOW and keep this section honest until concrete reusable knowledge exists.

Output/reference skills may also use `project-*` when that name is part of the exported artifact semantics. Do not rename, shorten, or change their frontmatter descriptions only to satisfy runtime discovery. Instead, list them separately below and exclude them from default runtime guidance unless editing or validating those artifacts.

Non-`project-*` skills under `.agents/skills/` are not automatically runtime instructions. If they are runtime input skills, rename them or add `project-*` wrappers. If the user explicitly defers conversion, preserve them under `Legacy runtime skills` below and track the unresolved alignment with a real SOW. If they are output/reference skills for end users, operators, or downstream assistants, list them separately below with their intended consumer.

Output/reference skills are part of the documentation/specification surface, not just internal agent memory. When docs, specs, schemas, commands, defaults, examples, or public/operator-facing workflows change, update every affected output/reference skill in the same SOW, or record the evidence-backed reason none are affected.

Skills must be updated during retrospection when:

- the user corrects the assistant's workflow;
- a reviewer finds a repeated mistake;
- validation misses a failure mode;
- a new command or workflow becomes canonical;
- a new project hazard is discovered;
- a new best or bad practice is learned;
- an output/reference skill would otherwise become stale after a docs/spec/product change.

### Project Skills Index

Runtime input skills (load every one whose trigger matches before non-trivial work):

- `.agents/skills/project-agent-adapter/`
  Trigger: mandatory when changing how the app spawns or parses the user's agent CLI (`src/server/agents/*`, `prompts/*.md`, `src/server/tasks/*`, run handlers), or before claiming an agent integration works.
  Enforces: no-shell spawning, placeholder rules, never-reject contract, last-JSON-object extraction, prompt version bumps, fake-agent testing, process-group kill.
- `.agents/skills/project-testing/`
  Trigger: mandatory when adding or changing tests, touching vitest config or harnesses, or before claiming the suite passes.
  Enforces: two vitest projects, in-memory DB with FK rows, harness Host header and JSON content type, mocked UI client, Radix portal and confirmation testing, invented data, pristine output, bounded polling.
- `.agents/skills/project-local-api/`
  Trigger: mandatory when changing routes, the request guard, static serving, SSE, or server bootstrap/shutdown.
  Enforces: loopback-only binding, Host/Origin/Content-Type guard, zod allow-lists, error mapping, SSE ends on run status, shutdown order.

Legacy runtime skills: none.

Output/reference skills: none.

### Project-specific commands

- `npm test` runs vitest for the `server` (node) and `ui` (jsdom) projects, including the end-to-end test under `test/e2e/`.
- `npm run typecheck` runs the TypeScript checks for server and UI.
- `npm run build` bundles the server (tsup → `dist/server`) and the UI (vite → `dist/ui`).
- `npm run dev:server` runs the server from source with `tsx watch src/server/dev.ts`: port 4173 only (it exits when 4173 is taken, so `dev:ui` never reaches a real `jobtrack`), data in `.tmp/dev-server`, restarts on changes (`src/server/index.ts` only exports `startApp`, so it cannot be the entry; SOW-0047). `npm run dev:ui` runs the Vite dev server with `/api` proxied to port 4173.
- The repository has no Prettier config and not every file is Prettier-formatted. Match the surrounding style by hand; never run `prettier --write` on an existing file (it reformats unrelated code). Prettier honours `.gitignore`, so a `--check` on a file under `.tmp/` passes without checking anything (SOW-0024).
- `node bin/jobtrack.js --no-open --port 0 --data-dir .tmp/dev` runs the built app for manual checks (run `npm run build` first).
- `npm run sandbox` builds and runs the app on the throwaway data dir `.tmp/sandbox`; append flags after `--` (e.g. `npm run sandbox -- --no-open --port 0`).
- `npm run sandbox:mock` builds, deletes and reseeds `.tmp/sandbox-mock` with invented data (`scripts/sandbox-mock/seed.ts`), then runs the app on it with the custom agent set to `scripts/sandbox-mock/mock-agent.mjs` (canned results, no web search or Gmail; SOW-0028) and the update check off (`node --env-file=scripts/sandbox-mock/no-update-check.env`, which sets `NO_UPDATE_NOTIFIER`; an inline `VAR=1` would break npm scripts under `cmd.exe`; SOW-0053), so no screenshot shows an update banner. Flags after `--` reach `bin/jobtrack.js`; never pass `--data-dir` there (the last one wins and the app would leave the mock folder). When a migration, a repository write, a prompt `# Task:` heading, the discovery prompt's `## Known urls` section, the sync prompt's application line format, the sync output's `new_applications` entries (SOW-0045) or the scoped sync's list and read prompts and outputs (`## Search query`, `## Threads`, `## Open applications`; SOW-0051) change, update the seed or the mock agent; `test/server/sandbox-mock/` fails when they drift.
- README screenshots (`docs/images/*.png`, SOW-0038) come from `npm run sandbox:mock` at a 1440×900 light viewport with locale `en-GB` (the images show day-first dates and a 24-hour clock; a default `en-US` capture changes every date, SOW-0057), captured with Playwright from a scratch install under `.tmp/` (never a project dependency). The README links them by absolute `raw.githubusercontent.com/.../main/` URLs so they also render on npm, so new images show only after merge to `main`. Never capture Settings → Agent (the mock custom command holds absolute workstation paths) or Settings → Data (the data directory path); check every image for personal data before committing. Re-take the affected images when a screen they show changes, including help text: `settings.png` shows the Sync interval ⓘ and `profile-help.png` the Target roles ⓘ open. `profiles.png` shows Backend Engineering as the default profile: click its Set as default first (the seed stores no default, so `sandbox:mock` opens on the profiles screen), then reach the list through the sidebar Profiles link (SOW-0059). `boundingBox()` is viewport-relative, so a cropped `fullPage` clip must add `window.scrollY`, or the crop lands on another section (SOW-0047). Jobs, Applications and Runs do not scroll the window (SOW-0063): their page area (`main`) is the scroll box and only the table's rows scroll, so a `fullPage` capture of them shows the viewport only.
- The README demo video (`docs/video/demo.mp4` and `demo-poster.png`, SOW-0048) comes from `npm run demo:video` (`scripts/demo-video/record.mjs`, run by `tsx`): a fresh `.tmp/demo-video/data`, the built app on port 0 with `NO_UPDATE_NOTIFIER` set (no update banner, SOW-0053), the mock agent with `--demo`, a PDF made from `scripts/sandbox-mock/cv.md`, captions and pointer injected into the page, frames from a DevTools screencast (sharper than Playwright's `recordVideo`) encoded by the system `ffmpeg` (H.264, CRF 20, limited-range BT.709) and measured with `ffprobe` for the poster's length. The last scene adds invented applications through the app's own API (`addJourneyApplications`, SOW-0049) until the Dashboard matches the user-approved Journey numbers, and the script fails when the summary differs; those numbers are part of the storyboard. Capture starts only once the first-run screen has rendered, and after recording the script takes a still of that Journey view (no caption, pointer or tooltip) and puts it first for 2 s, because GitHub's player shows frame 0 before playback (SOW-0050). `playwright-core` is installed under `.tmp/demo-video`, never a project dependency; the script installs its headless Chromium with `PLAYWRIGHT_SKIP_BROWSER_GC=1`, because a plain `playwright install` deletes cached browsers it thinks unused (it removed three during SOW-0048). `DEMO_CHROMIUM_PATH` points it at another Chromium. The captions are the user-approved storyboard; change them only with the user. GitHub shows no player for a committed MP4 (checked in SOW-0048), so the README plays a copy uploaded as a GitHub attachment (`https://github.com/user-attachments/assets/...`, user decision 16A): the bare link on its own line gives the player, and the poster inside a `<details>` links to the same attachment for npm. After every re-recording the user uploads the new `demo.mp4` from a comment box on github.com and posts the comment (an assistant never uploads under the user's account; an attachment in an unposted draft returns 404 to visitors, SOW-0050), the link is checked anonymously, and both attachment links in the README are replaced. Re-record when a screen in the path (first-run CV card, profile form, Dashboard Journey, Run, Jobs, Applications, Review) changes, then watch it and check its frames for personal data.
- `npm run build:demo` (SOW-0067) builds the website demo into `demo-dist/` (git-ignored, never in `files`, so npm cannot ship it): `vite.demo.config.ts` swaps `src/ui/api/client.ts` for `src/ui/demo/client.ts`, then `scripts/demo/record.ts` seeds the mock data, starts the real server and records `demo-data/snapshot.json`. Preview it with `npx vite preview --config vite.demo.config.ts` at `/demo/`. When the client gains or changes an export, update the demo client; `test/ui/demo-client.test.ts` fails the type check and the test otherwise. A seed change reaches the demo at the next release. `.github/workflows/demo.yml` attaches `jobtrack-demo-<tag>.tar.gz` and its `.sha256` to every published release and never replaces an existing asset; the website (`kapantzak/job-applications-tracker-website`) pins the version and checksum, so bump both there after a release. Never put workstation paths or real addresses in the seed: the recorder fails on them, and the snapshot is public.
- `npm pack --pack-destination .tmp/` then install the tarball in an empty directory to verify packaging. `npm publish` runs `npm ci && npm run build` first (`prepublishOnly`), so it installs exactly the lockfile (as CI does, and without rewriting `package-lock.json`) and the tarball never ships a stale or missing `dist/`, even from a checkout without `node_modules`; the user publishes, since it needs their npm login. `npm publish --dry-run` passes dry-run mode to that nested `npm ci`, which then installs nothing, so in a checkout without `node_modules` it fails at `tsup: command not found`; run `npm ci` first, or check the real path with `npm run prepublishOnly`.
- `bash .agents/sow/audit.sh` audits the SOW setup.
- CI (`.github/workflows/ci.yml`, SOW-0022) runs `npm ci`, `npm run typecheck` and `npm test` on Ubuntu with Node 22 and `lts/*`, on every push to `main` and every pull request. Actions are pinned to full commit SHAs with a `# vX.Y.Z` comment; Dependabot (`.github/dependabot.yml`) proposes updates. Never replace a pin with a tag. The job names `Test (Node 22)` and `Test (Node lts/*)` are required status checks on `main`; changing the job `name` or the Node matrix means updating the branch protection in the same change, or every PR stays blocked waiting for a check that no longer runs.

### Project-specific overrides

- `.agents/sow/specs/product-v1.md` is the product authority. A change that departs from it must be recorded in the active SOW with the reason before code is written, and the spec updated with the work. The `docs/superpowers/` design and plans are history (SOW-0047, user decision 4A).
- Implementation gets an independent reviewer (user's choice, 2026-11-05): per task of the v1 plan in SOW-0001, and once per SOW since.
- The server binds to `127.0.0.1` only. Never change that without an explicit user decision.
- Agent child processes are spawned without a shell. Never build command lines by string concatenation.
- Temporary files go under project-local `.tmp/` (git-ignored).
- Commit only the files a task names. Never `git add -A`.
- Commit messages describe the change and never mention tooling or assistants.
- UI components come from shadcn/ui and live as owned source in `src/ui/components/ui/` (SOW-0010). Compose pages from them; do not reintroduce global element styles or raw `button`/`input`/`select`/`textarea`/`table` outside that folder. List tables render through `DataTable` (`src/ui/components/DataTable.tsx`) on TanStack Table v9 (SOW-0060): a page declares `TableColumn`s and calls `useDataTable`; never write a list table's header and cells by hand again, or it loses the Columns menu. TanStack v9 differs from the v8 examples most of the web shows (`useTable`, `tableFeatures`, pin regions `start`/`end`); follow the v9 docs.
- Every UI-only package (Tailwind, Radix, lucide, cva, clsx, tailwind-merge, tw-animate-css, `@fontsource-variable/manrope`, `react-day-picker`, which brings `date-fns` as its own dependency, `@tanstack/react-table`, SOW-0060, and `@dnd-kit/core` with `@dnd-kit/sortable`, SOW-0061) is a `devDependency`, because Vite bundles it into `dist/ui` and the tarball ships only `dist`. Runtime `dependencies` stay server-only.
- `npx shadcn add` reads the `@/` alias from the root `tsconfig.json` (which therefore declares `paths` too; without it the CLI writes to a literal `./@/` folder). shadcn CLI 4.23 still emits `import { cn } from "cn"` and installs an unrelated npm package named `cn`. After every add: replace `from "cn"` with `from "@/lib/utils"`, run `npm uninstall cn`, and move any new packages to `devDependencies`. A component whose registry dependencies are already installed (for example `button-group` needs `button`) makes `npx shadcn add` stop at an overwrite prompt and still add `cn` to `dependencies`; answer no, or fetch the source with `npx shadcn@<version> view <name>` and write the file yourself with the import fix (SOW-0020). `src/ui/components/ui/sidebar.tsx` carries marked local changes (no cookie, no Cmd/Ctrl+B shortcut; SOW-0062: `isMobile` fixed to `false` and no `md:` gating, so the sidebar never becomes the mobile sheet; `SidebarMenuButton` tooltips are controlled, record opens only while collapsed and never open while expanded; the provider's tooltips set `disableHoverableContent`; the icon column scrolls vertically instead of hiding overflow). `src/ui/hooks/use-mobile.ts`, which the sidebar no longer needs, was deleted in SOW-0062; a re-added shadcn sidebar brings it back, so drop its import again, and `src/ui/components/ui/progress.tsx` renders an indeterminate bar when `value` is null or missing (SOW-0023, with the `progress-indeterminate` keyframes in `src/ui/styles.css`); re-apply them if those files are ever overwritten. `accordion.tsx` (SOW-0063) is the registry source from `npx shadcn@4.23.0 view accordion` with only the `cn` import fixed. `table.tsx` carries a marked local change (SOW-0063: `containerProps` reach the scroll container). `calendar.tsx` and `popover.tsx` (SOW-0029) are registry sources from `npx shadcn@4.23.0 view calendar popover` with only the `cn` and button imports fixed; the registry asks for `react-day-picker@latest` and the file compiles against v10.

### Preservation Notes

Bootstrapped on 2026-11-05 on an empty repository (one-line README only). No prior `AGENTS.md`, specs, or skills existed; nothing was moved or removed. The README stub is replaced by SOW-0001 Task 22.

Project SOW status: initialized
