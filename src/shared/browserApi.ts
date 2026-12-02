import type {
  ExtensionRuntimeMessage,
  ExtensionRuntimeResponse,
} from './protocol';

/**
 * Cross-browser WebExtension compatibility layer.
 * Supports Chrome, Edge, Brave, Arc, Opera, Vivaldi (Chromium MV3),
 * Firefox (MV3), and Safari (MV3) with zero external dependencies.
 */

export type DetectedBrowserName =
  | 'Chrome'
  | 'Edge'
  | 'Brave'
  | 'Arc'
  | 'Opera'
  | 'Vivaldi'
  | 'Firefox'
  | 'Safari'
  | 'Browser';

/**
 * Returns the WebExtension API root (`browser` on Firefox/Safari when available,
 * falling back to `chrome` on Chromium browsers).
 */
export function getExtensionApi(): typeof chrome {
  const g = globalThis as unknown as { browser?: typeof chrome; chrome?: typeof chrome };
  return g.browser ?? g.chrome ?? chrome;
}

/**
 * Detects the current browser from User-Agent / runtime globals so Helm
 * labels tasks and heartbeats accurately across Chrome, Edge, Brave, Firefox, Safari, etc.
 */
export function detectBrowserName(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  hasBraveGlobal: boolean = typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as { brave?: unknown }).brave),
): DetectedBrowserName {
  if (hasBraveGlobal) return 'Brave';
  const ua = userAgent || '';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return 'Opera';
  if (/Vivaldi\//i.test(ua)) return 'Vivaldi';
  if (/Firefox\//i.test(ua) || /Gecko\/\d+.*Firefox/i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua) && !/Chromium\//i.test(ua) && !/CriOS\//i.test(ua)) {
    return 'Safari';
  }
  if (/Chrome\//i.test(ua) || /Chromium\//i.test(ua)) return 'Chrome';
  return 'Browser';
}

/**
 * Returns a storage area for ephemeral session state.
 * Uses `storage.session` when available (Chrome 102+, Firefox 115+, Safari 16.4+),
 * and gracefully falls back to `storage.local` on older Safari/Firefox builds.
 */
export function getSessionStorage(): chrome.storage.StorageArea {
  const api = getExtensionApi();
  return api.storage.session ?? api.storage.local;
}

/**
 * Checks whether the current browser runtime supports the `history` API
 * (Safari does not implement `chrome.history`).
 */
export function isHistoryApiSupported(): boolean {
  const api = getExtensionApi();
  return Boolean(api.history && typeof api.history.search === 'function');
}

/**
 * Checks whether the optional `history` permission is currently granted.
 * Returns false safely on browsers without `history` or `permissions` support.
 */
export async function hasHistoryPermission(): Promise<boolean> {
  const api = getExtensionApi();
  if (!api.permissions?.contains) {
    return isHistoryApiSupported();
  }
  try {
    const granted = await api.permissions.contains({ permissions: ['history'] });
    return Boolean(granted) && isHistoryApiSupported();
  } catch {
    return false;
  }
}

/**
 * Checks whether the `idle` API is available in the current browser.
 */
export async function queryIdleStateSafe(detectionIntervalInSeconds = 60): Promise<chrome.idle.IdleState> {
  const api = getExtensionApi();
  if (!api.idle?.queryState) {
    return 'active';
  }
  try {
    return await api.idle.queryState(detectionIntervalInSeconds);
  } catch {
    return 'active';
  }
}

/**
 * Creates a repeating alarm with safe minimum period handling across browsers
 * (Chrome 120+ supports 0.5 min; Firefox/Safari enforce >= 1 min).
 */
export async function createRepeatingAlarmSafe(
  name: string,
  periodInMinutes: number,
): Promise<void> {
  const api = getExtensionApi();
  const browser = detectBrowserName();
  const safePeriod =
    browser === 'Firefox' || browser === 'Safari'
      ? Math.max(1, periodInMinutes)
      : periodInMinutes;
  await api.alarms.create(name, { periodInMinutes: safePeriod });
}

/**
 * Creates a repeating alarm only if it is not already registered, preventing
 * service-worker wakeups from resetting existing alarm schedules.
 */
export async function ensureRepeatingAlarmSafe(
  name: string,
  periodInMinutes: number,
): Promise<void> {
  const api = getExtensionApi();
  if (api.alarms?.get) {
    try {
      const existing = await api.alarms.get(name);
      if (existing) return;
    } catch {
      // Fall through and recreate alarm
    }
  }
  await createRepeatingAlarmSafe(name, periodInMinutes);
}

/**
 * Sends a typed runtime message from popup or content scripts to the MV3 service worker.
 * Never throws on context invalidation or closed message ports — returns `{ ok: false }` instead.
 */
export async function sendExtensionMessage<M extends ExtensionRuntimeMessage>(
  message: M,
  api: typeof chrome = getExtensionApi(),
): Promise<ExtensionRuntimeResponse<M['type']>> {
  try {
    const response = (await api.runtime.sendMessage(message)) as
      | ExtensionRuntimeResponse<M['type']>
      | undefined;
    if (response && typeof response === 'object' && 'ok' in response) {
      return response;
    }
    return {
      ok: false,
      desktopReachable: false,
      error: 'No response from Helm background service worker',
    } as ExtensionRuntimeResponse<M['type']>;
  } catch (err) {
    return {
      ok: false,
      desktopReachable: false,
      error: err instanceof Error ? err.message : String(err),
    } as ExtensionRuntimeResponse<M['type']>;
  }
}
