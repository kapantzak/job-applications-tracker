// Whether the sidebar is expanded or collapsed to icons, kept in this browser (SOW-0062, decision 8A).
// localStorage, not the upstream shadcn cookie: cookies on 127.0.0.1 ignore the port and would ride along
// on every API request (SOW-0010).

export const SIDEBAR_STORAGE_KEY = 'sidebar';

// Storage can throw (privacy modes, blocked site data); the sidebar then starts expanded.
export function readSidebarOpen(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'collapsed';
  } catch {
    return true;
  }
}

export function storeSidebarOpen(open: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? 'expanded' : 'collapsed');
  } catch {
    // The choice lasts for this visit only.
  }
}
