// The recorded data behind the website demo (SOW-0067). `scripts/demo/record.ts` writes it from the real
// server on the mock seed; the demo client answers from it. Pure types and functions, so the recorder
// (Node) and the demo bundle share one definition.
import type {
  ApplicationProposal,
  Application,
  CvAnalysis,
  JobListItem,
  Profile,
  ProfileListItem,
  Run,
  Settings,
  UpdateStatus,
} from '../../server/domain/types.js';
import type { DashboardResponse, HistoryRow } from '../../server/domain/dashboard.js';
import type {
  AdapterStatus,
  ApplicationDetail,
  Health,
  ModelCatalogs,
  ProposalWithApplication,
} from '../api/client.js';

// The job list in each combination of the two filters the server applies.
export type JobListKey = 'default' | 'dead' | 'dismissed' | 'all';

export interface DemoProfileData {
  profile: Profile;
  dashboard: DashboardResponse;
  jobs: Record<JobListKey, JobListItem[]>;
  applications: Application[];
  history: HistoryRow[];
  applicationDetails: Record<string, ApplicationDetail>;
  proposals: ProposalWithApplication[];
  applicationProposals: ApplicationProposal[];
  // Newest first, as the server lists them.
  runs: Run[];
  runLogs: Record<string, string>;
  cvAnalysis: CvAnalysis | null;
  // The search prompt "Import from another agent" shows, without custom instructions.
  importPrompt: { prompt: string; version: string };
}

export interface DemoSnapshot {
  recordedAt: string;
  health: Health;
  update: UpdateStatus;
  adapters: AdapterStatus[];
  models: ModelCatalogs;
  settings: Settings;
  profiles: ProfileListItem[];
  // The analysis that becomes a new profile; none in the demo.
  cvAnalysis: CvAnalysis | null;
  byProfileId: Record<string, DemoProfileData>;
}

export const SNAPSHOT_FILE = 'snapshot.json';
// Folder under the demo's base URL that holds the snapshot and the profiles' CV files.
export const DEMO_DATA_DIR = 'demo-data';

export const jobListKey = (includeDead: boolean, includeDismissed: boolean): JobListKey =>
  includeDead ? (includeDismissed ? 'all' : 'dead') : includeDismissed ? 'dismissed' : 'default';

// Every timestamp the API returns is a full UTC ISO string (`Date#toISOString`).
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

// Moves every timestamp by the time since recording, so "applied 3 days ago" stays 3 days ago and
// counts the server computed at recording time (days quiet, Journey numbers) still agree with the dates.
export function shiftTimestamps<T>(value: T, deltaMs: number): T {
  if (typeof value === 'string') {
    return (ISO_TIMESTAMP.test(value) ? new Date(Date.parse(value) + deltaMs).toISOString() : value) as T;
  }
  if (Array.isArray(value)) return value.map((v: unknown) => shiftTimestamps(v, deltaMs)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, shiftTimestamps(v, deltaMs)]),
    ) as T;
  }
  return value;
}
