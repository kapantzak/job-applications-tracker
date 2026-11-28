# SOW-0062 - Collapse the sidebar to icons

## Status

Status: completed

`completed` is the successful terminal status. `done` is a directory name, not a status value. Do not use `Status: done` or `Status: complete`.

Sub-state: delivered; committed with the work. The demo video re-recording moved to SOW-0063 at the user's request.

## Requirements

### Purpose

The sidebar always takes 16rem. The user wants to give that width back to the page (tables, the Journey graph) when they do not need the labels, and still reach every page from the sidebar.

### User Request

"I want users to be able to minimize the left sidebar. When minimized, I want only icons to be visible for each menu (with tooltips)." Asked together with the Columns menu change, which is SOW-0061 (decision 1A).

### Assistant Understanding

Facts:

- `src/ui/components/Layout.tsx:217-219` renders `<Sidebar collapsible="none" className="sticky top-0 h-svh border-r">` with the comment "Desktop-only app (design section 3): the sidebar stays fixed and never collapses."
- The shadcn sidebar (`src/ui/components/ui/sidebar.tsx`) supports `collapsible="icon"` (3rem wide, `SIDEBAR_WIDTH_ICON`) and a `tooltip` prop on `SidebarMenuButton` that shows only while collapsed (`sidebar.tsx:480-530`, `hidden={state !== "collapsed" || isMobile}`). `SidebarProvider` already wraps the app in a `TooltipProvider` (`sidebar.tsx:110`).
- Local changes in `sidebar.tsx` (SOW-0010): no `sidebar_state` cookie (lines 78-79, cookies on 127.0.0.1 ignore the port), no Cmd/Ctrl+B shortcut (lines 90-91, it swallowed the browser's own shortcut). `test/ui/Layout.test.tsx:140` guards both.
- Below 768 px (`useIsMobile`, `src/ui/hooks/use-mobile.ts`) a non-`none` sidebar renders as a slide-out `Sheet` (`sidebar.tsx:164-185`), and the desktop container is `hidden md:block` / `md:flex` (`sidebar.tsx:190,212`), so without a change the sidebar would disappear in a narrow window.
- In icon mode `SidebarMenuBadge` is hidden (`sidebar.tsx:575`), so the Review count (`Layout.tsx:95-102`) disappears; the Help & about update dot (`HelpMenu.tsx:69`, `ml-auto`) is clipped by the 2rem button (`overflow-hidden`, `size-8!`).
- `size="lg"` buttons get `p-0!` in icon mode (`sidebar.tsx:469`), sized for a 2rem avatar; the header back link holds a 1rem arrow icon.
- The theme is stored in `localStorage` under `theme` (`src/ui/theme.ts:5`) with storage errors swallowed.
- README screenshots `docs/images/*.png` (8) and the demo video show the sidebar (AGENTS.md, README screenshots and demo video bullets).

Inferences:

- Help & about and Theme are dropdown triggers (`DropdownMenuTrigger asChild` on `SidebarMenuButton`); `SidebarMenuButton` spreads its props onto the button whether or not it wraps it in a tooltip, so the trigger props still reach the DOM button.

Unknowns:

- None blocking; header and logo spacing in icon mode is checked in a real browser.

### Acceptance Criteria

- A button at the bottom of the sidebar footer, "Collapse sidebar" (expanded) / "Expand sidebar" (collapsed), toggles between the full sidebar and a 3rem icon rail. UI test (state attribute, button name).
- Collapsed, every menu item (header back link or logo, profile pages, Settings, Profiles, Help & about, Theme, the toggle) shows only its icon, with a tooltip of its name on hover and focus; expanded, no tooltips. UI tests and a real-browser check.
- Collapsed, Review shows its pending count on the icon's corner and its tooltip reads "Review: <n> pending"; Help & about shows the update dot on its icon and its tooltip reads "Help & about: update available" when an update exists. Accessible link and button names are unchanged. UI tests.
- The choice is kept in `localStorage` under `sidebar` and applied on the next load; storage errors keep the choice for the visit only. No cookie. UI tests.
- The sidebar (expanded or collapsed) stays on screen in windows narrower than 768 px; no slide-out sheet. UI test with `matchMedia` stubbed, plus a real-browser check.
- Cmd/Ctrl+B stays with the browser (existing test).
- Pages keep working in both states (tables and the Journey graph scroll inside their box). Real-browser check.
- `npm test`, `npm run typecheck`, `npm run build` pass; spec, README, screenshots and demo video updated.

## Analysis

Sources checked:

- `src/ui/components/Layout.tsx`, `src/ui/components/ui/sidebar.tsx`, `src/ui/hooks/use-mobile.ts`, `src/ui/components/HelpMenu.tsx`, `src/ui/components/ThemeMenu.tsx`, `src/ui/theme.ts`.
- `test/ui/Layout.test.tsx`, `test/ui/App.test.tsx`.
- `.agents/sow/specs/product-v1.md:189` (sidebar), `:206` (Help & about), README lines 327-328, AGENTS.md (local sidebar changes, screenshots, demo video).
- Pending SOWs: SOW-0005, SOW-0058: no overlap.

Current state:

- The sidebar is fixed at 16rem with no way to narrow it.

Risks:

- Icon-mode positioning changes from a sticky in-flow sidebar to a fixed container plus a spacer; page layout and `min-w-0` scrolling must be rechecked.
- Removing the mobile path is a local change to an owned shadcn file; it must be marked like the others and listed in AGENTS.md.
- Re-taking every screenshot and the video is the largest cost; the video needs the user to upload it (AGENTS.md).

## Pre-Implementation Gate

Status: ready

Problem / root-cause model:

- The sidebar is configured never to collapse (`collapsible="none"`, `Layout.tsx:219`), and the shadcn mobile path and badge rules would break a collapsible one in this app (see Facts).

Evidence reviewed:

- Files and lines listed under Analysis.

Affected contracts and surfaces:

- UI: sidebar in every route; new `localStorage` key `sidebar`.
- `src/ui/components/ui/sidebar.tsx` local changes (mobile path, comment on the shortcut).
- Spec `product-v1.md:189`, `:206`; README sidebar lines; AGENTS.md local-change list; all eight README screenshots and the demo video.
- Tests: `test/ui/Layout.test.tsx`.

Existing patterns to reuse:

- `theme.ts` storage read/write with swallowed errors; shadcn `SidebarMenuButton` `tooltip`; `useSidebar`; existing Layout test harness (`renderShell`, mocked client); `matchMedia` stubbing as in `test/ui/theme.test.ts`; screenshot and video procedures in AGENTS.md.

Risk and blast radius:

- Every page sits beside the sidebar; layout regressions would be visible everywhere. Mitigated by the browser pass on Dashboard, Jobs, Applications, Runs, Review, Profile, Settings and the profiles screen in both states and both themes. No server or data change.

Sensitive data handling plan:

- Screenshots and video come from `npm run sandbox:mock` / `npm run demo:video` invented data; never Settings → Agent or Settings → Data (AGENTS.md). Every image is checked for personal data before commit.

Implementation plan:

1. `sidebar.tsx`: marked local change: desktop rendering at every width (no Sheet, no `md:` gating); update the shortcut comment (the sidebar now collapses, but the shortcut still stays off).
2. `src/ui/sidebar-state.ts`: read/store the open state under `localStorage` `sidebar`; tests first.
3. `Layout.tsx`: controlled `SidebarProvider`, `collapsible="icon"`, tooltips on every item, toggle button in the footer, Review corner count, header back link and logo spacing in icon mode.
4. `HelpMenu.tsx`, `ThemeMenu.tsx`: tooltips; Help dot on the icon corner when collapsed.
5. Layout tests.
6. Spec, README, AGENTS.md; screenshots; demo video; user uploads the video.

Validation plan:

- `npx vitest run test/ui/Layout.test.tsx test/ui/App.test.tsx`, then `npm test`, `npm run typecheck`, `npm run build`.
- Real browser on `npm run sandbox:mock`: every page in both states, light and dark, at 1440 px and at a 700 px window; tooltips; keyboard focus on the toggle.
- Independent reviewer subagent.
- Same-failure search: `collapsible=`, `SidebarMenuBadge`, `ml-auto` dots inside sidebar buttons.

Artifact impact plan:

- AGENTS.md: the local-change list for `sidebar.tsx` gains "desktop rendering at every width".
- Runtime project skills: `project-testing` gains how to test the collapsed sidebar (state attribute, tooltips on focus) if the tests need anything non-obvious.
- Specs: `product-v1.md:189` and `:206`.
- End-user/operator docs: README sidebar lines, eight screenshots, demo video and its two attachment links.
- End-user/operator skills: none exist.
- SOW lifecycle: opened after SOW-0061 closes.

Open-source reference evidence:

- None needed; the shadcn sidebar source is owned in the repository.

Open decisions:

- None; decisions below.

## Implications And Decisions

User answered "All recommended" on 2026-11-28.

1. Split: A. This SOW is separate from SOW-0061 and runs after it.
7. Toggle: A. A button at the bottom of the sidebar footer, "Collapse sidebar" / "Expand sidebar", panel icon; no rail.
8. Persistence: A. `localStorage` key `sidebar`, like `theme`; still no cookie.
9. Badges: A. Collapsed, a small red count on the Review icon's corner and the update dot on the Help icon's corner; tooltips "Review: <n> pending" and "Help & about: update available".
10. Narrow windows: A. Marked local change: the desktop sidebar renders at every width.
11. Shortcut: A. Cmd/Ctrl+B stays removed.
12. Docs media: A. Re-take the screenshots and re-record the demo video in this SOW; the user uploads the new video.

(Numbers follow the user's numbered list; 2-6 were Columns menu decisions in SOW-0061.)

12A amended by the user, 2026-11-29: "I want to make another change too, so record the video after this change". The screenshots are re-taken here; the demo video is re-recorded once at the end of SOW-0063 (table scroll and filters), which shows both changes.

Review decisions (independent review, user answered "All recommended" on 2026-11-29):

- R1 (finding: in a window too short for every icon, upstream's `overflow-hidden` in icon mode left lower items out of mouse reach; confirmed at 420 px tall): A. The icon column scrolls vertically with a thin scrollbar (marked local change in `SidebarContent`). Rejected: B (hidden scrollbar), C (leave).
- R2 (finding: `src/ui/hooks/use-mobile.ts` no longer imported): A. Deleted with the user's consent; AGENTS.md notes that a re-added shadcn sidebar brings it back.
- R3 (finding: while collapsed, an open tooltip describes its button with the same text as its name, as upstream does): A. Accepted.

## Plan

See Implementation plan.

## Execution Log

### 2026-11-28

- Drafted while SOW-0061 awaited its review; no code yet.
- Implemented: `sidebar.tsx` local changes (no mobile sheet at any width, controlled tooltips, `disableHoverableContent`, comment on the removed shortcut); `src/ui/sidebar-state.ts`; `Layout.tsx` split into `AppSidebar`, `NavMenu` with tooltips and the collapsed Review count, `SidebarToggle`; tooltips and the corner dot in `HelpMenu.tsx`, tooltip in `ThemeMenu.tsx`; tests in `test/ui/Layout.test.tsx` and `test/ui/sidebar-state.test.ts`.
- Deviation from the plan, recorded: upstream's `SidebarMenuButton` tooltip opens with `hidden` content while expanded, which still gives the button a description; adding the tooltip only while collapsed would remount each button and lose focus on toggling. Made the tooltip controlled instead (same decided behaviour: tooltips only while collapsed).
- Browser pass found that moving the pointer down the icon column showed the previous icon's tooltip and blocked the next (Radix hoverable content); fixed with `disableHoverableContent` on the sidebar's `TooltipProvider`.
- User exception to "one SOW at a time": "start the sidebar while the review runs". SOW-0061's code is complete and under review; this SOW touches different files (`Layout.tsx`, `sidebar.tsx`, `HelpMenu.tsx`, `ThemeMenu.tsx`, `Layout.test.tsx`) except the shared spec, README and AGENTS.md, and the two SOWs are committed separately, SOW-0061 first. The shared docs were edited for this SOW only after SOW-0061 was committed (`309507b`).

### 2026-11-29

- Independent review (general-purpose subagent, read-only, given the code and the decisions, not the assistant's conclusions). Findings: (1) high, the controlled tooltip kept an open recorded while expanded (Radix reports no close for a tooltip held shut), so collapsing opened every tooltip touched since; reproduced (Dashboard, Jobs, Runs open together); fixed by recording opens only while collapsed, regression test "opens no tooltips on collapse for items hovered or focused while expanded"; (2) the `md:` class edits had no local-change marker; marked; (3) `use-mobile.ts` dead: R2; (4) collapsed column could not scroll: R1; (5) duplicate description while collapsed: R3.
- R1 and R2 implemented; spec, README, AGENTS.md and testing skill updated; seven screenshots re-taken.

## Validation

Acceptance criteria evidence:

- Toggle, state attribute, button name, focus kept on the toggle, storage and reload: `Layout.test.tsx` "collapses to icons and back from the footer button, and remembers the choice"; storage errors: `sidebar-state.test.ts`.
- Tooltips only while collapsed, with the decided texts: "names every icon in a tooltip while collapsed, keeping the links and buttons as they were", "shows no tooltip while expanded", "opens no tooltips on collapse for items hovered or focused while expanded", "names a waiting update in the Help & about tooltip".
- Review count on the icon while collapsed, link name unchanged: "keeps the Review count on its icon while collapsed".
- Narrow windows: "stays on screen in a narrow window instead of turning into a slide-out panel" (mobile `matchMedia` stub) plus the browser pass at 700 px; the CSS side (`md:` classes removed) is checked only in the browser.
- Cmd/Ctrl+B and no cookie: existing "leaves Cmd/Ctrl+B to the browser and writes no sidebar cookie", and the cookie check in the toggle test.

Tests or equivalent validation:

- `npm test`: `Test Files  91 passed (91)`, `Tests  1599 passed (1599)`; 0 warning, `act(...)` or stderr lines.
- `npm run typecheck`: clean. `npm run build`: succeeds; main UI chunk 792.14 kB (240.49 kB gzip), the 500 kB notice pre-existing.
- Proven able to fail: an uncontrolled tooltip fails "shows no tooltip while expanded"; the stale-state test failed with `["Dashboard","Jobs","Runs"]` before the fix.

Real-use evidence:

- `npm run sandbox:mock` data in Chromium (Playwright from `.tmp/pw`): Dashboard, Jobs, Applications and the profiles screen expanded and collapsed, light and dark, 1440 and 700 px wide; tooltips "Review: 6 pending", "Help & about: update available" (update response stubbed in the browser), "Back to profiles: Frontend Platform"; the Review count and update dot on the icons' corners; Enter on the focused toggle collapses and keeps focus ("Expand sidebar"); the Jobs table still scrolls inside its card with no page-wide horizontal overflow (1558 vs 1086 px, page overflow 0); at 1200x420 the collapsed column scrolls and Settings is reachable with its tooltip; hovering items while expanded then collapsing opens no tooltip.

Reviewer findings:

- Execution Log 2026-11-29: five findings, all handled (two fixed in code, R1-R3 by user decision).

Same-failure scan:

- `rg 'collapsible="none"|SidebarMenuBadge' src`: only `Layout.tsx`'s own Review badge outside the shadcn file. `rg "use-mobile|useIsMobile" src test .agents/sow/specs`: none. No other component renders a dot or badge inside a sidebar button.

Sensitive data gate:

- Screenshots show only the sandbox's invented profiles, companies, `example.com` addresses and a random run id; no Settings → Agent or Data screen; checked by eye. Tests use invented data.

Artifact maintenance gate:

- AGENTS.md: local-change list for `sidebar.tsx`; `use-mobile.ts` deletion noted.
- Runtime project skills: `.agents/skills/project-testing/SKILL.md` collapsed-sidebar bullet.
- Specs: `.agents/sow/specs/product-v1.md` sidebar and Help & about bullets.
- End-user/operator docs: README sidebar bullet; `docs/images/{profiles,dashboard,jobs,applications,review,profile-help,run}.png` re-taken (1440x900, light, en-GB, Backend Engineering set as default for `profiles.png`); `settings.png` is a crop of the page area without the sidebar, unchanged. Demo video: moved to SOW-0063 (user, 12A amended).
- End-user/operator skills: none exist.
- SOW lifecycle: `Status: completed`, moved to `done/` in the work commit. The video re-recording is tracked by SOW-0063.

Specs update:

- Updated, see above.

Project skills update:

- Updated, see above.

End-user/operator docs update:

- README and seven screenshots; the video in SOW-0063.

End-user/operator skills update:

- None exist.

Lessons:

- A controlled Radix component held shut (`open={false}`) never reports a close, so any state recorded from its `onOpenChange` while held shut goes stale; record only while it can actually open.
- A shadcn change that relies on Tailwind classes needs its own marker; jsdom tests cannot see CSS regressions.

Follow-up mapping:

- Demo video: tracked in SOW-0063 (pending, created next with the user's decisions 4A-10A). Nothing else open.

## Outcome

The sidebar collapses to an icon column from a footer button, remembers the choice, names each icon in a tooltip, keeps the Review count and update dot visible, scrolls when the window is short and stays on screen at every width.

## Lessons Extracted

See Validation, Lessons; the testing skill carries the test patterns.

## Followup

- Demo video re-recording: SOW-0063.

## Regression Log

None yet.

Append regression entries here only after this SOW was completed or closed and later testing or use found broken behavior. Use a dated `## Regression - YYYY-MM-DD` heading at the end of the file. Never prepend regression content above the original SOW narrative.
