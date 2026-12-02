import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertPublishable, DEMO_DATA_DIR_LABEL, DEMO_PROFILES, recordDemo } from '../../../scripts/demo/record.js';
import type { DemoSnapshot } from '../../../src/ui/demo/snapshot.js';

describe('recordDemo', () => {
  let outDir: string;
  let snapshot: DemoSnapshot;
  const now = new Date();

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), 'jobtrack-demo-test-'));
    const { snapshotPath } = await recordDemo(outDir, now);
    snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as DemoSnapshot;
  }, 30_000);

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it('keeps only the demo profiles, in their order', () => {
    expect(snapshot.profiles.map((p) => p.name)).toEqual([...DEMO_PROFILES]);
    expect(Object.keys(snapshot.byProfileId).sort()).toEqual(snapshot.profiles.map((p) => p.id).sort());
  });

  it('shows Claude Code as the agent and opens Frontend Platform', () => {
    const frontend = snapshot.profiles.find((p) => p.name === 'Frontend Platform');
    expect(snapshot.settings).toMatchObject({ adapter_id: 'claude', custom_command: '', default_profile_id: frontend?.id });
    expect(snapshot.adapters.find((a) => a.id === 'claude')).toMatchObject({ installed: true });
    expect(snapshot.health.dataDir).toBe(DEMO_DATA_DIR_LABEL);
    expect(snapshot.update.available).toBe(false);
  });

  it('dates the snapshot at the seed time', () => {
    expect(snapshot.recordedAt).toBe(now.toISOString());
  });

  it('records a detail for every application and a log for every run', () => {
    for (const data of Object.values(snapshot.byProfileId)) {
      expect(Object.keys(data.applicationDetails).sort()).toEqual(data.applications.map((a) => a.id).sort());
      expect(Object.keys(data.runLogs).sort()).toEqual(data.runs.map((r) => r.id).sort());
      for (const run of data.runs) expect(run.status).not.toMatch(/^(queued|running)$/);
    }
  });

  it('records the four job lists, each including the one before', () => {
    for (const data of Object.values(snapshot.byProfileId)) {
      const ids = (key: keyof typeof data.jobs) => new Set(data.jobs[key].map((j) => j.id));
      for (const key of ['dead', 'dismissed', 'all'] as const) {
        for (const id of ids('default')) expect(ids(key).has(id)).toBe(true);
      }
      expect(ids('all').size).toBeGreaterThanOrEqual(Math.max(ids('dead').size, ids('dismissed').size));
    }
  });

  it('records rich data for the start profile', () => {
    const frontend = Object.values(snapshot.byProfileId).find((d) => d.profile.name === 'Frontend Platform');
    expect(frontend?.applications.length).toBeGreaterThan(0);
    expect(frontend?.proposals.length).toBeGreaterThan(0);
    expect(frontend?.dashboard.total).toBe(frontend?.applications.length);
    expect(frontend?.importPrompt.prompt).toMatch(/^# Task:/m);
  });

  it('saves each profile CV under its id', () => {
    for (const p of snapshot.profiles) {
      expect(existsSync(join(outDir, 'demo-data', 'cv', p.id))).toBe(p.cv !== null);
    }
  });
});

describe('assertPublishable', () => {
  it('accepts example addresses, including subdomains', () => {
    expect(() => assertPublishable('a@example.com b@ats.example.org c@x.example.net', ['/home/someone'])).not.toThrow();
  });

  it('rejects any other address', () => {
    expect(() => assertPublishable('reply to jane@acme.io', [])).toThrow(
      'Demo snapshot contains a non-example address: jane@acme.io',
    );
  });

  it('rejects a local path', () => {
    expect(() => assertPublishable('{"dir":"/tmp/jobtrack-demo-1/data"}', ['/tmp/jobtrack-demo-1'])).toThrow(
      'Demo snapshot contains a local path: /tmp/jobtrack-demo-1',
    );
  });
});
