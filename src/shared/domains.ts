import {
  getExtensionAppEnv,
  getOAuthLoopbackPort,
  type ExtensionAppEnv,
} from './appEnv';
import type {
  CalmModeConfig,
  DetectedOnboardingTool,
  ExtensionBlocklistConfig,
  FocusContextSnapshot,
  TopWebsiteEntry,
} from './protocol';

export const DEFAULT_CALM_MODE: CalmModeConfig = {
  youtube: false,
  linkedin: false,
  x: false,
  reddit: false,
};

export const CHALLENGE_PHRASES: readonly string[] = [
  'I am choosing this detour over my planned focus block.',
  'Checking this site right now is worth breaking my flow.',
  'I will return to my Helm plan as soon as I finish here.',
];

export function normalizeBlocklistConfig(
  raw?: Partial<ExtensionBlocklistConfig> | null,
): Required<ExtensionBlocklistConfig> {
  const activeDays =
    Array.isArray(raw?.activeDays) && raw.activeDays.length > 0
      ? Array.from(
          new Set(
            raw.activeDays
              .map((d) => Math.floor(Number(d)))
              .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6),
          ),
        ).sort((a, b) => a - b)
      : [1, 2, 3, 4, 5];

  const scheduleMode =
    raw?.scheduleMode === 'always' ||
    raw?.scheduleMode === 'scheduled' ||
    raw?.scheduleMode === 'focus_only' ||
    raw?.scheduleMode === 'scheduled_or_focus'
      ? raw.scheduleMode
      : 'always';

  const listMode = raw?.listMode === 'allowlist' ? 'allowlist' : 'blocklist';
  const dailyBudgetMinutes =
    typeof raw?.dailyBudgetMinutes === 'number' &&
    Number.isFinite(raw.dailyBudgetMinutes) &&
    raw.dailyBudgetMinutes > 0
      ? Math.min(240, Math.round(raw.dailyBudgetMinutes))
      : null;

  const lockdownUntilMs =
    typeof raw?.lockdownUntilMs === 'number' && Number.isFinite(raw.lockdownUntilMs)
      ? raw.lockdownUntilMs
      : null;

  return {
    enabled: Boolean(raw?.enabled),
    procrastinationDomains: Array.isArray(raw?.procrastinationDomains)
      ? raw.procrastinationDomains
      : [...DEFAULT_PROCRASTINATION_DOMAINS],
    productiveDomains: Array.isArray(raw?.productiveDomains) ? raw.productiveDomains : [],
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : 0,
    scheduleMode,
    activeDays,
    activeStartTime:
      typeof raw?.activeStartTime === 'string' && /^\d{2}:\d{2}$/.test(raw.activeStartTime)
        ? raw.activeStartTime
        : '09:00',
    activeEndTime:
      typeof raw?.activeEndTime === 'string' && /^\d{2}:\d{2}$/.test(raw.activeEndTime)
        ? raw.activeEndTime
        : '17:30',
    listMode,
    dailyBudgetMinutes,
    lockdownUntilMs,
    requireChallenge: Boolean(raw?.requireChallenge),
    calmMode: {
      youtube: Boolean(raw?.calmMode?.youtube),
      linkedin: Boolean(raw?.calmMode?.linkedin),
      x: Boolean(raw?.calmMode?.x),
      reddit: Boolean(raw?.calmMode?.reddit),
    },
  };
}

export interface HistoryLikeItem {
  id?: string;
  url?: string;
  title?: string;
  visitCount?: number;
  lastVisitTime?: number;
}

/**
 * Maps known web app domains to Helm OAuth / integration provider IDs
 * so Onboarding can automatically recommend the tools a user actually uses.
 */
export const ONBOARDING_TOOL_RULES: ReadonlyArray<{
  providerId: string;
  name: string;
  domains: string[];
}> = [
  { providerId: 'google_calendar', name: 'Google Calendar', domains: ['calendar.google.com'] },
  { providerId: 'gmail', name: 'Gmail', domains: ['mail.google.com'] },
  { providerId: 'google_drive', name: 'Google Drive', domains: ['drive.google.com', 'docs.google.com'] },
  { providerId: 'google_tasks', name: 'Google Tasks', domains: ['tasks.google.com'] },
  { providerId: 'slack', name: 'Slack', domains: ['app.slack.com', 'slack.com'] },
  { providerId: 'notion', name: 'Notion', domains: ['notion.so', 'notion.site'] },
  { providerId: 'linear', name: 'Linear', domains: ['linear.app'] },
  { providerId: 'asana', name: 'Asana', domains: ['app.asana.com', 'asana.com'] },
  { providerId: 'trello', name: 'Trello', domains: ['trello.com'] },
  { providerId: 'todoist', name: 'Todoist', domains: ['todoist.com', 'app.todoist.com'] },
  { providerId: 'github', name: 'GitHub', domains: ['github.com'] },
  { providerId: 'jira', name: 'Jira', domains: ['atlassian.net'] },
  { providerId: 'clickup', name: 'ClickUp', domains: ['app.clickup.com', 'clickup.com'] },
  { providerId: 'monday', name: 'Monday.com', domains: ['monday.com'] },
  { providerId: 'airtable', name: 'Airtable', domains: ['airtable.com'] },
  { providerId: 'basecamp', name: 'Basecamp', domains: ['basecamp.com'] },
  { providerId: 'coda', name: 'Coda', domains: ['coda.io'] },
  { providerId: 'dropbox', name: 'Dropbox', domains: ['dropbox.com'] },
  { providerId: 'box', name: 'Box', domains: ['app.box.com', 'box.com'] },
  { providerId: 'hubspot', name: 'HubSpot', domains: ['app.hubspot.com', 'hubspot.com'] },
  { providerId: 'salesforce', name: 'Salesforce', domains: ['salesforce.com', 'force.com'] },
  { providerId: 'pipedrive', name: 'Pipedrive', domains: ['pipedrive.com'] },
  { providerId: 'zoom', name: 'Zoom', domains: ['zoom.us'] },
  { providerId: 'microsoft_teams', name: 'Microsoft Teams', domains: ['teams.microsoft.com'] },
  { providerId: 'outlook_calendar', name: 'Outlook Calendar', domains: ['outlook.live.com', 'outlook.office.com'] },
  { providerId: 'microsoft_to_do', name: 'Microsoft To Do', domains: ['to-do.live.com', 'to-do.office.com'] },
  { providerId: 'microsoft_planner', name: 'Microsoft Planner', domains: ['tasks.office.com', 'planner.cloud.microsoft'] },
  { providerId: 'onedrive', name: 'OneDrive', domains: ['onedrive.live.com'] },
  { providerId: 'sharepoint', name: 'SharePoint', domains: ['sharepoint.com'] },
  { providerId: 'shortcut', name: 'Shortcut', domains: ['app.shortcut.com', 'shortcut.com'] },
  { providerId: 'toggl', name: 'Toggl', domains: ['track.toggl.com', 'toggl.com'] },
  { providerId: 'zapier', name: 'Zapier', domains: ['zapier.com'] },
];

export const DEFAULT_PROCRASTINATION_DOMAINS: readonly string[] = [
  'youtube.com',
  'twitter.com',
  'x.com',
  'reddit.com',
  'instagram.com',
  'tiktok.com',
  'facebook.com',
  'netflix.com',
  'twitch.tv',
  'news.ycombinator.com',
  'buzzfeed.com',
  'dailymail.co.uk',
  'espn.com',
  'bbc.co.uk',
];

const IGNORED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'newtab',
  'extensions',
]);

/**
 * Extracts a clean lowercase hostname without leading `www.`.
 */
export function extractDomain(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || IGNORED_HOSTS.has(host)) return null;
    return host;
  } catch {
    return null;
  }
}

/**
 * Checks whether a hostname matches a rule domain (exact match or subdomain).
 */
export function domainMatchesRule(domain: string | null, ruleDomain: string): boolean {
  if (!domain) return false;
  const d = domain.toLowerCase().replace(/^www\./, '');
  const r = ruleDomain.toLowerCase().replace(/^www\./, '').trim();
  if (!r) return false;
  return d === r || d.endsWith(`.${r}`);
}

/**
 * Checks if a hostname is in a list of blocked/procrastination domains.
 */
export function isDomainInList(domain: string | null, list: readonly string[]): boolean {
  if (!domain) return false;
  return list.some((rule) => domainMatchesRule(domain, rule));
}

/**
 * Matches a full URL against a domain, subdomain, or domain/path rule
 * (e.g. `reddit.com`, `mail.google.com`, `youtube.com/shorts`, `reddit.com/r/all*`).
 */
export function urlMatchesRule(rawUrl: string | null | undefined, rawRule: string): boolean {
  if (!rawUrl) return false;
  const cleanedRule = rawRule
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\*+$/, '');
  if (!cleanedRule) return false;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || IGNORED_HOSTS.has(host)) return false;

  const slashIdx = cleanedRule.indexOf('/');
  if (slashIdx === -1) {
    return domainMatchesRule(host, cleanedRule);
  }
  const ruleHost = cleanedRule.slice(0, slashIdx);
  const rulePath = cleanedRule.slice(slashIdx); // starts with '/'
  if (!domainMatchesRule(host, ruleHost)) return false;

  const actualPath = `${parsed.pathname}${parsed.search}`.toLowerCase();
  if (actualPath === rulePath) return true;
  if (rulePath.endsWith('/')) {
    return actualPath.startsWith(rulePath);
  }
  return actualPath.startsWith(`${rulePath}/`) || actualPath.startsWith(`${rulePath}?`) || actualPath.startsWith(rulePath);
}

/**
 * Evaluates a list of rules that may include `!exception` entries
 * (e.g. `['reddit.com', '!reddit.com/r/typescript']`).
 */
export function isUrlInRuleList(rawUrl: string | null | undefined, rules: readonly string[]): boolean {
  if (!rawUrl || rules.length === 0) return false;
  const exceptions: string[] = [];
  const positives: string[] = [];
  for (const r of rules) {
    const trimmed = r.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('!')) {
      exceptions.push(trimmed.slice(1).trim());
    } else {
      positives.push(trimmed);
    }
  }
  if (exceptions.some((ex) => urlMatchesRule(rawUrl, ex))) {
    return false;
  }
  return positives.some((pos) => urlMatchesRule(rawUrl, pos));
}

export function isLockdownActive(
  config: Pick<ExtensionBlocklistConfig, 'lockdownUntilMs'>,
  nowMs = Date.now(),
): boolean {
  return typeof config.lockdownUntilMs === 'number' && config.lockdownUntilMs > nowMs;
}

function parseHhMmToMinutes(value: string | undefined, fallback: number): number {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return fallback;
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

export function isBlockingWindowActive(
  rawConfig: ExtensionBlocklistConfig,
  focusContext?: FocusContextSnapshot | null,
  nowMs = Date.now(),
): { active: boolean; reason: string | null; lockdownActive: boolean } {
  const config = normalizeBlocklistConfig(rawConfig);
  const lockdownActive = isLockdownActive(config, nowMs);
  if (lockdownActive) {
    return { active: true, reason: "Captain's Lockdown", lockdownActive: true };
  }
  if (!config.enabled) {
    return { active: false, reason: null, lockdownActive: false };
  }
  if (config.scheduleMode === 'always') {
    return { active: true, reason: 'Always on', lockdownActive: false };
  }

  const focusActive = Boolean(focusContext?.isActive);
  const focusReason = focusContext?.title ? `Focus Block: ${focusContext.title}` : 'Focus Block active';

  if (config.scheduleMode === 'focus_only') {
    return focusActive
      ? { active: true, reason: focusReason, lockdownActive: false }
      : { active: false, reason: null, lockdownActive: false };
  }

  const nowDate = new Date(nowMs);
  const day = nowDate.getDay();
  const minutesNow = nowDate.getHours() * 60 + nowDate.getMinutes();
  const startMin = parseHhMmToMinutes(config.activeStartTime, 9 * 60);
  const endMin = parseHhMmToMinutes(config.activeEndTime, 17 * 60 + 30);

  let inScheduledWindow = false;
  if (config.activeDays.includes(day)) {
    if (startMin <= endMin) {
      inScheduledWindow = minutesNow >= startMin && minutesNow < endMin;
    } else {
      // Overnight schedule (e.g., 22:00 -> 06:00)
      inScheduledWindow = minutesNow >= startMin || minutesNow < endMin;
    }
  }

  if (config.scheduleMode === 'scheduled') {
    return inScheduledWindow
      ? {
          active: true,
          reason: `Work hours (${config.activeStartTime}–${config.activeEndTime})`,
          lockdownActive: false,
        }
      : { active: false, reason: null, lockdownActive: false };
  }

  // scheduled_or_focus
  if (focusActive) {
    return { active: true, reason: focusReason, lockdownActive: false };
  }
  if (inScheduledWindow) {
    return {
      active: true,
      reason: `Work hours (${config.activeStartTime}–${config.activeEndTime})`,
      lockdownActive: false,
    };
  }
  return { active: false, reason: null, lockdownActive: false };
}

export function isUrlTargetForBlocking(
  rawUrl: string | null | undefined,
  rawConfig: ExtensionBlocklistConfig,
  focusContext?: FocusContextSnapshot | null,
): boolean {
  const domain = extractDomain(rawUrl);
  if (!domain || !rawUrl || isHelmOAuthCallbackUrl(rawUrl)) return false;
  const config = normalizeBlocklistConfig(rawConfig);

  if (config.listMode === 'allowlist') {
    if (focusContext?.targetDomain && domainMatchesRule(domain, focusContext.targetDomain)) {
      return false;
    }
    if (config.productiveDomains.length > 0 && isUrlInRuleList(rawUrl, config.productiveDomains)) {
      return false;
    }
    return true;
  }

  return isUrlInRuleList(rawUrl, config.procrastinationDomains);
}

export function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Derives a human-friendly app/site label for Helm's activity indicator.
 */
export function deriveAppLabel(domain: string | null, title?: string | null): string | null {
  if (!domain) return title?.trim() || null;
  const matchedTool = ONBOARDING_TOOL_RULES.find((rule) =>
    rule.domains.some((d) => domainMatchesRule(domain, d)),
  );
  if (matchedTool) return matchedTool.name;
  const parts = domain.split('.');
  const primary = parts.length >= 2 ? parts[parts.length - 2]! : parts[0]!;
  return primary.charAt(0).toUpperCase() + primary.slice(1);
}

/**
 * Detects whether a URL is a Helm OAuth completion callback tab that should auto-close.
 */
export function isHelmOAuthCallbackUrl(
  rawUrl: string | null | undefined,
  env: ExtensionAppEnv = getExtensionAppEnv(),
): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    // Direct local loopback callback from Helm's OAuthManager (/callback) or AuthManager (/auth/callback)
    if (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      parsed.port === String(getOAuthLoopbackPort(env)) &&
      (parsed.pathname === '/callback' || parsed.pathname === '/auth/callback')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Scans browser history items and returns Helm integration providers the user actually visits,
 * sorted by visit count descending.
 */
export function detectOnboardingTools(items: readonly HistoryLikeItem[]): DetectedOnboardingTool[] {
  const acc = new Map<string, DetectedOnboardingTool>();

  for (const item of items) {
    const domain = extractDomain(item.url);
    if (!domain) continue;
    const visits = Math.max(1, item.visitCount ?? 1);
    const lastVisit = item.lastVisitTime ?? 0;

    for (const rule of ONBOARDING_TOOL_RULES) {
      if (rule.domains.some((d) => domainMatchesRule(domain, d))) {
        const existing = acc.get(rule.providerId);
        if (existing) {
          existing.visitCount += visits;
          existing.lastVisitTime = Math.max(existing.lastVisitTime, lastVisit);
        } else {
          acc.set(rule.providerId, {
            providerId: rule.providerId,
            name: rule.name,
            domain,
            visitCount: visits,
            lastVisitTime: lastVisit,
          });
        }
        break;
      }
    }
  }

  return Array.from(acc.values()).sort((a, b) => b.visitCount - a.visitCount);
}

/**
 * Aggregates browser history into the user's top N most common websites (default 50).
 */
export function computeTopWebsites(
  items: readonly HistoryLikeItem[],
  limit = 50,
): TopWebsiteEntry[] {
  const byDomain = new Map<string, TopWebsiteEntry>();

  for (const item of items) {
    const domain = extractDomain(item.url);
    if (!domain || !item.url) continue;
    const visits = Math.max(1, item.visitCount ?? 1);
    const lastVisit = item.lastVisitTime ?? 0;
    const cleanTitle = (item.title ?? '').trim() || domain;

    const existing = byDomain.get(domain);
    if (existing) {
      existing.visitCount += visits;
      if (lastVisit > existing.lastVisitTime) {
        existing.lastVisitTime = lastVisit;
        if (cleanTitle.length > 0 && cleanTitle.length <= 80) {
          existing.title = cleanTitle;
        }
      }
    } else {
      byDomain.set(domain, {
        domain,
        title: cleanTitle.slice(0, 80),
        sampleUrl: item.url,
        visitCount: visits,
        lastVisitTime: lastVisit,
      });
    }
  }

  return Array.from(byDomain.values())
    .sort((a, b) => b.visitCount - a.visitCount || b.lastVisitTime - a.lastVisitTime)
    .slice(0, limit);
}
