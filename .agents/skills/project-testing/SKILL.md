---
name: project-testing
description: "Mandatory workflow when adding or changing tests, or before claiming validation is complete, in this repository. Use before writing vitest tests under test/server, test/ui or test/e2e, before touching vitest.config.ts, and before stating that the suite passes."
---
# Testing in this repository

## Purpose

Keep the suite fast, hermetic and pristine: no real agents, no real Gmail, no leaked handles, and tests that assert real behaviour against a real in-memory database or a real HTTP server.

## Scope

Use this skill when:

- adding tests under `test/server/`, `test/ui/`, `test/e2e/`;
- changing `vitest.config.ts`, `test/ui/setup.ts`, `test/server/api/harness.ts`;
- claiming "tests pass" in a SOW or report.

Do not use this skill for:

- production code changes that need no new tests (rare; justify in the SOW).

## Mandatory Knowledge

- Two vitest projects: `server` (node; `test/server/**`, `test/e2e/**`) and `ui` (jsdom; `test/ui/**`). `npm test` runs both. Evidence: `vitest.config.ts`.
- Server tests open `openDatabase(':memory:')` and call `migrate(db)`; rows that need foreign keys insert a profile first (`insertTestProfile(db)` from `test/server/db/test-profile.ts`), then a `runs` row with that `profile_id` (UUID string ids). Evidence: `test/server/db/*.test.ts`.
- Migrations that rebuild tables set `foreignKeysOff: true`; the runner turns foreign keys off around the transaction and fails the migration on any `foreign_key_check` row. Test such a migration on a database built from the earlier migrations with invented rows (counts, ownership, row order, indexes, `foreign_keys` back on) and with a dangling reference to prove the rollback. Evidence: `test/server/db/migrations.test.ts` (`versionTwo()`).
- API tests go through `test/server/api/harness.ts`, which creates one profile (`h.profile`, prefix `h.base` = `/api/profiles/<id>`) and sends `Host: 127.0.0.1:4173` because the request guard rejects other hosts; JSON writes must send `Content-Type: application/json` or get 415. Evidence: `src/server/api/guard.ts`, `test/server/api/guard.test.ts`.
- The API harness (SOW-0023) gives every test its own temporary `deps.dataDir` (removed in `cleanup()`) and a real CV service; set `h.agentRun` to control what the stub adapter's `run()` returns (it throws by default). Wait for an analysis with `waitFor(() => h.deps.cvService.current()?.status === '...')`.
- Profile CV analyses (SOW-0024) are tested in `test/server/api/profile-cv-analysis.test.ts` (owners side by side, Save with `cv_analysis_id`, failure injection on `profilesRepo.setCv`, crash recovery by placing `*.new` files and calling `startup()`); the review rules are pure functions in `src/ui/cv-review.ts` tested in `test/ui/cv-review.test.ts`. The Profile page mocks `getCvAnalysis` (null by default), which it calls with the profile id.
- CV files are built in memory by `test/fixtures/cv-files.ts` (`makePdf`, `makeDocx`, `makeZip`, `makeOdt`, `makeDoc`, `makePng`, invented `CV_LINES`); never commit a binary CV fixture, because real documents carry author metadata. `makePdf([])` is a page without text, standing in for a scanned CV.
- Pages that create profiles call `getCvAnalysis` on mount; mock it (`null` by default) in every test that renders the first-run screen or New profile, including `test/ui/App.test.tsx`.
- UI tests mock `src/ui/api/client.js` with `vi.mock`, render inside `MemoryRouter`, call `afterEach(cleanup)` (globals are off), and use `userEvent`. Evidence: `test/ui/*.test.tsx`.
- Process tests use `test/fixtures/fake-agent.mjs` via `process.execPath`; timeout tests wait for the fixture's pid file instead of sleeping. Evidence: `test/server/agents/cli-adapter.test.ts`.
- The mock sandbox (SOW-0028) has its own tests in `test/server/sandbox-mock/`: `seed.test.ts` runs `seedMockData` on an in-memory database (foreign keys, state coverage, settings), and `mock-agent.test.ts` runs `scripts/sandbox-mock/mock-agent.mjs` through the real custom adapter with `--delay-ms 0` and parses its output with the task schemas; it renders the real prompts, so the mock's reading of the `# Task:` heading, the `## Known urls` section (it repeats the newest known link, SOW-0041), the sync application lines, the `## Already tracked` lines and the `new_applications` output (SOW-0045), and the scope count (zero only for a `nomatch` scope, SOW-0047) are checked too. A second `describe` runs the mock with `--demo` (SOW-0048, used by the demo video) and checks the same shapes with no "mock" in any text the app shows. A schema, prompt heading or repository change that breaks the sandbox fails there.
- Update check (SOW-0053): the `server` vitest project sets `NO_UPDATE_NOTIFIER=1`, and bin tests inherit it through `homeEnv()`, so no test asks the npm registry. A `startApp` test that replaces `env` passes `NO_UPDATE_NOTIFIER` itself (`NO_UPDATES` in `test/server/index.test.ts`) unless it tests the check, which then points `updateCheck.registryUrl` at a local stub with `firstDelayMs: 0`. Checker timing is tested with fake timers and an injected `fetchLatest` (`test/server/update-check.test.ts`); the API harness builds a checker that is never started, so stub `h.deps.updateChecker.status` to test `GET /api/update`. `Layout` calls `getUpdate` on load and on navigation: every test that renders `Layout` (`Layout.test.tsx`, `App.test.tsx`) mocks it, otherwise the real client fetches a relative URL in jsdom and the failure is swallowed silently.
- Network tests start a local `http.createServer` on `127.0.0.1` port 0 and call `closeAllConnections()` in `afterAll`. Evidence: `test/server/verify/links.test.ts`.
- Verifier rules tied to a real host (the Greenhouse `error=true` soft 404, SOW-0016) cannot be served by a local server; inject `fetchImpl` into `verifyLink` and route by URL, and keep a look-alike-host negative case. Evidence: `test/server/verify/links.test.ts` ("Greenhouse soft 404").
- Discovery save rules for known jobs (SOW-0040) depend on `httpStatus` and `finalUrl`, not only on the status: drive them with an injected `verify` that returns `[status, httpStatus, finalUrl?]` per URL (`verdictHandler` in `test/server/services/discovery.test.ts`), and cover a network error as `['dead', null]`. A check that cannot use an injected `verify` (a real redirect) runs `verifyLink` against a local server.
- UI tests that replace `fetch` use `vi.spyOn(globalThis, 'fetch')` so `vi.restoreAllMocks()` puts the real one back; older tests that assign `globalThis.fetch` are tracked in SOW-0005.
- Invented data only: companies like `Acme`, addresses at `example.com`, message ids like `msg-001`. Never paste real run logs. Evidence: `AGENTS.md` sensitive-data note.
- The UI uses shadcn/ui (Radix). Sheets and confirmation dialogs render in a portal on `document.body`: open them through their trigger, then scope queries with `within(await screen.findByRole('dialog' | 'alertdialog', { name }))`. Assert the action did not run before confirmation and add a Cancel test. Evidence: `test/ui/SettingsPage.test.tsx` (purge), `test/ui/JobsPage.test.tsx` (dismiss), `test/ui/ApplicationsPage.test.tsx` (add sheet).
- `test/ui/setup.ts` clears `localStorage` after every UI test (SOW-0054): jsdom keeps it for the whole file, and the Applications page and Dashboard load a saved filter set from it, so a filter one test picks would silently apply in the next. Seed it inside the test (`localStorage.setItem('application-filters:pf1', 'company=Acme')`) and assert what was saved with `localStorage.getItem`. A test that opens Applications as a one-time view passes router state: `initialEntries={[{ pathname, search, state: ONE_TIME_VIEW }]}`.
- `test/ui/setup.ts` stubs `ResizeObserver`, which Radix radio and checkbox need and jsdom lacks. Selects stay native (`NativeSelect`), so `user.selectOptions` works; do not switch them to Radix `Select` without adding pointer-capture and `scrollIntoView` stubs.
- Field help (SOW-0038): form fields carry an ⓘ button named "About <field>" beside the label, so a test that counts every button in a form or group now sees one more; count the controls by role and state instead (`getAllByRole('button', { pressed: false })` for toggle chips). The help opens as a Radix Popover, `role="dialog"` named "About <field>", in a portal. Field and group names are unchanged (`getByLabelText('Name')`, `getByRole('group', { name: 'Seniority' })`). Option text in Status, Sync interval and agent controls is the readable label; `user.selectOptions` still takes the stored value. Pages that render `Layout` (`test/ui/Layout.test.tsx`, `test/ui/App.test.tsx`) must mock `getHealth`, which the Help & about menu reads, and `getUpdate` (SOW-0053). Evidence: `test/ui/InfoTip.test.tsx`, `test/ui/SeniorityInput.test.tsx`.
- Filters dialog (SOW-0063): the toolbar has one "Filters" button ("<n> filter(s) applied" when set; match it with `FILTERS_BUTTON`) opening a Radix Dialog "Filter <rows>" with one Accordion section per filter column. Use the helpers in `test/ui/filters.ts`: `openFilter(user, 'company')` opens the dialog if needed and the section, and returns the section's region (named like its trigger, "Filter by company" or "Filter by company: Acme"); `openDateFilter(user, 'applied', 'from')` returns that end's calendar group; `filterTrigger` gives the trigger to assert its name; `closeFilters` presses Escape. While the dialog is open Radix hides the page from role queries, so close it before reading the table (`within(screen.getByRole('table'))` fails otherwise); `getByTestId` probes still work. Calendars carry their own `role="status"` month captions, so find the dialog's count line by text.
- Table toolbars (SOW-0029): filters live in the Filters dialog (previous bullet); the toolbar group `getByRole('group', { name: 'Filter jobs' })` holds the search box, the Filters button and Reset. A date column's section has two groups, "Filter by <column> from" and "Filter by <column> to" (SOW-0046); its trigger name lists the set ends ("Filter by found: from 4 Nov 2026, to 9 Nov 2026"). Read table rows through `within(screen.getByRole('table'))`: an open Calendar renders its own grid rows. Calendar days are buttons named like "Wednesday, November 4th, 2026"; pin today with `vi.useFakeTimers({ toFake: ['Date'] })` plus `vi.setSystemTime` (timers stay real, so `userEvent` works) and restore with `vi.useRealTimers()` in `finally`. Fixture dates without a `Z` are local, so date-range tests pass in any time zone. View state is in the URL: start a page with a query in `initialEntries` and assert `useLocation().search` through a probe element. Evidence: `test/ui/JobsPage.test.tsx` ("JobsPage sorting, search and filters").
- Table columns (SOW-0060): the Columns popover is a Radix Popover, `role="dialog"` named "Columns", opened by the toolbar button "Columns"; its controls are "Reorder <label>" drag handles, "Show <label>" checkboxes, "Pin <label> to the left|right" buttons (`aria-pressed`, each with a tooltip) and "Reset columns"; with any column pinned the rows sit in lists named "Pinned left", "Not pinned" and "Pinned right" (SOW-0061). Reorder with the keyboard: call `stubColumnRowRects()` in the `describe` and `dragColumn(user, menu, label, steps)` from `test/ui/columns-drag.ts`, because dnd-kit's keyboard sensor moves by row rects and jsdom's are all zero; the stub stacks the popover's `li` rows. The pure function `moveColumnTo` also refuses a cross-group drop, so a test of the group limit must observe the drag itself (the dialog's `status` live region reads "<label> is at position 1 of 1." when the row could not leave its group). jsdom puts every element at (0,0), so after one `user.hover` a Radix tooltip stays open while the pointer "moves" to another trigger; test further tooltip states by focusing the trigger. In a real browser, Playwright key presses sent with no pause can drop a keyboard-drag step (the sensor attaches its key listener in a `setTimeout` after pick-up); wait about 200 ms between presses. dnd-kit 6 does not stop an active keyboard drag when its `DndContext` unmounts; `ColumnKeyboardSensor` cancels it, and the JobsPage test "cancels a keyboard drag when the popover closes" (click outside mid-drag, then type in the search box) guards that. A pin button's click with `e.detail === 0` is a keyboard press: test keyboard focus with `focus()` plus `{Enter}`, since `user.click` is a mouse click and no longer keeps focus on the moved row. Read column order through `within(screen.getByRole('table')).getAllByRole('columnheader')`. The layout is saved under `localStorage` `table-columns:<jobs|applications|runs>` as JSON, which `test/ui/setup.ts` clears after every test; seed it before rendering to test a saved layout. jsdom has no layout and the `ResizeObserver` stub never fires, so tests can check the `sticky` class and the order, never sticky offsets: check those in a real browser (`npm run sandbox:mock`, a viewport narrow enough for the table to scroll sideways; `frontend-platform` has applications, `backend-engineering` has none). A rebuild under a running sandbox removes the old hashed assets, so restart the app after `npm run build`.
- Time-zone behaviour (SOW-0030): CI runs in UTC, where local and UTC days coincide, so zone bugs pass there. Assign `process.env.TZ` (for example `America/Los_Angeles` and `Asia/Tokyo`) inside the test and restore it in `afterEach`; Node re-reads it on assignment. Write page-level date expectations zone-independently (`new Date(2026, 2, 4).toISOString()`). Evidence: `test/ui/format.test.ts` ("typed Applied dates").
- Profile pages get their profile from the shell context, not the URL (SOW-0015): wrap them in `<InProfile>` from `test/ui/profile-shell.tsx` (`TEST_PROFILE`: id `pf1`, slug `platform-roles`) and route them under `/profiles/:profileSlug/...`. Expect the id in client calls and the slug in links. `Layout` tests mock `getProfileBySlug`; `test/ui/App.test.tsx` re-imports the app per test because of its once-per-load startup flag.
- CI runs `npm ci`, `npm run typecheck` and `npm test` on `ubuntu-latest` with Node 22 and `lts/*` (`.github/workflows/ci.yml`, SOW-0022), and sets `CI=true`. Tests must pass on Linux as well as macOS, need no network beyond `127.0.0.1`, and must finish within the job's 15-minute timeout. A local pass is not proof of a CI pass; check the PR's run.
- `insertTestProfile(db, name)` also writes `slug` (from `slugBase(name)`), so give each test profile a distinct name.
- The UI project resolves the `@/` alias to `src/ui` (`vitest.config.ts`). Tests import pages by relative path as before. Pages are tested without `Layout`, so the sidebar and `matchMedia` stay out of page tests; `test/ui/theme.test.ts` stubs `matchMedia` with `vi.stubGlobal` and restores it in `afterEach`.

- Collapsed sidebar (SOW-0062): seed `localStorage.setItem('sidebar', 'collapsed')` before rendering `Layout`, or click "Collapse sidebar"; read the state from `document.querySelector('[data-slot="sidebar"]')` `data-state`. Icon tooltips open only while collapsed: open each by `focus()` (inside `act`) and read `findByRole('tooltip')`, since focus closes the previous one and jsdom's (0,0) pointer would not. The collapsed Review count is `[data-slot="collapsed-count"]` inside the link. The sidebar must never render the mobile sheet: a test stubs `matchMedia` to match and `innerWidth` below 768 and expects no dialog. Evidence: `test/ui/Layout.test.tsx` ("Layout collapsed sidebar").
- jsdom runs no CSS exit animations, so a Radix dialog unmounts at once in tests but stays on screen while it animates closed in a browser (SOW-0055). A dialog whose props change when its action succeeds (for example the page clears the list it was opened with) shows the changed content during that animation. Keep what the dialog shows in its own state, captured when it opens, test that by re-rendering it open with new props (`test/ui/MergeApplicationsDialog.test.tsx`), and check such flows once in a real browser.
- The Applications page loads `listApplicationHistory` with `listApplications` as one load (SOW-0057): every Applications page test mocks both (`[]` history by default), or the real client fetches in jsdom and the page shows an error with no table. Rows carry `reached` (furthest step) from `applicationRows`; a test of the "Furthest step" filter or of history kept current after a status change must use a backward move (for example interview to rejected with no history row), because a forward move gets the same step from the current status alone and would pass without the history update.
- Journey branches are SVG `<a>` links inside `<svg role="group">` (SOW-0057). jsdom gives them the `link` role, so `getByRole('link', { name: '3 rejected after applying' })` works; the graph itself is `getByRole('group', { name: /^N sent\./ })`. In a real browser, Playwright clicks the centre of an element's box, which for a curved ribbon link is empty canvas (the `<svg>` "intercepts pointer events"): click or hover the link's `text` instead. Chromium paints no CSS outline or box-shadow on SVG links; check keyboard focus visually.
- The UI bundle may import pure modules from `src/server/domain/`, never anything that reaches `src/server/db/` (it pulls in `node:crypto`; `npm run build` then warns "externalized for browser compatibility"). Run `npm run build` when a UI file starts importing server code; `test/server/domain/merge.test.ts` ("reach no module under src/server/db") walks the imports of the modules the merge dialog uses (SOW-0055).

## Best Practices

- Assert stored rows and exact call arguments, not just status codes or "was called".
- Poll with a bounded `waitFor` helper for async settlement; no fixed sleeps longer than needed.
- One behaviour per test name; the name states the expected outcome.
- A test that pins behaviour which already works passes on its first run; prove it can fail by breaking the code on purpose for one run and restoring it. In SOW-0055 a mock-agent drift test checked only ids and could not fail when the prompt line changed shape; it now also compares the names the mock read.

## Bad Practices

- `expect(await screen.findBy…(x)).toHaveTextContent(…)` (or `toHaveValue`) on an element that is already rendered before the expected state, such as a location or context probe: `findBy` resolves at once and the assertion races the update. It passed locally and failed on CI Node 22. Wait for the state instead: `await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(…))`; a mock that resolves after a short `setTimeout` proves the wait. Evidence: `test/ui/ProfilePage.test.tsx` ("moves to the new slug after a rename"), `test/ui/Layout.test.tsx`.
- Bare `toThrow()` without a message match.
- Reassigning `globalThis.fetch` without restoring it.
- Running `npm test` and reporting counts without pasting the summary line.
- Testing a startup redirect only from a load that starts at `/`. `StartupRedirect` in `src/ui/App.tsx` mounts only on `/`, so a page load that began on `/settings` or a profile page reaches it later through a link back to the profiles; in SOW-0059 the default-profile jump fired there and every test missed it because each started at `/`. Start such tests on an inner route too (`renderApp('/settings')`, then click Profiles) and assert that the profiles screen stays.

## Workflow Checklist

1. Write the failing test first; run only that file (`npx vitest run <file>`).
2. Implement; re-run the file.
3. Run `npm test` and `npm run typecheck` once before committing; confirm "no warnings" in the output.
4. For UI, watch for `act(...)` warnings; they are failures.

## Validation Checklist

Before claiming done:

- `npm test` summary line pasted into the SOW or report.
- No new `.skip`, no `only`.
- Fixtures and data invented.
- The e2e test still passes when the change touches the API, adapter, queue, or prompts.

## Evidence

- `vitest.config.ts`, `test/server/api/harness.ts`, `test/fixtures/fake-agent.mjs`.
- `SOW-0001`: per-task reviews repeatedly flagged weak assertions; this checklist is the response.

## Update Rules

Update this skill when:

- a new project or environment is added to vitest;
- a new shared fixture or harness appears;
- a reviewer finds a test-hygiene failure this list did not prevent.
