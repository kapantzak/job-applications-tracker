import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSidebarOpen, SIDEBAR_STORAGE_KEY, storeSidebarOpen } from '../../src/ui/sidebar-state.js';

describe('sidebar state (SOW-0062)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts expanded and reads back a stored choice', () => {
    expect(readSidebarOpen()).toBe(true);
    storeSidebarOpen(false);
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('collapsed');
    expect(readSidebarOpen()).toBe(false);
    storeSidebarOpen(true);
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('expanded');
    expect(readSidebarOpen()).toBe(true);
  });

  it('treats an unknown stored value as expanded', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'half');
    expect(readSidebarOpen()).toBe(true);
  });

  it('keeps working when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readSidebarOpen()).toBe(true);
    expect(() => storeSidebarOpen(false)).not.toThrow();
  });
});
