import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationsPage } from '../../src/ui/pages/ApplicationsPage.js';
import * as client from '../../src/ui/api/client.js';
import { InProfile } from './profile-shell.js';
import { dragColumn, stubColumnRowRects } from './columns-drag.js';
import { closeFilters, FILTERS_BUTTON, filterTrigger, openDateFilter, openFilter } from './filters.js';
import { useListReturnHref, useListReturnState } from '../../src/ui/hooks/use-table-view.js';
import { ONE_TIME_VIEW } from '../../src/ui/view-storage.js';

vi.mock('../../src/ui/api/client.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/ui/api/client.js')>()),
  listApplications: vi.fn(),
  listApplicationHistory: vi.fn(),
  createApplication: vi.fn(),
  setApplicationStatus: vi.fn(),
  mergeApplications: vi.fn(),
  startSync: vi.fn(),
}));

const app = {
  id: 'a1',
  company: 'Acme',
  role: 'Dev',
  url: 'javascript:alert(1)',
  status: 'applied',
  applied_at: null,
};

// Stands in for the detail page's back link.
function BackLinkProbe() {
  const href = useListReturnHref('/profiles/platform-roles/applications');
  const state = useListReturnState();
  return (
    <>
      <p data-testid="back">{href}</p>
      <p data-testid="back-state">{JSON.stringify(state ?? null)}</p>
    </>
  );
}

function SearchProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPage(search = '', state?: unknown) {
  return render(
    <InProfile>
      <MemoryRouter initialEntries={[{ pathname: '/profiles/platform-roles/applications', search, state }]}>
        <SearchProbe />
        <Routes>
          <Route path="/profiles/:profileSlug/applications" element={<ApplicationsPage />} />
          <Route path="/profiles/:profileSlug/applications/:id" element={<BackLinkProbe />} />
          <Route path="/profiles/:profileSlug/runs/:id" element={<p>run page</p>} />
        </Routes>
      </MemoryRouter>
    </InProfile>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(client.listApplications).mockResolvedValue([app] as never);
  vi.mocked(client.listApplicationHistory).mockResolvedValue([]);
});

describe('ApplicationsPage', () => {
  it('explains each field of a new application and lists readable statuses', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Acme');
    await user.click(screen.getByRole('button', { name: 'Add application' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add application' });
    for (const topic of ['Company', 'Role', 'URL', 'Status', 'Applied date', 'Notes']) {
      expect(within(sheet).getByRole('button', { name: `About ${topic}` })).toBeInTheDocument();
    }
    expect(within(within(sheet).getByLabelText('Status')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Saved',
      'Applied',
      'Screening',
      'Interview',
      'Offer',
      'Rejected',
      'Withdrawn',
      'No response',
    ]);
  });

  it('says what Sync from Gmail searches', async () => {
    renderPage();
    expect(await screen.findByText(/Sync searches by company and job-board senders\./)).toBeInTheDocument();
  });

  it('explains Sync from Gmail next to its button', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'About Sync from Gmail' }));
    expect(await screen.findByRole('dialog', { name: 'About Sync from Gmail' })).toHaveTextContent(
      /nothing changes until you accept/,
    );
  });

  it('posts the new status and updates the row', async () => {
    const user = userEvent.setup();
    vi.mocked(client.setApplicationStatus).mockResolvedValue({
      ...app,
      status: 'interview',
    } as never);
    renderPage();
    const select = await screen.findByLabelText('Status', {
      selector: 'td select',
    });
    await user.selectOptions(select, 'interview');
    expect(client.setApplicationStatus).toHaveBeenCalledWith('pf1', 'a1', 'interview');
    expect(await screen.findByDisplayValue('Interview')).toBeInTheDocument();
  });

  it('does not render a link for non-http urls', async () => {
    renderPage();
    await screen.findByText('Acme');
    expect(screen.queryByRole('link', { name: 'Open posting' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Details' })).toHaveAttribute('href', '/profiles/platform-roles/applications/a1');
  });

  it('creates an application with an ISO applied date', async () => {
    const user = userEvent.setup();
    vi.mocked(client.createApplication).mockResolvedValue({
      ...app,
      id: 'a2',
      company: 'Beta',
    } as never);
    renderPage();
    await screen.findByText('Acme');
    await user.click(screen.getByRole('button', { name: 'Add application' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add application' });
    await user.type(within(sheet).getByLabelText('Company'), 'Beta');
    await user.type(within(sheet).getByLabelText('Role'), 'Lead');
    await user.type(within(sheet).getByLabelText('Applied date'), '2026-03-04');
    await user.click(within(sheet).getByRole('button', { name: 'Add' }));
    expect(client.createApplication).toHaveBeenCalledWith(
      'pf1',
      expect.objectContaining({
        company: 'Beta',
        role: 'Lead',
        status: 'applied',
        // Local midnight of the typed day, whatever zone the suite runs in (SOW-0030).
        applied_at: new Date(2026, 2, 4).toISOString(),
      }),
    );
    expect(await screen.findByText('Beta')).toBeInTheDocument();
    // A successful add closes the sheet.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('omits applied_at when no date is given so the server default applies', async () => {
    const user = userEvent.setup();
    vi.mocked(client.createApplication).mockResolvedValue({ ...app, id: 'a3', company: 'Gamma' } as never);
    renderPage();
    await screen.findByText('Acme');
    await user.click(screen.getByRole('button', { name: 'Add application' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add application' });
    await user.type(within(sheet).getByLabelText('Company'), 'Gamma');
    await user.type(within(sheet).getByLabelText('Role'), 'Dev');
    await user.click(within(sheet).getByRole('button', { name: 'Add' }));
    const payload = vi.mocked(client.createApplication).mock.calls[0]![1];
    expect(payload).toMatchObject({ company: 'Gamma', role: 'Dev', status: 'applied' });
    expect(payload).not.toHaveProperty('applied_at');
    expect(await screen.findByText('Gamma')).toBeInTheDocument();
  });

  it('starts a sync and navigates to the run', async () => {
    const user = userEvent.setup();
    vi.mocked(client.startSync).mockResolvedValue({ id: 'r9' } as never);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Sync from Gmail' }));
    expect(await screen.findByText('run page')).toBeInTheDocument();
  });
});

describe('ApplicationsPage sorting and filters', () => {
  const apps = [
    { ...app, id: 'a3', company: 'Initech', role: 'SRE', status: 'saved', applied_at: null, url: null },
    { ...app, id: 'a2', company: 'Globex', role: 'Data Engineer', status: 'interview', applied_at: '2026-11-04T09:00:00' },
    { ...app, id: 'a1', company: 'Acme', role: 'Platform Engineer', status: 'applied', applied_at: '2026-11-01T09:00:00' },
  ];
  const companies = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1]!.textContent);
  const dayText = (y: number, m: number, d: number) => new Date(y, m, d).toLocaleDateString(undefined, { dateStyle: 'medium' });

  beforeEach(() => {
    vi.mocked(client.listApplications).mockResolvedValue(apps as never);
  });

  it('sorts statuses in lifecycle order and dates with empty ones last', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await user.click(within(screen.getByRole('columnheader', { name: /^Status/ })).getByRole('button'));
    expect(companies()).toEqual(['Initech', 'Acme', 'Globex']);
    await user.click(within(screen.getByRole('columnheader', { name: /^Applied/ })).getByRole('button'));
    expect(companies()).toEqual(['Acme', 'Globex', 'Initech']);
    await user.click(within(screen.getByRole('columnheader', { name: /^Applied/ })).getByRole('button'));
    expect(companies()).toEqual(['Globex', 'Acme', 'Initech']);
  });

  it('drops a row from a status filter as soon as its status changes', async () => {
    const user = userEvent.setup();
    vi.mocked(client.setApplicationStatus).mockResolvedValue({ ...apps[2], status: 'screening' } as never);
    renderPage('?status=applied&status=interview');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Globex', 'Acme']);
    const row = screen.getByText('Acme').closest('tr')!;
    await user.selectOptions(within(row).getByLabelText('Status'), 'screening');
    await vi.waitFor(() => expect(companies()).toEqual(['Globex']));
  });

  it('filters the Applied date from a day on, leaving out applications without one', async () => {
    const user = userEvent.setup();
    renderPage('?applied=2026-10-01..');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Globex', 'Acme']);
    expect(screen.getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent('1 filter applied');
    const trigger = await filterTrigger(user, 'applied');
    expect(trigger).toHaveAccessibleName(`Filter by applied: from ${dayText(2026, 9, 1)}`);
    expect(trigger).toHaveTextContent(new RegExp(`^Applied.*from ${dayText(2026, 9, 1)}$`));
  });

  it('keeps every application on or after a picked "Applied from" day, with no end', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 9, 12));
    try {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText('Acme');
      await user.click((await openDateFilter(user, 'applied', 'from')).getByRole('button', { name: /November 3rd, 2026/ }));
      await closeFilters(user);
      expect(companies()).toEqual(['Globex']);
      expect(screen.getByTestId('search')).toHaveTextContent(/^\?applied=2026-11-03\.\.$/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps every application up to a picked "Applied to" day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 9, 12));
    try {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText('Acme');
      await user.click((await openDateFilter(user, 'applied', 'to')).getByRole('button', { name: /November 3rd, 2026/ }));
      await closeFilters(user);
      expect(companies()).toEqual(['Acme']);
      expect(screen.getByTestId('search')).toHaveTextContent(/^\?applied=\.\.2026-11-03$/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('disables days on the wrong side of the other end', async () => {
    const user = userEvent.setup();
    renderPage('?applied=2026-11-02..2026-11-05');
    await screen.findByText('Globex');
    const from = await openDateFilter(user, 'applied', 'from');
    expect(from.getByRole('button', { name: /November 5th, 2026/ })).toBeEnabled();
    expect(from.getByRole('button', { name: /November 6th, 2026/ })).toBeDisabled();
    const to = await openDateFilter(user, 'applied', 'to');
    expect(to.getByRole('button', { name: /November 2nd, 2026/ })).toBeEnabled();
    expect(to.getByRole('button', { name: /November 1st, 2026/ })).toBeDisabled();
  });

  it('clears one end and keeps the other', async () => {
    const user = userEvent.setup();
    renderPage('?applied=2026-10-01..2026-11-02');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Acme']);
    await user.click((await openDateFilter(user, 'applied', 'to')).getByRole('button', { name: 'Clear' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Globex', 'Acme']);
    expect(screen.getByTestId('search')).toHaveTextContent(/^\?applied=2026-10-01\.\.$/);
  });

  it('filters by role text and by company', async () => {
    const user = userEvent.setup();
    renderPage('?role=engineer');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Globex', 'Acme']);
    await user.click((await openFilter(user, 'company')).getByRole('checkbox', { name: 'Acme' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Acme']);
  });

  it('returns from Details to the same filtered view', async () => {
    const user = userEvent.setup();
    renderPage('?q=engineer&sort=company');
    await screen.findByText('Acme');
    await user.click(within(screen.getByText('Acme').closest('tr')!).getByRole('link', { name: 'Details' }));
    expect(await screen.findByTestId('back')).toHaveTextContent('/profiles/platform-roles/applications?q=engineer&sort=company');
  });

  it('returns to the plain list when Details was opened without a view', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Acme');
    await user.click(within(screen.getByText('Acme').closest('tr')!).getByRole('link', { name: 'Details' }));
    expect(await screen.findByTestId('back')).toHaveTextContent(/^\/profiles\/platform-roles\/applications$/);
  });
});

// One filter set per profile, shared with the Dashboard (SOW-0054, decisions 7A, 8B, 9A).
describe('ApplicationsPage shared view', () => {
  const STORAGE_KEY = 'application-filters:pf1';
  const apps = [
    { ...app, id: 'a2', company: 'Globex', role: 'Data Engineer', status: 'interview', url: null },
    { ...app, id: 'a1', company: 'Acme', role: 'Platform Engineer', status: 'applied', url: null },
  ];
  const companies = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1]!.textContent);
  const bar = () => within(screen.getByRole('group', { name: 'Filter applications' }));
  const search = () => screen.getByTestId('search');

  beforeEach(() => {
    vi.mocked(client.listApplications).mockResolvedValue(apps as never);
  });

  it('opens without a view on the saved one, sort included', async () => {
    localStorage.setItem(STORAGE_KEY, 'sort=-company&status=applied&status=interview&company=Acme');
    renderPage();
    await waitFor(() => expect(search()).toHaveTextContent('?sort=-company&company=Acme&status=applied&status=interview'));
    expect(companies()).toEqual(['Acme']);
  });

  it('saves a view that arrives in the URL', async () => {
    localStorage.setItem(STORAGE_KEY, 'company=Acme');
    renderPage('?status=interview');
    await screen.findByText('Globex');
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBe('status=interview'));
    expect(companies()).toEqual(['Globex']);
  });

  it('saves every change, sort included', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Acme');
    await user.click(within(screen.getByRole('columnheader', { name: /^Company/ })).getByRole('button'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('sort=company');
    await user.click((await openFilter(user, 'company')).getByRole('checkbox', { name: /^Globex/ }));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('sort=company&company=Globex');
  });

  it('"Clear all filters" clears and saves the filters, keeping the search and sort', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, 'q=engineer&sort=company&company=Acme&status=applied');
    renderPage();
    await waitFor(() => expect(search()).toHaveTextContent('?q=engineer&sort=company&company=Acme&status=applied'));
    expect(bar().getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent('2 filters applied');
    await user.click(bar().getByRole('button', { name: FILTERS_BUTTON }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Filter applications' }));
    expect(dialog.getByRole('status')).toHaveTextContent('Showing 1 of 2 applications');
    await user.click(dialog.getByRole('button', { name: 'Clear all filters' }));
    await waitFor(() => expect(search()).toHaveTextContent(/^\?q=engineer&sort=company$/));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('q=engineer&sort=company');
    expect(dialog.getByRole('status')).toHaveTextContent('Showing 2 of 2 applications');
    expect(dialog.getByRole('button', { name: 'Clear all filters' })).toBeDisabled();
    // Focus stays in the dialog rather than on the button that just turned off.
    expect(screen.getByRole('dialog', { name: 'Filter applications' })).toHaveFocus();
    await closeFilters(user);
    expect(bar().getByRole('button', { name: FILTERS_BUTTON })).toHaveTextContent(/^Filters$/);
    expect(companies()).toEqual(['Acme', 'Globex']);
  });

  it('Reset clears the saved filters and does not load them back', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, 'company=Acme');
    renderPage();
    await waitFor(() => expect(search()).toHaveTextContent('?company=Acme'));
    await user.click(bar().getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(search()).toHaveTextContent(/^$/));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(companies()).toEqual(['Globex', 'Acme']);
  });

  it('shows a one-time view from a Dashboard tile without saving it', async () => {
    localStorage.setItem(STORAGE_KEY, 'company=Acme');
    renderPage('?company=Acme&status=interview', ONE_TIME_VIEW);
    expect(await screen.findByText('No rows match your filters')).toBeInTheDocument();
    expect(search()).toHaveTextContent('?company=Acme&status=interview');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('company=Acme');
  });

  it('saves a one-time view once the user changes it', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, 'company=Acme');
    renderPage('?status=interview', ONE_TIME_VIEW);
    await screen.findByText('Globex');
    await user.click(within(screen.getByRole('columnheader', { name: /^Company/ })).getByRole('button'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('sort=company&status=interview');
  });

  it('Reset in a one-time view clears the saved filters too', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, 'company=Acme');
    renderPage('?status=interview', ONE_TIME_VIEW);
    await screen.findByText('Globex');
    await user.click(bar().getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(search()).toHaveTextContent(/^$/));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(companies()).toEqual(['Globex', 'Acme']);
  });

  it('keeps a one-time view one-time on the way back from Details', async () => {
    const user = userEvent.setup();
    renderPage('?status=interview', ONE_TIME_VIEW);
    await screen.findByText('Globex');
    await user.click(within(screen.getByText('Globex').closest('tr')!).getByRole('link', { name: 'Details' }));
    expect(await screen.findByTestId('back')).toHaveTextContent('/profiles/platform-roles/applications?status=interview');
    expect(screen.getByTestId('back-state')).toHaveTextContent('{"oneTimeView":true}');
  });

  it('a back link from a saved view carries no one-time marker', async () => {
    const user = userEvent.setup();
    renderPage('?status=interview');
    await screen.findByText('Globex');
    await user.click(within(screen.getByText('Globex').closest('tr')!).getByRole('link', { name: 'Details' }));
    expect(await screen.findByTestId('back-state')).toHaveTextContent('null');
  });
});

describe('ApplicationsPage merging (SOW-0055)', () => {
  const base = { ...app, url: null, job_id: null, notes: null, sender_domains: [], profile_id: 'pf1', status_changed_at: '2026-11-01T09:00:00' };
  const apps = [
    { ...base, id: 'a3', company: 'Initech', role: 'SRE', status: 'applied', applied_at: '2026-11-03T09:00:00', created_at: '2026-11-03T09:00:00' },
    { ...base, id: 'a2', company: 'acme ', role: 'Engineer (React)', status: 'screening', applied_at: '2026-11-02T09:00:00', created_at: '2026-11-02T09:00:00' },
    { ...base, id: 'a1', company: 'Acme', role: 'Senior Engineer', status: 'interview', applied_at: '2026-11-01T09:00:00', created_at: '2026-11-01T09:00:00' },
  ];
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[2]!.textContent);
  const select = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('checkbox', { name: `Select ${name}` }));

  beforeEach(() => {
    vi.mocked(client.listApplications).mockResolvedValue(apps as never);
  });

  it('offers Merge once two applications are selected', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    expect(screen.queryByText(/selected$/)).toBeNull();
    await select(user, 'Acme - Senior Engineer');
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Merge' })).toBeDisabled();
    await select(user, 'acme - Engineer (React)');
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Merge' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByText(/selected$/)).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Select Acme - Senior Engineer' })).not.toBeChecked();
  });

  it('preselects the furthest stage and warns only when companies differ', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'acme - Engineer (React)');
    await select(user, 'Acme - Senior Engineer');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Merge 2 applications' }));
    expect(dialog.getByRole('radio', { name: /^Acme - Senior Engineer/ })).toBeChecked();
    expect(dialog.getByRole('radio', { name: /^acme - Engineer \(React\)/ })).not.toBeChecked();
    expect(dialog.queryByText(/name different companies/)).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await select(user, 'Initech - SRE');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const three = within(await screen.findByRole('dialog', { name: 'Merge 3 applications' }));
    expect(three.getByText('These applications name different companies: Initech, acme.')).toBeInTheDocument();
  });

  it('does nothing when the dialog is cancelled', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'acme - Engineer (React)');
    await select(user, 'Acme - Senior Engineer');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Merge 2 applications' })).getByRole('button', { name: 'Cancel' }));
    expect(client.mergeApplications).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(3);
  });

  it('merges into the chosen application, removes the others and says so', async () => {
    const user = userEvent.setup();
    const kept = { ...apps[1]!, notes: 'joined', history: [], aliases: [{ company: 'Acme', role: 'Senior Engineer' }] };
    vi.mocked(client.mergeApplications).mockResolvedValue(kept as never);
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'acme - Engineer (React)');
    await select(user, 'Acme - Senior Engineer');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Merge 2 applications' }));
    await user.click(dialog.getByRole('radio', { name: /^acme - Engineer \(React\)/ }));
    await user.click(dialog.getByRole('button', { name: 'Merge applications' }));
    expect(client.mergeApplications).toHaveBeenCalledWith('pf1', 'a2', ['a1']);
    expect(await screen.findByText('Merged 2 applications into acme - Engineer (React).')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()).toEqual(['SRE', 'Engineer (React)']);
    expect(screen.queryByText(/selected$/)).toBeNull();
  });

  it('announces the selected count and clears the merged line on the next selection', async () => {
    const user = userEvent.setup();
    const kept = { ...apps[1]!, history: [], aliases: [] };
    vi.mocked(client.mergeApplications).mockResolvedValue(kept as never);
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'acme - Engineer (React)');
    expect(screen.getByText('1 selected')).toHaveAttribute('role', 'status');
    await select(user, 'Acme - Senior Engineer');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Merge 2 applications' })).getByRole('button', { name: 'Merge applications' }));
    expect(await screen.findByText(/^Merged 2 applications into/)).toBeInTheDocument();
    await select(user, 'Initech - SRE');
    expect(screen.queryByText(/^Merged 2 applications into/)).toBeNull();
  });

  it('shows a failed merge in the dialog and keeps every row', async () => {
    const user = userEvent.setup();
    vi.mocked(client.mergeApplications).mockRejectedValue(new Error('A Gmail sync of this profile is queued or running; wait for it to finish'));
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'acme - Engineer (React)');
    await select(user, 'Acme - Senior Engineer');
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Merge 2 applications' }));
    await user.click(dialog.getByRole('button', { name: 'Merge applications' }));
    expect(await dialog.findByText('A Gmail sync of this profile is queued or running; wait for it to finish')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(rows()).toHaveLength(3);
    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });

  it('drops selected rows that a filter hides', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Initech');
    await select(user, 'Initech - SRE');
    await select(user, 'Acme - Senior Engineer');
    await user.type(screen.getByRole('searchbox', { name: 'Search applications' }), 'Initech');
    await waitFor(() => expect(screen.getByText('1 selected')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Merge' })).toBeDisabled();
  });
});

describe('ApplicationsPage Furthest step (SOW-0057)', () => {
  const apps = [
    { ...app, id: 'a3', company: 'Initech', role: 'SRE', status: 'rejected', url: null },
    { ...app, id: 'a2', company: 'Globex', role: 'Data Engineer', status: 'rejected', url: null },
    { ...app, id: 'a1', company: 'Acme', role: 'Platform Engineer', status: 'applied', url: null },
    { ...app, id: 'a4', company: 'Umbrella', role: 'Analyst', status: 'saved', url: null },
  ];
  // Globex was rejected after the interview; Initech straight after applying.
  const history = [
    { application_id: 'a2', from_status: 'applied', to_status: 'interview', changed_at: '2026-11-01T09:00:00Z' },
    { application_id: 'a2', from_status: 'interview', to_status: 'rejected', changed_at: '2026-11-03T09:00:00Z' },
    { application_id: 'a3', from_status: 'applied', to_status: 'rejected', changed_at: '2026-11-02T09:00:00Z' },
  ] as const;
  const companies = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1]!.textContent);
  const openStep = (user: ReturnType<typeof userEvent.setup>) => openFilter(user, 'furthest step');

  beforeEach(() => {
    vi.mocked(client.listApplications).mockResolvedValue(apps as never);
    vi.mocked(client.listApplicationHistory).mockResolvedValue([...history]);
  });

  it('lists exactly the applications of a Journey branch', async () => {
    renderPage('?status=rejected&reached=interview', ONE_TIME_VIEW);
    await screen.findByText('Globex');
    expect(client.listApplicationHistory).toHaveBeenCalledWith('pf1');
    expect(companies()).toEqual(['Globex']);
    // Filter only: the table gains no column.
    expect(within(screen.getByRole('table')).queryByRole('columnheader', { name: /furthest step/i })).toBeNull();
  });

  it('offers each step the rows reached and Not sent', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const dialog = await openStep(user);
    expect(dialog.getAllByRole('checkbox')).toHaveLength(3);
    for (const name of ['Applied', 'Interview', 'Not sent']) expect(dialog.getByRole('checkbox', { name })).toBeInTheDocument();
    await user.click(dialog.getByRole('checkbox', { name: 'Not sent' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Umbrella']);
    expect(screen.getByTestId('search')).toHaveTextContent('?reached=');
  });

  it('shows the error and no table when the history cannot be loaded', async () => {
    vi.mocked(client.listApplicationHistory).mockRejectedValue(new Error('history failed'));
    renderPage();
    expect(await screen.findByText('history failed')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('No applications yet')).toBeNull();
  });

  it('keeps the step a row reached when its status moves back', async () => {
    const user = userEvent.setup();
    // Created at Interview, so no history row yet: only the change's own row says it got there.
    vi.mocked(client.listApplications).mockResolvedValue([apps[1], { ...apps[2], status: 'interview' }] as never);
    vi.mocked(client.setApplicationStatus).mockResolvedValue({ ...apps[2], status: 'rejected', status_changed_at: '2026-11-05T09:00:00Z' } as never);
    renderPage('?reached=interview');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Globex', 'Acme']);
    const row = screen.getByText('Acme').closest('tr')!;
    await user.selectOptions(within(row).getByLabelText('Status'), 'rejected');
    await vi.waitFor(() => expect(within(screen.getByText('Acme').closest('tr')!).getByLabelText('Status')).toHaveValue('rejected'));
    expect(companies()).toEqual(['Globex', 'Acme']);
  });

  it('gives a merged application the furthest step of the history it took over', async () => {
    const user = userEvent.setup();
    // The server moves both of Globex's rows to Acme and returns Acme's whole history.
    const kept = {
      ...apps[2]!,
      history: [history[0], history[1]].map((h, i) => ({ ...h, id: `h${i}`, application_id: 'a1', source: 'user', proposal_id: null, created_at: h.changed_at })),
      aliases: [],
    };
    vi.mocked(client.mergeApplications).mockResolvedValue(kept as never);
    renderPage('?reached=applied&reached=interview');
    await screen.findByText('Acme');
    expect(companies()).toEqual(['Initech', 'Globex', 'Acme']);
    await user.click(screen.getByRole('checkbox', { name: 'Select Globex - Data Engineer' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select Acme - Platform Engineer' }));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Merge 2 applications' }));
    await user.click(dialog.getByRole('radio', { name: /^Acme - Platform Engineer/ }));
    await user.click(dialog.getByRole('button', { name: 'Merge applications' }));
    await screen.findByText(/^Merged 2 applications/);
    expect(companies()).toEqual(['Initech', 'Acme']);
    // Acme now reached the interview through Globex's history, so it leaves the Applied step.
    const filter = await openStep(user);
    // Option counts: Initech at Applied, Acme at Interview (Globex is gone), Umbrella not sent.
    expect(filter.getByRole('checkbox', { name: 'Applied' }).parentElement).toHaveTextContent(/1$/);
    expect(filter.getByRole('checkbox', { name: 'Interview' }).parentElement).toHaveTextContent(/1$/);
    await user.click(filter.getByRole('checkbox', { name: 'Applied' }));
    await closeFilters(user);
    expect(companies()).toEqual(['Acme']);
  });
});


describe('ApplicationsPage columns (SOW-0060)', () => {
  stubColumnRowRects();
  const apps = [
    { ...app, id: 'a2', company: 'Globex', role: 'Data Engineer', status: 'interview', url: null, applied_at: '2026-11-02T10:00:00' },
    { ...app, id: 'a1', company: 'Acme', role: 'Platform Engineer', status: 'applied', url: null, applied_at: '2026-11-01T10:00:00' },
  ];
  const headers = () =>
    within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
  const openColumns = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    return within(await screen.findByRole('dialog', { name: 'Columns' }));
  };

  beforeEach(() => {
    vi.mocked(client.listApplications).mockResolvedValue(apps as never);
  });

  it('keeps the Select column first and out of the list, and sticky once a column is pinned left', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    expect(menu.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual([
      'Show Company',
      'Show Role',
      'Show Status',
      'Show Applied',
      'Show Actions',
    ]);
    const select = () => screen.getByRole('columnheader', { name: 'Select' });
    expect(select()).not.toHaveAttribute('data-pinned');

    await user.click(menu.getByRole('button', { name: 'Pin Applied to the left' }));
    expect(headers()).toEqual(['Select', 'Applied', 'Company', 'Role', 'Status', 'Actions']);
    expect(select()).toHaveAttribute('data-pinned', 'start');
    const cells = within(within(screen.getByRole('table')).getAllByRole('row')[1]!).getAllByRole('cell');
    expect(within(cells[0]!).getByRole('checkbox', { name: 'Select Globex - Data Engineer' })).toBeInTheDocument();
    expect(cells[0]).toHaveClass('sticky');
    expect(JSON.parse(localStorage.getItem('table-columns:applications')!).start).toEqual(['applied']);

    await user.click(menu.getByRole('button', { name: 'Pin Applied to the left' }));
    expect(select()).not.toHaveAttribute('data-pinned');
  });

  it('keeps focus on a row control after it changes the page state', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const box = screen.getByRole('checkbox', { name: 'Select Globex - Data Engineer' });
    await user.click(box);
    expect(screen.getByRole('checkbox', { name: 'Select Globex - Data Engineer' })).toBe(box);
    expect(box).toHaveFocus();
  });

  it('keeps keyboard focus in the Columns popover while dragging and pinning', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Globex');
    const menu = await openColumns(user);
    await dragColumn(user, menu, 'Company', 2);
    expect(menu.getByRole('button', { name: 'Reorder Company' })).toHaveFocus();
    expect(headers()).toEqual(['Select', 'Role', 'Status', 'Company', 'Applied', 'Actions']);
    // Past the last row of its group the column stays where it is.
    await dragColumn(user, menu, 'Company', 5);
    expect(headers()).toEqual(['Select', 'Role', 'Status', 'Applied', 'Actions', 'Company']);
    expect(menu.getByRole('button', { name: 'Reorder Company' })).toHaveFocus();
    menu.getByRole('button', { name: 'Pin Company to the left' }).focus();
    await user.keyboard('{Enter}');
    expect(menu.getByRole('button', { name: 'Pin Company to the left' })).toHaveFocus();
  });

  it('clears the saved sort when the sorted column is hidden', async () => {
    localStorage.setItem('application-filters:pf1', 'sort=applied&company=Acme');
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent('?sort=applied&company=Acme'));
    const menu = await openColumns(user);
    await user.click(menu.getByRole('checkbox', { name: 'Show Applied' }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^\?company=Acme$/));
    expect(localStorage.getItem('application-filters:pf1')).toBe('company=Acme');
    expect(headers()).toEqual(['Select', 'Company', 'Role', 'Status', 'Actions']);
  });

  it('uses one saved layout for every profile', async () => {
    localStorage.setItem('table-columns:applications', JSON.stringify({ hidden: ['role'] }));
    renderPage();
    await screen.findByText('Globex');
    expect(headers()).toEqual(['Select', 'Company', 'Status', 'Applied', 'Actions']);
    expect(localStorage.getItem('table-columns:applications:pf1')).toBeNull();
  });
});
