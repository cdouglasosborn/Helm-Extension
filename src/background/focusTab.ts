import { getExtensionApi } from '../shared/browserApi';

export interface FocusTabCommandPayload {
  tabId: number;
  windowId?: number;
  url?: string;
}

export interface FocusTabResult {
  focused: boolean;
  method: 'tab_id' | 'url_match' | 'url_created' | 'none';
}

export interface FocusTabApis {
  tabs: Pick<typeof chrome.tabs, 'get' | 'update' | 'query' | 'create'>;
  windows: Pick<typeof chrome.windows, 'get' | 'update'>;
}

async function focusBrowserWindow(windowsApi: FocusTabApis['windows'], windowId: number): Promise<void> {
  try {
    const win = await windowsApi.get(windowId);
    const updateProps: chrome.windows.UpdateInfo =
      win?.state === 'minimized' ? { focused: true, state: 'normal' } : { focused: true };
    await windowsApi.update(windowId, updateProps);
  } catch {
    await windowsApi.update(windowId, { focused: true });
  }
}

/**
 * Focuses an open browser tab by ID (using its live windowId), falling back to
 * matching an open tab by URL or opening the URL if the original tab was closed.
 */
export async function focusOrOpenTab(
  cmd: FocusTabCommandPayload,
  apis?: FocusTabApis,
): Promise<FocusTabResult> {
  const ext = apis ?? getExtensionApi();

  try {
    const liveTab = await ext.tabs.get(cmd.tabId);
    const targetWindowId = typeof liveTab?.windowId === 'number' ? liveTab.windowId : cmd.windowId;
    if (typeof targetWindowId === 'number') {
      await focusBrowserWindow(ext.windows, targetWindowId);
    }
    await ext.tabs.update(cmd.tabId, { active: true });
    return { focused: true, method: 'tab_id' };
  } catch {
    // Tab may have been closed since the last index sync
  }

  if (typeof cmd.url === 'string' && /^https?:\/\//i.test(cmd.url)) {
    try {
      const allTabs = await ext.tabs.query({});
      const matchingTab = allTabs.find(
        (t): t is chrome.tabs.Tab & { id: number } =>
          typeof t.id === 'number' && t.url === cmd.url,
      );
      if (matchingTab) {
        if (typeof matchingTab.windowId === 'number') {
          await focusBrowserWindow(ext.windows, matchingTab.windowId);
        }
        await ext.tabs.update(matchingTab.id, { active: true });
        return { focused: true, method: 'url_match' };
      }

      await ext.tabs.create({ url: cmd.url, active: true });
      return { focused: true, method: 'url_created' };
    } catch {
      // Ignore if browser restricts tab creation
    }
  }

  return { focused: false, method: 'none' };
}
