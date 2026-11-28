import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { listRuns } from '../api/client.js';
import { RUN_STATUSES, type Run, type RunKind, type RunStatus } from '../../server/domain/types.js';
import { CancelRunButton } from '../components/CancelRunButton.js';
import { ErrorAlert, LoadingState } from '../components/feedback.js';
import { PageHeader } from '../components/PageHeader.js';
import { ColumnsMenu, DataTable } from '../components/DataTable.js';
import { NoMatches, TableToolbar } from '../components/TableView.js';
import { formatTime } from '../format.js';
import { SCREEN_INTROS } from '../help-text.js';
import { type TableColumn, useDataTable } from '../hooks/use-data-table.js';
import { useListLinkState, useTableView } from '../hooks/use-table-view.js';
import { useProfileHref, useProfileId } from '../profile-route.js';
import { RUN_KIND_LABELS, RUN_STATUS_LABELS, RUN_STATUS_TONES } from '../labels.js';
import { type ColumnDef, orderIndex } from '../table-view.js';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

const isActive = (r: Run) => r.status === 'queued' || r.status === 'running';
// A cancelled agent is killed within about 6 s (SIGTERM grace plus close grace); poll a while longer.
const SETTLE_POLL_MS = 1000;
const SETTLE_POLLS = 30;
// The API's largest page; sorting and filters only see the runs loaded here (SOW-0029).
const RUNS_LIMIT = 200;

const result = (r: Run) => r.summary ?? r.error;
const COLUMNS: ColumnDef<Run>[] = [
  {
    id: 'kind',
    label: 'Kind',
    sortValue: (r) => RUN_KIND_LABELS[r.kind],
    searchText: (r) => RUN_KIND_LABELS[r.kind],
    filter: { kind: 'values', value: (r) => r.kind, optionLabel: (v) => RUN_KIND_LABELS[v as RunKind] ?? v },
  },
  {
    id: 'status',
    label: 'Status',
    sortValue: (r) => orderIndex(RUN_STATUSES, r.status),
    searchText: (r) => RUN_STATUS_LABELS[r.status],
    filter: {
      kind: 'values',
      value: (r) => r.status,
      order: RUN_STATUSES,
      optionLabel: (v) => RUN_STATUS_LABELS[v as RunStatus] ?? v,
    },
  },
  { id: 'started', label: 'Started', sortValue: (r) => r.started_at, filter: { kind: 'date', value: (r) => r.started_at } },
  {
    id: 'finished',
    label: 'Finished',
    sortValue: (r) => r.finished_at,
    filter: { kind: 'date', value: (r) => r.finished_at },
  },
  {
    id: 'result',
    label: 'Result',
    sortValue: result,
    searchText: result,
    filter: { kind: 'text', value: result },
  },
];
const NO_RUNS: Run[] = [];

export function RunsPage() {
  const profileId = useProfileId();
  const href = useProfileHref();
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const view = useTableView(COLUMNS, runs ?? NO_RUNS);
  const linkState = useListLinkState();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The list does not stream; after a cancel request it is re-read until that run has ended.
  const refreshUntilEnded = async (id: string) => {
    setError(null);
    for (let i = 0; i < SETTLE_POLLS && mounted.current; i++) {
      try {
        const list = await listRuns(profileId, RUNS_LIMIT);
        if (!mounted.current) return;
        setRuns(list);
        const run = list.find((r) => r.id === id);
        if (!run || !isActive(run)) return;
      } catch (e) {
        if (mounted.current) setError(e instanceof Error ? e.message : String(e));
        return;
      }
      await new Promise((r) => setTimeout(r, SETTLE_POLL_MS));
    }
  };

  useEffect(() => {
    let active = true;
    listRuns(profileId, RUNS_LIMIT)
      .then((list) => {
        if (active) setRuns(list);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [profileId]);

  // A refused cancel means the row is stale (saving or already finished): show why and re-read once.
  const onCancelRefused = (message: string) => {
    setError(message);
    listRuns(profileId, RUNS_LIMIT)
      .then((list) => {
        if (mounted.current) setRuns(list);
      })
      .catch(() => {});
  };

  // Built each render so Cancel uses the current handlers; the layout depends only on the ids.
  const columns: TableColumn<Run>[] = [
    {
      id: 'kind',
      label: 'Kind',
      cell: (r) => (
        <Link to={href(`/runs/${r.id}`)} state={linkState} className="text-sm font-medium hover:underline">
          {RUN_KIND_LABELS[r.kind]}
        </Link>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      cell: (r) => <Badge variant={RUN_STATUS_TONES[r.status]}>{RUN_STATUS_LABELS[r.status]}</Badge>,
    },
    { id: 'started', label: 'Started', cellClassName: 'text-muted-foreground', cell: (r) => formatTime(r.started_at) },
    { id: 'finished', label: 'Finished', cellClassName: 'text-muted-foreground', cell: (r) => formatTime(r.finished_at) },
    {
      id: 'result',
      label: 'Result',
      cellClassName: 'max-w-96 truncate whitespace-nowrap',
      cellTitle: (r) => r.summary ?? r.error ?? undefined,
      cell: (r) => r.summary ?? r.error ?? '–',
    },
    {
      id: 'actions',
      label: 'Actions',
      hideLabel: true,
      cellClassName: 'text-right',
      cell: (r) =>
        isActive(r) && (
          <CancelRunButton
            profileId={profileId}
            runId={r.id}
            onCancelled={() => void refreshUntilEnded(r.id)}
            onError={onCancelRefused}
          />
        ),
    },
  ];
  const table = useDataTable({ name: 'runs', view, columns, alwaysShown: ['actions'], rowId: (r) => r.id });

  if (!runs) return error ? <ErrorAlert>{error}</ErrorAlert> : <LoadingState />;

  return (
    // Fills the page area, so only the table's rows scroll (SOW-0063).
    <div data-fill-page className="flex min-h-0 flex-1 flex-col">
      <PageHeader title="Runs" description={SCREEN_INTROS.runs} />
      {error && (
        <div className="mb-4">
          <ErrorAlert>{error}</ErrorAlert>
        </div>
      )}
      {runs.length === 0 ? (
        <Empty className="flex-none border">
          <EmptyHeader>
            <EmptyTitle>No runs yet</EmptyTitle>
            <EmptyDescription>Find jobs or sync from Gmail to start one.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <TableToolbar
            view={view}
            noun="runs"
            end={<ColumnsMenu model={table} />}
            note={runs.length >= RUNS_LIMIT ? `Only the newest ${RUNS_LIMIT} runs are loaded` : undefined}
          />
          {view.visible.length === 0 ? (
            <NoMatches onClear={view.reset} />
          ) : (
            <DataTable model={table} label="Runs table" />
          )}
        </div>
      )}
    </div>
  );
}
