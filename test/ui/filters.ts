import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

// The toolbar's Filters button (SOW-0063): "Filters", or "<n> filter(s) applied".
export const FILTERS_BUTTON = /^(Filters|\d+ filters? applied)$/;

type User = ReturnType<typeof userEvent.setup>;

const sectionName = (column: string) => new RegExp(`^Filter by ${column}($|:)`);

// Opens the Filters dialog unless it is open, and returns it.
export async function openFilters(user: User) {
  if (!screen.queryByRole('dialog', { name: /^Filter [a-z]+$/ })) {
    await user.click(screen.getByRole('button', { name: FILTERS_BUTTON }));
  }
  return within(await screen.findByRole('dialog', { name: /^Filter [a-z]+$/ }));
}

// The section trigger of one filter; its name carries the current value ("Filter by company: Acme").
export async function filterTrigger(user: User, column: string) {
  const dialog = await openFilters(user);
  return dialog.getByRole('button', { name: sectionName(column) });
}

// Opens one filter's section in the dialog (lower-case column label, e.g. "furthest step") and returns it.
export async function openFilter(user: User, column: string) {
  const trigger = await filterTrigger(user, column);
  if (trigger.getAttribute('aria-expanded') !== 'true') await user.click(trigger);
  const dialog = await openFilters(user);
  return within(dialog.getByRole('region', { name: sectionName(column) }));
}

// One end of a date filter's section.
export async function openDateFilter(user: User, column: string, bound: 'from' | 'to') {
  const section = await openFilter(user, column);
  return within(section.getByRole('group', { name: `Filter by ${column} ${bound}` }));
}

export async function closeFilters(user: User) {
  await user.keyboard('{Escape}');
}
