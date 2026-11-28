import { useId, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { type Column, type RowData } from '@tanstack/react-table';
import { ArrowDownIcon, ArrowLeftToLineIcon, ArrowRightToLineIcon, ArrowUpIcon, Columns3Icon } from 'lucide-react';
import { canHide, canMove, displayOrder, isDefaultLayout, pinSide } from '../column-layout.js';
import type { DataTableFeatures, DataTableModel } from '../hooks/use-data-table.js';
import { ariaSort, SortButton } from './TableView.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

// Sticky offsets come from the measured widths of the pinned columns before (or after) this one.
function pinStyle<Row extends RowData>(column: Column<DataTableFeatures, Row, unknown>): CSSProperties | undefined {
  const side = column.getIsPinned();
  if (side === 'start') return { insetInlineStart: column.getStart('start') };
  if (side === 'end') return { insetInlineEnd: column.getAfter('end') };
  return undefined;
}

// A pinned cell is opaque, so it paints the row tints itself; the edge line marks where scrolling starts.
function pinClass<Row extends RowData>(column: Column<DataTableFeatures, Row, unknown>): string | undefined {
  const side = column.getIsPinned();
  if (!side) return undefined;
  return cn(
    'sticky z-10 bg-card group-hover/row:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))] group-has-aria-expanded/row:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))]',
    side === 'start' && column.getIsLastColumn('start') && 'shadow-[inset_-1px_0_0_var(--border)]',
    side === 'end' && column.getIsFirstColumn('end') && 'shadow-[inset_1px_0_0_var(--border)]',
  );
}

export function DataTable<Row extends RowData>({ model }: { model: DataTableModel<Row> }) {
  const { table, view, setWidths } = model;
  const byId = new Map([...(model.lead ? [model.lead] : []), ...model.columns].map((c) => [c.id, c]));
  const sortable = new Set(view.columns.filter((c) => c.sortValue).map((c) => c.id));
  const heads = useRef(new Map<string, HTMLTableCellElement>());
  const headers = table.getHeaderGroups()[0]?.headers ?? [];
  const pinned = headers.filter((h) => h.column.getIsPinned()).map((h) => h.column.id);
  const pinnedKey = pinned.join('\n');

  // Pinned columns keep their natural width; TanStack needs it as a number to place them (decision 11A).
  // Measured before paint, so a new pin never shows a frame at TanStack's default 150 px offsets.
  useLayoutEffect(() => {
    const ids = pinnedKey ? pinnedKey.split('\n') : [];
    if (ids.length === 0 || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const widths: Record<string, number> = {};
      for (const id of ids) {
        const el = heads.current.get(id);
        if (el) widths[id] = el.getBoundingClientRect().width;
      }
      setWidths(widths);
    };
    const observer = new ResizeObserver(measure);
    for (const id of ids) {
      const el = heads.current.get(id);
      if (el) observer.observe(el);
    }
    measure();
    return () => observer.disconnect();
  }, [pinnedKey, setWidths]);

  const edge = (i: number, count: number) => cn(i === 0 && 'pl-4', i === count - 1 && 'pr-4');
  // Clipped to the card's rounded corners, which opaque pinned cells would otherwise paint over.
  return (
    <Card className="overflow-hidden py-0">
      <Table>
        <TableHeader>
          <TableRow className="group/row">
            {headers.map((header, i) => {
              const def = byId.get(header.column.id)!;
              const sorts = sortable.has(def.id);
              return (
                <TableHead
                  key={header.id}
                  ref={(el) => {
                    if (el) heads.current.set(def.id, el);
                    else heads.current.delete(def.id);
                  }}
                  aria-sort={sorts ? ariaSort(view, def.id) : undefined}
                  className={cn(def.headClassName, edge(i, headers.length), pinClass(header.column))}
                  style={pinStyle(header.column)}
                >
                  {def.hideLabel ? (
                    <span className="sr-only">{def.label}</span>
                  ) : sorts ? (
                    <SortButton view={view} id={def.id}>
                      {def.label}
                    </SortButton>
                  ) : (
                    def.label
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => {
            const cells = row.getVisibleCells();
            return (
              <TableRow key={row.id} className="group/row">
                {cells.map((cell, i) => {
                  const def = byId.get(cell.column.id)!;
                  return (
                    <TableCell
                      key={cell.id}
                      className={cn(def.cellClassName, edge(i, cells.length), pinClass(cell.column))}
                      style={pinStyle(cell.column)}
                      title={def.cellTitle?.(row.original)}
                    >
                      {def.cell(row.original)}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

type Control = 'up' | 'down' | 'start' | 'end' | 'reset';
const OTHER_ARROW: Partial<Record<Control, Control>> = { up: 'down', down: 'up' };

// The toolbar's "Columns" popover (decision 3A): show, move and pin each column, or reset them all.
export function ColumnsMenu<Row extends RowData>({ model }: { model: DataTableModel<Row> }) {
  const id = useId();
  const { layout, spec } = model;
  const labels = new Map(model.columns.map((c) => [c.id, c.label]));
  const ids = displayOrder(layout);
  const list = useRef<HTMLDivElement>(null);
  // The control a keyboard user just pressed. React moves a row's node when its column moves down or
  // changes region, and a pressed arrow turns off at the end of its region; both drop focus to <body>.
  const pressed = useRef<{ column: string; control: Control } | null>(null);
  useLayoutEffect(() => {
    const target = pressed.current;
    pressed.current = null;
    const root = list.current;
    if (!target || !root) return;
    const find = (column: string, control: Control) =>
      root.querySelector<HTMLButtonElement>(`[data-column="${CSS.escape(column)}"][data-control="${control}"]`);
    let el = find(target.column, target.control);
    if (el?.disabled) el = find(target.column, OTHER_ARROW[target.control] ?? target.control);
    if (!el || el.disabled) el = root.querySelector<HTMLButtonElement>('button:not(:disabled)');
    el?.focus();
  }, [layout]);
  const act = (column: string, control: Control, change: () => void) => {
    pressed.current = { column, control };
    change();
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-8">
          <Columns3Icon aria-hidden="true" />
          Columns
        </Button>
      </PopoverTrigger>
      <PopoverContent ref={list} align="end" aria-label="Columns" className="w-auto min-w-72 p-2">
        <ul aria-label="Columns" className="flex flex-col gap-0.5">
          {ids.map((c) => {
            const label = labels.get(c)!;
            const always = spec.alwaysShown.includes(c);
            const shown = !layout.hidden.includes(c);
            const side = pinSide(layout, c);
            return (
              <li key={c} className="flex items-center gap-2 rounded-sm px-1 py-0.5">
                <Checkbox
                  id={`${id}-${c}`}
                  aria-label={`Show ${label}`}
                  checked={shown}
                  disabled={always || (shown && !canHide(layout, c, spec))}
                  onCheckedChange={(v) => model.setHidden(c, v !== true)}
                />
                <Label htmlFor={`${id}-${c}`} className="min-w-0 flex-1 font-normal">
                  <span className="truncate">{label}</span>
                  {always && <span className="text-xs text-muted-foreground">Always shown</span>}
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${label} up`}
                  disabled={!canMove(layout, c, -1)}
                  data-column={c}
                  data-control="up"
                  onClick={() => act(c, 'up', () => model.move(c, -1))}
                >
                  <ArrowUpIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${label} down`}
                  disabled={!canMove(layout, c, 1)}
                  data-column={c}
                  data-control="down"
                  onClick={() => act(c, 'down', () => model.move(c, 1))}
                >
                  <ArrowDownIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant={side === 'start' ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  aria-label={`Pin ${label} to the left`}
                  aria-pressed={side === 'start'}
                  data-column={c}
                  data-control="start"
                  onClick={() => act(c, 'start', () => model.pin(c, side === 'start' ? null : 'start'))}
                >
                  <ArrowLeftToLineIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant={side === 'end' ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  aria-label={`Pin ${label} to the right`}
                  aria-pressed={side === 'end'}
                  data-column={c}
                  data-control="end"
                  onClick={() => act(c, 'end', () => model.pin(c, side === 'end' ? null : 'end'))}
                >
                  <ArrowRightToLineIcon aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
        <Separator className="my-2" />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full"
          disabled={isDefaultLayout(layout, spec)}
          onClick={() => act('', 'reset', model.resetLayout)}
        >
          Reset columns
        </Button>
      </PopoverContent>
    </Popover>
  );
}
