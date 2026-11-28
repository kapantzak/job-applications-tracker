// Which columns a table shows, in what order, and which stick to an edge (SOW-0060). Pure functions;
// the layout is saved in browser localStorage per table and applies to every profile (decision 7A).

export type PinSide = 'start' | 'end';

export interface ColumnLayout {
  // Every configurable column, in the order unpinned columns show.
  order: string[];
  hidden: string[];
  // Pinned columns show before (start) and after (end) the unpinned ones, in these lists' order.
  start: string[];
  end: string[];
}

export interface LayoutSpec {
  // Configurable columns in their default order.
  ids: readonly string[];
  // Columns that can move and pin but never hide (Actions, decision 5A).
  alwaysShown: readonly string[];
}

export const defaultLayout = (spec: LayoutSpec): ColumnLayout => ({ order: [...spec.ids], hidden: [], start: [], end: [] });

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

export const isDefaultLayout = (layout: ColumnLayout, spec: LayoutSpec): boolean =>
  sameList(layout.order, spec.ids) && layout.hidden.length === 0 && layout.start.length === 0 && layout.end.length === 0;

const hideable = (spec: LayoutSpec) => spec.ids.filter((id) => !spec.alwaysShown.includes(id));

// Known ids only, each once; anything else in storage is dropped.
function knownIds(value: unknown, spec: LayoutSpec): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === 'string' && spec.ids.includes(v)))];
}

// Stored layouts are untrusted: a stale or hand-edited value keeps what still applies, and a column
// added since then shows at the end of the unpinned ones.
export function parseLayout(raw: string | null, spec: LayoutSpec): ColumnLayout {
  if (!raw) return defaultLayout(spec);
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return defaultLayout(spec);
  }
  if (typeof data !== 'object' || data === null) return defaultLayout(spec);
  const stored = data as Record<string, unknown>;
  const order = knownIds(stored.order, spec);
  for (const id of spec.ids) if (!order.includes(id)) order.push(id);
  let hidden = knownIds(stored.hidden, spec).filter((id) => !spec.alwaysShown.includes(id));
  // At least one data column stays visible.
  if (hideable(spec).every((id) => hidden.includes(id))) hidden = [];
  const start = knownIds(stored.start, spec);
  const end = knownIds(stored.end, spec).filter((id) => !start.includes(id));
  return { order, hidden, start, end };
}

export const serializeLayout = (layout: ColumnLayout): string => JSON.stringify(layout);

export const pinSide = (layout: ColumnLayout, id: string): PinSide | null =>
  layout.start.includes(id) ? 'start' : layout.end.includes(id) ? 'end' : null;

// Display order: start-pinned, unpinned, end-pinned (the order TanStack Table renders).
export function displayOrder(layout: ColumnLayout): string[] {
  const unpinned = layout.order.filter((id) => !layout.start.includes(id) && !layout.end.includes(id));
  return [...layout.start, ...unpinned, ...layout.end];
}

// The columns a move can swap with: the same pinned list, or the unpinned columns.
function region(layout: ColumnLayout, id: string): string[] {
  const side = pinSide(layout, id);
  if (side) return layout[side];
  return layout.order.filter((c) => !layout.start.includes(c) && !layout.end.includes(c));
}

// Moves stay inside the column's region; pinning, not moving, crosses into another one.
export function canMove(layout: ColumnLayout, id: string, delta: -1 | 1): boolean {
  const list = region(layout, id);
  const i = list.indexOf(id);
  return i !== -1 && i + delta >= 0 && i + delta < list.length;
}

export function moveColumn(layout: ColumnLayout, id: string, delta: -1 | 1): ColumnLayout {
  if (!canMove(layout, id, delta)) return layout;
  const list = region(layout, id);
  const other = list[list.indexOf(id) + delta]!;
  const swap = (ids: string[]) => ids.map((c) => (c === id ? other : c === other ? id : c));
  const side = pinSide(layout, id);
  if (side) return { ...layout, [side]: swap(layout[side]) };
  return { ...layout, order: swap(layout.order) };
}

// A newly pinned column sits next to the unpinned ones; unpinning returns it to its place in `order`.
export function pinColumn(layout: ColumnLayout, id: string, side: PinSide | null): ColumnLayout {
  const start = layout.start.filter((c) => c !== id);
  const end = layout.end.filter((c) => c !== id);
  if (side === 'start') start.push(id);
  if (side === 'end') end.unshift(id);
  return { ...layout, start, end };
}

export function canHide(layout: ColumnLayout, id: string, spec: LayoutSpec): boolean {
  if (spec.alwaysShown.includes(id) || layout.hidden.includes(id)) return false;
  return hideable(spec).some((c) => c !== id && !layout.hidden.includes(c));
}

export function setColumnHidden(layout: ColumnLayout, id: string, hidden: boolean, spec: LayoutSpec): ColumnLayout {
  if (!hidden) return layout.hidden.includes(id) ? { ...layout, hidden: layout.hidden.filter((c) => c !== id) } : layout;
  return canHide(layout, id, spec) ? { ...layout, hidden: [...layout.hidden, id] } : layout;
}

// Storage can be missing or throw (private windows, blocked site data); the layout then lasts only the visit.
export function readStoredLayout(key: string, spec: LayoutSpec): ColumnLayout {
  try {
    return parseLayout(window.localStorage.getItem(key), spec);
  } catch {
    return defaultLayout(spec);
  }
}

export function storeLayout(key: string, layout: ColumnLayout, spec: LayoutSpec): void {
  try {
    if (isDefaultLayout(layout, spec)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, serializeLayout(layout));
  } catch {
    // Not saved; see readStoredLayout.
  }
}
