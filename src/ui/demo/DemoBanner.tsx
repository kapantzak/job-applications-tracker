import { INSTALL_URL } from './mode.js';

// Shown on every page of the website demo (SOW-0067, decision 9A), so a refused change is no surprise.
export function DemoBanner() {
  return (
    <aside aria-label="Demo" className="border-b bg-primary/10 px-8 py-2 text-center text-sm">
      Demo with invented data. Changes are not saved.{' '}
      <a className="font-medium underline underline-offset-4" href={INSTALL_URL}>
        Install
      </a>
    </aside>
  );
}
