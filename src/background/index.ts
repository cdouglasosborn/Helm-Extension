import {
  createRepeatingAlarmSafe,
  detectBrowserName,
  getExtensionApi,
  getSessionStorage,
  hasHistoryPermission,
  isHistoryApiSupported,
  queryIdleStateSafe,
} from '../shared/browserApi';
import {
  CHALLENGE_PHRASES,
  computeTopWebsites,
  DEFAULT_PROCRASTINATION_DOMAINS,
  deriveAppLabel,
  detectOnboardingTools,
  extractDomain,
  getLocalDateKey,
  isBlockingWindowActive,
  isDomainInList,
  isHelmOAuthCallbackUrl,
  isLockdownActive,
  isUrlTargetForBlocking,
  normalizeBlocklistConfig,
} from '../shared/domains';
import {
  detectCalmPlatform,
  getCalmModeCssForUrl,
  type CalmPlatform,
} from '../shared/calmMode';
import {
  HELM_BRIDGE_BASE_URL,
  type ActiveBrowserActivity,
  type BrowserHistoryEntry,
  type BrowserTabEntry,
  type CreateTaskFromExtensionPayload,
  type DomainUsageDelta,
  type ExtensionBlocklistConfig,
  type ExtensionCommand,
  type FocusContextSnapshot,
  type FocusHelmReason,
  type FocusHelmRequestPayload,
  type SiteAccessOverride,
} from '../shared/protocol';

const ext = getExtensionApi();

const STORAGE_BLOCKLIST_KEY = 'helm_blocklist_config';
const STORAGE_OVERRIDES_KEY = 'helm_site_overrides';
const STORAGE_CONNECTED_KEY = 'helm_desktop_connected';
const STORAGE_DAILY_BUDGET_KEY = 'helm_daily_budget_usage';
const STORAGE_FOCUS_CONTEXT_KEY = 'helm_focus_context';
const STORAGE_USAGE_BUFFER_KEY = 'helm_usage_buffer';
const STORAGE_ACTIVE_TRACKING_KEY = 'helm_active_tracking_tick';

const ALARM_HEARTBEAT = 'helm_heartbeat';
const ALARM_INDEX_SYNC = 'helm_index_sync';
const ALARM_OVERRIDE_CHECK = 'helm_override_check';
const ALARM_USAGE_FLUSH = 'helm_usage_flush';

const DEFAULT_BLOCKLIST: ExtensionBlocklistConfig = normalizeBlocklistConfig({
  enabled: false,
  procrastinationDomains: [...DEFAULT_PROCRASTINATION_DOMAINS],
  productiveDomains: [],
  updatedAt: 0,
});

interface DailyBudgetUsageState {
  dateKey: string;
  usedSeconds: number;
}

interface ActiveTrackingTick {
  domain: string | null;
  isBlockedTarget: boolean;
  lastTickMs: number;
}

let historyListenerAttached = false;

async function getActiveTracking(): Promise<ActiveTrackingTick> {
  const session = getSessionStorage();
  const stored = await session.get(STORAGE_ACTIVE_TRACKING_KEY);
  const raw = stored[STORAGE_ACTIVE_TRACKING_KEY] as ActiveTrackingTick | undefined;
  if (raw && typeof raw.lastTickMs === 'number') {
    return raw;
  }
  return {
    domain: null,
    isBlockedTarget: false,
    lastTickMs: Date.now(),
  };
}

async function saveActiveTracking(tick: ActiveTrackingTick): Promise<void> {
  const session = getSessionStorage();
  await session.set({ [STORAGE_ACTIVE_TRACKING_KEY]: tick });
}

async function getBlocklistConfig(): Promise<Required<ExtensionBlocklistConfig>> {
  const stored = await ext.storage.local.get(STORAGE_BLOCKLIST_KEY);
  const raw = stored[STORAGE_BLOCKLIST_KEY] as ExtensionBlocklistConfig | undefined;
  if (raw && Array.isArray(raw.procrastinationDomains)) {
    return normalizeBlocklistConfig(raw);
  }
  return normalizeBlocklistConfig(DEFAULT_BLOCKLIST);
}

async function getFocusContext(): Promise<FocusContextSnapshot> {
  const stored = await ext.storage.local.get(STORAGE_FOCUS_CONTEXT_KEY);
  const raw = stored[STORAGE_FOCUS_CONTEXT_KEY] as FocusContextSnapshot | undefined;
  return (
    raw ?? {
      isActive: false,
      title: null,
      targetUrl: null,
      targetDomain: null,
    }
  );
}

async function saveFocusContext(ctx: FocusContextSnapshot): Promise<void> {
  const prev = await getFocusContext();
  await ext.storage.local.set({ [STORAGE_FOCUS_CONTEXT_KEY]: ctx });
  if (prev.isActive !== ctx.isActive || prev.targetDomain !== ctx.targetDomain) {
    await notifyAllTabsRecheck();
  }
}

async function getDailyBudgetUsage(): Promise<DailyBudgetUsageState> {
  const todayKey = getLocalDateKey();
  const stored = await ext.storage.local.get(STORAGE_DAILY_BUDGET_KEY);
  const raw = stored[STORAGE_DAILY_BUDGET_KEY] as DailyBudgetUsageState | undefined;
  if (raw && raw.dateKey === todayKey && typeof raw.usedSeconds === 'number') {
    return raw;
  }
  const fresh: DailyBudgetUsageState = { dateKey: todayKey, usedSeconds: 0 };
  await ext.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: fresh });
  return fresh;
}

async function addDailyBudgetSeconds(deltaSeconds: number): Promise<DailyBudgetUsageState> {
  const current = await getDailyBudgetUsage();
  const next: DailyBudgetUsageState = {
    dateKey: current.dateKey,
    usedSeconds: current.usedSeconds + Math.max(0, Math.round(deltaSeconds)),
  };
  await ext.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: next });
  return next;
}

async function isDesktopConnected(): Promise<boolean> {
  const stored = await ext.storage.local.get(STORAGE_CONNECTED_KEY);
  return Boolean(stored[STORAGE_CONNECTED_KEY]);
}

async function setDesktopConnected(connected: boolean): Promise<void> {
  const prev = await isDesktopConnected();
  if (prev === connected) return;
  await ext.storage.local.set({ [STORAGE_CONNECTED_KEY]: connected });
  await notifyAllTabsRecheck();
}

async function recordUsageDelta(delta: DomainUsageDelta): Promise<void> {
  const stored = await ext.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
  const buffer = (stored[STORAGE_USAGE_BUFFER_KEY] as Record<string, DomainUsageDelta> | undefined) ?? {};
  const existing = buffer[delta.domain] ?? {
    domain: delta.domain,
    activeSeconds: 0,
    blockedAttempts: 0,
    returnedToHelmCount: 0,
  };
  buffer[delta.domain] = {
    domain: delta.domain,
    activeSeconds: existing.activeSeconds + (delta.activeSeconds || 0),
    blockedAttempts: (existing.blockedAttempts ?? 0) + (delta.blockedAttempts ?? 0),
    returnedToHelmCount: (existing.returnedToHelmCount ?? 0) + (delta.returnedToHelmCount ?? 0),
  };
  await ext.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: buffer });
}

async function flushUsageBuffer(): Promise<void> {
  const stored = await ext.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
  const buffer = (stored[STORAGE_USAGE_BUFFER_KEY] as Record<string, DomainUsageDelta> | undefined) ?? {};
  const entries = Object.values(buffer).filter(
    (e) => e.activeSeconds > 0 || (e.blockedAttempts ?? 0) > 0 || (e.returnedToHelmCount ?? 0) > 0,
  );
  if (entries.length === 0) return;
  const res = await bridgeFetch('/api/extension/usage', {
    method: 'POST',
    body: JSON.stringify({
      dateKey: getLocalDateKey(),
      entries,
    }),
  });
  if (res.ok) {
    await ext.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: {} });
  }
}

async function notifyAllTabsRecheck(): Promise<void> {
  const tabs = await ext.tabs.query({});
  for (const tab of tabs) {
    if (typeof tab.id === 'number' && tab.url && /^https?:\/\//i.test(tab.url)) {
      try {
        await ext.tabs.sendMessage(tab.id, { type: 'RECHECK_BLOCK_STATUS' });
      } catch {
        // Ignore tabs without content script
      }
    }
  }
}

async function saveBlocklistConfig(config: ExtensionBlocklistConfig): Promise<void> {
  const normalized = normalizeBlocklistConfig(config);
  await ext.storage.local.set({ [STORAGE_BLOCKLIST_KEY]: normalized });
  // Notify all open tabs so blocker overlay and Calm Mode update immediately
  const tabs = await ext.tabs.query({});
  for (const tab of tabs) {
    if (typeof tab.id === 'number' && tab.url && /^https?:\/\//i.test(tab.url)) {
      try {
        await ext.tabs.sendMessage(tab.id, { type: 'BLOCKLIST_UPDATED', config: normalized });
      } catch {
        // Ignore tabs without content script
      }
    }
  }
}

async function getOverrides(): Promise<Record<string, SiteAccessOverride>> {
  const stored = await ext.storage.local.get(STORAGE_OVERRIDES_KEY);
  const raw = (stored[STORAGE_OVERRIDES_KEY] as Record<string, SiteAccessOverride> | undefined) ?? {};
  const now = Date.now();
  const pruned: Record<string, SiteAccessOverride> = {};
  let changed = false;
  for (const [domain, override] of Object.entries(raw)) {
    if (override && override.expiresAt > now) {
      pruned[domain] = override;
    } else {
      changed = true;
    }
  }
  if (changed) {
    await ext.storage.local.set({ [STORAGE_OVERRIDES_KEY]: pruned });
  }
  return pruned;
}

async function setOverride(domain: string, mode: 'two_min' | 'dim' | 'unrestricted'): Promise<SiteAccessOverride> {
  const overrides = await getOverrides();
  const durationMs =
    mode === 'two_min'
      ? 2 * 60 * 1000
      : mode === 'dim'
        ? 60 * 60 * 1000
        : 30 * 60 * 1000;
  const entry: SiteAccessOverride = {
    mode,
    expiresAt: Date.now() + durationMs,
  };
  overrides[domain] = entry;
  await ext.storage.local.set({ [STORAGE_OVERRIDES_KEY]: overrides });
  if (mode === 'two_min') {
    await ext.alarms.create(`${ALARM_OVERRIDE_CHECK}:${domain}`, {
      when: entry.expiresAt + 300,
    });
  }
  return entry;
}

async function bridgeFetch<T = unknown>(
  path: string,
  options?: RequestInit,
): Promise<{ ok: boolean; data?: T }> {
  try {
    const res = await fetch(`${HELM_BRIDGE_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Helm-Extension-Version': ext.runtime.getManifest().version,
        ...(options?.headers ?? {}),
      },
    });
    if (!res.ok) {
      await setDesktopConnected(false);
      return { ok: false };
    }
    await setDesktopConnected(true);
    const text = await res.text();
    if (!text) return { ok: true };
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    await setDesktopConnected(false);
    return { ok: false };
  }
}

async function getBlockStatusForUrl(url: string | null | undefined): Promise<{
  domain: string | null;
  isProcrastinationSite: boolean;
  shouldBlock: boolean;
  blockMode: ActiveBrowserActivity['blockMode'];
  overrideExpiresAt: number | null;
  windowReason: string | null;
  lockdownActive: boolean;
  lockdownUntilMs: number | null;
  requireChallenge: boolean;
  challengePhrase: string;
  dailyBudgetMinutes: number | null;
  dailyBudgetUsedSeconds: number;
  dailyBudgetRemainingSeconds: number | null;
  budgetExhausted: boolean;
  calmModeCss: string | null;
  calmPlatform: CalmPlatform | null;
  isBlockedShortRoute: boolean;
  desktopConnected: boolean;
  focusActive: boolean;
  focusTitle: string | null;
}> {
  const domain = extractDomain(url);
  const config = await getBlocklistConfig();
  const focusContext = await getFocusContext();
  const desktopConnected = await isDesktopConnected();
  const focusActive = Boolean(desktopConnected && focusContext.isActive);
  const focusTitle = focusActive ? focusContext.title : null;
  const budgetUsage = await getDailyBudgetUsage();
  const now = Date.now();
  const lockdownActive = isLockdownActive(config, now);
  const challengePhrase =
    CHALLENGE_PHRASES[Math.floor(now / 60_000) % CHALLENGE_PHRASES.length] ?? CHALLENGE_PHRASES[0]!;

  const dailyBudgetTotalSeconds = config.dailyBudgetMinutes ? config.dailyBudgetMinutes * 60 : null;
  const dailyBudgetRemainingSeconds =
    dailyBudgetTotalSeconds !== null
      ? Math.max(0, dailyBudgetTotalSeconds - budgetUsage.usedSeconds)
      : null;
  const budgetExhausted =
    dailyBudgetTotalSeconds !== null && dailyBudgetRemainingSeconds !== null && dailyBudgetRemainingSeconds <= 0;

  const calmMatch = getCalmModeCssForUrl(url, domain, config.calmMode);

  if (!domain) {
    return {
      domain: null,
      isProcrastinationSite: false,
      shouldBlock: false,
      blockMode: 'none',
      overrideExpiresAt: null,
      windowReason: null,
      lockdownActive,
      lockdownUntilMs: lockdownActive ? config.lockdownUntilMs : null,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted,
      calmModeCss: null,
      calmPlatform: null,
      isBlockedShortRoute: false,
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  const isProcrastinationSite = isUrlTargetForBlocking(url, config, focusContext);
  const windowState = isBlockingWindowActive(config, focusContext, now);

  if (!isProcrastinationSite) {
    return {
      domain,
      isProcrastinationSite: false,
      shouldBlock: false,
      blockMode: 'none',
      overrideExpiresAt: null,
      windowReason: windowState.reason,
      lockdownActive,
      lockdownUntilMs: lockdownActive ? config.lockdownUntilMs : null,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted,
      calmModeCss: calmMatch?.css ?? null,
      calmPlatform: calmMatch?.platform ?? null,
      isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  // Captain's Lockdown ignores overrides and daily budget — hard lock!
  if (lockdownActive) {
    return {
      domain,
      isProcrastinationSite: true,
      shouldBlock: true,
      blockMode: 'blocked',
      overrideExpiresAt: null,
      windowReason: windowState.reason,
      lockdownActive: true,
      lockdownUntilMs: config.lockdownUntilMs,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted,
      calmModeCss: calmMatch?.css ?? null,
      calmPlatform: calmMatch?.platform ?? null,
      isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  if (!windowState.active) {
    return {
      domain,
      isProcrastinationSite: true,
      shouldBlock: false,
      blockMode: 'none',
      overrideExpiresAt: null,
      windowReason: null,
      lockdownActive: false,
      lockdownUntilMs: null,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted,
      calmModeCss: calmMatch?.css ?? null,
      calmPlatform: calmMatch?.platform ?? null,
      isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  // Daily budget mode: allow browsing while daily allowance remains
  if (dailyBudgetTotalSeconds !== null && !budgetExhausted) {
    return {
      domain,
      isProcrastinationSite: true,
      shouldBlock: false,
      blockMode: 'budget',
      overrideExpiresAt: null,
      windowReason: windowState.reason,
      lockdownActive: false,
      lockdownUntilMs: null,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted: false,
      calmModeCss: calmMatch?.css ?? null,
      calmPlatform: calmMatch?.platform ?? null,
      isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  const overrides = await getOverrides();
  const activeOverride = overrides[domain];
  if (activeOverride && activeOverride.expiresAt > now) {
    return {
      domain,
      isProcrastinationSite: true,
      shouldBlock: false,
      blockMode: activeOverride.mode,
      overrideExpiresAt: activeOverride.expiresAt,
      windowReason: windowState.reason,
      lockdownActive: false,
      lockdownUntilMs: null,
      requireChallenge: config.requireChallenge,
      challengePhrase,
      dailyBudgetMinutes: config.dailyBudgetMinutes,
      dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
      dailyBudgetRemainingSeconds,
      budgetExhausted,
      calmModeCss: calmMatch?.css ?? null,
      calmPlatform: calmMatch?.platform ?? null,
      isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
      desktopConnected,
      focusActive,
      focusTitle,
    };
  }

  return {
    domain,
    isProcrastinationSite: true,
    shouldBlock: true,
    blockMode: 'blocked',
    overrideExpiresAt: null,
    windowReason: windowState.reason,
    lockdownActive: false,
    lockdownUntilMs: null,
    requireChallenge: config.requireChallenge,
    challengePhrase,
    dailyBudgetMinutes: config.dailyBudgetMinutes,
    dailyBudgetUsedSeconds: budgetUsage.usedSeconds,
    dailyBudgetRemainingSeconds,
    budgetExhausted,
    calmModeCss: calmMatch?.css ?? null,
    calmPlatform: calmMatch?.platform ?? null,
    isBlockedShortRoute: Boolean(calmMatch?.isBlockedShortRoute),
    desktopConnected,
    focusActive,
    focusTitle,
  };
}

async function reportCurrentActivity(): Promise<void> {
  try {
    const now = Date.now();
    const idleState = await queryIdleStateSafe(60);
    const lastFocused = await ext.windows.getLastFocused({ populate: true });
    const isBrowserActive = Boolean(lastFocused?.focused) && idleState === 'active';
    const activeTab = lastFocused?.tabs?.find((t) => t.active) ?? null;

    const url = activeTab?.url ?? null;
    const title = activeTab?.title ?? null;

    // Accrue active browsing time since last tick (capped at 60s to avoid sleep jumps)
    const activeTracking = await getActiveTracking();
    const elapsedSec = Math.min(60, Math.max(0, Math.round((now - activeTracking.lastTickMs) / 1000)));
    if (elapsedSec > 0 && activeTracking.domain && isBrowserActive) {
      await recordUsageDelta({
        domain: activeTracking.domain,
        activeSeconds: elapsedSec,
      });
      if (activeTracking.isBlockedTarget) {
        const config = await getBlocklistConfig();
        if (config.dailyBudgetMinutes && config.dailyBudgetMinutes > 0) {
          const updated = await addDailyBudgetSeconds(elapsedSec);
          if (updated.usedSeconds >= config.dailyBudgetMinutes * 60) {
            await notifyAllTabsRecheck();
          }
        }
      }
    }

    const status = await getBlockStatusForUrl(url);
    await saveActiveTracking({
      domain: isBrowserActive ? status.domain : null,
      isBlockedTarget: isBrowserActive && status.isProcrastinationSite && status.blockMode !== 'blocked',
      lastTickMs: now,
    });

    const payload: ActiveBrowserActivity = {
      isChromeActive: isBrowserActive,
      url,
      title,
      domain: status.domain,
      appLabel: deriveAppLabel(status.domain, title),
      isProcrastinating: isBrowserActive && status.isProcrastinationSite,
      blockMode: status.blockMode,
      dailyBudgetUsedSeconds: status.dailyBudgetUsedSeconds,
      dailyBudgetRemainingSeconds: status.dailyBudgetRemainingSeconds,
      lockdownActive: status.lockdownActive,
      updatedAt: now,
    };

    if (status.lockdownActive) {
      await ext.action.setBadgeText({ text: '🔒' });
      await ext.action.setBadgeBackgroundColor({ color: '#7c3aed' });
    } else if (payload.isProcrastinating) {
      await ext.action.setBadgeText({ text: '!' });
      await ext.action.setBadgeBackgroundColor({ color: '#e11d48' });
    } else {
      await ext.action.setBadgeText({ text: '' });
    }

    await bridgeFetch('/api/extension/activity', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore when no browser window is focused
  }
}

async function syncTabsAndHistory(includeHistory = false): Promise<void> {
  const rawTabs = await ext.tabs.query({});
  const tabs: BrowserTabEntry[] = rawTabs
    .filter((t): t is chrome.tabs.Tab & { id: number; url: string } => typeof t.id === 'number' && typeof t.url === 'string' && /^https?:\/\//i.test(t.url))
    .map((t) => ({
      tabId: t.id,
      windowId: t.windowId,
      title: (t.title ?? t.url).trim(),
      url: t.url,
      domain: extractDomain(t.url) ?? '',
      favIconUrl: t.favIconUrl ?? null,
      active: Boolean(t.active),
      pinned: Boolean(t.pinned),
      lastAccessed: t.lastAccessed ?? Date.now(),
    }));

  let history: BrowserHistoryEntry[] | undefined;
  if (includeHistory && (await hasHistoryPermission())) {
    try {
      const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
      const rawHistory = await ext.history.search({
        text: '',
        startTime: ninetyDaysAgo,
        maxResults: 2000,
      });
      history = rawHistory
        .filter((h): h is chrome.history.HistoryItem & { url: string } => typeof h.url === 'string' && /^https?:\/\//i.test(h.url))
        .map((h) => ({
          id: h.id,
          title: (h.title ?? h.url).trim(),
          url: h.url,
          domain: extractDomain(h.url) ?? '',
          visitCount: h.visitCount ?? 1,
          lastVisitTime: h.lastVisitTime ?? 0,
        }))
        .filter((h) => h.domain.length > 0);
    } catch {
      // History access unavailable or revoked
    }
  }

  await bridgeFetch('/api/extension/index', {
    method: 'POST',
    body: JSON.stringify({
      tabs,
      ...(history ? { history } : {}),
      syncedAt: Date.now(),
    }),
  });
}

async function collectAndSendOnboardingData(): Promise<void> {
  if (!(await hasHistoryPermission())) {
    return;
  }
  try {
    const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const rawHistory = await ext.history.search({
      text: '',
      startTime: ninetyDaysAgo,
      maxResults: 5000,
    });

    const detectedTools = detectOnboardingTools(rawHistory);
    const topWebsites = computeTopWebsites(rawHistory, 50);

    await bridgeFetch('/api/extension/onboarding-data', {
      method: 'POST',
      body: JSON.stringify({
        detectedTools,
        topWebsites,
        collectedAt: Date.now(),
      }),
    });
  } catch {
    // History access unavailable or revoked
  }
}

async function closeOAuthTabsAndFocusHelm(): Promise<void> {
  const tabs = await ext.tabs.query({});
  const oauthTabIds = tabs
    .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number' && isHelmOAuthCallbackUrl(t.url))
    .map((t) => t.id);

  if (oauthTabIds.length > 0) {
    try {
      await ext.tabs.remove(oauthTabIds);
    } catch {
      // Tab may already be closed
    }
  }
  await bridgeFetch('/api/extension/focus-helm', { method: 'POST', body: '{}' });
}

async function executeCommand(cmd: ExtensionCommand): Promise<void> {
  switch (cmd.type) {
    case 'focus_tab': {
      try {
        if (typeof cmd.windowId === 'number') {
          await ext.windows.update(cmd.windowId, { focused: true });
        }
        await ext.tabs.update(cmd.tabId, { active: true });
      } catch {
        // Tab may have been closed
      }
      break;
    }
    case 'open_url': {
      if (/^https?:\/\//i.test(cmd.url)) {
        await ext.tabs.create({ url: cmd.url, active: true });
      }
      break;
    }
    case 'close_oauth_tabs': {
      await closeOAuthTabsAndFocusHelm();
      break;
    }
    case 'sync_full_index': {
      await syncTabsAndHistory(true);
      break;
    }
    case 'collect_onboarding_data': {
      await collectAndSendOnboardingData();
      break;
    }
    case 'scrape_linkedin': {
      // Removed for Chrome Web Store single-purpose & data-minimization compliance.
      // Users configure their role directly inside Helm onboarding.
      break;
    }
    case 'update_blocklist': {
      await saveBlocklistConfig(cmd.config);
      await reportCurrentActivity();
      break;
    }
  }
}

async function sendHeartbeatAndPollCommands(): Promise<void> {
  const manifest = ext.runtime.getManifest();
  const res = await bridgeFetch<{
    commands?: ExtensionCommand[];
    blocklist?: ExtensionBlocklistConfig;
    focusContext?: FocusContextSnapshot;
    needsFullSync?: boolean;
  }>('/api/extension/heartbeat', {
    method: 'POST',
    body: JSON.stringify({
      version: manifest.version,
      browserName: detectBrowserName(),
      timestamp: Date.now(),
    }),
  });

  if (!res.ok || !res.data) return;

  if (res.data.focusContext) {
    await saveFocusContext(res.data.focusContext);
  }

  if (res.data.blocklist) {
    const current = await getBlocklistConfig();
    if (res.data.blocklist.updatedAt > current.updatedAt) {
      await saveBlocklistConfig(res.data.blocklist);
    }
  }

  if (res.data.needsFullSync) {
    await syncTabsAndHistory(true);
    await collectAndSendOnboardingData();
  }

  if (Array.isArray(res.data.commands)) {
    for (const cmd of res.data.commands) {
      await executeCommand(cmd);
    }
  }
}

async function ensureAlarms(): Promise<void> {
  await createRepeatingAlarmSafe(ALARM_HEARTBEAT, 0.5);
  await createRepeatingAlarmSafe(ALARM_INDEX_SYNC, 5);
  await createRepeatingAlarmSafe(ALARM_USAGE_FLUSH, 1);
}

async function attachHistoryListenerIfGranted(): Promise<void> {
  if (historyListenerAttached) return;
  if (!(await hasHistoryPermission())) return;
  if (!ext.history?.onVisited) return;

  historyListenerAttached = true;
  ext.history.onVisited.addListener(async (item) => {
    const domain = extractDomain(item.url);
    if (!domain || !item.url) return;
    await bridgeFetch('/api/extension/history-visit', {
      method: 'POST',
      body: JSON.stringify({
        id: item.id,
        title: (item.title ?? item.url).trim(),
        url: item.url,
        domain,
        visitCount: item.visitCount ?? 1,
        lastVisitTime: item.lastVisitTime ?? Date.now(),
      }),
    });
  });
}

// ==================== Lifecycle & Event Listeners ====================

ext.runtime.onInstalled.addListener(async () => {
  await ensureAlarms();
  await attachHistoryListenerIfGranted();
  await sendHeartbeatAndPollCommands();
  await syncTabsAndHistory(true);
  await collectAndSendOnboardingData();
  await reportCurrentActivity();
});

ext.runtime.onStartup.addListener(async () => {
  await ensureAlarms();
  await attachHistoryListenerIfGranted();
  await sendHeartbeatAndPollCommands();
  await syncTabsAndHistory(true);
  await reportCurrentActivity();
});

// Ensure listener attaches whenever SW wakes up with history already granted
void attachHistoryListenerIfGranted();

if (ext.permissions?.onAdded) {
  ext.permissions.onAdded.addListener(async (added) => {
    if (added.permissions?.includes('history')) {
      await attachHistoryListenerIfGranted();
      await syncTabsAndHistory(true);
      await collectAndSendOnboardingData();
    }
  });
}

ext.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_HEARTBEAT) {
    await sendHeartbeatAndPollCommands();
    await reportCurrentActivity();
    return;
  }
  if (alarm.name === ALARM_INDEX_SYNC) {
    await syncTabsAndHistory(true);
    return;
  }
  if (alarm.name === ALARM_USAGE_FLUSH) {
    await flushUsageBuffer();
    return;
  }
  if (alarm.name.startsWith(`${ALARM_OVERRIDE_CHECK}:`)) {
    const domain = alarm.name.slice(`${ALARM_OVERRIDE_CHECK}:`.length);
    await getOverrides(); // Prunes expired overrides
    const tabs = await ext.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number' && extractDomain(tab.url) === domain) {
        try {
          await ext.tabs.sendMessage(tab.id, { type: 'RECHECK_BLOCK_STATUS' });
        } catch {
          // Ignore
        }
      }
    }
    await reportCurrentActivity();
  }
});

ext.tabs.onActivated.addListener(async () => {
  await reportCurrentActivity();
  await sendHeartbeatAndPollCommands();
});

ext.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Auto-close Helm OAuth callback tabs and return focus to Helm
    if (isHelmOAuthCallbackUrl(tab.url)) {
      await bridgeFetch('/api/extension/focus-helm', { method: 'POST', body: '{}' });
      try {
        await ext.tabs.remove(tabId);
      } catch {
        // Tab may already be closed
      }
      return;
    }

    await syncTabsAndHistory(false);
    await reportCurrentActivity();
  }
});

ext.tabs.onRemoved.addListener(async () => {
  await syncTabsAndHistory(false);
});

ext.windows.onFocusChanged.addListener(async () => {
  await reportCurrentActivity();
  await sendHeartbeatAndPollCommands();
});

if (ext.idle?.onStateChanged) {
  ext.idle.onStateChanged.addListener(async () => {
    await reportCurrentActivity();
  });
}

// ==================== Content Script & Popup Messaging ====================

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'GET_BLOCK_STATUS': {
          const url = typeof message.url === 'string' ? message.url : sender.tab?.url ?? null;
          const status = await getBlockStatusForUrl(url);
          if (status.shouldBlock && status.domain) {
            await recordUsageDelta({ domain: status.domain, activeSeconds: 0, blockedAttempts: 1 });
          }
          sendResponse({ ok: true, ...status });
          return;
        }
        case 'SET_SITE_OVERRIDE': {
          const domain = extractDomain(message.url ?? sender.tab?.url);
          const mode = message.mode as 'two_min' | 'dim' | 'unrestricted';
          const config = await getBlocklistConfig();
          if (isLockdownActive(config)) {
            sendResponse({ ok: false, error: "Captain's Lockdown is active" });
            return;
          }
          if (!domain || !['two_min', 'dim', 'unrestricted'].includes(mode)) {
            sendResponse({ ok: false, error: 'Invalid domain or override mode' });
            return;
          }
          if (mode === 'unrestricted') {
            const [desktopConnected, focusContext] = await Promise.all([
              isDesktopConnected(),
              getFocusContext(),
            ]);
            if (desktopConnected && focusContext.isActive) {
              sendResponse({
                ok: false,
                error: 'Unrestricted access is unavailable during an active Focus Block',
              });
              return;
            }
          }
          const override = await setOverride(domain, mode);
          await reportCurrentActivity();
          sendResponse({ ok: true, override });
          return;
        }
        case 'FOCUS_HELM': {
          const fromBlocker = Boolean(message.fromBlocker);
          const domain = extractDomain(message.url ?? sender.tab?.url);
          const reason: FocusHelmReason | undefined =
            message.reason === 'stuck'
              ? 'stuck'
              : message.reason === 'steer_back'
                ? 'steer_back'
                : undefined;
          if (fromBlocker && domain) {
            await recordUsageDelta({
              domain,
              activeSeconds: 0,
              returnedToHelmCount: 1,
            });
            await flushUsageBuffer();
          }
          const focusPayload: FocusHelmRequestPayload = {
            fromBlocker,
            domain,
            ...(reason ? { reason } : {}),
          };
          const res = await bridgeFetch('/api/extension/focus-helm', {
            method: 'POST',
            body: JSON.stringify(focusPayload),
          });
          if (message.closeTab && typeof sender.tab?.id === 'number') {
            try {
              await ext.tabs.remove(sender.tab.id);
            } catch {
              // Ignore if last tab
            }
          }
          sendResponse({ ok: res.ok });
          return;
        }
        case 'CREATE_TASK': {
          const payload = message.payload as CreateTaskFromExtensionPayload;
          const res = await bridgeFetch('/api/extension/tasks', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          sendResponse({ ok: res.ok, data: res.data });
          return;
        }
        case 'GET_POPUP_STATE': {
          await sendHeartbeatAndPollCommands();
          const stored = await ext.storage.local.get(STORAGE_CONNECTED_KEY);
          const connected = Boolean(stored[STORAGE_CONNECTED_KEY]);
          const [activeTab] = await ext.tabs.query({ active: true, currentWindow: true });
          const blockStatus = await getBlockStatusForUrl(activeTab?.url);
          const blocklist = await getBlocklistConfig();
          const calmPlatform = detectCalmPlatform(blockStatus.domain);
          const browserName = detectBrowserName();
          const historyGranted = await hasHistoryPermission();
          const historySupported =
            browserName !== 'Safari' &&
            (isHistoryApiSupported() || Boolean(ext.permissions?.request));
          sendResponse({
            ok: true,
            connected,
            browserName,
            historySupported,
            historyGranted,
            tab: activeTab
              ? {
                  title: activeTab.title ?? '',
                  url: activeTab.url ?? '',
                  domain: blockStatus.domain,
                }
              : null,
            blockStatus,
            blocklistEnabled: blocklist.enabled,
            lockdownActive: isLockdownActive(blocklist),
            calmPlatform,
            calmPlatformEnabled: calmPlatform ? Boolean(blocklist.calmMode[calmPlatform]) : false,
          });
          return;
        }
        case 'HISTORY_PERMISSION_GRANTED': {
          await attachHistoryListenerIfGranted();
          await syncTabsAndHistory(true);
          await collectAndSendOnboardingData();
          sendResponse({ ok: true });
          return;
        }
        case 'TOGGLE_BLOCK_DOMAIN': {
          const domain = typeof message.domain === 'string' ? message.domain.toLowerCase().trim() : '';
          if (!domain) {
            sendResponse({ ok: false });
            return;
          }
          const config = await getBlocklistConfig();
          const exists = isDomainInList(domain, config.procrastinationDomains);
          if (exists && isLockdownActive(config)) {
            sendResponse({ ok: false, error: "Cannot unblock during Captain's Lockdown" });
            return;
          }
          const nextDomains = exists
            ? config.procrastinationDomains.filter((d) => d.toLowerCase() !== domain)
            : [...config.procrastinationDomains, domain];
          const nextConfig: ExtensionBlocklistConfig = {
            ...config,
            enabled: exists ? config.enabled : true,
            procrastinationDomains: nextDomains,
            updatedAt: Date.now(),
          };
          await saveBlocklistConfig(nextConfig);
          await bridgeFetch('/api/extension/blocklist', {
            method: 'POST',
            body: JSON.stringify(nextConfig),
          });
          sendResponse({ ok: true, blocked: !exists });
          return;
        }
        case 'TOGGLE_CALM_PLATFORM': {
          const platform = message.platform as CalmPlatform | undefined;
          if (!platform || !['youtube', 'linkedin', 'x', 'reddit'].includes(platform)) {
            sendResponse({ ok: false });
            return;
          }
          const config = await getBlocklistConfig();
          const nextEnabled = !config.calmMode[platform];
          const nextConfig: ExtensionBlocklistConfig = {
            ...config,
            calmMode: {
              ...config.calmMode,
              [platform]: nextEnabled,
            },
            updatedAt: Date.now(),
          };
          await saveBlocklistConfig(nextConfig);
          await bridgeFetch('/api/extension/blocklist', {
            method: 'POST',
            body: JSON.stringify(nextConfig),
          });
          sendResponse({ ok: true, enabled: nextEnabled });
          return;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true;
});
