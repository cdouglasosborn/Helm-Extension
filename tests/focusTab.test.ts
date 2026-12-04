import { describe, expect, it, vi } from 'vitest';
import { focusOrOpenTab, type FocusTabApis } from '../src/background/focusTab';

describe('focusOrOpenTab', () => {
  it('focuses the live tab window (unminimizing if needed) and activates the tab', async () => {
    const windowsGet = vi.fn().mockResolvedValue({ id: 22, state: 'minimized' });
    const windowsUpdate = vi.fn().mockResolvedValue({});
    const tabsGet = vi.fn().mockResolvedValue({ id: 42, windowId: 22 });
    const tabsUpdate = vi.fn().mockResolvedValue({});
    const tabsQuery = vi.fn();
    const tabsCreate = vi.fn();

    const apis: FocusTabApis = {
      tabs: { get: tabsGet, update: tabsUpdate, query: tabsQuery, create: tabsCreate },
      windows: { get: windowsGet, update: windowsUpdate },
    };

    const result = await focusOrOpenTab(
      { tabId: 42, windowId: 9, url: 'https://linear.app/helm/roadmap' },
      apis,
    );

    expect(result).toEqual({ focused: true, method: 'tab_id' });
    expect(windowsGet).toHaveBeenCalledWith(22);
    expect(windowsUpdate).toHaveBeenCalledWith(22, { focused: true, state: 'normal' });
    expect(tabsUpdate).toHaveBeenCalledWith(42, { active: true });
    expect(tabsQuery).not.toHaveBeenCalled();
    expect(tabsCreate).not.toHaveBeenCalled();
  });

  it('falls back to matching an open tab by URL if tabId was closed', async () => {
    const windowsGet = vi.fn().mockResolvedValue({ id: 5, state: 'normal' });
    const windowsUpdate = vi.fn().mockResolvedValue({});
    const tabsGet = vi.fn().mockRejectedValue(new Error('No tab with id: 42'));
    const tabsUpdate = vi.fn().mockResolvedValue({});
    const tabsQuery = vi.fn().mockResolvedValue([
      { id: 88, windowId: 5, url: 'https://linear.app/helm/roadmap' },
    ]);
    const tabsCreate = vi.fn();

    const apis: FocusTabApis = {
      tabs: { get: tabsGet, update: tabsUpdate, query: tabsQuery, create: tabsCreate },
      windows: { get: windowsGet, update: windowsUpdate },
    };

    const result = await focusOrOpenTab(
      { tabId: 42, windowId: 1, url: 'https://linear.app/helm/roadmap' },
      apis,
    );

    expect(result).toEqual({ focused: true, method: 'url_match' });
    expect(windowsUpdate).toHaveBeenCalledWith(5, { focused: true });
    expect(tabsUpdate).toHaveBeenCalledWith(88, { active: true });
    expect(tabsCreate).not.toHaveBeenCalled();
  });

  it('creates a new active tab for http(s) URLs when no open tab matches, and ignores non-http URLs', async () => {
    const apis: FocusTabApis = {
      tabs: {
        get: vi.fn().mockRejectedValue(new Error('No tab')),
        update: vi.fn(),
        query: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: 99 }),
      },
      windows: {
        get: vi.fn(),
        update: vi.fn(),
      },
    };

    const created = await focusOrOpenTab(
      { tabId: 42, url: 'https://linear.app/helm/roadmap' },
      apis,
    );
    expect(created).toEqual({ focused: true, method: 'url_created' });
    expect(apis.tabs.create).toHaveBeenCalledWith({
      url: 'https://linear.app/helm/roadmap',
      active: true,
    });

    const ignored = await focusOrOpenTab({ tabId: 42, url: 'chrome://settings' }, apis);
    expect(ignored).toEqual({ focused: false, method: 'none' });
  });
});
