import { describe, expect, it } from 'vitest';
import {
  canHide,
  defaultLayout,
  displayOrder,
  isDefaultLayout,
  type LayoutSpec,
  moveColumnTo,
  parseLayout,
  pinColumn,
  readStoredLayout,
  regionOf,
  setColumnHidden,
  storeLayout,
} from '../../src/ui/column-layout.js';

const SPEC: LayoutSpec = { ids: ['company', 'title', 'location', 'actions'], alwaysShown: ['actions'] };
const raw = (layout: object) => JSON.stringify(layout);

describe('parseLayout', () => {
  it('returns the default for nothing, bad JSON or a non-object', () => {
    for (const value of [null, '', '{', '42', 'null', '"x"']) expect(parseLayout(value, SPEC)).toEqual(defaultLayout(SPEC));
  });

  it('drops unknown and repeated ids and appends columns the stored order lacks', () => {
    const layout = parseLayout(raw({ order: ['location', 'gone', 'location', 7, 'company'] }), SPEC);
    expect(layout.order).toEqual(['location', 'company', 'title', 'actions']);
  });

  it('never hides an always-shown column', () => {
    expect(parseLayout(raw({ hidden: ['actions', 'title'] }), SPEC).hidden).toEqual(['title']);
  });

  it('shows every column again when the stored layout hides all data columns', () => {
    expect(parseLayout(raw({ hidden: ['company', 'title', 'location'] }), SPEC).hidden).toEqual([]);
  });

  it('keeps a column pinned to one side only, start first', () => {
    const layout = parseLayout(raw({ start: ['title', 'nope'], end: ['title', 'actions'] }), SPEC);
    expect(layout.start).toEqual(['title']);
    expect(layout.end).toEqual(['actions']);
  });
});

describe('layout changes', () => {
  it('shows pinned columns before and after the unpinned ones', () => {
    const layout = { ...defaultLayout(SPEC), start: ['location'], end: ['company'] };
    expect(displayOrder(layout)).toEqual(['location', 'title', 'actions', 'company']);
  });

  it('moves an unpinned column to another unpinned one, keeping the slots of pinned columns', () => {
    const layout = { ...defaultLayout(SPEC), start: ['title'] };
    const moved = moveColumnTo(layout, 'actions', 'company');
    expect(moved.order).toEqual(['actions', 'title', 'company', 'location']);
    expect(displayOrder(moved)).toEqual(['title', 'actions', 'company', 'location']);
    expect(displayOrder(moveColumnTo(layout, 'company', 'actions'))).toEqual(['title', 'location', 'actions', 'company']);
    // Unpinning returns the column to the slot it kept.
    expect(displayOrder(pinColumn(moved, 'title', null))).toEqual(['actions', 'title', 'company', 'location']);
  });

  it('moves inside a pinned list and never across into another region', () => {
    const layout = { ...defaultLayout(SPEC), start: ['title', 'location'], end: ['actions'] };
    expect(moveColumnTo(layout, 'location', 'title').start).toEqual(['location', 'title']);
    expect(moveColumnTo(layout, 'title', 'company')).toBe(layout);
    expect(moveColumnTo(layout, 'company', 'actions')).toBe(layout);
    expect(moveColumnTo(layout, 'company', 'company')).toBe(layout);
    expect(moveColumnTo(layout, 'company', 'gone')).toBe(layout);
  });

  it('names the region a column is in', () => {
    const layout = { ...defaultLayout(SPEC), start: ['title'], end: ['actions'] };
    expect(['title', 'company', 'actions'].map((id) => regionOf(layout, id))).toEqual(['start', 'none', 'end']);
  });

  it('pins next to the unpinned columns and unpins back to the column order', () => {
    let layout = pinColumn(defaultLayout(SPEC), 'actions', 'end');
    layout = pinColumn(layout, 'company', 'end');
    expect(layout.end).toEqual(['company', 'actions']);
    layout = pinColumn(pinColumn(layout, 'location', 'start'), 'title', 'start');
    expect(layout.start).toEqual(['location', 'title']);
    layout = pinColumn(layout, 'company', 'start');
    expect(layout.end).toEqual(['actions']);
    expect(layout.start).toEqual(['location', 'title', 'company']);
    expect(displayOrder(pinColumn(layout, 'title', null))).toEqual(['location', 'company', 'title', 'actions']);
  });

  it('keeps one data column visible and never hides an always-shown one', () => {
    let layout = setColumnHidden(defaultLayout(SPEC), 'company', true, SPEC);
    layout = setColumnHidden(layout, 'title', true, SPEC);
    expect(canHide(layout, 'location', SPEC)).toBe(false);
    expect(setColumnHidden(layout, 'location', true, SPEC)).toBe(layout);
    expect(canHide(layout, 'actions', SPEC)).toBe(false);
    expect(setColumnHidden(layout, 'title', false, SPEC).hidden).toEqual(['company']);
  });

  it('treats only the untouched layout as the default', () => {
    expect(isDefaultLayout(defaultLayout(SPEC), SPEC)).toBe(true);
    expect(isDefaultLayout(moveColumnTo(defaultLayout(SPEC), 'title', 'company'), SPEC)).toBe(false);
    expect(isDefaultLayout(pinColumn(defaultLayout(SPEC), 'title', 'start'), SPEC)).toBe(false);
  });
});

describe('stored layouts', () => {
  it('saves a changed layout and removes the key once it is the default again', () => {
    const changed = setColumnHidden(defaultLayout(SPEC), 'title', true, SPEC);
    storeLayout('table-columns:test', changed, SPEC);
    expect(readStoredLayout('table-columns:test', SPEC)).toEqual(changed);
    storeLayout('table-columns:test', defaultLayout(SPEC), SPEC);
    expect(localStorage.getItem('table-columns:test')).toBeNull();
  });
});
