import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  tableFeatures,
  useTable,
  type ReactTable,
  type RowData,
  type TableState,
} from '@tanstack/react-table';
import {
  canHide,
  type ColumnLayout,
  type LayoutSpec,
  moveColumnTo,
  type PinSide,
  pinColumn,
  readStoredLayout,
  setColumnHidden,
  storeLayout,
} from '../column-layout.js';
import type { TableView } from './use-table-view.js';

// TanStack Table owns the columns only (decision 10A): rows arrive already searched, filtered and sorted.
export const dataTableFeatures = tableFeatures({
  columnVisibilityFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
});
export type DataTableFeatures = typeof dataTableFeatures;

export interface TableColumn<Row> {
  // Matches the `TableView` column id when the header sorts.
  id: string;
  label: string;
  // The header text is for screen readers only (an Actions column).
  hideLabel?: boolean;
  headClassName?: string;
  cellClassName?: string;
  cellTitle?: (row: Row) => string | undefined;
  cell: (row: Row) => ReactNode;
}

export interface DataTableOptions<Row extends RowData> {
  // The storage key is `table-columns:<name>`.
  name: string;
  view: TableView<Row>;
  // In default order. Recreated each render is fine: cells read the page's current state.
  columns: TableColumn<Row>[];
  // A fixed first column outside the layout (Applications Select): never listed, moved or hidden, and
  // pinned whenever another column is pinned to the start, so it stays reachable (decision 5A).
  lead?: TableColumn<Row>;
  alwaysShown?: readonly string[];
  rowId: (row: Row) => string;
}

export interface DataTableModel<Row extends RowData> {
  table: ReactTable<DataTableFeatures, Row, TableState<DataTableFeatures>>;
  columns: TableColumn<Row>[];
  lead?: TableColumn<Row>;
  view: TableView<Row>;
  spec: LayoutSpec;
  layout: ColumnLayout;
  setHidden: (id: string, hidden: boolean) => void;
  move: (id: string, overId: string) => void;
  pin: (id: string, side: PinSide | null) => void;
  resetLayout: () => void;
  // Rendered widths of pinned columns, which TanStack sums into sticky offsets (decision 11A).
  setWidths: (widths: Record<string, number>) => void;
}

export const columnLayoutKey = (name: string) => `table-columns:${name}`;

export function useDataTable<Row extends RowData>({ name, view, columns, lead, alwaysShown = [], rowId }: DataTableOptions<Row>): DataTableModel<Row> {
  const key = columnLayoutKey(name);
  const ids = columns.map((c) => c.id).join('\n');
  const always = alwaysShown.join('\n');
  // Stable while the column ids are, so pages can rebuild `columns` every render.
  const spec = useMemo<LayoutSpec>(() => ({ ids: ids.split('\n'), alwaysShown: always ? always.split('\n') : [] }), [ids, always]);
  const [stored, setStored] = useState(() => ({ key, spec, layout: readStoredLayout(key, spec) }));
  let layout = stored.layout;
  if (stored.key !== key || stored.spec !== spec) {
    layout = readStoredLayout(key, spec);
    setStored({ key, spec, layout });
  }
  const [widths, setWidthState] = useState<Record<string, number>>({});

  const update = useCallback(
    (change: (l: ColumnLayout) => ColumnLayout) =>
      setStored((prev) => {
        const next = change(prev.layout);
        if (next === prev.layout) return prev;
        storeLayout(prev.key, next, prev.spec);
        return { ...prev, layout: next };
      }),
    [],
  );

  const { state: viewState, clearSort } = view;
  const setHidden = useCallback(
    (id: string, hidden: boolean) => {
      if (hidden && !canHide(layout, id, spec)) return;
      update((l) => setColumnHidden(l, id, hidden, spec));
      // A sort on a column with no header would leave the order unexplained (decision 6B).
      if (hidden && viewState.sort?.id === id) clearSort();
    },
    [update, layout, spec, viewState.sort, clearSort],
  );
  const move = useCallback((id: string, overId: string) => update((l) => moveColumnTo(l, id, overId)), [update]);
  const pin = useCallback((id: string, side: PinSide | null) => update((l) => pinColumn(l, id, side)), [update]);
  const resetLayout = useCallback(() => update(() => ({ order: [...spec.ids], hidden: [], start: [], end: [] })), [update, spec]);
  const setWidths = useCallback(
    (next: Record<string, number>) =>
      setWidthState((prev) => (Object.entries(next).every(([id, w]) => prev[id] === w) ? prev : { ...prev, ...next })),
    [],
  );

  const leadId = lead?.id;
  // Id-only and stable: `DataTable` renders each cell from `columns` itself. A cell renderer handed to
  // TanStack is a React component type to `flexRender`, so one rebuilt every render would remount every
  // cell on every render (lost focus, reset Cancelling… state).
  const defs = useMemo(() => {
    const helper = createColumnHelper<DataTableFeatures, Row>();
    return (leadId ? [leadId, ...spec.ids] : spec.ids).map((id) => helper.display({ id }));
  }, [leadId, spec]);
  const columnOrder = useMemo(() => (leadId ? [leadId, ...layout.order] : layout.order), [leadId, layout.order]);
  const columnVisibility = useMemo(() => Object.fromEntries(layout.hidden.map((id) => [id, false])), [layout.hidden]);
  const columnPinning = useMemo(
    () => ({ start: leadId && layout.start.length > 0 ? [leadId, ...layout.start] : layout.start, end: layout.end }),
    [leadId, layout.start, layout.end],
  );
  const state = useMemo(
    () => ({ columnOrder, columnVisibility, columnPinning, columnSizing: widths }),
    [columnOrder, columnVisibility, columnPinning, widths],
  );
  const table = useTable<DataTableFeatures, Row>({
    features: dataTableFeatures,
    columns: defs,
    data: view.visible,
    getRowId: rowId,
    state,
  });

  return { table, columns, lead, view, spec, layout, setHidden, move, pin, resetLayout, setWidths };
}
