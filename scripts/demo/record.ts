// Records the website demo's data (SOW-0067, decision 3A): seeds the invented mock data into a fresh temporary
// folder, starts the real server on it and saves what the read endpoints answer, so the demo shows exactly
// what this version of the app returns. `npm run build:demo` runs it after the Vite demo build.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLAUDE_MODEL_CATALOG } from '../../src/server/agents/presets.js';
import { UNAVAILABLE_CATALOG } from '../../src/server/agents/model-catalog.js';
import { ensureDataDir } from '../../src/server/config/paths.js';
import { migrate, openDatabase } from '../../src/server/db/connection.js';
import type { Application, ProfileListItem, Run } from '../../src/server/domain/types.js';
import { startApp } from '../../src/server/index.js';
import { APP_VERSION } from '../../src/server/version.js';
import type { AdapterStatus } from '../../src/ui/api/client.js';
import {
  DEMO_DATA_DIR,
  SNAPSHOT_FILE,
  jobListKey,
  type DemoProfileData,
  type DemoSnapshot,
} from '../../src/ui/demo/snapshot.js';
import { mockAgentCommand, seedMockData } from '../sandbox-mock/seed.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');

// Decision 13A: the seed's edge-case profiles (Empty Search, Scope Miss) stay out of the demo.
export const DEMO_PROFILES = ['Frontend Platform', 'Data Analyst Roles', 'Backend Engineering'] as const;
// Decision 10A: the demo opens this profile's Dashboard.
const DEFAULT_PROFILE = 'Frontend Platform';

// What Settings → Data shows: the app's real default folder, never the recording machine's path.
export const DEMO_DATA_DIR_LABEL = '~/.job-applications-tracker';

// The demo shows Claude Code as the configured agent; recording never runs an agent CLI.
const DEMO_ADAPTERS: AdapterStatus[] = [
  { id: 'claude', installed: true, authenticated: true, gmail_guide: false },
  { id: 'codex', installed: false, gmail_guide: true },
  { id: 'custom', installed: false, message: 'Enter a command', gmail_guide: true },
];

// Every address in the seed is at an example domain (RFC 2606); anything else would be real data.
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
const EXAMPLE_DOMAIN = /@(?:[A-Za-z0-9-]+\.)*example\.(?:com|org|net)$/i;

// Fails when the snapshot would publish a path from the recording machine or a non-example address.
export function assertPublishable(text: string, paths: readonly string[]): void {
  for (const p of paths) {
    if (p !== '' && text.includes(p)) throw new Error(`Demo snapshot contains a local path: ${p}`);
  }
  for (const address of text.match(EMAIL) ?? []) {
    if (!EXAMPLE_DOMAIN.test(address)) throw new Error(`Demo snapshot contains a non-example address: ${address}`);
  }
}

export interface RecordResult {
  snapshotPath: string;
  profiles: string[];
}

export async function recordDemo(outDir: string, now: Date = new Date()): Promise<RecordResult> {
  const work = mkdtempSync(join(tmpdir(), 'jobtrack-demo-'));
  const dataDir = join(work, 'data');
  try {
    const { dbFile } = ensureDataDir(dataDir);
    const db = openDatabase(dbFile);
    try {
      migrate(db);
      seedMockData(db, {
        dataDir,
        now,
        mockAgentCommand: mockAgentCommand(process.execPath, join(root, 'scripts', 'sandbox-mock', 'mock-agent.mjs')),
      });
    } finally {
      db.close();
    }

    const app = await startApp({
      port: 0,
      dataDir,
      uiDir: null,
      home: work,
      env: { ...process.env, NO_UPDATE_NOTIFIER: '1' },
    });
    try {
      const snapshot = await capture(app.url, outDir, now);
      const text = JSON.stringify(snapshot);
      assertPublishable(text, [work, dataDir, homedir(), tmpdir(), process.execPath, root]);
      const dir = join(outDir, DEMO_DATA_DIR);
      mkdirSync(dir, { recursive: true });
      const snapshotPath = join(dir, SNAPSHOT_FILE);
      writeFileSync(snapshotPath, `${text}\n`);
      return { snapshotPath, profiles: snapshot.profiles.map((p) => p.name) };
    } finally {
      await app.close();
    }
  } finally {
    // Only the folder this run created.
    rmSync(work, { recursive: true, force: true });
  }
}

async function capture(baseUrl: string, outDir: string, now: Date): Promise<DemoSnapshot> {
  const request = async (method: 'GET' | 'POST', path: string): Promise<Response> => {
    const res = await fetch(new URL(path, baseUrl), {
      method,
      ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
    });
    if (!res.ok) throw new Error(`${method} ${path} answered ${res.status}: ${await res.text()}`);
    return res;
  };
  const get = async <T>(path: string): Promise<T> => (await (await request('GET', path)).json()) as T;

  const all = await get<ProfileListItem[]>('/api/profiles');
  const profiles = DEMO_PROFILES.map((name) => {
    const found = all.find((p) => p.name === name);
    if (!found) throw new Error(`The mock seed has no profile named "${name}"`);
    return found;
  });

  const byProfileId: Record<string, DemoProfileData> = {};
  for (const profile of profiles) {
    const base = `/api/profiles/${encodeURIComponent(profile.id)}`;
    const jobs = {} as DemoProfileData['jobs'];
    for (const dead of [false, true]) {
      for (const dismissed of [false, true]) {
        const qs = new URLSearchParams({
          ...(dead ? { includeDead: '1' } : {}),
          ...(dismissed ? { includeDismissed: '1' } : {}),
        }).toString();
        jobs[jobListKey(dead, dismissed)] = await get(`${base}/jobs${qs ? `?${qs}` : ''}`);
      }
    }
    const applications = await get<Application[]>(`${base}/applications`);
    const applicationDetails: DemoProfileData['applicationDetails'] = {};
    for (const a of applications) applicationDetails[a.id] = await get(`${base}/applications/${encodeURIComponent(a.id)}`);
    const runs = await get<Run[]>(`${base}/runs`);
    const runLogs: Record<string, string> = {};
    for (const r of runs) runLogs[r.id] = await (await request('GET', `${base}/runs/${encodeURIComponent(r.id)}/log`)).text();

    if (profile.cv) {
      const cv = Buffer.from(await (await request('GET', `${base}/cv`)).arrayBuffer());
      // Published next to the snapshot, so it gets the same check (paths are checked by the caller's list).
      assertPublishable(cv.toString('utf8'), []);
      const cvDir = join(outDir, DEMO_DATA_DIR, 'cv');
      mkdirSync(cvDir, { recursive: true });
      writeFileSync(join(cvDir, profile.id), cv);
    }

    byProfileId[profile.id] = {
      profile: await get(base),
      dashboard: await get(`${base}/dashboard`),
      jobs,
      applications,
      history: await get(`${base}/applications/history`),
      applicationDetails,
      proposals: await get(`${base}/proposals`),
      applicationProposals: await get(`${base}/application-proposals`),
      runs,
      runLogs,
      cvAnalysis: await get(`${base}/cv-analysis`),
      importPrompt: (await (await request('POST', `${base}/runs/import/prompt`)).json()) as DemoProfileData['importPrompt'],
    };
  }

  const settings = await get<DemoSnapshot['settings']>('/api/settings');
  const defaultProfile = profiles.find((p) => p.name === DEFAULT_PROFILE);
  return {
    // The seed dates everything from `now`, so the demo shifts dates by the time since then.
    recordedAt: now.toISOString(),
    health: { ok: true, version: APP_VERSION, dataDir: DEMO_DATA_DIR_LABEL },
    update: { current: APP_VERSION, latest: null, available: false },
    adapters: DEMO_ADAPTERS,
    models: { claude: CLAUDE_MODEL_CATALOG, codex: UNAVAILABLE_CATALOG },
    // The seed points the app at the mock agent by absolute path; the demo shows Claude Code instead.
    settings: { ...settings, adapter_id: 'claude', custom_command: '', default_profile_id: defaultProfile?.id ?? '' },
    profiles,
    cvAnalysis: await get('/api/cv-analysis'),
    byProfileId,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outDir = resolve(root, process.argv[2] ?? 'demo-dist');
  const result = await recordDemo(outDir);
  process.stdout.write(`Demo data written to ${result.snapshotPath}\n`);
  for (const name of result.profiles) process.stdout.write(`  profile "${name}"\n`);
}
