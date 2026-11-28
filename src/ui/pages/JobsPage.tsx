import { useCallback, useEffect, useId, useState } from 'react';
import { BookmarkIcon, CheckIcon, ExternalLinkIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  dismissJob,
  listJobs,
  markApplied,
  restoreJob,
  saveJob,
  startDiscovery,
} from '../api/client.js';
import {
  APPLICATION_STATUSES,
  VERIFICATION_STATUSES,
  type ApplicationStatus,
  type EffortMode,
  type FitChecks,
  type FitVerdict,
  type JobListItem,
} from '../../server/domain/types.js';
import { ErrorAlert, LoadingState } from '../components/feedback.js';
import { FindJobsButton } from '../components/FindJobsButton.js';
import { InfoTip } from '../components/InfoTip.js';
import { PageHeader } from '../components/PageHeader.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { ColumnsMenu, DataTable } from '../components/DataTable.js';
import { NoMatches, TableToolbar } from '../components/TableView.js';
import { VERIFICATION_LABELS, VerificationBadge } from '../components/VerificationBadge.js';
import { formatTime } from '../format.js';
import { FIELD_HELP } from '../help-text.js';
import { type TableColumn, useDataTable } from '../hooks/use-data-table.js';
import { useTableView } from '../hooks/use-table-view.js';
import { STATUS_LABELS } from '../labels.js';
import { useProfileHref, useProfileId } from '../profile-route.js';
import { type ColumnDef, orderIndex } from '../table-view.js';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Label } from '@/components/ui/label';

// Job URLs come from an agent and are untrusted; never render javascript: and similar schemes.
const isHttpUrl = (u: string) => /^https?:\/\//i.test(u);

const FIT_FIELDS: Array<[keyof FitChecks, string]> = [
  ['location', 'Location'],
  ['remote', 'Remote'],
  ['seniority', 'Seniority'],
];
const FIT_LOOK: Record<FitVerdict, { symbol: string; words: string; tone: 'success' | 'destructive' | 'outline' }> = {
  pass: { symbol: '✓', words: 'matches', tone: 'success' },
  fail: { symbol: '✗', words: 'does not match', tone: 'destructive' },
  unknown: { symbol: '?', words: 'not stated', tone: 'outline' },
};

// The agent's verdict per must-have (SOW-0016); shown, never used to hide a job. Older jobs have none.
function FitBadges({ checks }: { checks: FitChecks | null }) {
  if (!checks) return <span className="text-muted-foreground">–</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {FIT_FIELDS.map(([field, label]) => {
        const look = FIT_LOOK[checks[field]] ?? FIT_LOOK.unknown;
        const name = `${label}: ${look.words}`;
        return (
          <Badge key={field} variant={look.tone} aria-label={name} title={name}>
            {label} {look.symbol}
          </Badge>
        );
      })}
    </div>
  );
}

// One verdict for the whole row, for the Fit filter: any mismatch wins, then anything not stated.
type FitSummary = 'pass' | 'unknown' | 'fail' | 'none';
const FIT_SUMMARY_ORDER: readonly FitSummary[] = ['pass', 'unknown', 'fail', 'none'];
const FIT_SUMMARY_LABELS: Record<FitSummary, string> = {
  pass: 'All match',
  unknown: 'Some not stated',
  fail: 'Has a mismatch',
  none: 'No verdict',
};
function fitSummary(checks: FitChecks | null): FitSummary {
  if (!checks) return 'none';
  const verdicts = FIT_FIELDS.map(([field]) => checks[field]);
  if (verdicts.includes('fail')) return 'fail';
  return verdicts.every((v) => v === 'pass') ? 'pass' : 'unknown';
}
const fitPasses = (checks: FitChecks | null) =>
  checks ? FIT_FIELDS.filter(([field]) => checks[field] === 'pass').length : null;
// A search round is one discovery run (SOW-0040) or one import (SOW-0043); the filter names it by start time
// and mode, and marks a search with custom instructions (SOW-0042).
const roundKind = (j: JobListItem) =>
  j.run_kind === 'import_jobs' ? 'Imported' : j.run_effort_mode === 'max' ? 'Max effort' : 'Default';
const searchLabel = (j: JobListItem) =>
  `${formatTime(j.run_started_at)} · ${roundKind(j)}${j.run_has_custom_prompt ? ' · Custom' : ''}`;
// Newest search first; a run without a start time sorts after the dated ones.
const searchRank = (j: JobListItem) => {
  const time = j.run_started_at ? Date.parse(j.run_started_at) : NaN;
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER - 2 : -time;
};
const seenAgainDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

// "Not tracked" is a real choice in the Application filter, so it is not the empty option.
const NOT_TRACKED = 'none';
const APPLICATION_ORDER = [...APPLICATION_STATUSES, NOT_TRACKED];

const COLUMNS: ColumnDef<JobListItem>[] = [
  {
    id: 'company',
    label: 'Company',
    sortValue: (j) => j.company,
    searchText: (j) => j.company,
    filter: { kind: 'values', value: (j) => j.company },
  },
  {
    id: 'title',
    label: 'Title',
    sortValue: (j) => j.title,
    searchText: (j) => j.title,
    filter: { kind: 'text', value: (j) => j.title },
  },
  {
    id: 'location',
    label: 'Location',
    sortValue: (j) => j.location,
    searchText: (j) => j.location,
    filter: { kind: 'values', value: (j) => j.location, emptyLabel: 'No location' },
  },
  {
    id: 'source',
    label: 'Source',
    sortValue: (j) => j.source_site,
    searchText: (j) => j.source_site,
    filter: { kind: 'values', value: (j) => j.source_site, emptyLabel: 'No source' },
  },
  {
    id: 'fit',
    label: 'Fit',
    sortValue: (j) => fitPasses(j.fit_checks),
    filter: {
      kind: 'values',
      value: (j) => fitSummary(j.fit_checks),
      order: FIT_SUMMARY_ORDER,
      optionLabel: (v) => FIT_SUMMARY_LABELS[v as FitSummary] ?? v,
    },
  },
  {
    id: 'status',
    label: 'Status',
    sortValue: (j) => orderIndex(VERIFICATION_STATUSES, j.verification_status),
    filter: {
      kind: 'values',
      value: (j) => j.verification_status,
      order: VERIFICATION_STATUSES,
      optionLabel: (v) => VERIFICATION_LABELS[v as keyof typeof VERIFICATION_LABELS] ?? v,
    },
  },
  {
    id: 'found',
    label: 'Found',
    sortValue: (j) => j.created_at,
    filter: { kind: 'date', value: (j) => j.created_at },
  },
  // The search that first found the job; filter-only, so "View jobs" on a run page can open it.
  {
    id: 'run',
    label: 'Found in',
    filter: {
      kind: 'values',
      value: (j) => j.run_id,
      rowLabel: searchLabel,
      rowRank: searchRank,
      optionLabel: () => 'A search with no jobs listed',
    },
  },
  // Shown as a badge in the Actions column, so it filters but has no header to sort by.
  {
    id: 'application',
    label: 'Application',
    filter: {
      kind: 'values',
      value: (j) => j.application_status ?? NOT_TRACKED,
      order: APPLICATION_ORDER,
      optionLabel: (v) => (v === NOT_TRACKED ? 'Not tracked' : (STATUS_LABELS[v as ApplicationStatus] ?? v)),
    },
  },
];
const NO_JOBS: JobListItem[] = [];

export function JobsPage() {
  const id = useId();
  const profileId = useProfileId();
  const href = useProfileHref();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<JobListItem[] | null>(null);
  const [includeDead, setIncludeDead] = useState(false);
  const [includeDismissed, setIncludeDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const view = useTableView(COLUMNS, jobs ?? NO_JOBS);

  useEffect(() => {
    let active = true;
    listJobs(profileId, { includeDead, includeDismissed })
      .then((list) => {
        if (active) setJobs(list);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [profileId, includeDead, includeDismissed, reloadTick]);

  const run = useCallback(async <T,>(action: () => Promise<T>, after?: (result: T) => void) => {
    setError(null);
    try {
      const result = await action();
      after?.(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // The list carries the persisted status; a click only patches the row it changed.
  const setStatus = (jobId: string, status: ApplicationStatus) =>
    setJobs((list) => list && list.map((j) => (j.id === jobId ? { ...j, application_status: status } : j)));

  // Built each render so the cells use the current handlers; the layout depends only on the ids.
  const columns: TableColumn<JobListItem>[] = [
    { id: 'company', label: 'Company', cellClassName: 'font-medium', cell: (job) => job.company },
    { id: 'title', label: 'Title', cellClassName: 'max-w-64 truncate', cell: (job) => job.title },
    { id: 'location', label: 'Location', cellClassName: 'text-muted-foreground', cell: (job) => job.location ?? '–' },
    { id: 'source', label: 'Source', cellClassName: 'text-muted-foreground', cell: (job) => job.source_site ?? '–' },
    { id: 'fit', label: 'Fit', cell: (job) => <FitBadges checks={job.fit_checks} /> },
    { id: 'status', label: 'Status', cell: (job) => <VerificationBadge status={job.verification_status} /> },
    {
      id: 'found',
      label: 'Found',
      cellClassName: 'whitespace-nowrap text-muted-foreground',
      cell: (job) => (
        <>
          {formatTime(job.created_at)}
          {job.last_seen_run_id !== job.run_id && job.last_seen_at && (
            <div className="text-xs">Seen again {seenAgainDay(job.last_seen_at)}</div>
          )}
        </>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      headClassName: 'text-right',
      cell: (job) => {
        const link = job.canonical_url || job.url;
        return (
          <div className="flex items-center justify-end gap-1.5">
            {isHttpUrl(link) && (
              <Button asChild variant="ghost" size="sm">
                <a href={link} target="_blank" rel="noopener noreferrer">
                  <ExternalLinkIcon />
                  Open
                </a>
              </Button>
            )}
            {job.application_status && <StatusBadge status={job.application_status} />}
            {!job.application_status && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => run(() => saveJob(profileId, job.id), (a) => setStatus(job.id, a.status))}
              >
                <BookmarkIcon />
                Save
              </Button>
            )}
            {(!job.application_status || job.application_status === 'saved') && (
              <Button
                type="button"
                size="sm"
                onClick={() => run(() => markApplied(profileId, job.id), (a) => setStatus(job.id, a.status))}
              >
                <CheckIcon />
                Mark applied
              </Button>
            )}
            {job.dismissed_at ? (
              <>
                <Badge variant="secondary">Dismissed</Badge>
                {/* Restoring is reversible, so it needs no confirmation (SOW-0044). */}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() => run(() => restoreJob(profileId, job.id), () => setReloadTick((t) => t + 1))}
                >
                  <RotateCcwIcon />
                  Restore
                </Button>
              </>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="text-muted-foreground">
                    <XIcon />
                    Dismiss
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Dismiss this job?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {job.company}, {job.title} will be hidden from the list. Turn on Show dismissed to
                      see or restore it.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => run(() => dismissJob(profileId, job.id), () => setReloadTick((t) => t + 1))}
                    >
                      Dismiss job
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        );
      },
    },
  ];
  const table = useDataTable({ name: 'jobs', view, columns, alwaysShown: ['actions'], rowId: (job) => job.id });

  // Forwards exactly what the button sent, so a plain search keeps its `(profile, mode)` call.
  const onFind = async (...args: [mode: EffortMode, customPrompt?: string]) => {
    setError(null);
    try {
      const started = await startDiscovery(profileId, ...args);
      navigate(href(`/runs/${started.id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    // Fills the page area, so only the table's rows scroll (SOW-0063).
    <div data-fill-page className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="Jobs"
        description="Openings found by discovery runs or imported from another agent, with their links checked."
        actions={
          <FindJobsButton
            profileId={profileId}
            onStart={(...args) => void onFind(...args)}
            onImported={(run) => navigate(href(`/runs/${run.id}`))}
          />
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-dead`}
              checked={includeDead}
              onCheckedChange={(v) => setIncludeDead(v === true)}
            />
            <Label htmlFor={`${id}-dead`}>Show dead links</Label>
            <InfoTip topic="Show dead links" text={FIELD_HELP.showDeadLinks} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-dismissed`}
              checked={includeDismissed}
              onCheckedChange={(v) => setIncludeDismissed(v === true)}
            />
            <Label htmlFor={`${id}-dismissed`}>Show dismissed</Label>
            <InfoTip topic="Show dismissed" text={FIELD_HELP.showDismissed} />
          </div>
        </div>
        {!jobs ? (
          <LoadingState />
        ) : jobs.length === 0 ? (
          <Empty className="flex-none border">
            <EmptyHeader>
              <EmptyTitle>No jobs yet</EmptyTitle>
              <EmptyDescription>Run a discovery to find openings that match your profile.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <TableToolbar view={view} noun="jobs" end={<ColumnsMenu model={table} />} />
            {view.visible.length === 0 ? (
              <NoMatches onClear={view.reset} />
            ) : (
              <DataTable model={table} label="Jobs table" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
