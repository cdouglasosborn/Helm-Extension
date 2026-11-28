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
  type LinkedInProfileData,
  type SiteAccessOverride,
} from '../shared/protocol';

const STORAGE_BLOCKLIST_KEY = 'helm_blocklist_config';
const STORAGE_OVERRIDES_KEY = 'helm_site_overrides';
const STORAGE_CONNECTED_KEY = 'helm_desktop_connected';
const STORAGE_LINKEDIN_TAB_KEY = 'helm_linkedin_scrape_tab_id';
const STORAGE_DAILY_BUDGET_KEY = 'helm_daily_budget_usage';
const STORAGE_FOCUS_CONTEXT_KEY = 'helm_focus_context';
const STORAGE_USAGE_BUFFER_KEY = 'helm_usage_buffer';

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

let activeTracking: ActiveTrackingTick = {
  domain: null,
  isBlockedTarget: false,
  lastTickMs: Date.now(),
};

async function getBlocklistConfig(): Promise<Required<ExtensionBlocklistConfig>> {
  const stored = await chrome.storage.local.get(STORAGE_BLOCKLIST_KEY);
  const raw = stored[STORAGE_BLOCKLIST_KEY] as ExtensionBlocklistConfig | undefined;
  if (raw && Array.isArray(raw.procrastinationDomains)) {
    return normalizeBlocklistConfig(raw);
  }
  return normalizeBlocklistConfig(DEFAULT_BLOCKLIST);
}

async function getFocusContext(): Promise<FocusContextSnapshot> {
  const stored = await chrome.storage.local.get(STORAGE_FOCUS_CONTEXT_KEY);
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
  await chrome.storage.local.set({ [STORAGE_FOCUS_CONTEXT_KEY]: ctx });
  if (prev.isActive !== ctx.isActive || prev.targetDomain !== ctx.targetDomain) {
    await notifyAllTabsRecheck();
  }
}

async function getDailyBudgetUsage(): Promise<DailyBudgetUsageState> {
  const todayKey = getLocalDateKey();
  const stored = await chrome.storage.local.get(STORAGE_DAILY_BUDGET_KEY);
  const raw = stored[STORAGE_DAILY_BUDGET_KEY] as DailyBudgetUsageState | undefined;
  if (raw && raw.dateKey === todayKey && typeof raw.usedSeconds === 'number') {
    return raw;
  }
  const fresh: DailyBudgetUsageState = { dateKey: todayKey, usedSeconds: 0 };
  await chrome.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: fresh });
  return fresh;
}

async function addDailyBudgetSeconds(deltaSeconds: number): Promise<DailyBudgetUsageState> {
  const current = await getDailyBudgetUsage();
  const next: DailyBudgetUsageState = {
    dateKey: current.dateKey,
    usedSeconds: current.usedSeconds + Math.max(0, Math.round(deltaSeconds)),
  };
  await chrome.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: next });
  return next;
}

async function recordUsageDelta(delta: DomainUsageDelta): Promise<void> {
  const stored = await chrome.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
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
  await chrome.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: buffer });
}

async function flushUsageBuffer(): Promise<void> {
  const stored = await chrome.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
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
    await chrome.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: {} });
  }
}

async function notifyAllTabsRecheck(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (typeof tab.id === 'number' && tab.url && /^https?:\/\//i.test(tab.url)) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: 'RECHECK_BLOCK_STATUS' });
      } catch {
        // Ignore tabs without content script
      }
    }
  }
}

async function saveBlocklistConfig(config: ExtensionBlocklistConfig): Promise<void> {
  const normalized = normalizeBlocklistConfig(config);
  await chrome.storage.local.set({ [STORAGE_BLOCKLIST_KEY]: normalized });
  // Notify all open tabs so blocker overlay and Calm Mode update immediately
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (typeof tab.id === 'number' && tab.url && /^https?:\/\//i.test(tab.url)) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: 'BLOCKLIST_UPDATED', config: normalized });
      } catch {
        // Ignore tabs without content script
      }
    }
  }
}

async function getOverrides(): Promise<Record<string, SiteAccessOverride>> {
  const stored = await chrome.storage.local.get(STORAGE_OVERRIDES_KEY);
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
    await chrome.storage.local.set({ [STORAGE_OVERRIDES_KEY]: pruned });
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
  await chrome.storage.local.set({ [STORAGE_OVERRIDES_KEY]: overrides });
  if (mode === 'two_min') {
    await chrome.alarms.create(`${ALARM_OVERRIDE_CHECK}:${domain}`, {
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
        'X-Helm-Extension-Version': chrome.runtime.getManifest().version,
        ...(options?.headers ?? {}),
      },
    });
    if (!res.ok) {
      await chrome.storage.local.set({ [STORAGE_CONNECTED_KEY]: false });
      return { ok: false };
    }
    await chrome.storage.local.set({ [STORAGE_CONNECTED_KEY]: true });
    const text = await res.text();
    if (!text) return { ok: true };
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    await chrome.storage.local.set({ [STORAGE_CONNECTED_KEY]: false });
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
}> {
  const domain = extractDomain(url);
  const config = await getBlocklistConfig();
  const focusContext = await getFocusContext();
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
  };
}

async function reportCurrentActivity(): Promise<void> {
  try {
    const now = Date.now();
    const idleState = await chrome.idle.queryState(60);
    const lastFocused = await chrome.windows.getLastFocused({ populate: true });
    const isChromeActive = Boolean(lastFocused?.focused) && idleState === 'active';
    const activeTab = lastFocused?.tabs?.find((t) => t.active) ?? null;

    const url = activeTab?.url ?? null;
    const title = activeTab?.title ?? null;

    // Accrue active browsing time since last tick (capped at 60s to avoid sleep jumps)
    const elapsedSec = Math.min(60, Math.max(0, Math.round((now - activeTracking.lastTickMs) / 1000)));
    if (elapsedSec > 0 && activeTracking.domain && isChromeActive) {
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
    activeTracking = {
      domain: isChromeActive ? status.domain : null,
      isBlockedTarget: isChromeActive && status.isProcrastinationSite && status.blockMode !== 'blocked',
      lastTickMs: now,
    };

    const payload: ActiveBrowserActivity = {
      isChromeActive,
      url,
      title,
      domain: status.domain,
      appLabel: deriveAppLabel(status.domain, title),
      isProcrastinating: isChromeActive && status.isProcrastinationSite,
      blockMode: status.blockMode,
      dailyBudgetUsedSeconds: status.dailyBudgetUsedSeconds,
      dailyBudgetRemainingSeconds: status.dailyBudgetRemainingSeconds,
      lockdownActive: status.lockdownActive,
      updatedAt: now,
    };

    if (status.lockdownActive) {
      await chrome.action.setBadgeText({ text: '🔒' });
      await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
    } else if (payload.isProcrastinating) {
      await chrome.action.setBadgeText({ text: '!' });
      await chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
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
  const rawTabs = await chrome.tabs.query({});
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
  if (includeHistory) {
    const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const rawHistory = await chrome.history.search({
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
  const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const rawHistory = await chrome.history.search({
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
}

async function startLinkedInScrape(): Promise<void> {
  // Open LinkedIn /in/me/ which redirects to the signed-in user's profile page
  const tab = await chrome.tabs.create({
    url: 'https://www.linkedin.com/in/me/',
    active: false,
  });
  if (typeof tab.id === 'number') {
    await chrome.storage.session.set({ [STORAGE_LINKEDIN_TAB_KEY]: tab.id });
  }
}

async function closeOAuthTabsAndFocusHelm(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  const oauthTabIds = tabs
    .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number' && isHelmOAuthCallbackUrl(t.url))
    .map((t) => t.id);

  if (oauthTabIds.length > 0) {
    try {
      await chrome.tabs.remove(oauthTabIds);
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
          await chrome.windows.update(cmd.windowId, { focused: true });
        }
        await chrome.tabs.update(cmd.tabId, { active: true });
      } catch {
        // Tab may have been closed
      }
      break;
    }
    case 'open_url': {
      if (/^https?:\/\//i.test(cmd.url)) {
        await chrome.tabs.create({ url: cmd.url, active: true });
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
      await startLinkedInScrape();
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
  const manifest = chrome.runtime.getManifest();
  const res = await bridgeFetch<{
    commands?: ExtensionCommand[];
    blocklist?: ExtensionBlocklistConfig;
    focusContext?: FocusContextSnapshot;
    needsFullSync?: boolean;
  }>('/api/extension/heartbeat', {
    method: 'POST',
    body: JSON.stringify({
      version: manifest.version,
      browserName: 'Chrome',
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
  await chrome.alarms.create(ALARM_HEARTBEAT, { periodInMinutes: 0.5 });
  await chrome.alarms.create(ALARM_INDEX_SYNC, { periodInMinutes: 5 });
  await chrome.alarms.create(ALARM_USAGE_FLUSH, { periodInMinutes: 1 });
}

// ==================== Lifecycle & Event Listeners ====================

chrome.runtime.onInstalled.addListener(async () => {
  await ensureAlarms();
  await sendHeartbeatAndPollCommands();
  await syncTabsAndHistory(true);
  await collectAndSendOnboardingData();
  await reportCurrentActivity();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarms();
  await sendHeartbeatAndPollCommands();
  await syncTabsAndHistory(true);
  await reportCurrentActivity();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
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
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number' && extractDomain(tab.url) === domain) {
        try {
          await chrome.tabs.sendMessage(tab.id, { type: 'RECHECK_BLOCK_STATUS' });
        } catch {
          // Ignore
        }
      }
    }
    await reportCurrentActivity();
  }
});

chrome.tabs.onActivated.addListener(async () => {
  await reportCurrentActivity();
  await sendHeartbeatAndPollCommands();
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Auto-close Helm OAuth callback tabs and return focus to Helm
    if (isHelmOAuthCallbackUrl(tab.url)) {
      await bridgeFetch('/api/extension/focus-helm', { method: 'POST', body: '{}' });
      try {
        await chrome.tabs.remove(tabId);
      } catch {
        // Tab may already be closed
      }
      return;
    }

    await syncTabsAndHistory(false);
    await reportCurrentActivity();
  }
});

chrome.tabs.onRemoved.addListener(async () => {
  await syncTabsAndHistory(false);
});

chrome.windows.onFocusChanged.addListener(async () => {
  await reportCurrentActivity();
  await sendHeartbeatAndPollCommands();
});

chrome.idle.onStateChanged.addListener(async () => {
  await reportCurrentActivity();
});

chrome.history.onVisited.addListener(async (item) => {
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

// ==================== Content Script & Popup Messaging ====================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
          const override = await setOverride(domain, mode);
          await reportCurrentActivity();
          sendResponse({ ok: true, override });
          return;
        }
        case 'FOCUS_HELM': {
          const fromBlocker = Boolean(message.fromBlocker);
          const domain = extractDomain(message.url ?? sender.tab?.url);
          if (fromBlocker && domain) {
            await recordUsageDelta({ domain, activeSeconds: 0, returnedToHelmCount: 1 });
            await flushUsageBuffer();
          }
          const res = await bridgeFetch('/api/extension/focus-helm', {
            method: 'POST',
            body: JSON.stringify({ fromBlocker, domain }),
          });
          if (message.closeTab && typeof sender.tab?.id === 'number') {
            try {
              await chrome.tabs.remove(sender.tab.id);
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
          const stored = await chrome.storage.local.get(STORAGE_CONNECTED_KEY);
          const connected = Boolean(stored[STORAGE_CONNECTED_KEY]);
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          const blockStatus = await getBlockStatusForUrl(activeTab?.url);
          const blocklist = await getBlocklistConfig();
          const calmPlatform = detectCalmPlatform(blockStatus.domain);
          sendResponse({
            ok: true,
            connected,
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
        case 'CHECK_LINKEDIN_SCRAPE_NEEDED': {
          const sess = await chrome.storage.session.get(STORAGE_LINKEDIN_TAB_KEY);
          const targetTabId = sess[STORAGE_LINKEDIN_TAB_KEY] as number | undefined;
          const shouldScrape = typeof targetTabId === 'number' && sender.tab?.id === targetTabId;
          sendResponse({ ok: true, shouldScrape });
          return;
        }
        case 'LINKEDIN_PROFILE_SCRAPED': {
          const profile = message.profile as LinkedInProfileData;
          await bridgeFetch('/api/extension/linkedin-profile', {
            method: 'POST',
            body: JSON.stringify(profile),
          });
          const sess = await chrome.storage.session.get(STORAGE_LINKEDIN_TAB_KEY);
          const targetTabId = sess[STORAGE_LINKEDIN_TAB_KEY] as number | undefined;
          if (typeof targetTabId === 'number' && sender.tab?.id === targetTabId) {
            await chrome.storage.session.remove(STORAGE_LINKEDIN_TAB_KEY);
            try {
              await chrome.tabs.remove(targetTabId);
            } catch {
              // Ignore
            }
          }
          sendResponse({ ok: true });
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
