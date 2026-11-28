import { afterEach, beforeEach } from 'vitest';
import { within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

// jsdom has no layout, and dnd-kit's keyboard sensor moves to the nearest row by its rect. Rows of the
// Columns popover get stacked 32 px boxes in document order; everything else keeps jsdom's zero rect.
const ROW = 32;

export function stubColumnRowRects(): void {
  const original = Element.prototype.getBoundingClientRect;
  beforeEach(() => {
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const dialog = this.closest('[role="dialog"]');
      if (this.tagName !== 'LI' || !dialog) return original.call(this);
      const index = [...dialog.querySelectorAll('li')].indexOf(this as HTMLLIElement);
      return DOMRect.fromRect({ x: 0, y: index * ROW, width: 280, height: ROW - 2 });
    };
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original;
  });
}

type Menu = ReturnType<typeof within>;
type User = ReturnType<typeof userEvent.setup>;

// Keyboard drag: Space picks the column up, each step is one arrow press, Space drops it.
export async function dragColumn(user: User, menu: Menu, label: string, steps: number): Promise<void> {
  menu.getByRole('button', { name: `Reorder ${label}` }).focus();
  await user.keyboard(' ');
  const key = steps < 0 ? '{ArrowUp}' : '{ArrowDown}';
  for (let i = 0; i < Math.abs(steps); i++) await user.keyboard(key);
  await user.keyboard(' ');
}
