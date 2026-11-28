import { Fragment, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardSensorProps,
  type Modifier,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { type Column, type RowData } from '@tanstack/react-table';
import { ArrowLeftToLineIcon, ArrowRightToLineIcon, Columns3Icon, GripVerticalIcon } from 'lucide-react';
import { canHide, displayOrder, isDefaultLayout, type PinSide, type Region, regionOf } from '../column-layout.js';
import type { DataTableFeatures, DataTableModel } from '../hooks/use-data-table.js';
import { ariaSort, SortButton } from './TableView.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

// Sticky offsets come from the measured widths of the pinned columns before (or after) this one.
function pinStyle<Row extends RowData>(column: Column<DataTableFeatures, Row, unknown>): CSSProperties | undefined {
  const side = column.getIsPinned();
  if (side === 'start') return { insetInlineStart: column.getStart('start') };
  if (side === 'end') return { insetInlineEnd: column.getAfter('end') };
  return undefined;
}

// Header cells stick to the top of the table's scroll box (SOW-0063). Borders of a collapsed table stay with
// the row, so the line under the header is a shadow, combined with a pinned column's edge line.
function headClass<Row extends RowData>(column: Column<DataTableFeatures, Row, unknown>): string {
  const side = column.getIsPinned();
  const startEdge = side === 'start' && column.getIsLastColumn('start');
  const endEdge = side === 'end' && column.getIsFirstColumn('end');
  return cn(
    'sticky top-0 bg-card',
    side ? 'z-30' : 'z-20',
    startEdge
      ? 'shadow-[inset_-1px_0_0_var(--border),inset_0_-1px_0_var(--border)]'
      : endEdge
        ? 'shadow-[inset_1px_0_0_var(--border),inset_0_-1px_0_var(--border)]'
        : 'shadow-[inset_0_-1px_0_var(--border)]',
  );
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

// `label` names the scroll box ("Jobs table"), a focusable region so the keyboard can scroll it.
export function DataTable<Row extends RowData>({ model, label }: { model: DataTableModel<Row>; label: string }) {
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
  // Fills the height left on the page, at least 20rem, below which the page scrolls (decisions 4A, 5A). The card
  // fills it too, so every table page ends at the same edge whatever its row count (SOW-0066, decision 13A);
  // rows that do not fit scroll, under the sticky header row. The card clips to its rounded corners, which
  // opaque pinned cells would otherwise paint over.
  return (
    <div className="flex min-h-80 flex-1 flex-col">
      {/* The focus ring goes on the card: inside the scroll box the sticky header would cover it. */}
      <Card className="min-h-0 flex-1 gap-0 overflow-hidden py-0 has-[[data-slot=table-container]:focus-visible]:border-ring has-[[data-slot=table-container]:focus-visible]:ring-[3px] has-[[data-slot=table-container]:focus-visible]:ring-ring/50">
        <Table
          containerProps={{
            role: 'region',
            'aria-label': label,
            tabIndex: 0,
            // scroll-pt-10: a control focused above the visible rows scrolls in below the sticky header, not under it.
            className: 'min-h-0 flex-1 scroll-pt-10 overflow-auto outline-none',
          }}
        >
          {/* The header cells draw the line themselves (headClass); the row's own border would double it. */}
          <TableHeader className="[&_tr]:border-b-0">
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
                    // Every header cell is sticky (to the top); this says which ones are pinned sideways.
                    data-pinned={header.column.getIsPinned() || undefined}
                    className={cn(def.headClassName, edge(i, headers.length), headClass(header.column))}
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
    </div>
  );
}

type Control = 'handle' | 'start' | 'end' | 'reset';

const GROUPS: ReadonlyArray<{ region: Region; label: string }> = [
  { region: 'start', label: 'Pinned left' },
  { region: 'none', label: 'Not pinned' },
  { region: 'end', label: 'Pinned right' },
];

// Decision 6A: the tooltip says what a click does now.
const PIN_TIP: Record<PinSide, string> = {
  start: 'Pin to the left: keeps this column at the left edge while the table scrolls sideways.',
  end: 'Pin to the right: keeps this column at the right edge while the table scrolls sideways.',
};
const UNPIN_TIP = 'Unpin: this column scrolls with the others again.';

// dnd-kit 6 keeps a keyboard drag listening on the whole document when its DndContext unmounts (the popover
// closed mid-drag), so the next Space or Enter anywhere would drop the column. This sensor cancels such a drag
// on unmount instead (SOW-0061 review decision 1B). One keyboard drag can be active at a time.
let liveKeyboardDrag: ColumnKeyboardSensor | null = null;

class ColumnKeyboardSensor extends KeyboardSensor {
  constructor(props: KeyboardSensorProps) {
    const release = () => {
      if (liveKeyboardDrag === this) liveKeyboardDrag = null;
    };
    super({
      ...props,
      onEnd: () => {
        release();
        props.onEnd();
      },
      onCancel: () => {
        release();
        props.onCancel();
      },
    });
    liveKeyboardDrag = this;
  }

  static setup() {
    return () => {
      const drag = liveKeyboardDrag;
      liveKeyboardDrag = null;
      // Private in the typings; it removes the document listeners and reports the cancel. Covered by the
      // JobsPage test "cancels a keyboard drag when the popover closes".
      (drag as unknown as { handleCancel(event: Event): void } | null)?.handleCancel(new Event('cancel'));
    };
  }
}

// The list is one column wide, so a dragged row only follows the pointer up and down.
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

interface RowProps {
  column: string;
  label: string;
  region: Region;
  // The region of the column being dragged; rows of other regions are no drop target (decision 4A).
  dragRegion: Region | null;
  checkboxId: string;
  always: boolean;
  shown: boolean;
  hideable: boolean;
  onShow: (shown: boolean) => void;
  // `keyboard`: pressed with Enter or Space, so focus must follow the row (decision 2A in the review).
  onPin: (side: PinSide, keyboard: boolean) => void;
}

function ColumnRow({ column, label, region, dragRegion, checkboxId, always, shown, hideable, onShow, onPin }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: column,
    disabled: { draggable: false, droppable: dragRegion !== null && dragRegion !== region },
  });
  const pinButton = (side: PinSide) => {
    const pressed = region === side;
    const Icon = side === 'start' ? ArrowLeftToLineIcon : ArrowRightToLineIcon;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={pressed ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label={`Pin ${label} to the ${side === 'start' ? 'left' : 'right'}`}
            aria-pressed={pressed}
            data-column={column}
            data-control={side}
            onClick={(e) => onPin(side, e.detail === 0)}
          >
            <Icon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">{pressed ? UNPIN_TIP : PIN_TIP[side]}</TooltipContent>
      </Tooltip>
    );
  };
  return (
    <li
      ref={setNodeRef}
      style={{ transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined, transition }}
      className={cn(
        'flex items-center gap-2 rounded-sm bg-popover px-1 py-0.5',
        isDragging && 'relative z-10 bg-accent shadow-sm',
      )}
    >
      <Button
        ref={setActivatorNodeRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${label}`}
        data-column={column}
        data-control="handle"
      >
        <GripVerticalIcon aria-hidden="true" />
      </Button>
      <Checkbox
        id={checkboxId}
        aria-label={`Show ${label}`}
        checked={shown}
        disabled={always || (shown && !hideable)}
        onCheckedChange={(v) => onShow(v === true)}
      />
      <Label htmlFor={checkboxId} className="min-w-0 flex-1 font-normal">
        <span className="truncate">{label}</span>
        {always && <span className="text-xs text-muted-foreground">Always shown</span>}
      </Label>
      {pinButton('start')}
      {pinButton('end')}
    </li>
  );
}

// The toolbar's "Columns" popover (decision 3A): show, drag and pin each column, or reset them all.
export function ColumnsMenu<Row extends RowData>({ model }: { model: DataTableModel<Row> }) {
  const id = useId();
  const { layout, spec } = model;
  const labels = new Map(model.columns.map((c) => [c.id, c.label]));
  const ids = displayOrder(layout);
  const groups = GROUPS.map((g) => ({ ...g, ids: ids.filter((c) => regionOf(layout, c) === g.region) })).filter(
    (g) => g.ids.length > 0,
  );
  // Decision 4A: headings whenever anything is pinned, even when every column is pinned to one side.
  const grouped = layout.start.length + layout.end.length > 0;
  const [dragRegion, setDragRegion] = useState<Region | null>(null);
  const keyboardDrag = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(ColumnKeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const list = useRef<HTMLDivElement>(null);
  // The control a keyboard user just pressed. React moves a row's node when its column moves or changes
  // region, which drops focus to <body>; this puts it back.
  const pressed = useRef<{ column: string; control: Control } | null>(null);
  useLayoutEffect(() => {
    const target = pressed.current;
    pressed.current = null;
    const root = list.current;
    if (!target || !root) return;
    let el = root.querySelector<HTMLButtonElement>(
      `[data-column="${CSS.escape(target.column)}"][data-control="${target.control}"]`,
    );
    if (!el || el.disabled) el = root.querySelector<HTMLButtonElement>('button:not(:disabled)');
    el?.focus();
  }, [layout]);
  const act = (column: string, control: Control, change: () => void) => {
    pressed.current = { column, control };
    change();
  };

  const name = (column: UniqueIdentifier) => labels.get(String(column)) ?? String(column);
  const place = (column: UniqueIdentifier) => {
    const region = groups.find((g) => g.ids.includes(String(column)));
    return region ? `position ${region.ids.indexOf(String(column)) + 1} of ${region.ids.length}` : '';
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}, ${place(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} is at ${place(over.id)}.` : `${name(active.id)} is not over a position.`),
    onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped at ${place(over.id)}.` : `${name(active.id)} dropped.`),
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };
  const onDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    keyboardDrag.current = activatorEvent instanceof KeyboardEvent;
    setDragRegion(regionOf(layout, String(active.id)));
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragRegion(null);
    const column = String(active.id);
    if (!over || over.id === active.id) return;
    const change = () => model.move(column, String(over.id));
    if (keyboardDrag.current) act(column, 'handle', change);
    else change();
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-8">
          <Columns3Icon aria-hidden="true" />
          Columns
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={list}
        align="end"
        aria-label="Columns"
        className="w-auto min-w-72 p-2"
        // Escape cancels a keyboard drag; the popover sees the key first and must stay open for it.
        onEscapeKeyDown={(e) => {
          if (dragRegion !== null) e.preventDefault();
        }}
      >
        {/* A tip covers the arrows of the row above; it closes when the pointer leaves its arrow so those stay reachable. */}
        <TooltipProvider disableHoverableContent>
          <DndContext
            sensors={sensors}
            modifiers={[verticalOnly]}
            accessibility={{ announcements }}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setDragRegion(null)}
          >
            {groups.map((g, i) => (
              <Fragment key={g.region}>
                {i > 0 && <Separator className="my-1" />}
                {/* Labels only mark the pinned groups (decision 4A); the unpinned list is named for screen readers. */}
                {grouped && g.region !== 'none' && (
                  <p id={`${id}-${g.region}`} className="px-1 pt-1 pb-0.5 text-xs font-medium text-muted-foreground">
                    {g.label}
                  </p>
                )}
                <SortableContext items={g.ids} strategy={verticalListSortingStrategy}>
                  <ul
                    aria-label={!grouped ? 'Columns' : g.region === 'none' ? g.label : undefined}
                    aria-labelledby={grouped && g.region !== 'none' ? `${id}-${g.region}` : undefined}
                    className="flex flex-col gap-0.5"
                  >
                    {g.ids.map((c) => {
                      const shown = !layout.hidden.includes(c);
                      return (
                        <ColumnRow
                          key={c}
                          column={c}
                          label={labels.get(c)!}
                          region={g.region}
                          dragRegion={dragRegion}
                          checkboxId={`${id}-${c}`}
                          always={spec.alwaysShown.includes(c)}
                          shown={shown}
                          hideable={canHide(layout, c, spec)}
                          onShow={(v) => model.setHidden(c, !v)}
                          onPin={(side, keyboard) => {
                            const change = () => model.pin(c, g.region === side ? null : side);
                            // After a click, focus on the moved row would open its tooltip away from the pointer.
                            if (keyboard) act(c, side, change);
                            else change();
                          }}
                        />
                      );
                    })}
                  </ul>
                </SortableContext>
              </Fragment>
            ))}
          </DndContext>
        </TooltipProvider>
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
