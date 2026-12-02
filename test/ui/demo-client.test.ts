import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Real from '../../src/ui/api/client.js';
import * as Fake from '../../src/ui/demo/client.js';
import { shiftTimestamps, type DemoSnapshot } from '../../src/ui/demo/snapshot.js';

// Fails the type check when the real client gains or changes an export the demo client does not match.
const covered: typeof Real = Fake;

const RECORDED = '2026-11-20T10:00:00.000Z';
const DAY = 86_400_000;

// Invented, minimal: only the fields these tests read.
function fixture(): DemoSnapshot {
  const run = (id: string, status: string) => ({ id, status, started_at: RECORDED, finished_at: RECORDED });
  return {
    recordedAt: RECORDED,
    health: { ok: true, version: '9.9.9', dataDir: '~/.job-applications-tracker' },
    update: { current: '9.9.9', latest: null, available: false },
    adapters: [{ id: 'claude', installed: true, gmail_guide: false }],
    models: { claude: { source: 'static', models: [], efforts: [] }, codex: { source: 'unavailable', models: [], efforts: [] } },
    settings: { adapter_id: 'claude', default_profile_id: 'pf1' },
    profiles: [{ id: 'pf1', slug: 'acme-roles', name: 'Acme Roles' }],
    cvAnalysis: null,
    byProfileId: {
      pf1: {
        profile: { id: 'pf1', slug: 'acme-roles', name: 'Acme Roles' },
        dashboard: { total: 1 },
        jobs: {
          default: [{ id: 'j1' }],
          dead: [{ id: 'j1' }, { id: 'j-dead' }],
          dismissed: [{ id: 'j1' }, { id: 'j-dismissed' }],
          all: [{ id: 'j1' }, { id: 'j-dead' }, { id: 'j-dismissed' }],
        },
        applications: [{ id: 'a1', company: 'Acme', applied_at: RECORDED }],
        history: [],
        applicationDetails: { a1: { id: 'a1', company: 'Acme', history: [], aliases: [] } },
        proposals: [],
        applicationProposals: [],
        runs: [run('r2', 'succeeded'), run('r1', 'failed')],
        runLogs: { r2: 'Run r2 started\nRun r2 succeeded' },
        cvAnalysis: null,
        importPrompt: { prompt: '# Task: discover jobs', version: '1' },
      },
    },
  } as unknown as DemoSnapshot;
}

describe('demo client', () => {
  let client: typeof Fake;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.resetModules();
    client = await import('../../src/ui/demo/client.js');
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(fixture()));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('exports every runtime export of the real client', () => {
    expect(covered).toBe(Fake);
    for (const [name, value] of Object.entries(Real)) {
      expect(typeof (Fake as Record<string, unknown>)[name], name).toBe(typeof value);
    }
  });

  it('loads the snapshot once from the demo data folder', async () => {
    await client.getSettings();
    await client.listProfiles();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith('/demo-data/snapshot.json');
  });

  it('retries the snapshot after a failed load', async () => {
    fetchSpy.mockImplementationOnce(async () => new Response('missing', { status: 404 }));
    await expect(client.getSettings()).rejects.toThrow('The demo data could not be loaded.');
    await expect(client.getSettings()).resolves.toMatchObject({ default_profile_id: 'pf1' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  const writes: [string, () => Promise<unknown>][] = [
    ['createProfile', () => client.createProfile()],
    ['updateProfile', () => client.updateProfile()],
    ['deleteProfile', () => client.deleteProfile()],
    ['removeProfileCv', () => client.removeProfileCv()],
    ['retryCvAnalysis', () => client.retryCvAnalysis()],
    ['discardCvAnalysis', () => client.discardCvAnalysis()],
    ['uploadCv', () => client.uploadCv()],
    ['patchSettings', () => client.patchSettings()],
    ['dismissJob', () => client.dismissJob()],
    ['restoreJob', () => client.restoreJob()],
    ['saveJob', () => client.saveJob()],
    ['markApplied', () => client.markApplied()],
    ['createApplication', () => client.createApplication()],
    ['patchApplication', () => client.patchApplication()],
    ['setApplicationStatus', () => client.setApplicationStatus()],
    ['mergeApplications', () => client.mergeApplications()],
    ['acceptProposal', () => client.acceptProposal()],
    ['rejectProposal', () => client.rejectProposal()],
    ['acceptApplicationProposal', () => client.acceptApplicationProposal()],
    ['rejectApplicationProposal', () => client.rejectApplicationProposal()],
    ['acceptAllApplicationProposals', () => client.acceptAllApplicationProposals()],
    ['startDiscovery', () => client.startDiscovery()],
    ['importJobs', () => client.importJobs()],
    ['cancelRun', () => client.cancelRun()],
    ['startSync', () => client.startSync()],
    ['purgeRunLogs', () => client.purgeRunLogs()],
    ['getImportPrompt with custom instructions', () => client.getImportPrompt('pf1', 'Only remote roles')],
  ];

  it.each(writes)('refuses %s without a request', async (_name, call) => {
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(client.ApiError);
    expect(error).toMatchObject({ status: 403, message: client.DEMO_WRITE_MESSAGE });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('answers the job list for each filter combination', async () => {
    const ids = async (filters?: Real.JobFilters) => (await client.listJobs('pf1', filters)).map((j) => j.id);
    expect(await ids()).toEqual(['j1']);
    expect(await ids({ includeDead: true })).toEqual(['j1', 'j-dead']);
    expect(await ids({ includeDismissed: true })).toEqual(['j1', 'j-dismissed']);
    expect(await ids({ includeDead: true, includeDismissed: true })).toEqual(['j1', 'j-dead', 'j-dismissed']);
  });

  it('limits the run list like the server', async () => {
    expect((await client.listRuns('pf1', 1)).map((r) => r.id)).toEqual(['r2']);
    expect((await client.listRuns('pf1')).map((r) => r.id)).toEqual(['r2', 'r1']);
  });

  it('answers 404 for an unknown profile, slug, application or run', async () => {
    await expect(client.getProfile('nope')).rejects.toMatchObject({ status: 404 });
    await expect(client.getProfileBySlug('nope')).rejects.toMatchObject({ status: 404 });
    await expect(client.getApplication('pf1', 'nope')).rejects.toMatchObject({ status: 404 });
    await expect(client.getRunLog('pf1', 'nope')).rejects.toMatchObject({ status: 404 });
  });

  it('finds a profile by slug and returns a run log, empty when none was recorded', async () => {
    expect((await client.getProfileBySlug('acme-roles')).id).toBe('pf1');
    expect(await client.getRunLog('pf1', 'r2')).toBe('Run r2 started\nRun r2 succeeded');
    expect(await client.getRunLog('pf1', 'r1')).toBe('');
  });

  it('returns the recorded import prompt when no custom instructions are given', async () => {
    expect(await client.getImportPrompt('pf1')).toEqual({ prompt: '# Task: discover jobs', version: '1' });
  });

  it('gives copies, so a change to one answer does not reach the next', async () => {
    (await client.listApplications('pf1'))[0].company = 'Changed';
    expect((await client.listApplications('pf1'))[0].company).toBe('Acme');
  });

  it('moves recorded dates by the time since recording', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse(RECORDED) + 3 * DAY);
    const [app] = await client.listApplications('pf1');
    expect(app.applied_at).toBe(new Date(Date.parse(RECORDED) + 3 * DAY).toISOString());
  });

  it('reports how a finished run ended and stops reporting once unsubscribed', async () => {
    const done = vi.fn();
    client.subscribeRunEvents('pf1', 'r1', vi.fn(), done);
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith('failed'));

    const late = vi.fn();
    client.subscribeRunEvents('pf1', 'r2', vi.fn(), late)();
    await client.getRun('pf1', 'r2');
    await new Promise((r) => setTimeout(r, 0));
    expect(late).not.toHaveBeenCalled();
  });

  it('links each profile CV under the demo data folder', () => {
    expect(client.profileCvUrl('pf 1')).toBe('/demo-data/cv/pf%201');
  });
});

describe('shiftTimestamps', () => {
  it('moves full UTC timestamps at any depth and leaves other strings alone', () => {
    const input = {
      at: '2026-11-20T10:00:00.000Z',
      noMillis: '2026-11-20T10:00:00Z',
      nested: [{ when: '2026-11-21T00:00:00.000Z' }],
      dateOnly: '2026-11-20',
      text: 'applied on 2026-11-20T10:00:00.000Z',
      n: 3,
      none: null,
    };
    expect(shiftTimestamps(input, DAY)).toEqual({
      at: '2026-11-21T10:00:00.000Z',
      noMillis: '2026-11-21T10:00:00.000Z',
      nested: [{ when: '2026-11-22T00:00:00.000Z' }],
      dateOnly: '2026-11-20',
      text: 'applied on 2026-11-20T10:00:00.000Z',
      n: 3,
      none: null,
    });
  });
});
