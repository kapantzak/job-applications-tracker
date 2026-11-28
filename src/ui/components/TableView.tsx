import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, ListFilterIcon, XIcon } from 'lucide-react';
import type { TableView } from '../hooks/use-table-view.js';
import {
  canonicalText,
  type ColumnDef,
  type DateBound,
  type DateRange,
  dayLabel,
  type FilterValue,
  facetOptions,
  fromIsoDay,
  toIsoDay,
  withDateBound,
} from '../table-view.js';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

// The checklist gets its own search box once it is too long to scan.
const FIND_THRESHOLD = 8;

// BrowserRouter applies URL changes in a transition, and an input controlled by a transition resets
// while typing (caret jumps, lost keys, broken IME). The box keeps its own draft and only follows the
// URL when it changes from elsewhere, such as Reset.
function DraftInput({
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & { value: string; onValueChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  // URL values this box has sent and not yet seen come back, in canonical form.
  const sent = useRef<string[]>([]);
  useEffect(() => {
    const echoed = sent.current.indexOf(value);
    if (echoed !== -1) {
      sent.current = sent.current.slice(echoed + 1);
      return;
    }
    sent.current = [];
    setDraft(value);
  }, [value]);
  return (
    <Input
      {...props}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        sent.current.push(canonicalText(e.target.value));
        onValueChange(e.target.value);
      }}
    />
  );
}

export function ariaSort<Row>(view: TableView<Row>, id: string): 'none' | 'ascending' | 'descending' {
  const sort = view.state.sort?.id === id ? view.state.sort : null;
  return !sort ? 'none' : sort.desc ? 'descending' : 'ascending';
}

// The header button that cycles a column's sort; its cell carries `ariaSort`.
export function SortButton<Row>({ view, id, children }: { view: TableView<Row>; id: string; children: ReactNode }) {
  const sort = view.state.sort?.id === id ? view.state.sort : null;
  const Icon = !sort ? ChevronsUpDownIcon : sort.desc ? ArrowDownIcon : ArrowUpIcon;
  return (
    <Button type="button" variant="ghost" size="sm" className="-ml-2.5 h-8" onClick={() => view.toggleSort(id)}>
      {children}
      <Icon aria-hidden="true" className={sort ? undefined : 'text-muted-foreground'} />
    </Button>
  );
}

// A date filter shows only its own end; undefined while that end is open.
function summary<Row>(column: ColumnDef<Row>, value: FilterValue, rows: Row[], bound?: DateBound): string | undefined {
  if (Array.isArray(value)) {
    if (value.length !== 1) return `${value.length} selected`;
    return facetOptions(rows, column, value).find((o) => o.value === value[0])?.label ?? value[0]!;
  }
  if (typeof value === 'string') return `“${value.trim()}”`;
  const day = bound ? value[bound] : null;
  return day ? dayLabel(day) : undefined;
}

function ValuesFilter<Row>({ view, column }: { view: TableView<Row>; column: ColumnDef<Row> }) {
  const id = useId();
  const [find, setFind] = useState('');
  const selected = (view.state.filters[column.id] as string[] | undefined) ?? [];
  const options = facetOptions(view.rows, column, selected);
  const needle = find.trim().toLowerCase();
  const shown = needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;
  const toggle = (value: string, on: boolean) =>
    view.setFilter(column.id, on ? [...selected, value] : selected.filter((v) => v !== value));
  return (
    <div className="flex flex-col gap-2">
      {options.length > FIND_THRESHOLD && (
        <Input
          aria-label={`Find ${column.label.toLowerCase()}`}
          placeholder="Find…"
          className="h-8"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      )}
      <div role="group" aria-label={column.label} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {shown.map((o, i) => (
          <div key={o.value} className="flex items-center gap-2 rounded-sm px-1 py-1">
            <Checkbox
              id={`${id}-${i}`}
              checked={selected.includes(o.value)}
              onCheckedChange={(v) => toggle(o.value, v === true)}
            />
            <Label htmlFor={`${id}-${i}`} className="flex-1 truncate font-normal">
              {o.label}
            </Label>
            <span className="text-xs text-muted-foreground tabular-nums">{o.count}</span>
          </div>
        ))}
        {shown.length === 0 && <p className="px-1 py-1 text-sm text-muted-foreground">No matching values</p>}
      </div>
      {selected.length > 0 && (
        <Button type="button" variant="ghost" size="sm" onClick={() => view.setFilter(column.id, null)}>
          Clear
        </Button>
      )}
    </div>
  );
}

function TextFilter<Row>({ view, column }: { view: TableView<Row>; column: ColumnDef<Row> }) {
  const value = (view.state.filters[column.id] as string | undefined) ?? '';
  return (
    <div className="flex flex-col gap-2">
      <DraftInput
        aria-label={`${column.label} contains`}
        placeholder="Contains…"
        className="h-8"
        autoFocus
        value={value}
        onValueChange={(v) => view.setFilter(column.id, v)}
      />
      {value && (
        <Button type="button" variant="ghost" size="sm" onClick={() => view.setFilter(column.id, null)}>
          Clear
        </Button>
      )}
    </div>
  );
}

function DateFilter<Row>({ view, column, bound }: { view: TableView<Row>; column: ColumnDef<Row>; bound: DateBound }) {
  const range = view.state.filters[column.id] as DateRange | undefined;
  const day = range?.[bound] ?? null;
  const other = (bound === 'from' ? range?.to : range?.from) ?? null;
  const selected = day ? fromIsoDay(day) : undefined;
  // The other end limits this calendar, so the range can never be reversed.
  const disabled = other ? (bound === 'from' ? { after: fromIsoDay(other) } : { before: fromIsoDay(other) }) : undefined;
  const set = (next: string | null) => view.setFilter(column.id, withDateBound(range, bound, next));
  return (
    <div className="flex flex-col">
      <Calendar
        mode="single"
        selected={selected}
        onSelect={(next) => set(next ? toIsoDay(next) : null)}
        disabled={disabled}
        defaultMonth={selected ?? (other ? fromIsoDay(other) : undefined)}
      />
      <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
        <p className="text-xs text-muted-foreground">{bound === 'from' ? 'This day and later.' : 'This day and earlier.'}</p>
        {day && (
          <Button type="button" variant="ghost" size="sm" onClick={() => set(null)}>
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}

// What a filter is set to, for its section heading; a date range shows each end that is set.
function current<Row>(view: TableView<Row>, column: ColumnDef<Row>): string | undefined {
  const value = view.state.filters[column.id];
  if (value === undefined) return undefined;
  if (column.filter!.kind !== 'date') return summary(column, value, view.rows);
  const ends = (['from', 'to'] as const)
    .map((bound) => {
      const day = summary(column, value, view.rows, bound);
      return day ? `${bound} ${day}` : undefined;
    })
    .filter(Boolean);
  return ends.length > 0 ? ends.join(', ') : undefined;
}

// One collapsible section per filter (decision 7A). The trigger keeps the name the toolbar button had,
// "Filter by <column>", and the section's region takes it from there.
function FilterSection<Row>({ view, column }: { view: TableView<Row>; column: ColumnDef<Row> }) {
  const kind = column.filter!.kind;
  const name = `Filter by ${column.label.toLowerCase()}`;
  const value = current(view, column);
  return (
    <AccordionItem value={column.id}>
      <AccordionTrigger aria-label={value ? `${name}: ${value}` : name} className="py-3">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span>{column.label}</span>
          {value && <span className="truncate font-normal text-muted-foreground">{value}</span>}
        </span>
      </AccordionTrigger>
      {/* Side padding keeps the inputs' focus rings inside the section, which clips its overflow. */}
      <AccordionContent className="px-1">
        {kind === 'values' && <ValuesFilter view={view} column={column} />}
        {kind === 'text' && <TextFilter view={view} column={column} />}
        {kind === 'date' && (
          // The two ends side by side, each limiting the other (SOW-0046).
          <div className="flex flex-wrap gap-4">
            {(['from', 'to'] as const).map((bound) => (
              <div
                key={bound}
                role="group"
                aria-label={`${name} ${bound}`}
                className="flex flex-col rounded-md border"
              >
                <p className="px-3 pt-2 text-xs font-medium text-muted-foreground">{bound === 'from' ? 'From' : 'To'}</p>
                <DateFilter view={view} column={column} bound={bound} />
              </div>
            ))}
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

// The toolbar's one filter button and its dialog (decisions 6A-10A): the count names the columns filtered
// (a date range once), changes apply at once, and "Clear all filters" keeps the search and sort.
function FiltersDialog<Row>({ view, noun }: { view: TableView<Row>; noun: string }) {
  const content = useRef<HTMLDivElement>(null);
  const filterable = view.columns.filter((c) => c.filter);
  const count = filterable.filter((c) => view.state.filters[c.id] !== undefined).length;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-8">
          <ListFilterIcon aria-hidden="true" />
          {count === 0 ? 'Filters' : `${count} ${count === 1 ? 'filter' : 'filters'} applied`}
        </Button>
      </DialogTrigger>
      <DialogContent ref={content} className="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Filter {noun}</DialogTitle>
          <DialogDescription>
            {/* Live, so the effect of each change is heard while the table is behind the dialog (decision 8A). */}
            <span role="status">
              Showing {view.visible.length} of {view.rows.length} {noun}
            </span>
          </DialogDescription>
        </DialogHeader>
        <Accordion type="multiple">
          {filterable.map((c) => (
            <FilterSection key={c.id} view={view} column={c} />
          ))}
        </Accordion>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={count === 0}
            onClick={() => {
              view.clearFilters();
              // The button turns off once nothing is set, which would drop focus out of the dialog.
              content.current?.focus();
            }}
          >
            Clear all filters
            <XIcon aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// `noun` is the plural shown to the user ("jobs"); `note` adds a line such as a load limit; `end` sits at
// the far right of the row, outside the filter group (the Columns button, SOW-0060).
export function TableToolbar<Row>({
  view,
  noun,
  note,
  end,
}: {
  view: TableView<Row>;
  noun: string;
  note?: string;
  end?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <div role="group" aria-label={`Filter ${noun}`} className="flex flex-1 flex-wrap items-center gap-2">
          <DraftInput
            type="search"
            aria-label={`Search ${noun}`}
            placeholder="Search…"
            className="h-8 w-56"
            value={view.state.q}
            onValueChange={view.setQuery}
          />
          {view.columns.some((c) => c.filter) && <FiltersDialog view={view} noun={noun} />}
          {view.filtered && (
            <Button type="button" variant="ghost" size="sm" className="h-8" onClick={view.reset}>
              Reset
              <XIcon aria-hidden="true" />
            </Button>
          )}
        </div>
        {end}
      </div>
      <p className="text-sm text-muted-foreground">
        Showing {view.visible.length} of {view.rows.length} {noun}
        {note ? `. ${note}` : ''}
      </p>
    </div>
  );
}

export function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    // No flex-1 here: on a page that fills the window it would stretch to the bottom (SOW-0063).
    <Empty className="flex-none border">
      <EmptyHeader>
        <EmptyTitle>No rows match your filters</EmptyTitle>
        <EmptyDescription>Change the search or filters, or clear them.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" onClick={onClear}>
          Clear filters
        </Button>
      </EmptyContent>
    </Empty>
  );
}
