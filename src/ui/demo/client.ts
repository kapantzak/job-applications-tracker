// Stands in for src/ui/api/client.ts in the website demo build (SOW-0067, decision 1B): reads answer from the
// recorded snapshot, every write is refused (decision 8A), and nothing reaches a server. vite.demo.config.ts
// swaps this module in; test/ui/demo-client.test.ts fails when the real client gains an export missing here.
import type {
  Application,
  ApplicationProposal,
  CvAnalysis,
  JobListItem,
  Profile,
  ProfileListItem,
  Proposal,
  Run,
  RunStatus,
  Settings,
  UpdateStatus,
} from '../../server/domain/types.js';
import type { DashboardResponse, HistoryRow } from '../../server/domain/dashboard.js';
import {
  ApiError,
  type AcceptManyResult,
  type AcceptOutcome,
  type AdapterStatus,
  type ApplicationDetail,
  type Health,
  type JobFilters,
  type ModelCatalogs,
  type ProposalWithApplication,
} from '../api/client.js';
import { DEMO_DATA_DIR, SNAPSHOT_FILE, jobListKey, shiftTimestamps, type DemoProfileData, type DemoSnapshot } from './snapshot.js';

export { ApiError };

export const DEMO_WRITE_MESSAGE = 'This is a demo: changes are not saved. Install the app to try this.';

const dataUrl = (file: string) => `${import.meta.env.BASE_URL}${DEMO_DATA_DIR}/${file}`;

let loaded: Promise<DemoSnapshot> | null = null;

function snapshot(): Promise<DemoSnapshot> {
  loaded ??= fetch(dataUrl(SNAPSHOT_FILE))
    .then(async (res) => {
      if (!res.ok) throw new ApiError(res.status, 'The demo data could not be loaded.');
      // A missing file can come back as the demo page itself (the host's fallback for /demo/*).
      const data = (await res.json().catch(() => {
        throw new ApiError(res.status, 'The demo data could not be loaded.');
      })) as DemoSnapshot;
      return shiftTimestamps(data, Date.now() - Date.parse(data.recordedAt));
    })
    .catch((err: unknown) => {
      // A failed load is retried on the next call instead of failing every page for good.
      loaded = null;
      throw err;
    });
  return loaded;
}

// Copies, so a page that changes what it was given cannot change the next answer.
async function read<T>(pick: (s: DemoSnapshot) => T): Promise<T> {
  return structuredClone(pick(await snapshot()));
}

async function inProfile<T>(profileId: string, pick: (p: DemoProfileData) => T | undefined, what: string): Promise<T> {
  const data = (await snapshot()).byProfileId[profileId];
  if (!data) throw new ApiError(404, 'Profile not found');
  const value = pick(data);
  if (value === undefined) throw new ApiError(404, `${what} not found`);
  return structuredClone(value);
}

const refuse = (): Promise<never> => Promise.reject(new ApiError(403, DEMO_WRITE_MESSAGE));

export const getRunLog = (profileId: string, id: string): Promise<string> =>
  inProfile(profileId, (p) => (p.runs.some((r) => r.id === id) ? (p.runLogs[id] ?? '') : undefined), 'Run');

export const getHealth = (): Promise<Health> => read((s) => s.health);
export const getUpdate = (): Promise<UpdateStatus> => read((s) => s.update);
export const getAdapters = (): Promise<AdapterStatus[]> => read((s) => s.adapters);
export const getModelCatalogs = (): Promise<ModelCatalogs> => read((s) => s.models);

export const listProfiles = (): Promise<ProfileListItem[]> => read((s) => s.profiles);
export const createProfile = (): Promise<Profile> => refuse();
export const getProfile = (profileId: string): Promise<Profile> => inProfile(profileId, (p) => p.profile, 'Profile');
export async function getProfileBySlug(slug: string): Promise<Profile> {
  const found = Object.values((await snapshot()).byProfileId).find((p) => p.profile.slug === slug);
  if (!found) throw new ApiError(404, 'Profile not found');
  return structuredClone(found.profile);
}
export const updateProfile = (): Promise<Profile> => refuse();
export const getDashboard = (profileId: string): Promise<DashboardResponse> =>
  inProfile(profileId, (p) => p.dashboard, 'Dashboard');
export const deleteProfile = (): Promise<void> => refuse();
export const removeProfileCv = (): Promise<Profile> => refuse();
// The recorder saves each CV under the profile id; the link's `download` attribute gives it its name.
export const profileCvUrl = (profileId: string): string => dataUrl(`cv/${encodeURIComponent(profileId)}`);

export const getCvAnalysis = (profileId?: string): Promise<CvAnalysis | null> =>
  profileId ? inProfile(profileId, (p) => p.cvAnalysis, 'Profile') : read((s) => s.cvAnalysis);
export const retryCvAnalysis = (): Promise<CvAnalysis> => refuse();
export const discardCvAnalysis = (): Promise<void> => refuse();
export const uploadCv = (): Promise<CvAnalysis> => refuse();

export const getSettings = (): Promise<Settings> => read((s) => s.settings);
export const patchSettings = (): Promise<Settings> => refuse();

export const listJobs = (profileId: string, filters: JobFilters = {}): Promise<JobListItem[]> =>
  inProfile(profileId, (p) => p.jobs[jobListKey(Boolean(filters.includeDead), Boolean(filters.includeDismissed))], 'Jobs');
export const dismissJob = (): Promise<void> => refuse();
export const restoreJob = (): Promise<void> => refuse();
export const saveJob = (): Promise<Application> => refuse();
export const markApplied = (): Promise<Application> => refuse();

export const listApplications = (profileId: string): Promise<Application[]> =>
  inProfile(profileId, (p) => p.applications, 'Applications');
export const listApplicationHistory = (profileId: string): Promise<HistoryRow[]> =>
  inProfile(profileId, (p) => p.history, 'History');
export const createApplication = (): Promise<Application> => refuse();
export const getApplication = (profileId: string, id: string): Promise<ApplicationDetail> =>
  inProfile(profileId, (p) => p.applicationDetails[id], 'Application');
export const patchApplication = (): Promise<Application> => refuse();
export const setApplicationStatus = (): Promise<Application> => refuse();
export const mergeApplications = (): Promise<ApplicationDetail> => refuse();

export const listProposals = (profileId: string): Promise<ProposalWithApplication[]> =>
  inProfile(profileId, (p) => p.proposals, 'Proposals');
export const acceptProposal = (): Promise<{ proposal: Proposal; application: Application }> => refuse();
export const rejectProposal = (): Promise<{ proposal: Proposal }> => refuse();

export const listApplicationProposals = (profileId: string): Promise<ApplicationProposal[]> =>
  inProfile(profileId, (p) => p.applicationProposals, 'Proposals');
export const acceptApplicationProposal = (): Promise<{
  proposal: ApplicationProposal;
  application: Application;
  outcome: AcceptOutcome;
}> => refuse();
export const rejectApplicationProposal = (): Promise<{ proposal: ApplicationProposal }> => refuse();
export const acceptAllApplicationProposals = (): Promise<AcceptManyResult> => refuse();

export const listRuns = (profileId: string, limit?: number): Promise<Run[]> =>
  inProfile(profileId, (p) => (limit === undefined ? p.runs : p.runs.slice(0, limit)), 'Runs');
export const getRun = (profileId: string, id: string): Promise<Run> =>
  inProfile(profileId, (p) => p.runs.find((r) => r.id === id), 'Run');
export const startDiscovery = (): Promise<Run> => refuse();
// Only the plain prompt was recorded; custom instructions would need the server to render it again.
export const getImportPrompt = (
  profileId: string,
  customPrompt?: string,
): Promise<{ prompt: string; version: string }> =>
  customPrompt ? refuse() : inProfile(profileId, (p) => p.importPrompt, 'Profile');
export const importJobs = (): Promise<Run> => refuse();
export const cancelRun = (): Promise<Run> => refuse();
export const startSync = (): Promise<Run> => refuse();
export const purgeRunLogs = (): Promise<{ deleted: number }> => refuse();

// Every recorded run has finished, so the stream would only report how it ended.
export function subscribeRunEvents(
  profileId: string,
  id: string,
  _onLine: (line: string) => void,
  onDone: (status: RunStatus | 'unknown') => void,
): () => void {
  let open = true;
  getRun(profileId, id)
    .then((run) => run.status)
    .catch((): 'unknown' => 'unknown')
    .then((status) => {
      if (open) onDone(status);
    });
  return () => {
    open = false;
  };
}
