export const HELM_BRIDGE_BASE_URL = 'http://127.0.0.1:13793';

export type TaskBucket = 'today' | 'tomorrow' | 'backlog';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface BrowserTabEntry {
  tabId: number;
  windowId: number;
  title: string;
  url: string;
  domain: string;
  favIconUrl: string | null;
  active: boolean;
  pinned: boolean;
  lastAccessed: number;
}

export interface BrowserHistoryEntry {
  id: string;
  title: string;
  url: string;
  domain: string;
  visitCount: number;
  lastVisitTime: number;
}

export interface TopWebsiteEntry {
  domain: string;
  title: string;
  sampleUrl: string;
  visitCount: number;
  lastVisitTime: number;
}

export interface DetectedOnboardingTool {
  providerId: string;
  name: string;
  domain: string;
  visitCount: number;
  lastVisitTime: number;
}

export interface ActiveBrowserActivity {
  isChromeActive: boolean;
  url: string | null;
  title: string | null;
  domain: string | null;
  appLabel: string | null;
  isProcrastinating: boolean;
  blockMode: 'none' | 'blocked' | 'two_min' | 'dim' | 'unrestricted' | 'budget';
  dailyBudgetUsedSeconds?: number;
  dailyBudgetRemainingSeconds?: number | null;
  lockdownActive?: boolean;
  updatedAt: number;
}

export interface LinkedInProfileData {
  name: string | null;
  jobTitle: string | null;
  company: string | null;
  location: string | null;
  headline: string | null;
  profileUrl: string | null;
  scrapedAt: string;
}

export type BlockScheduleMode = 'always' | 'scheduled' | 'focus_only' | 'scheduled_or_focus';
export type BlockListMode = 'blocklist' | 'allowlist';

export interface CalmModeConfig {
  youtube: boolean;
  linkedin: boolean;
  x: boolean;
  reddit: boolean;
}

export interface FocusContextSnapshot {
  isActive: boolean;
  title: string | null;
  targetUrl: string | null;
  targetDomain: string | null;
}

export interface ExtensionBlocklistConfig {
  enabled: boolean;
  procrastinationDomains: string[];
  productiveDomains: string[];
  updatedAt: number;
  scheduleMode?: BlockScheduleMode;
  activeDays?: number[];
  activeStartTime?: string;
  activeEndTime?: string;
  listMode?: BlockListMode;
  dailyBudgetMinutes?: number | null;
  lockdownUntilMs?: number | null;
  requireChallenge?: boolean;
  calmMode?: CalmModeConfig;
}

export interface DomainUsageDelta {
  domain: string;
  activeSeconds: number;
  blockedAttempts?: number;
  returnedToHelmCount?: number;
  stuckDetourCount?: number;
}

export type FocusHelmReason = 'steer_back' | 'stuck';

export interface FocusHelmRequestPayload {
  fromBlocker?: boolean;
  domain?: string | null;
  reason?: FocusHelmReason;
}

export interface CreateTaskFromExtensionPayload {
  rawInput: string;
  title: string;
  url: string | null;
  notes: string;
  bucket: TaskBucket;
  plannedDate: string | null;
  durationMinutes: number;
  priority: TaskPriority;
  targetApp: string | null;
}

export type ExtensionCommand =
  | { id: string; type: 'focus_tab'; tabId: number; windowId?: number }
  | { id: string; type: 'open_url'; url: string }
  | { id: string; type: 'close_oauth_tabs'; providerId?: string }
  | { id: string; type: 'sync_full_index' }
  | { id: string; type: 'collect_onboarding_data' }
  | { id: string; type: 'scrape_linkedin' }
  | { id: string; type: 'update_blocklist'; config: ExtensionBlocklistConfig };

export interface SiteAccessOverride {
  mode: 'two_min' | 'dim' | 'unrestricted';
  expiresAt: number;
}
