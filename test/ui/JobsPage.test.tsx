import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatTime } from '../../src/ui/format.js';
import { JobsPage } from '../../src/ui/pages/JobsPage.js';
import * as client from '../../src/ui/api/client.js';
import { InProfile } from './profile-shell.js';
import { dragColumn, stubColumnRowRects } from './columns-drag.js';
import { closeFilters, FILTERS_BUTTON, filterTrigger, openDateFilter, openFilter } from './filters.js';
import { DEFAULT_SETTINGS } from '../../src/server/db/settings-repo.js';
import type { JobListItem, Run } from '../../src/server/domain/types.js';

vi.mock('../../src/ui/api/client.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/ui/api/client.js')>()),
  listJobs: vi.fn(),
  saveJob: vi.fn(),
  markApplied: vi.fn(),
  dismissJob: vi.fn(),
  restoreJob: vi.fn(),
  startDiscovery: vi.fn(),
  importJobs: vi.fn(),
  getImportPrompt: vi.fn(),
  getSettings: vi.fn(),
  listRuns: vi.fn(),
}));

function job(over: Partial<JobListItem>): JobListItem {
  return {
    id: 'j1',
    run_id: 'r1',
    company: 'Acme',
    title: 'Engineer',
    location: 'Remote',
    remote: 'remote',
    url: 'https://acme.test/job',
    canonical_url: 'https://acme.test/job',
    source_site: 'acme.test',
    posted_at: null,
    salary: null,
    description_excerpt: null,
    match_reason: null,
    fit_checks: null,
    verification_status: 'ok',
    verified_at: null,
    dedupe_key: 'k',
    dismissed_at: null,
    created_at: '2026-01-01T00:00:00Z',
    last_seen_at: over.created_at ?? '2026-01-01T00:00:00Z',
    last_seen_run_id: over.run_id ?? 'r1',
    application_status: null,
    run_started_at: '2026-01-01T00:00:00Z',
    run_effort_mode: 'default',
    run_has_custom_prompt: false,
    run_kind: 'discover_jobs',
    ...over,
  } as JobListItem;
}

const unverified = job({ id: 'j1', company: 'Acme', verification_status: 'unverified' });
const dead = job({ id: 'j2', company: 'Deadco', verification_status: 'dead' });

function SearchProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPage(search = '') {
  return render(
    <InProfile>
      <MemoryRouter initialEntries={[`/profiles/platform-roles/jobs${search}`]}>
        <SearchProbe />
        <Routes>
          <Route path="/profiles/:profileSlug/jobs" element={<JobsPage />} />
          <Route path="/profiles/:profileSlug/runs/:id" element={<p>Run page</p>} />
        </Routes>
      </MemoryRouter>
    </InProfile>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(client.listJobs).mockImplementation(async (_profileId, f) => (f?.includeDead ? [unverified, dead] : [unverified]));
});

describe('JobsPage', () => {
  it('shows an unverified job and hides dead jobs by default', async () => {
    renderPage();
    expect(await screen.findByText('Could not verify')).toBeInTheDocument();
    expect(client.listJobs).toHaveBeenCalledWith('pf1', { includeDead: false, includeDismissed: false });
    expect(screen.queryByText('Deadco')).not.toBeInTheDocument();
  });

  it('explains the dead-link and dismissed filters', async () => {
    renderPage();
    await screen.findByText('Could not verify');
    expect(screen.getByRole('checkbox', { name: 'Show dead links' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Show dead links' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Show dismissed' })).toBeInTheDocument();
  });

  it('marks a job applied and replaces its buttons', async () => {
    const user = userEvent.setup();
    vi.mocked(client.markApplied).mockResolvedValue({ status: 'applied' } as never);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Mark applied' }));
    expect(client.markApplied).toHaveBeenCalledWith('pf1', 'j1');
    expect(await screen.findByText('Applied')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark applied' })).not.toBeInTheDocument();
  });

  it('shows Saved but keeps Mark applied, then Applied after marking the same row', async () => {
    const user = userEvent.setup();
    vi.mocked(client.saveJob).mockResolvedValue({ status: 'saved' } as never);
    vi.mocked(client.markApplied).mockResolvedValue({ status: 'applied' } as never);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark applied' }));
    expect(await screen.findByText('Applied')).toBeInTheDocument();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark applied' })).not.toBeInTheDocument();
  });

  it('shows the persisted application status on load and hides Save and Mark applied', async () => {
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j4', company: 'Keepco', application_status: 'interview' }),
      job({ id: 'j5', company: 'Savedco', application_status: 'saved' }),
      job({ id: 'j6', company: 'Noreply', application_status: 'no_response' }),
    ]);
    renderPage();
    expect(await screen.findByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('No response')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    // Only the saved row may still be marked applied.
    expect(screen.getAllByRole('button', { name: 'Mark applied' })).toHaveLength(1);
  });

  it('dismisses a job only after confirmation and reloads the list', async () => {
    const user = userEvent.setup();
    vi.mocked(client.dismissJob).mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(client.dismissJob).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog', { name: 'Dismiss this job?' });
    await user.click(within(dialog).getByRole('button', { name: 'Dismiss job' }));
    expect(client.dismissJob).toHaveBeenCalledWith('pf1', 'j1');
    await vi.waitFor(() => expect(client.listJobs).toHaveBeenCalledTimes(2));
  });

  it('says in the dismiss confirmation that the job can be restored', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Dismiss this job?' });
    expect(dialog).toHaveTextContent('Acme, Engineer will be hidden from the list. Turn on Show dismissed to see or restore it.');
  });

  it('shows a dismissed job with a Dismissed badge and Restore instead of Dismiss', async () => {
    const user = userEvent.setup();
    const dismissed = job({ id: 'j3', company: 'Globex', dismissed_at: '2026-01-02T00:00:00Z' });
    vi.mocked(client.listJobs).mockImplementation(async (_profileId, f) =>
      f?.includeDismissed ? [unverified, dismissed] : [unverified],
    );
    renderPage();
    await user.click(await screen.findByRole('checkbox', { name: 'Show dismissed' }));
    const row = (await screen.findByText('Globex')).closest('tr')!;
    expect(within(row).getByText('Dismissed')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Mark applied' })).toBeInTheDocument();
    const active = screen.getByText('Acme').closest('tr')!;
    expect(within(active).getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    expect(within(active).queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
    expect(within(active).queryByText('Dismissed')).not.toBeInTheDocument();
  });

  it('restores a dismissed job without confirmation and reloads the list', async () => {
    const user = userEvent.setup();
    const dismissed = job({ id: 'j3', company: 'Globex', dismissed_at: '2026-01-02T00:00:00Z' });
    vi.mocked(client.restoreJob).mockResolvedValue(undefined);
    vi.mocked(client.listJobs).mockImplementation(async (_profileId, f) =>
      f?.includeDismissed ? [unverified, dismissed] : [unverified],
    );
    renderPage();
    await user.click(await screen.findByRole('checkbox', { name: 'Show dismissed' }));
    const row = (await screen.findByText('Globex')).closest('tr')!;
    vi.mocked(client.listJobs).mockResolvedValue([unverified, { ...dismissed, dismissed_at: null }]);
    const calls = vi.mocked(client.listJobs).mock.calls.length;
    await user.click(within(row).getByRole('button', { name: 'Restore' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(client.restoreJob).toHaveBeenCalledWith('pf1', 'j3');
    await vi.waitFor(() => expect(client.listJobs).toHaveBeenCalledTimes(calls + 1));
    expect(client.listJobs).toHaveBeenLastCalledWith('pf1', { includeDead: false, includeDismissed: true });
    const restored = (await screen.findByText('Globex')).closest('tr')!;
    await vi.waitFor(() => expect(within(restored).queryByText('Dismissed')).not.toBeInTheDocument());
    expect(within(restored).getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('keeps the job when the dismiss confirmation is cancelled', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Dismiss this job?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(client.dismissJob).not.toHaveBeenCalled();
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('only renders the Open link for http(s) URLs', async () => {
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j3', company: 'Evil', url: 'javascript:alert(1)', canonical_url: '' }),
    ]);
    renderPage();
    await screen.findByText('Evil');
    expect(screen.queryByRole('link', { name: 'Open' })).not.toBeInTheDocument();
  });

  it('starts discovery for the profile in the URL and opens its run', async () => {
    const user = userEvent.setup();
    vi.mocked(client.startDiscovery).mockResolvedValue({ id: 'run-9' } as never);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Find jobs' }));
    expect(await screen.findByText('Run page')).toBeInTheDocument();
    expect(client.startDiscovery).toHaveBeenCalledWith('pf1', 'default');
  });

  it('starts a custom search from the Find jobs menu with the trimmed instructions', async () => {
    const user = userEvent.setup();
    vi.mocked(client.startDiscovery).mockResolvedValue({ id: 'run-9' } as never);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Choose search mode' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Custom search…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Custom search' });
    await user.type(within(dialog).getByLabelText('Instructions'), '  Only fintech companies  ');
    await user.click(within(dialog).getByRole('button', { name: 'Start search' }));
    expect(await screen.findByText('Run page')).toBeInTheDocument();
    expect(client.startDiscovery).toHaveBeenCalledWith('pf1', 'default', 'Only fintech companies');
  });

  it('an import from the Find jobs menu opens its run', async () => {
    vi.mocked(client.importJobs).mockResolvedValue({ id: 'run-import' } as never);
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Choose search mode' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Import from another agent…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import from another agent' });
    await user.click(within(dialog).getByLabelText('Agent answer'));
    await user.paste('{"jobs": []}');
    await user.click(within(dialog).getByRole('button', { name: 'Import jobs' }));
    expect(client.importJobs).toHaveBeenCalledWith('pf1', '{"jobs": []}', undefined);
    expect(await screen.findByText('Run page')).toBeInTheDocument();
  });

  it('shows 422 errors from discovery as they are', async () => {
    const user = userEvent.setup();
    vi.mocked(client.startDiscovery).mockRejectedValue(
      new client.ApiError(422, 'Agent "claude" is not installed: Not found on PATH'),
    );
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Find jobs' }));
    expect(await screen.findByText('Agent "claude" is not installed: Not found on PATH')).toBeInTheDocument();
  });

  it('shows a verdict badge per must-have, and a dash for jobs without verdicts', async () => {
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j5', company: 'Fitco', fit_checks: { location: 'pass', remote: 'fail', seniority: 'unknown' } }),
      job({ id: 'j6', company: 'Oldco' }),
    ]);
    renderPage();
    const row = (await screen.findByText('Fitco')).closest('tr')!;
    expect(within(row).getByLabelText('Location: matches')).toHaveTextContent('Location ✓');
    expect(within(row).getByLabelText('Remote: does not match')).toHaveTextContent('Remote ✗');
    expect(within(row).getByLabelText('Seniority: not stated')).toHaveTextContent('Seniority ?');
    const old = screen.getByText('Oldco').closest('tr')!;
    expect(within(old).queryByLabelText(/Location:/)).toBeNull();
  });
});

describe('JobsPage max-effort search', () => {
  const lastMax = {
    id: 'run-old',
    kind: 'discover_jobs',
    effort_mode: 'max',
    status: 'succeeded',
    usage_cost_usd: 3.2,
    usage_input_tokens: 2_000_000,
    usage_output_tokens: 40_000,
  } as Run;

  beforeEach(() => {
    vi.mocked(client.getSettings).mockResolvedValue({ ...DEFAULT_SETTINGS });
    vi.mocked(client.listRuns).mockResolvedValue([]);
  });

  async function openDialog() {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Choose search mode' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Max effort' }));
    await user.click(screen.getByRole('button', { name: 'Find jobs with max effort' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Start a Max-effort search?' });
    return { user, dialog };
  }

  it('warns before starting and starts nothing until confirmed', async () => {
    const { dialog } = await openDialog();
    expect(client.startDiscovery).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(
        'Runs 5 searches by source (Greenhouse, Lever, Ashby, Other ATS and careers pages, Remote and niche boards), up to 3 at a time. Each can run for up to 20 minutes.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/runs on your own Claude Code plan/)).toBeInTheDocument();
    expect(within(dialog).getByText(/can use up your plan's limits/)).toBeInTheDocument();
    expect(within(dialog).getByText("Each search stops when Claude Code's own cost estimate reaches $5.")).toBeInTheDocument();
    expect(within(dialog).getByText('No earlier complete Max-effort search to compare with.')).toBeInTheDocument();
    expect(client.listRuns).toHaveBeenCalledWith('pf1', 50);
  });

  it('starts a max run on confirm and opens it', async () => {
    vi.mocked(client.startDiscovery).mockResolvedValue({ id: 'run-max' } as never);
    const { user, dialog } = await openDialog();
    await user.click(within(dialog).getByRole('button', { name: 'Start Max-effort search' }));
    expect(client.startDiscovery).toHaveBeenCalledWith('pf1', 'max');
    expect(await screen.findByText('Run page')).toBeInTheDocument();
  });

  it('starts nothing when cancelled', async () => {
    const { user, dialog } = await openDialog();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(client.startDiscovery).not.toHaveBeenCalled();
  });

  it('quotes what the last max-effort search used', async () => {
    vi.mocked(client.listRuns).mockResolvedValue([
      { ...lastMax, id: 'run-default', effort_mode: 'default', usage_cost_usd: 0.1 } as Run,
      lastMax,
    ]);
    const { dialog } = await openDialog();
    expect(
      await within(dialog).findByText(
        'Your last complete Max-effort search reported $3.20 estimated · 2.0M tokens in, 40.0k out.',
      ),
    ).toBeInTheDocument();
  });

  it('quotes only complete max-effort searches, never a cancelled, failed or partial one', async () => {
    vi.mocked(client.listRuns).mockResolvedValue([
      { ...lastMax, id: 'run-cancelled', status: 'aborted', usage_cost_usd: 1.2 } as Run,
      { ...lastMax, id: 'run-failed', status: 'failed', usage_cost_usd: 0.4 } as Run,
      {
        ...lastMax,
        id: 'run-partial',
        usage_cost_usd: 2.1,
        summary: '20 new, 0 duplicates, 0 dead, 0 unverified; 2 of 5 workers failed',
      } as Run,
      { ...lastMax, summary: '30 new, 0 duplicates, 1 dead, 0 unverified' } as Run,
    ]);
    const { dialog } = await openDialog();
    expect(await within(dialog).findByText(/Your last complete Max-effort search reported \$3\.20 estimated/)).toBeInTheDocument();
  });

  it('says when there is no complete max-effort search to quote', async () => {
    vi.mocked(client.listRuns).mockResolvedValue([{ ...lastMax, status: 'aborted' } as Run]);
    const { dialog } = await openDialog();
    expect(await within(dialog).findByText('No earlier complete Max-effort search to compare with.')).toBeInTheDocument();
  });

  it('says no spend cap applies for Codex or when the Claude cap is empty', async () => {
    vi.mocked(client.getSettings).mockResolvedValue({ ...DEFAULT_SETTINGS, adapter_id: 'codex' });
    const { user, dialog } = await openDialog();
    expect(await within(dialog).findByText('Codex has no spend cap here; only the time limit stops a search.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    cleanup();
    vi.mocked(client.getSettings).mockResolvedValue({ ...DEFAULT_SETTINGS, claude_max_budget_usd_discover: '' });
    const again = await openDialog();
    expect(
      await within(again.dialog).findByText('No spend cap is set in Settings; only the time limit stops a search.'),
    ).toBeInTheDocument();
  });

  it('words the plan and the cap for a custom agent', async () => {
    vi.mocked(client.getSettings).mockResolvedValue({ ...DEFAULT_SETTINGS, adapter_id: 'custom', custom_command: 'x' });
    const { dialog } = await openDialog();
    expect(await within(dialog).findByText(/It runs on your custom agent's own account/)).toBeInTheDocument();
    expect(within(dialog).getByText('Your custom agent has no spend cap here; only the time limit stops a search.')).toBeInTheDocument();
  });

  it('shows the error when a discovery of the other mode is already running', async () => {
    vi.mocked(client.startDiscovery).mockRejectedValue(new client.ApiError(409, 'A discovery run is already active'));
    const { user, dialog } = await openDialog();
    await user.click(within(dialog).getByRole('button', { name: 'Start Max-effort search' }));
    expect(await screen.findByText('A discovery run is already active')).toBeInTheDocument();
  });
});


describe('JobsPage sorting, search and filters', () => {
  // Server order is newest first.
  const jobs = [
    job({
      id: 'j3',
      company: 'Initech',
      title: 'SRE',
      location: 'Remote',
      source_site: 'boards.example.com',
      created_at: '2026-11-06T10:00:00',
      application_status: 'applied',
    }),
    job({
      id: 'j2',
      company: 'Globex',
      title: 'Data Engineer',
      location: 'Remote',
      source_site: null,
      fit_checks: { location: 'pass', remote: 'pass', seniority: 'pass' },
      created_at: '2026-11-04T10:00:00',
      application_status: 'saved',
    }),
    job({
      id: 'j1',
      company: 'Acme',
      title: 'Platform Engineer',
      location: 'Berlin',
      source_site: 'jobs.example.com',
      fit_checks: { location: 'pass', remote: 'fail', seniority: 'pass' },
      created_at: '2026-11-01T10:00:00',
    }),
  ];
  const companies = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent);
  const toolbar = () => screen.getByRole('group', { name: 'Filter jobs' });
  const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(`^${name}`) });

  beforeEach(() => {
    vi.mocked(client.listJobs).mockResolvedValue(jobs);
  });

  it('sorts by a column: ascending, descending, then the default order', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    expect(header('Company')).toHaveAttribute('aria-sort', 'none');

    await user.click(within(header('Company')).getByRole('button'));
    expect(companies()).toEqual(['Acme', 'Globex', 'Initech']);
    expect(header('Company')).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=company');

    await user.click(within(header('Company')).getByRole('button'));
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    expect(header('Company')).toHaveAttribute('aria-sort', 'descending');

    await user.click(within(header('Found')).getByRole('button'));
    expect(companies()).toEqual(['Acme', 'Globex', 'Initech']);
    expect(header('Company')).toHaveAttribute('aria-sort', 'none');

    await user.click(within(header('Found')).getByRole('button'));
    await user.click(within(header('Found')).getByRole('button'));
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    expect(screen.getByTestId('search')).toBeEmptyDOMElement();
  });

  it('sorts Fit by the number of passes, with jobs without verdicts last', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await user.click(within(header('Fit')).getByRole('button'));
    expect(companies()).toEqual(['Acme', 'Globex', 'Initech']);
    await user.click(within(header('Fit')).getByRole('button'));
    expect(companies()).toEqual(['Globex', 'Acme', 'Initech']);
  });

  it('searches the text columns and counts what is shown', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    expect(screen.getByText('Showing 3 of 3 jobs')).toBeInTheDocument();
    await user.type(within(toolbar()).getByRole('searchbox', { name: 'Search jobs' }), 'engineer');
    expect(companies()).toEqual(['Globex', 'Acme']);
    expect(screen.getByText('Showing 2 of 3 jobs')).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: 'Search jobs' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search jobs' }), ' berlin');
    expect(companies()).toEqual(['Acme']);
    // A leading space stays in the box while typing; it is not part of the match.
    expect(screen.getByRole('searchbox', { name: 'Search jobs' })).toHaveValue(' berlin');
  });

  it('filters by checked values with counts, and shows the choice in its section and the count on the button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    expect(within(toolbar()).getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent(/^Filters$/);
    const section = await openFilter(user, 'location');
    const remote = section.getByRole('checkbox', { name: 'Remote' });
    expect(remote.parentElement).toHaveTextContent('Remote2');
    await user.click(remote);
    expect(await filterTrigger(user, 'location')).toHaveTextContent(/^Location\s*Remote$/);
    expect(screen.getByRole('dialog', { name: 'Filter jobs' })).toHaveTextContent('Showing 2 of 3 jobs');
    await user.click(section.getByRole('checkbox', { name: 'Berlin' }));
    expect(await filterTrigger(user, 'location')).toHaveAccessibleName('Filter by location: 2 selected');
    await closeFilters(user);
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    expect(within(toolbar()).getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent('1 filter applied');
  });

  it('filters by an empty value, the fit summary and the application status', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');

    await user.click((await openFilter(user, 'source')).getByRole('checkbox', { name: 'No source' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Globex']);

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    const fit = await openFilter(user, 'fit');
    expect(fit.getAllByRole('checkbox').map((c) => c.parentElement!.textContent)).toEqual([
      'All match1',
      'Has a mismatch1',
      'No verdict1',
    ]);
    await user.click(fit.getByRole('checkbox', { name: 'Has a mismatch' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Acme']);

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await user.click((await openFilter(user, 'application')).getByRole('checkbox', { name: 'Not tracked' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Acme']);
  });

  it('filters the title by text', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await user.type((await openFilter(user, 'title')).getByRole('textbox', { name: 'Title contains' }), 'data');
    await closeFilters(user);
    expect(companies()).toEqual(['Globex']);
    expect(screen.getByTestId('search')).toHaveTextContent('?title=data');
  });

  it('filters the Found date with a "from" day, then a "to" day, each cleared on its own', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 9, 12));
    try {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText('Initech');
      const from = await openDateFilter(user, 'found', 'from');
      await user.click(from.getByRole('button', { name: /November 4th, 2026/ }));
      expect(screen.getByTestId('search')).toHaveTextContent(/^\?found=2026-11-04\.\.$/);
      await closeFilters(user);
      expect(companies()).toEqual(['Initech', 'Globex']);
      const to = await openDateFilter(user, 'found', 'to');
      expect(to.getByRole('button', { name: /November 3rd, 2026/ })).toBeDisabled();
      await user.click(to.getByRole('button', { name: /November 4th, 2026/ }));
      const day = new Date(2026, 10, 4).toLocaleDateString(undefined, { dateStyle: 'medium' });
      expect(await filterTrigger(user, 'found')).toHaveAccessibleName(`Filter by found: from ${day}, to ${day}`);
      expect(screen.getByTestId('search')).toHaveTextContent('?found=2026-11-04..2026-11-04');
      await closeFilters(user);
      expect(companies()).toEqual(['Globex']);
      // A date range counts as one filter, whichever ends are set.
      expect(within(toolbar()).getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent('1 filter applied');
      await user.click((await openDateFilter(user, 'found', 'to')).getByRole('button', { name: 'Clear' }));
      expect(screen.getByTestId('search')).toHaveTextContent(/^\?found=2026-11-04\.\.$/);
      await closeFilters(user);
      expect(companies()).toEqual(['Initech', 'Globex']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the view from the URL and keeps it when the list reloads after a dismiss', async () => {
    const user = userEvent.setup();
    vi.mocked(client.dismissJob).mockResolvedValue(undefined);
    renderPage('?q=engineer&sort=company');
    await screen.findByText('Globex');
    expect(companies()).toEqual(['Acme', 'Globex']);
    expect(screen.getByRole('searchbox', { name: 'Search jobs' })).toHaveValue('engineer');
    vi.mocked(client.listJobs).mockResolvedValue(jobs.slice(0, 2));
    await user.click(within(screen.getByText('Acme').closest('tr')!).getByRole('button', { name: 'Dismiss' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Dismiss job' }));
    await vi.waitFor(() => expect(companies()).toEqual(['Globex']));
    expect(screen.getByTestId('search')).toHaveTextContent('?q=engineer&sort=company');
  });

  it('filters by the search that first found each job, newest search first, from the URL', async () => {
    const user = userEvent.setup();
    const early = '2026-11-01T09:00:00';
    const late = '2026-11-04T09:00:00';
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j3', company: 'Initech', run_id: 'r2', run_started_at: late, run_effort_mode: 'max' }),
      job({ id: 'j2', company: 'Globex', run_id: 'r1', run_started_at: early }),
      job({ id: 'j1', company: 'Acme', run_id: 'r1', run_started_at: early }),
    ]);
    renderPage('?run=r1');
    await screen.findByText('Globex');
    expect(companies()).toEqual(['Globex', 'Acme']);
    const earlyLabel = `${formatTime(early)} · Default`;
    const lateLabel = `${formatTime(late)} · Max effort`;
    expect(await filterTrigger(user, 'found in')).toHaveAccessibleName(`Filter by found in: ${earlyLabel}`);
    const section = await openFilter(user, 'found in');
    const options = section.getAllByRole('checkbox');
    expect(options.map((o) => o.parentElement?.textContent)).toEqual([`${lateLabel}1`, `${earlyLabel}2`]);
    await user.click(section.getByRole('checkbox', { name: lateLabel }));
    await closeFilters(user);
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    expect(screen.getByTestId('search')).toHaveTextContent('?run=r1&run=r2');
  });

  it('marks a search with custom instructions in its found-in label', async () => {
    const user = userEvent.setup();
    const started = '2026-11-04T09:00:00';
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j1', company: 'Acme', run_id: 'r1', run_started_at: started, run_has_custom_prompt: true }),
    ]);
    renderPage();
    await screen.findByText('Acme');
    const section = await openFilter(user, 'found in');
    expect(section.getByRole('checkbox', { name: `${formatTime(started)} · Default · Custom` })).toBeInTheDocument();
  });

  it('labels an import, with its custom instructions, in the found-in filter', async () => {
    const user = userEvent.setup();
    const started = '2026-11-04T09:00:00';
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j1', company: 'Acme', run_id: 'r1', run_started_at: started, run_kind: 'import_jobs' }),
      job({
        id: 'j2',
        company: 'Globex',
        run_id: 'r2',
        run_started_at: started,
        run_kind: 'import_jobs',
        run_has_custom_prompt: true,
      }),
    ]);
    renderPage();
    await screen.findByText('Acme');
    const section = await openFilter(user, 'found in');
    expect(section.getByRole('checkbox', { name: `${formatTime(started)} · Imported` })).toBeInTheDocument();
    expect(section.getByRole('checkbox', { name: `${formatTime(started)} · Imported · Custom` })).toBeInTheDocument();
  });

  it('labels a search that has no listed jobs so its filter can still be cleared', async () => {
    const user = userEvent.setup();
    renderPage('?run=r9');
    expect(await screen.findByText('No rows match your filters')).toBeInTheDocument();
    expect(await filterTrigger(user, 'found in')).toHaveAccessibleName('Filter by found in: A search with no jobs listed');
  });

  it('says when a later search found a job again, and nothing for a job seen once', async () => {
    vi.mocked(client.listJobs).mockResolvedValue([
      job({ id: 'j2', company: 'Globex', run_id: 'r1', last_seen_run_id: 'r2', last_seen_at: '2026-11-08T12:00:00' }),
      job({ id: 'j1', company: 'Acme', run_id: 'r1' }),
    ]);
    renderPage();
    const seenDay = new Date('2026-11-08T12:00:00').toLocaleDateString(undefined, { dateStyle: 'medium' });
    expect(await screen.findByText(`Seen again ${seenDay}`)).toBeInTheDocument();
    const acme = screen.getByText('Acme').closest('tr')!;
    expect(acme).not.toHaveTextContent('Seen again');
  });

  it('says when nothing matches and clears search and filters, keeping the sort', async () => {
    const user = userEvent.setup();
    renderPage('?q=nothing&company=Acme&sort=-company');
    expect(await screen.findByText('No rows match your filters')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search jobs' })).toHaveValue('nothing');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    await vi.waitFor(() => expect(screen.getByRole('searchbox', { name: 'Search jobs' })).toHaveValue(''));
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=-company');
  });
});

describe('JobsPage columns (SOW-0060)', () => {
  stubColumnRowRects();
  const jobs = [
    job({ id: 'j2', company: 'Globex', title: 'Data Engineer', location: 'Berlin' }),
    job({ id: 'j1', company: 'Acme', title: 'Platform Engineer', location: 'Remote' }),
  ];
  const headers = () =>
    within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
  const firstRowCells = () =>
    within(within(screen.getByRole('table')).getAllByRole('row')[1]!)
      .getAllByRole('cell')
      .map((c) => c.textContent);
  const openColumns = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    return within(await screen.findByRole('dialog', { name: 'Columns' }));
  };

  beforeEach(() => {
    vi.mocked(client.listJobs).mockResolvedValue(jobs);
  });

  it('lists every table column, keeps Actions shown, and hides a column with its cells', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    expect(headers()).toEqual(['Company', 'Title', 'Location', 'Source', 'Fit', 'Status', 'Found', 'Actions']);
    const menu = await openColumns(user);
    expect(menu.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual([
      'Show Company',
      'Show Title',
      'Show Location',
      'Show Source',
      'Show Fit',
      'Show Status',
      'Show Found',
      'Show Actions',
    ]);
    expect(menu.getByRole('checkbox', { name: 'Show Actions' })).toBeDisabled();
    expect(menu.getByRole('button', { name: 'Reset columns' })).toBeDisabled();

    await user.click(menu.getByRole('checkbox', { name: 'Show Location' }));
    expect(headers()).toEqual(['Company', 'Title', 'Source', 'Fit', 'Status', 'Found', 'Actions']);
    expect(firstRowCells()).not.toContain('Berlin');
    expect(JSON.parse(localStorage.getItem('table-columns:jobs')!).hidden).toEqual(['location']);
  });

  it('keeps the last visible data column from being hidden', async () => {
    localStorage.setItem(
      'table-columns:jobs',
      JSON.stringify({ hidden: ['title', 'location', 'source', 'fit', 'status', 'found'] }),
    );
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    expect(headers()).toEqual(['Company', 'Actions']);
    const menu = await openColumns(user);
    expect(menu.getByRole('checkbox', { name: 'Show Company' })).toBeDisabled();
    await user.click(menu.getByRole('checkbox', { name: 'Show Title' }));
    expect(menu.getByRole('checkbox', { name: 'Show Company' })).toBeEnabled();
  });

  it('scrolls its rows in a named, focusable box under a sticky header row', async () => {
    renderPage();
    await screen.findByText('Globex');
    const region = screen.getByRole('region', { name: 'Jobs table' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('overflow-auto');
    // The card fills the page's remaining height whatever the row count (SOW-0066).
    const card = region.closest('[data-slot="card"]')!;
    expect(card).toHaveClass('flex-1', 'min-h-0');
    expect(card.parentElement).toHaveClass('flex-1', 'min-h-80');
    expect(region).toHaveClass('flex-1', 'min-h-0');
    expect(within(region).getByRole('table')).toBeInTheDocument();
    for (const head of within(region).getAllByRole('columnheader')) expect(head).toHaveClass('sticky', 'top-0');
    // The page fills the page area, so the toolbar and header stay while the rows scroll (SOW-0063).
    expect(region.closest('[data-fill-page]')).not.toBeNull();
  });

  it('drags a column and its cells into place, and saves the order', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    expect(menu.queryByRole('button', { name: /^Move / })).not.toBeInTheDocument();
    await dragColumn(user, menu, 'Location', -2);
    expect(headers().slice(0, 3)).toEqual(['Location', 'Company', 'Title']);
    expect(firstRowCells().slice(0, 2)).toEqual(['Berlin', 'Globex']);
    expect(JSON.parse(localStorage.getItem('table-columns:jobs')!).order.slice(0, 3)).toEqual(['location', 'company', 'title']);
    expect(menu.getByRole('button', { name: 'Reorder Location' })).toHaveFocus();
  });

  it('cancels a keyboard drag with Escape and keeps the popover open', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    menu.getByRole('button', { name: 'Reorder Company' }).focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Columns' })).toBeInTheDocument();
    expect(headers()[0]).toBe('Company');
    expect(localStorage.getItem('table-columns:jobs')).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Columns' })).not.toBeInTheDocument();
  });

  it('cancels a keyboard drag when the popover closes, so later keys reach the page', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    menu.getByRole('button', { name: 'Reorder Company' }).focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowDown}');
    await user.click(screen.getByRole('heading', { name: 'Jobs' }));
    expect(screen.queryByRole('dialog', { name: 'Columns' })).not.toBeInTheDocument();
    const search = screen.getByPlaceholderText('Search…');
    await user.click(search);
    await user.keyboard(' ');
    expect(search).toHaveValue(' ');
    expect(headers()[0]).toBe('Company');
    expect(localStorage.getItem('table-columns:jobs')).toBeNull();
    // The next popover starts with no drag in progress: Escape closes it.
    await openColumns(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Columns' })).not.toBeInTheDocument();
  });

  it('opens no tooltip after a pin by mouse, and keeps focus after a pin by keyboard', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    await user.click(menu.getByRole('button', { name: 'Pin Title to the left' }));
    expect(menu.getByRole('button', { name: 'Pin Title to the left' })).toHaveAttribute('aria-pressed', 'true');
    expect(menu.getByRole('button', { name: 'Pin Title to the left' })).not.toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    menu.getByRole('button', { name: 'Pin Location to the right' }).focus();
    await user.keyboard('{Enter}');
    expect(menu.getByRole('button', { name: 'Pin Location to the right' })).toHaveFocus();
  });

  it('explains a pin arrow in a tooltip on hover', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    await user.hover(menu.getByRole('button', { name: 'Pin Title to the right' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Pin to the right: keeps this column at the right edge while the table scrolls sideways.',
    );
  });

  it('says what each pin arrow does now, pinned or not', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    const tip = (text: string) => waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(text));
    menu.getByRole('button', { name: 'Pin Title to the right' }).focus();
    await tip('Pin to the right: keeps this column at the right edge while the table scrolls sideways.');
    menu.getByRole('button', { name: 'Pin Title to the left' }).focus();
    await tip('Pin to the left: keeps this column at the left edge while the table scrolls sideways.');
    await user.keyboard('{Enter}');
    expect(menu.getByRole('button', { name: 'Pin Title to the left' })).toHaveFocus();
    await tip('Unpin: this column scrolls with the others again.');
    menu.getByRole('button', { name: 'Pin Title to the right' }).focus();
    await tip('Pin to the right: keeps this column at the right edge while the table scrolls sideways.');
  });

  it('pins columns to the left and right edges as sticky cells', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    await user.click(menu.getByRole('button', { name: 'Pin Found to the left' }));
    await user.click(menu.getByRole('button', { name: 'Pin Company to the right' }));
    expect(menu.getByRole('button', { name: 'Pin Found to the left' })).toHaveAttribute('aria-pressed', 'true');
    expect(headers()).toEqual(['Found', 'Title', 'Location', 'Source', 'Fit', 'Status', 'Actions', 'Company']);
    const found = screen.getByRole('columnheader', { name: /^Found/ });
    expect(found).toHaveAttribute('data-pinned', 'start');
    expect(screen.getByRole('columnheader', { name: /^Title/ })).not.toHaveAttribute('data-pinned');
    const cells = within(within(screen.getByRole('table')).getAllByRole('row')[1]!).getAllByRole('cell');
    expect(cells[0]).toHaveClass('sticky');
    expect(cells.at(-1)).toHaveClass('sticky');
    expect(cells.at(-1)).toHaveTextContent('Globex');
    // The popover lists columns in display order, grouped by edge, and a drag stays inside its group.
    expect(menu.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))[0]).toBe('Show Found');
    const group = (name: string) =>
      within(menu.getByRole('list', { name }))
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label'));
    expect(group('Pinned left')).toEqual(['Show Found']);
    expect(group('Not pinned')).toHaveLength(6);
    expect(group('Pinned right')).toEqual(['Show Company']);
    expect(menu.getByText('Pinned left')).toBeVisible();
    // While lifted, the row does not move into the unpinned group below it.
    const handle = menu.getByRole('button', { name: 'Reorder Found' });
    handle.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    expect(menu.getByRole('status')).toHaveTextContent('Found is at position 1 of 1.');
    await user.keyboard(' ');
    await dragColumn(user, menu, 'Actions', 1);
    expect(headers()).toEqual(['Found', 'Title', 'Location', 'Source', 'Fit', 'Status', 'Actions', 'Company']);

    await user.click(menu.getByRole('button', { name: 'Pin Found to the left' }));
    expect(headers().at(-2)).toBe('Actions');
    expect(menu.queryByRole('list', { name: 'Pinned left' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^Found/ })).not.toHaveAttribute('data-pinned');
  });

  it('loads a saved layout and resets it to the default', async () => {
    localStorage.setItem('table-columns:jobs', JSON.stringify({ order: ['status', 'company'], hidden: ['fit', 'unknown'] }));
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    expect(headers()).toEqual(['Status', 'Company', 'Title', 'Location', 'Source', 'Found', 'Actions']);
    const menu = await openColumns(user);
    await user.click(menu.getByRole('button', { name: 'Reset columns' }));
    expect(headers()).toEqual(['Company', 'Title', 'Location', 'Source', 'Fit', 'Status', 'Found', 'Actions']);
    expect(localStorage.getItem('table-columns:jobs')).toBeNull();
  });

  it('clears the sort when the sorted column is hidden, and still searches hidden columns', async () => {
    const user = userEvent.setup();
    renderPage('?sort=location&q=Berlin');
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    await user.click(menu.getByRole('checkbox', { name: 'Show Title' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=location&q=Berlin');
    await user.click(menu.getByRole('checkbox', { name: 'Show Location' }));
    await vi.waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^\?q=Berlin$/));
    expect(screen.getByText('Globex')).toBeInTheDocument();
    expect(screen.queryByText('Acme')).not.toBeInTheDocument();
  });
});
