import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONSENT_POLICY_VERSION,
  DEFAULT_DATA_CONSENT,
  STORAGE_DATA_CONSENT_KEY,
  canCollectActiveTabActivity,
  canCollectHistoryAndOnboarding,
  canCollectTabsIndex,
  createDeclinedConsent,
  createGrantedConsent,
  hasAffirmativeConsent,
  normalizeConsentState,
} from '../src/shared/consent';

type Listener<T extends unknown[] = unknown[]> = (...args: T) => unknown;

function createStorageArea(initial: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initial };
  return {
    store,
    get: vi.fn(async (keys?: string | string[] | Record<string, unknown> | null) => {
      if (keys == null) return { ...store };
      if (typeof keys === 'string') {
        return keys in store ? { [keys]: store[keys] } : {};
      }
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of keys) {
          if (k in store) out[k] = store[k];
        }
        return out;
      }
      const out: Record<string, unknown> = {};
      for (const [k, def] of Object.entries(keys)) {
        out[k] = k in store ? store[k] : def;
      }
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(store, items);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete store[k];
    }),
  };
}

function createEventHub<T extends unknown[] = unknown[]>() {
  const listeners: Listener<T>[] = [];
  return {
    listeners,
    addListener: vi.fn((fn: Listener<T>) => {
      listeners.push(fn);
    }),
    removeListener: vi.fn((fn: Listener<T>) => {
      const idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    }),
    async emit(...args: T): Promise<void> {
      for (const fn of [...listeners]) {
        await fn(...args);
      }
    },
  };
}

interface MockExtensionHarness {
  localStorage: ReturnType<typeof createStorageArea>;
  sessionStorage: ReturnType<typeof createStorageArea>;
  fetchCalls: Array<{ path: string; body: unknown }>;
  historyPermissionGranted: { value: boolean };
  onInstalled: ReturnType<typeof createEventHub<[chrome.runtime.InstalledDetails]>>;
  onStartup: ReturnType<typeof createEventHub<[]>>;
  onAlarm: ReturnType<typeof createEventHub<[chrome.alarms.Alarm]>>;
  onTabActivated: ReturnType<typeof createEventHub<[chrome.tabs.TabActiveInfo]>>;
  onTabUpdated: ReturnType<typeof createEventHub<[number, chrome.tabs.TabChangeInfo, chrome.tabs.Tab]>>;
  onTabRemoved: ReturnType<typeof createEventHub<[number, chrome.tabs.TabRemoveInfo]>>;
  onWindowFocusChanged: ReturnType<typeof createEventHub<[number]>>;
  onPermissionAdded: ReturnType<typeof createEventHub<[chrome.permissions.Permissions]>>;
  onPermissionRemoved: ReturnType<typeof createEventHub<[chrome.permissions.Permissions]>>;
  onHistoryVisited: ReturnType<typeof createEventHub<[chrome.history.HistoryItem]>>;
  sendMessage: (message: Record<string, unknown>, sender?: chrome.runtime.MessageSender) => Promise<Record<string, unknown>>;
  chromeMock: {
    runtime: {
      getManifest: ReturnType<typeof vi.fn>;
      getURL: ReturnType<typeof vi.fn>;
      onInstalled: ReturnType<typeof createEventHub<[chrome.runtime.InstalledDetails]>>;
      onStartup: ReturnType<typeof createEventHub<[]>>;
      onMessage: ReturnType<typeof createEventHub<[unknown, chrome.runtime.MessageSender, (res: unknown) => void]>>;
    };
    storage: {
      local: ReturnType<typeof createStorageArea>;
      session: ReturnType<typeof createStorageArea>;
    };
    alarms: {
      create: ReturnType<typeof vi.fn>;
      onAlarm: ReturnType<typeof createEventHub<[chrome.alarms.Alarm]>>;
    };
    tabs: {
      query: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      remove: ReturnType<typeof vi.fn>;
      sendMessage: ReturnType<typeof vi.fn>;
      onActivated: ReturnType<typeof createEventHub<[chrome.tabs.TabActiveInfo]>>;
      onUpdated: ReturnType<typeof createEventHub<[number, chrome.tabs.TabChangeInfo, chrome.tabs.Tab]>>;
      onRemoved: ReturnType<typeof createEventHub<[number, chrome.tabs.TabRemoveInfo]>>;
    };
    windows: {
      getLastFocused: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      onFocusChanged: ReturnType<typeof createEventHub<[number]>>;
    };
    history: {
      search: ReturnType<typeof vi.fn>;
      onVisited: ReturnType<typeof createEventHub<[chrome.history.HistoryItem]>>;
    };
    permissions: {
      contains: ReturnType<typeof vi.fn>;
      request: ReturnType<typeof vi.fn>;
      remove: ReturnType<typeof vi.fn>;
      onAdded: ReturnType<typeof createEventHub<[chrome.permissions.Permissions]>>;
      onRemoved: ReturnType<typeof createEventHub<[chrome.permissions.Permissions]>>;
    };
    action: {
      setBadgeText: ReturnType<typeof vi.fn>;
      setBadgeBackgroundColor: ReturnType<typeof vi.fn>;
    };
    idle: {
      queryState: ReturnType<typeof vi.fn>;
      onStateChanged: ReturnType<typeof createEventHub<[chrome.idle.IdleState]>>;
    };
  };
}

function createHarness(options?: {
  initialStorage?: Record<string, unknown>;
  historyPermissionGranted?: boolean;
  heartbeatResponse?: Record<string, unknown>;
}): MockExtensionHarness {
  const localStorage = createStorageArea(options?.initialStorage);
  const sessionStorage = createStorageArea();
  const historyPermissionGranted = { value: options?.historyPermissionGranted ?? true };
  const fetchCalls: Array<{ path: string; body: unknown }> = [];

  const onInstalled = createEventHub<[chrome.runtime.InstalledDetails]>();
  const onStartup = createEventHub<[]>();
  const onMessage = createEventHub<[unknown, chrome.runtime.MessageSender, (res: unknown) => void]>();
  const onAlarm = createEventHub<[chrome.alarms.Alarm]>();
  const onTabActivated = createEventHub<[chrome.tabs.TabActiveInfo]>();
  const onTabUpdated = createEventHub<[number, chrome.tabs.TabChangeInfo, chrome.tabs.Tab]>();
  const onTabRemoved = createEventHub<[number, chrome.tabs.TabRemoveInfo]>();
  const onWindowFocusChanged = createEventHub<[number]>();
  const onPermissionAdded = createEventHub<[chrome.permissions.Permissions]>();
  const onPermissionRemoved = createEventHub<[chrome.permissions.Permissions]>();
  const onHistoryVisited = createEventHub<[chrome.history.HistoryItem]>();
  const onIdleChanged = createEventHub<[chrome.idle.IdleState]>();

  const sampleTabs: chrome.tabs.Tab[] = [
    {
      id: 101,
      index: 0,
      windowId: 1,
      highlighted: true,
      active: true,
      pinned: false,
      incognito: false,
      selected: true,
      discarded: false,
      frozen: false,
      autoDiscardable: true,
      groupId: -1,
      title: 'Linear — APO-25',
      url: 'https://linear.app/helm-planner/issue/APO-25',
      lastAccessed: 1_700_000_000_000,
    },
  ];

  const sampleHistory: chrome.history.HistoryItem[] = [
    {
      id: 'h1',
      url: 'https://linear.app/helm-planner/issue/APO-25',
      title: 'Linear',
      visitCount: 24,
      lastVisitTime: 1_700_000_000_000,
    },
    {
      id: 'h2',
      url: 'https://github.com/cdouglasosborn/Helm-Extension',
      title: 'GitHub',
      visitCount: 18,
      lastVisitTime: 1_700_000_000_500,
    },
  ];

  const chromeMock: MockExtensionHarness['chromeMock'] = {
    runtime: {
      getManifest: vi.fn(() => ({ version: '1.0.0' })),
      getURL: vi.fn((p: string) => `chrome-extension://test-id/${p}`),
      onInstalled,
      onStartup,
      onMessage,
    },
    storage: {
      local: localStorage,
      session: sessionStorage,
    },
    alarms: {
      create: vi.fn(async () => undefined),
      onAlarm,
    },
    tabs: {
      query: vi.fn(async () => sampleTabs),
      create: vi.fn(async (createProperties: chrome.tabs.CreateProperties) => ({
        id: 202,
        url: createProperties.url,
      })),
      update: vi.fn(async () => sampleTabs[0]),
      remove: vi.fn(async () => undefined),
      sendMessage: vi.fn(async () => ({ ok: true })),
      onActivated: onTabActivated,
      onUpdated: onTabUpdated,
      onRemoved: onTabRemoved,
    },
    windows: {
      getLastFocused: vi.fn(async () => ({
        focused: true,
        tabs: sampleTabs,
      })),
      update: vi.fn(async () => undefined),
      onFocusChanged: onWindowFocusChanged,
    },
    history: {
      search: vi.fn(async () => sampleHistory),
      onVisited: onHistoryVisited,
    },
    permissions: {
      contains: vi.fn(async () => historyPermissionGranted.value),
      request: vi.fn(async () => {
        historyPermissionGranted.value = true;
        return true;
      }),
      remove: vi.fn(async () => {
        historyPermissionGranted.value = false;
        return true;
      }),
      onAdded: onPermissionAdded,
      onRemoved: onPermissionRemoved,
    },
    action: {
      setBadgeText: vi.fn(async () => undefined),
      setBadgeBackgroundColor: vi.fn(async () => undefined),
    },
    idle: {
      queryState: vi.fn(async () => 'active'),
      onStateChanged: onIdleChanged,
    },
  };

  vi.stubGlobal('chrome', chromeMock);
  vi.stubGlobal('browser', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const pathname = new URL(urlStr).pathname;
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      fetchCalls.push({ path: pathname, body });

      if (pathname === '/api/extension/heartbeat') {
        const payload = options?.heartbeatResponse ?? { commands: [] };
        return new Response(JSON.stringify(payload), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }),
  );

  const sendMessage = (
    message: Record<string, unknown>,
    sender: chrome.runtime.MessageSender = {},
  ): Promise<Record<string, unknown>> =>
    new Promise((resolve) => {
      const listener = onMessage.listeners[0];
      if (!listener) {
        throw new Error('Background onMessage listener was not registered');
      }
      listener(message, sender, (response) => {
        resolve((response ?? {}) as Record<string, unknown>);
      });
    });

  return {
    localStorage,
    sessionStorage,
    fetchCalls,
    historyPermissionGranted,
    onInstalled,
    onStartup,
    onAlarm,
    onTabActivated,
    onTabUpdated,
    onTabRemoved,
    onWindowFocusChanged,
    onPermissionAdded,
    onPermissionRemoved,
    onHistoryVisited,
    sendMessage,
    chromeMock,
  };
}

describe('Consent state helpers (src/shared/consent.ts)', () => {
  it('defaults to undecided with all scopes disabled and fails closed on invalid input', () => {
    expect(DEFAULT_DATA_CONSENT.status).toBe('undecided');
    expect(hasAffirmativeConsent(DEFAULT_DATA_CONSENT)).toBe(false);
    expect(canCollectTabsIndex(DEFAULT_DATA_CONSENT)).toBe(false);
    expect(canCollectActiveTabActivity(DEFAULT_DATA_CONSENT)).toBe(false);
    expect(canCollectHistoryAndOnboarding(DEFAULT_DATA_CONSENT)).toBe(false);

    expect(normalizeConsentState(null)).toEqual(DEFAULT_DATA_CONSENT);
    expect(normalizeConsentState(undefined)).toEqual(DEFAULT_DATA_CONSENT);
    expect(
      normalizeConsentState({
        status: 'granted',
        version: CONSENT_POLICY_VERSION + 1,
        updatedAt: 123,
        scopes: { activeTabActivity: true, tabsIndex: true, historyAndOnboarding: true },
      }),
    ).toEqual(DEFAULT_DATA_CONSENT);
    expect(
      normalizeConsentState({
        status: 'granted',
        version: CONSENT_POLICY_VERSION,
        updatedAt: 123,
        scopes: {},
      }),
    ).toEqual({
      status: 'granted',
      version: CONSENT_POLICY_VERSION,
      updatedAt: 123,
      scopes: {
        activeTabActivity: false,
        tabsIndex: false,
        historyAndOnboarding: false,
      },
    });
  });

  it('constructs granted and declined consent states accurately', () => {
    const grantedWithHistory = createGrantedConsent(1000, { includeHistory: true });
    expect(hasAffirmativeConsent(grantedWithHistory)).toBe(true);
    expect(canCollectTabsIndex(grantedWithHistory)).toBe(true);
    expect(canCollectActiveTabActivity(grantedWithHistory)).toBe(true);
    expect(canCollectHistoryAndOnboarding(grantedWithHistory)).toBe(true);

    const grantedWithoutHistory = createGrantedConsent(2000, { includeHistory: false });
    expect(hasAffirmativeConsent(grantedWithoutHistory)).toBe(true);
    expect(canCollectTabsIndex(grantedWithoutHistory)).toBe(true);
    expect(canCollectActiveTabActivity(grantedWithoutHistory)).toBe(true);
    expect(canCollectHistoryAndOnboarding(grantedWithoutHistory)).toBe(false);

    const declined = createDeclinedConsent(3000);
    expect(declined.status).toBe('declined');
    expect(hasAffirmativeConsent(declined)).toBe(false);
    expect(canCollectTabsIndex(declined)).toBe(false);
    expect(canCollectActiveTabActivity(declined)).toBe(false);
    expect(canCollectHistoryAndOnboarding(declined)).toBe(false);
  });
});

describe('Pre-collection affirmative consent gating in background service worker', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('makes zero chrome.history, /index, /onboarding-data, /activity, or /usage calls on fresh install before consent', async () => {
    const harness = createHarness({
      historyPermissionGranted: true,
      heartbeatResponse: {
        needsFullSync: true,
        commands: [
          { id: 'cmd-1', type: 'sync_full_index' },
          { id: 'cmd-2', type: 'collect_onboarding_data' },
        ],
      },
    });

    await import('../src/background/index');
    await Promise.resolve();

    await harness.onInstalled.emit({ reason: 'install' } as chrome.runtime.InstalledDetails);
    await harness.onStartup.emit();
    await harness.onAlarm.emit({ name: 'helm_heartbeat', scheduledTime: Date.now() });
    await harness.onAlarm.emit({ name: 'helm_index_sync', scheduledTime: Date.now() });
    await harness.onAlarm.emit({ name: 'helm_usage_flush', scheduledTime: Date.now() });
    await harness.onTabActivated.emit({ tabId: 101, windowId: 1 });
    await harness.onTabUpdated.emit(
      101,
      { status: 'complete' },
      { url: 'https://linear.app/helm-planner/issue/APO-25' } as chrome.tabs.Tab,
    );
    await harness.onTabRemoved.emit(101, { windowId: 1, isWindowClosing: false });
    await harness.onWindowFocusChanged.emit(1);
    await harness.onPermissionAdded.emit({ permissions: ['history'] });

    const historyRes = await harness.sendMessage({ type: 'HISTORY_PERMISSION_GRANTED' });
    expect(historyRes.ok).toBe(false);

    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
    expect(harness.chromeMock.history.onVisited.addListener).not.toHaveBeenCalled();
    expect(harness.chromeMock.tabs.create).toHaveBeenCalledWith({
      url: 'chrome-extension://test-id/popup/popup.html?onboarding=1',
    });

    const calledPaths = harness.fetchCalls.map((c) => c.path);
    expect(calledPaths).not.toContain('/api/extension/index');
    expect(calledPaths).not.toContain('/api/extension/onboarding-data');
    expect(calledPaths).not.toContain('/api/extension/history-visit');
    expect(calledPaths).not.toContain('/api/extension/activity');
    expect(calledPaths).not.toContain('/api/extension/usage');
  });

  it('keeps Quick Add, Browser Guard, and Calm Mode functional when the user declines collection', async () => {
    const harness = createHarness({
      initialStorage: {
        helm_blocklist_config: {
          enabled: true,
          procrastinationDomains: ['youtube.com'],
          productiveDomains: [],
          updatedAt: 100,
        },
      },
      historyPermissionGranted: true,
    });

    await import('../src/background/index');

    const declineRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'declined',
    });
    expect(declineRes.ok).toBe(true);
    expect(harness.localStorage.store[STORAGE_DATA_CONSENT_KEY]).toMatchObject({
      status: 'declined',
      scopes: {
        activeTabActivity: false,
        tabsIndex: false,
        historyAndOnboarding: false,
      },
    });
    expect(harness.chromeMock.permissions.remove).toHaveBeenCalledWith({
      permissions: ['history'],
    });

    const blockStatus = await harness.sendMessage({
      type: 'GET_BLOCK_STATUS',
      url: 'https://www.youtube.com/watch?v=123',
    });
    expect(blockStatus.ok).toBe(true);
    expect(blockStatus.shouldBlock).toBe(true);
    expect(blockStatus.blockMode).toBe('blocked');
    // Declining must not accrue usage telemetry
    expect(harness.localStorage.store.helm_usage_buffer ?? {}).toEqual({});

    const toggleBlock = await harness.sendMessage({
      type: 'TOGGLE_BLOCK_DOMAIN',
      domain: 'reddit.com',
    });
    expect(toggleBlock.ok).toBe(true);
    expect(toggleBlock.blocked).toBe(true);

    const toggleCalm = await harness.sendMessage({
      type: 'TOGGLE_CALM_PLATFORM',
      platform: 'youtube',
    });
    expect(toggleCalm.ok).toBe(true);
    expect(toggleCalm.enabled).toBe(true);

    const taskRes = await harness.sendMessage({
      type: 'CREATE_TASK',
      payload: {
        rawInput: 'Review APO-25 ~15m @today',
        title: 'Review APO-25',
        url: 'https://linear.app/helm-planner/issue/APO-25',
        notes: 'Saved from Chrome',
        bucket: 'today',
        plannedDate: '2026-12-01',
        durationMinutes: 15,
        priority: 'medium',
        targetApp: 'Chrome',
      },
    });
    expect(taskRes.ok).toBe(true);

    const focusRes = await harness.sendMessage({
      type: 'FOCUS_HELM',
      fromBlocker: true,
      url: 'https://www.youtube.com/watch?v=123',
    });
    expect(focusRes.ok).toBe(true);
    const focusCall = harness.fetchCalls.find((c) => c.path === '/api/extension/focus-helm');
    expect(focusCall?.body).toEqual({ fromBlocker: true });

    const calledPaths = harness.fetchCalls.map((c) => c.path);
    expect(calledPaths).toContain('/api/extension/tasks');
    expect(calledPaths).not.toContain('/api/extension/index');
    expect(calledPaths).not.toContain('/api/extension/onboarding-data');
    expect(calledPaths).not.toContain('/api/extension/activity');
    expect(calledPaths).not.toContain('/api/extension/usage');
    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
  });

  it('begins tab, activity, history, and onboarding collection only after affirmative consent and stops cleanly when revoked', async () => {
    const harness = createHarness({
      historyPermissionGranted: true,
    });

    await import('../src/background/index');

    expect(harness.fetchCalls).toHaveLength(0);
    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();

    const grantRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'granted',
      includeHistory: true,
    });
    expect(grantRes.ok).toBe(true);
    expect(harness.localStorage.store[STORAGE_DATA_CONSENT_KEY]).toMatchObject({
      status: 'granted',
      scopes: {
        activeTabActivity: true,
        tabsIndex: true,
        historyAndOnboarding: true,
      },
    });

    const grantedPaths = harness.fetchCalls.map((c) => c.path);
    expect(grantedPaths).toContain('/api/extension/index');
    expect(grantedPaths).toContain('/api/extension/onboarding-data');
    expect(grantedPaths).toContain('/api/extension/activity');
    expect(harness.chromeMock.history.search).toHaveBeenCalled();
    expect(harness.chromeMock.history.onVisited.addListener).toHaveBeenCalledTimes(1);

    await harness.onHistoryVisited.emit({
      id: 'h9',
      url: 'https://docs.google.com/document/d/1',
      title: 'Design Doc',
      visitCount: 1,
      lastVisitTime: 1_700_000_100_000,
    });
    expect(harness.fetchCalls.some((c) => c.path === '/api/extension/history-visit')).toBe(true);

    // Revoke consent
    harness.fetchCalls.length = 0;
    harness.chromeMock.history.search.mockClear();

    const revokeRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'declined',
    });
    expect(revokeRes.ok).toBe(true);
    expect(harness.chromeMock.history.onVisited.removeListener).toHaveBeenCalledTimes(1);
    expect(harness.chromeMock.permissions.remove).toHaveBeenCalledWith({
      permissions: ['history'],
    });
    expect(harness.localStorage.store.helm_usage_buffer).toEqual({});

    await harness.onAlarm.emit({ name: 'helm_index_sync', scheduledTime: Date.now() });
    await harness.onAlarm.emit({ name: 'helm_heartbeat', scheduledTime: Date.now() });
    await harness.onHistoryVisited.emit({
      id: 'h10',
      url: 'https://example.com',
      title: 'Example',
      visitCount: 1,
      lastVisitTime: 1_700_000_200_000,
    });

    const postRevokePaths = harness.fetchCalls.map((c) => c.path);
    expect(postRevokePaths).not.toContain('/api/extension/index');
    expect(postRevokePaths).not.toContain('/api/extension/onboarding-data');
    expect(postRevokePaths).not.toContain('/api/extension/activity');
    expect(postRevokePaths).not.toContain('/api/extension/history-visit');
    expect(postRevokePaths).not.toContain('/api/extension/usage');
    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
  });

  it('syncs tabs and activity without reading history or onboarding when includeHistory is false', async () => {
    const harness = createHarness({
      historyPermissionGranted: false,
    });

    await import('../src/background/index');

    const grantRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'granted',
      includeHistory: false,
    });
    expect(grantRes.ok).toBe(true);

    const calledPaths = harness.fetchCalls.map((c) => c.path);
    expect(calledPaths).toContain('/api/extension/index');
    expect(calledPaths).toContain('/api/extension/activity');
    expect(calledPaths).not.toContain('/api/extension/onboarding-data');
    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
  });

  it('upgrades history scope via permissions.onAdded if popup closes mid-prompt and avoids duplicate syncs', async () => {
    const harness = createHarness({
      historyPermissionGranted: false,
    });

    await import('../src/background/index');

    const grantRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'granted',
      includeHistory: false,
    });
    expect(grantRes.ok).toBe(true);
    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
    expect(harness.fetchCalls.some((c) => c.path === '/api/extension/onboarding-data')).toBe(false);

    // Simulate user accepting Chrome's native permission dialog after popup unloaded
    harness.historyPermissionGranted.value = true;
    await harness.onPermissionAdded.emit({ permissions: ['history'] });

    expect(harness.localStorage.store[STORAGE_DATA_CONSENT_KEY]).toMatchObject({
      status: 'granted',
      scopes: {
        activeTabActivity: true,
        tabsIndex: true,
        historyAndOnboarding: true,
      },
    });
    expect(harness.chromeMock.history.onVisited.addListener).toHaveBeenCalledTimes(1);
    expect(harness.chromeMock.history.search).toHaveBeenCalled();
    expect(harness.fetchCalls.filter((c) => c.path === '/api/extension/onboarding-data')).toHaveLength(1);

    // Follow-up message from popup if still open must be idempotent
    const historyRes = await harness.sendMessage({ type: 'HISTORY_PERMISSION_GRANTED' });
    expect(historyRes.ok).toBe(true);
    expect(historyRes.historyGranted).toBe(true);
    expect(harness.fetchCalls.filter((c) => c.path === '/api/extension/onboarding-data')).toHaveLength(1);
  });

  it('keeps history and onboarding blocked if permissions.onAdded fires after user declined consent', async () => {
    const harness = createHarness({
      historyPermissionGranted: false,
    });

    await import('../src/background/index');

    const declineRes = await harness.sendMessage({
      type: 'SET_DATA_CONSENT',
      decision: 'declined',
    });
    expect(declineRes.ok).toBe(true);

    harness.historyPermissionGranted.value = true;
    await harness.onPermissionAdded.emit({ permissions: ['history'] });

    expect(harness.chromeMock.history.search).not.toHaveBeenCalled();
    expect(harness.chromeMock.history.onVisited.addListener).not.toHaveBeenCalled();
    const calledPaths = harness.fetchCalls.map((c) => c.path);
    expect(calledPaths).not.toContain('/api/extension/index');
    expect(calledPaths).not.toContain('/api/extension/onboarding-data');
  });
});

describe('Popup consent disclosure UI (src/popup/popup.html)', () => {
  it('contains prominent local-only disclosure, Allow & Connect button, revocation instructions, and MV3-compliant markup', () => {
    const html = fs.readFileSync(
      path.resolve(__dirname, '../src/popup/popup.html'),
      'utf8',
    );

    expect(html).toContain('id="consent-screen"');
    expect(html).toContain('id="consent-allow-btn"');
    expect(html).toContain('Allow &amp; Connect');
    expect(html).toContain('id="consent-decline-btn"');
    expect(html).toContain('id="consent-revoke-btn"');
    expect(html).toContain('90-day browsing history');
    expect(html).toContain('Browser Guard');
    expect(html).toContain('top 50 visited sites');
    expect(html).toContain('Sent locally only');
    expect(html).toContain('local Helm Desktop app');
    expect(html).not.toMatch(/127\.0\.0\.1|13793/);
    expect(html).toContain('never sold');
    expect(html).toContain('Revoke');

    // MV3 CSP: no inline script bodies or inline DOM event attributes
    const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    expect(scriptTags.length).toBeGreaterThan(0);
    for (const [, attrs, body] of scriptTags) {
      expect(attrs).toMatch(/\bsrc=/i);
      expect(body.trim()).toBe('');
    }
    expect(html).not.toMatch(/\son(?:click|submit|change|input|load)=["']/i);
  });
});
