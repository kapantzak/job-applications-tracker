# SOW-0067 - Browse-only demo of the app on the website

## Status

Status: in-progress

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: app and website changes implemented, reviewed and validated locally. The app work is committed and in a pull request (decision 15A); the website branch is committed locally and not pushed. Waiting on the pull request merge, then a release (the workflow attaches the first archive), `demo.json` in the website repository, and a check on the Vercel preview.

## Requirements

### Purpose

Let a visitor of the website try the real app UI with invented data, with nothing to install and no agent, Gmail or server involved, so they can judge the app before running `npx job-applications-tracker`.

### User Request

First asked whether a `demo` command could start the `sandbox:mock` environment from npx, then: "Can we add a static demo page on the website? (https://jobtrack.kapantzakis.gr/demo)". The user accepted every recommended option (decisions 1-5), then 6A and 7A.

### Assistant Understanding

Facts:

- The website is a separate public repository, `kapantzak/job-applications-tracker-website` (Astro 7 with React and Tailwind, one page `src/pages/index.astro`), deployed by Vercel's git integration: it has no `.github/workflows` and no `vercel.json`, and `/demo` returns a Vercel 404 today.
- Every request the UI makes to the server goes through `src/ui/api/client.ts` (48 exports; `fetch` at lines 99, 116, 157 and `EventSource` at 254). The only other server URL in the UI is the CV download link built by `profileCvUrl` (`src/ui/components/ProfileCvCard.tsx:117`). UI tests already replace the module (`vi.mock('../../src/ui/api/client.js')`, `test/ui/*.test.tsx`).
- Business rules (status pipeline, proposals, merge, Journey numbers, job filters through query parameters, `client.ts:171`) run on the server, which needs `better-sqlite3` and cannot run in a browser.
- The UI assumes the site root: `BrowserRouter` has no `basename` (`src/ui/main.tsx:11`) and `index.html` links `/favicon.svg` and `/main.tsx`.
- The mock seed (`scripts/sandbox-mock/seed.ts`) writes invented data through the real repositories and dates it relative to "now" (`seed.ts:351`). Its profiles: Frontend Platform, Data Analyst Roles, Empty Search, Scope Miss, Backend Engineering (`seed.ts:376-425`); it stores no default profile.
- `package.json` `files` ships the whole `dist` folder (lines 29-35); a probe package showed `npm pack` includes `dist/demo/*` unless excluded. `prepublishOnly` (`npm ci && npm run build`) does not clear `dist`, and Vite empties only `dist/ui` (`vite.config.ts:10`).
- The app repository is public; every version has a tag and a GitHub release (`v0.3.0` to `v0.6.0`, all pre-releases), created by hand (only `ci.yml` exists under `.github/workflows`).
- Pages show a failed action in their own error alert (for example `src/ui/pages/JobsPage.tsx:233-234`, `RunsPage.tsx:91-92`); there is no toast system.
- The UI stores theme, table views and column layouts in `localStorage` (`src/ui/theme.ts`, `view-storage.ts`, `column-layout.ts`); the website stores nothing there.

Inferences:

- A fake `client` module that answers from a recorded snapshot lets the real UI run as static files, with no change to pages.
- Declaring the fake against `typeof import('./client')` makes `npm run typecheck` fail when a client function is added or changes signature without the fake.

Unknowns:

- None that investigation can resolve; the open product choices are decisions 8-13.

### Acceptance Criteria

- `https://jobtrack.kapantzakis.gr/demo` opens the real app UI with invented data, and deep links (for example `/demo/profiles/<slug>/applications`) load on refresh. Verified on a Vercel preview with Playwright against `PLAYWRIGHT_BASE_URL`.
- Every read screen works: Dashboard, Jobs, Applications and detail, Review, Runs and run detail with its log, Profile, Settings, Help & about. Verified by a test that renders each route against the fake client.
- Every write is refused with the decided demo behaviour (decision 8) and never sends a network request. Verified by a test over every mutating export.
- The demo makes no request to `/api/*`. Verified in the browser test by failing on any `/api/` request.
- The npm tarball does not contain the demo build. Verified with `npm pack --dry-run`.
- A published release gets the demo archive attached by a workflow; the website build downloads the pinned version, and an unknown version or bad archive fails the website build. Verified by the workflow on the first release that contains this work (a tag without `build:demo`, such as `v0.6.0`, cannot build it), and before that by a website build against a locally built archive and a checksum mismatch.
- Recorded dates are shifted to the visitor's clock, so "applied 3 days ago" stays 3 days ago. Verified by a unit test with a fixed system time.

## Analysis

Sources checked:

- App: `src/ui/api/client.ts`, `src/ui/main.tsx`, `src/ui/index.html`, `src/ui/App.tsx:91-108`, `src/ui/components/ProfileCvCard.tsx`, `src/ui/components/HelpMenu.tsx`, `src/ui/components/DataSection.tsx`, `src/ui/pages/{Jobs,Runs,Review}Page.tsx`, `vite.config.ts`, `package.json`, `bin/jobtrack.js`, `scripts/sandbox-mock/{seed,prepare}.ts`, `scripts/sandbox-mock/mock-agent.mjs`, `scripts/demo-video/record.mjs`, `.github/workflows/ci.yml`, `.agents/skills/project-testing/SKILL.md`, `.agents/sow/specs/product-v1.md` (outline), pending SOW-0005 and SOW-0058 (no overlap).
- Website `kapantzak/job-applications-tracker-website @ f974f97`: `package.json`, `astro.config.mjs`, `src/pages/index.astro`, `src/layouts/Base.astro`, `src/components/Header.astro`, `src/content/site.ts`, `src/lib/analytics.ts`, `playwright.config.ts`, `vitest.config.ts`, `tests/`.
- npm behaviour: a probe package under `.tmp/` with `npm pack --dry-run` (npm 11.6.2), deleted afterwards.

Current state:

- No demo exists; the website shows a scripted animation (`src/components/journey/`) and the README video.

Risks:

- Drift: a client change that keeps its signature but changes behaviour is not caught by the type check; the recorded snapshot comes from the real server at release time, which limits it to the fake's write handling.
- Two repositories, two pull requests; the website part depends on a release that carries the demo archive.
- Supply chain: the website build downloads an archive at build time (decision 11).

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- The app only runs as a local server with the user's agent, so a visitor cannot try it without installing it. The UI depends on the server only through one client module, so replacing that module with a recorded snapshot lets the real UI run as static files.

Evidence reviewed:

- See Analysis. No open-source mirrors were used.

Affected contracts and surfaces:

- App: new demo build (Vite mode or config with `base: '/demo/'` and a router `basename`), a fake client module chosen at build time, a recording script, a release workflow, `.gitignore` (`demo-dist/`), README developer section, AGENTS.md command list, product spec (new "Website demo" section).
- Website: a version pin file, a fetch-and-verify script run before `astro build` and `astro dev`, `vercel.json` rewrite for `/demo/*`, header and hero links (decision 12), Vercel Analytics on the demo (decision 5B), tests.
- Not affected: the server, the API, the npm tarball contents, the CLI.

Existing patterns to reuse:

- `seedMockData` and `prepare.ts`'s seeding, `startApp` for recording, `vi.mock` of the client in UI tests, Actions pinned to commit SHAs (`ci.yml`), `node --env-file=scripts/sandbox-mock/no-update-check.env` to keep the update check off, the website's `trackCopyInstall` pattern for analytics events.

Risk and blast radius:

- The demo build is a separate Vite build; the normal `dist/ui` build and the npm package must stay byte-for-byte unaffected (checked by comparing `npm pack --dry-run` file lists before and after).
- The fake client must never fall back to the real one; a stray `fetch('/api/...')` on the website returns a 404 page, not data, but it would hide a gap, so the browser test fails on any `/api/` request.
- The release workflow needs `contents: write` to upload an asset; it runs only on `release: published` and `workflow_dispatch`, never on pull requests.

Sensitive data handling plan:

- All demo data comes from the invented seed (`example.com` links, invented companies and message ids). The recorder replaces `dataDir`, agent commands and any absolute path with fixed placeholders, and a test fails if the snapshot contains the workstation home path, the runner path or a non-`example.com` email domain.

Implementation plan (after decisions 8-13):

1. App: move nothing; add `src/ui/demo/` (fake client, snapshot loader with date shift, banner per decision 9), the Vite demo config (`base`, alias of `api/client` to the fake, output `demo-dist/`), and `npm run build:demo`.
2. App: recording script that seeds a temporary data folder, starts the server with `startApp` on port 0, calls every read endpoint for the chosen profiles (decision 13) and writes the snapshot; `build:demo` runs it first.
3. App: tests (fake covers every client export, writes refused, date shift, sensitive-data scan, route smoke test), README and spec updates.
4. App: `.github/workflows/demo.yml` (release published and workflow_dispatch with a tag), building `jobtrack-demo-vX.Y.Z.tar.gz` and its SHA-256, attached to the release.
5. Website: pin file, fetch script with checksum check, `vercel.json` rewrite, links, analytics, tests; separate pull request in the website repository.

Validation plan:

- `npm test`, `npm run typecheck`, `npm run build`, `npm run build:demo`; `npm pack --dry-run` file list identical to before.
- Local preview of `demo-dist/` under `/demo/` in a browser: every route, deep-link refresh, no `/api/` request, light and dark theme.
- `workflow_dispatch` for `v0.6.0`, then a website Vercel preview with Playwright against `PLAYWRIGHT_BASE_URL` (deep links need the Vercel rewrite, which `astro preview` does not apply).
- Independent review once per SOW (project override).

Artifact impact plan:

- AGENTS.md: add `npm run build:demo` and the release workflow to Project-specific commands; note `demo-dist/` is never in `files`.
- Runtime project skills: `project-testing` gains the fake-client and snapshot rules.
- Specs: new "Website demo" section in `.agents/sow/specs/product-v1.md`.
- End-user/operator docs: README developer section (`build:demo`, release asset); website copy for the links.
- End-user/operator skills: none exist (AGENTS.md "Output/reference skills: none").
- SOW lifecycle: one SOW covering both repositories; website commits referenced from the Execution Log.

Open-source reference evidence:

- None; no external open-source code was consulted.

Open decisions:

- None; decisions 1-13 are recorded below.

## Implications And Decisions

Earlier npx-command options (a `demo` subcommand, temp data folder, locked agent, realistic mock text, seed moved under `src/`, separate port) are superseded by decision 4A and not implemented.

1. What the demo is: **B**, the real UI, browse-only, on a fake client answering from a recorded snapshot (long-term-best).
2. Where it is built: **A**, the app repository builds it; the website receives the build pinned to a release (2a: pinned, automated).
3. Snapshot source: **A**, recorded from the real server on the mock seed, with dates shifted to the visitor's clock.
4. npx `demo` command: **A**, website demo only; no npx command for now.
5. Indexing and analytics: **B**, the demo is indexable and has Vercel Analytics.
6. Build folder: **A**, `demo-dist/` at the repository root, git-ignored and outside `files`, so npm can never ship it.
7. Delivery: **A**, a release workflow attaches the demo archive to the GitHub release; the website pins a version and downloads it at build time.
8. Writes in the demo: **A**, the fake client refuses every write with one message ("This is a demo: changes are not saved. Install the app to try this."), shown in each page's existing error alert; no page changes.
9. Demo banner: **A**, a thin bar on every demo page, "Demo with invented data. Changes are not saved.", with an Install link to the website's install section; demo build only.
10. Start screen: **A**, the demo opens the Frontend Platform profile's Dashboard (it is the default profile in the snapshot's settings).
11. Archive integrity: **A**, the website pins the version and the archive's SHA-256; a mismatch fails the build.
12. Website entry points: **A**, a "Live demo" link in the header and a second button in the hero.
13. Profiles in the demo: **A**, Frontend Platform, Data Analyst Roles and Backend Engineering; the recorder skips Empty Search and Scope Miss, and the seed is unchanged.
14. Header link on phones (2026-12-02): **A**, the header "Live demo" link is hidden below the `sm` breakpoint, because at 390 px it truncated the brand to "Job Applicatio…"; phones reach the demo through the hero button.
15. Commits (2026-12-02): **A**, the app work is committed with this SOW still `in-progress` and opened as a pull request now (a commit split the user chose); the website branch is committed locally and pushed only after the release exists, together with `demo.json`. The SOW closes (`completed`, moved to `done/`) in a later app commit once the demo is live.

Correction recorded 2026-12-01: the conversation said the first archive would be built for `v0.6.0` by a manual run. That tag has no `build:demo`, so the first archive comes from the first release that contains this work, and the website pull request merges after that release.

## Plan

See Pre-Implementation Gate, Implementation plan.

## Execution Log

### 2026-12-01

- SOW drafted; decisions 1-7 recorded from the conversation.
- Decisions 8-13 recorded (all A); gate ready; SOW moved to `current/`.
- App: `src/ui/demo/` (`snapshot.ts` types and date shift, `client.ts` fake client, `mode.ts`, `DemoBanner.tsx`), `Layout.tsx` renders the banner when `IS_DEMO`, `main.tsx` passes `BASE_URL` as the router `basename` (`/` for the app, so no change there), `vite.demo.config.ts` (plugin that resolves the real client to the fake one, `/demo/` base, demo title and description, `demo-dist/`), `scripts/demo/record.ts`, `build:demo` script, `.gitignore`, `.github/workflows/demo.yml`, tests, README, AGENTS.md, spec, `project-testing` skill.
- Implementation choices within the decisions: the snapshot is fetched at run time from `demo-data/snapshot.json` (the bundle does not embed it, and tests inject it); the CV download link points at `demo-data/cv/<profile id>`; adapter statuses and the model catalog are fixed values (recording never runs an agent CLI); Settings → Data shows `~/.job-applications-tracker`; the import prompt is recorded without custom instructions and refused with them.
- Website (`kapantzak/job-applications-tracker-website`, branch `Website-demo` from `origin/main` @ f974f97): `scripts/demo/fetch.mjs` (pin check, download, SHA-256, `tar` without a shell, staged swap into `public/demo/`, Vercel Web Analytics tags from `PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG` as `@vercel/analytics@2.0.1` `dist/astro/index.astro:38` reads them), `build`/`dev`/`demo` scripts, `vercel.json` rewrite, `.gitignore`, header "Live demo" and hero "Try the live demo" links, `arrow-right` icon, tests, README. `demo.json` is added after the first release that contains this work.
- Vercel behaviour checked in its docs: files take precedence over rewrites (vercel.com/docs/project-configuration/vercel-json, routing/custom-404-pages); plain HTML analytics uses the script tag with no route support (vercel.com/docs/analytics/quickstart).

### 2026-12-02

- Decisions 14A and 15A recorded. Website `src/components/Header.astro`: the "Live demo" link is `hidden sm:inline-flex`; `tests/e2e/demo.spec.ts` checks at 390 px that the header link is hidden, the hero button is visible and the brand is not truncated (`scrollWidth <= clientWidth`). Website re-validated against a fresh `build:demo` archive (`DEMO_ARCHIVE`): vitest 85 passed, `astro check` 0 errors, 0 warnings, 0 hints, Playwright 32 passed and 1 skipped (the deep link, which needs a Vercel deployment).

## Validation

Acceptance criteria evidence (so far):

- Demo build and routes: `npm run build:demo` writes `demo-dist/` (1.1 MB, three profiles). In headless Chromium against `vite preview` at `/demo/`: start lands on `/demo/profiles/frontend-platform` (Dashboard); Jobs, Applications, Review, Runs, Profile, Settings, an application detail and a run detail with its log load; `/demo/` and a deep link reload work under the preview's SPA fallback; Find jobs shows the demo message in the page alert; 0 requests to `/api`, no console errors or warnings; Jobs, Applications and Runs have no window or page-area overflow with the banner, in light and dark.
- Bundle: no `/api/` path and no `EventSource` in `demo-dist` JS; the app's `dist/ui` contains no banner text and still calls `/api`.
- npm package: `npm pack --dry-run` lists 20 files, none under `demo-dist` (decision 6A).
- Website: with `DEMO_ARCHIVE` set to an archive packed as the workflow does, `npx playwright test` passes 30 tests (1 skipped: the deep-link test needs a Vercel deployment), including the new demo spec, axe in light and dark, no horizontal scroll at 390 px and the install command in view.
- Pending: the release workflow on a real release, the website Vercel preview with the pinned archive, the deep-link test against it.

Tests or equivalent validation (so far):

- App: `npm run typecheck` clean; `npm test` 94 files, 1656 tests passed, no warnings in the output.
- Coverage check proven: deleting `purgeRunLogs` from the demo client fails `tsc -p tsconfig.ui.json` (TS2741 on the `typeof` assignment) and the runtime export test; the file was restored from a copy.
- Website: `npx vitest run` 9 files, 83 tests passed (16 new in `tests/unit/demo-fetch.test.ts`); `npx astro check` 0 errors.
- Workflow: YAML parsed; tag check accepts `v0.6.0` and rejects `v1; rm -rf /`; `actionlint` is not installed here.

Real-use evidence:

- Pending the release and the website preview.

Reviewer findings (independent reviewer, 2026-12-01, both repositories):

1. High, fixed: `/demo` without a trailing slash rendered nothing (`basename="/demo/"` does not match `/demo`). `main.tsx` now strips the trailing slash; checked in Chromium (`/demo`, `/demo/`, a deep link) with a server that serves `index.html` like the rewrite; website e2e test added; `vercel.json` also rewrites `/demo`.
2. Medium, handled by sequencing: the website build fails until `demo.json` exists. Kept strict (decision 11A); the website branch merges only with `demo.json`, after the release carries the archive.
3. Medium, fixed: the workflow gave a write token to the job that runs `npm ci`. Split into `build` (read-only, no npm cache, uploads an artifact) and `attach` (write, runs no project code); `upload-artifact` and `download-artifact` pinned to commit SHAs (v7.0.2, v8.0.2) checked with the GitHub API.
4. Low-medium, fixed: the client swap compared unnormalised paths and could silently do nothing. Paths go through Vite `normalizePath`, and the build fails when no import was swapped.
5. Low, fixed: the demo title replacement now fails the build when `src/ui/index.html` changes.
6. Low, fixed: CV files get the same address check as the snapshot.
7. Low, fixed: the analytics tag also honours `PUBLIC_VERCEL_OBSERVABILITY_BASEPATH`, as `@vercel/analytics` does.
8. Low, fixed: a 120 s download timeout; extraction with `--no-same-owner` and a failure on any link in the archive (test added).
9. Low, fixed: a snapshot answered with HTML now shows "The demo data could not be loaded."; checked in Chromium.
10. Info, rejected with evidence: job `posted_at` is date-only and not shifted, but no UI code reads it (`grep -rn posted_at src/ui` finds nothing).
- Test gaps: the swap is now enforced by the build (item 4); the `/demo` case has an e2e test; a new parameter on a read function is not caught by the `typeof` check (accepted: the type check still catches missing exports and changed return types, and the recorder test checks what is recorded).

Same-failure scan:

- Root-absolute URLs in the UI that would ignore the `/demo/` base: `grep` for `href`/`src` starting with `/`, `licenses` links and `window.location` in `src/ui` finds none outside the router.
- Other server URLs outside the client: only `profileCvUrl`, which the demo client answers.

Sensitive data gate:

- Changed and new files in both repositories scanned for workstation paths, the user's name and address: no hits except the generic plus-address sample already present in README and spec (the Gmail search example). The snapshot and CV files come from the invented seed, and the recorder fails on local paths and non-example addresses. Screenshots stay under `.tmp/` and are not committed.

Artifact maintenance gate:

- AGENTS.md: `npm run build:demo`, the workflow and the website pin added to Project-specific commands.
- Runtime project skills: `project-testing` gained the demo client and recorder testing rules.
- Specs: new "Website demo (SOW-0067)" section in `product-v1.md`.
- End-user/operator docs: app README developer section; website README "Live demo" section.
- End-user/operator skills: none exist (AGENTS.md lists none).
- SOW lifecycle: stays `in-progress` in `current/` until the release and website checks pass and the work is committed.

Specs update:

- `product-v1.md` "Website demo (SOW-0067)".

Project skills update:

- `.agents/skills/project-testing/SKILL.md`.

End-user/operator docs update:

- App `README.md`; website `README.md`.

End-user/operator skills update:

- None exist.

Lessons:

- A router `basename` with a trailing slash does not match the same path without it; derive it without the slash.
- A job that installs dependencies should not hold a write token; split build and publish.

Follow-up mapping:

- Release, archive, `demo.json` pin and the Vercel preview deep-link test: tracked in this SOW (Sub-state).
- Header "Live demo" link truncates the brand at 390 px: decision 14A, implemented.

## Outcome

Pending.

## Lessons Extracted

Pending.

## Followup

None yet.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
