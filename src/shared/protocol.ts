import { getBridgeBaseUrl } from './appEnv';
import type { DataCollectionConsentState } from './consent';

export type {
  DataCollectionConsentScopes,
  DataCollectionConsentState,
  DataCollectionConsentStatus,
} from './consent';

export const HELM_BRIDGE_BASE_URL = getBridgeBaseUrl();
export const HELM_BRIDGE_TIMEOUT_MS = 3000;
export const HELM_DESKTOP_OFFLINE_MESSAGE = 'Helm Desktop not running';

export type TaskBucket = 'today' | 'tomorrow' | 'backlog';
export type TaskPriority = 'low' | 'medium' | 'high';
export type BridgeFailureReason = 'timeout' | 'unreachable' | 'http_error' | 'invalid_json';

export type BridgeFetchResult<T = unknown> =
  | { ok: true; status: number; data?: T }
  | { ok: false; status?: number; reason: BridgeFailureReason; error?: string };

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
  | { id: string; type: 'focus_tab'; tabId: number; windowId?: number; url?: string }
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

export type ExtensionCalmPlatform = keyof CalmModeConfig;

export interface BlockStatusSnapshot {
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
  calmPlatform: ExtensionCalmPlatform | null;
  isBlockedShortRoute: boolean;
  desktopConnected: boolean;
  focusActive: boolean;
  focusTitle: string | null;
}

export interface PopupActiveTabInfo {
  title: string;
  url: string;
  domain: string | null;
}

export interface PopupStateSnapshot {
  ok: true;
  connected: boolean;
  consent: DataCollectionConsentState;
  browserName: string;
  historySupported: boolean;
  historyGranted: boolean;
  tab: PopupActiveTabInfo | null;
  blockStatus: BlockStatusSnapshot;
  blocklistEnabled: boolean;
  lockdownActive: boolean;
  calmPlatform: ExtensionCalmPlatform | null;
  calmPlatformEnabled: boolean;
}

/**
 * Typed runtime messages sent from popup / content scripts to the MV3 service worker.
 * All 127.0.0.1:13793 bridge HTTP calls must execute exclusively in the service worker
 * in response to these messages (never directly from content scripts or popup pages).
 */
export type ExtensionRuntimeMessage =
  | { type: 'GET_BLOCK_STATUS'; url?: string }
  | { type: 'SET_SITE_OVERRIDE'; url?: string; mode: SiteAccessOverride['mode'] }
  | {
      type: 'FOCUS_HELM';
      closeTab?: boolean;
      fromBlocker?: boolean;
      reason?: FocusHelmReason;
      url?: string;
    }
  | { type: 'CREATE_TASK'; payload: CreateTaskFromExtensionPayload }
  | { type: 'GET_DATA_CONSENT' }
  | { type: 'SET_DATA_CONSENT'; decision: 'granted' | 'declined'; includeHistory?: boolean }
  | { type: 'GET_POPUP_STATE' }
  | { type: 'HISTORY_PERMISSION_GRANTED' }
  | { type: 'TOGGLE_BLOCK_DOMAIN'; domain: string }
  | { type: 'TOGGLE_CALM_PLATFORM'; platform: ExtensionCalmPlatform };

export interface ExtensionRuntimeResponseMap {
  GET_BLOCK_STATUS: ({ ok: true } & BlockStatusSnapshot) | { ok: false; error?: string };
  SET_SITE_OVERRIDE: { ok: true; override: SiteAccessOverride } | { ok: false; error?: string };
  FOCUS_HELM:
    | { ok: true; desktopReachable: true }
    | { ok: false; desktopReachable: false; reason?: BridgeFailureReason; error?: string };
  CREATE_TASK:
    | { ok: true; desktopReachable: true; data?: unknown }
    | { ok: false; desktopReachable: false; reason?: BridgeFailureReason; error?: string };
  GET_DATA_CONSENT:
    | {
        ok: true;
        consent: DataCollectionConsentState;
        historySupported: boolean;
        historyGranted: boolean;
      }
    | { ok: false; error?: string };
  SET_DATA_CONSENT:
    | { ok: true; consent: DataCollectionConsentState; historyGranted: boolean }
    | { ok: false; error?: string };
  GET_POPUP_STATE: PopupStateSnapshot | { ok: false; error?: string };
  HISTORY_PERMISSION_GRANTED:
    | { ok: true; consent: DataCollectionConsentState; historyGranted: boolean }
    | { ok: false; error?: string };
  TOGGLE_BLOCK_DOMAIN:
    | { ok: true; blocked: boolean; syncedToDesktop: boolean }
    | { ok: false; error?: string };
  TOGGLE_CALM_PLATFORM:
    | { ok: true; enabled: boolean; syncedToDesktop: boolean }
    | { ok: false; error?: string };
}

export type ExtensionRuntimeResponse<T extends ExtensionRuntimeMessage['type']> =
  ExtensionRuntimeResponseMap[T];

/**
 * Typed messages pushed from the MV3 service worker to tab content scripts.
 */
export type ExtensionTabMessage =
  | { type: 'RECHECK_BLOCK_STATUS' }
  | { type: 'BLOCKLIST_UPDATED'; config: ExtensionBlocklistConfig };
