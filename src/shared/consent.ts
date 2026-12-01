export const STORAGE_DATA_CONSENT_KEY = 'helm_data_collection_consent';
export const CONSENT_POLICY_VERSION = 1;

export type DataCollectionConsentStatus = 'undecided' | 'granted' | 'declined';

export interface DataCollectionConsentScopes {
  activeTabActivity: boolean;
  tabsIndex: boolean;
  historyAndOnboarding: boolean;
}

export interface DataCollectionConsentState {
  status: DataCollectionConsentStatus;
  version: number;
  updatedAt: number | null;
  scopes: DataCollectionConsentScopes;
}

export const DEFAULT_DATA_CONSENT: DataCollectionConsentState = {
  status: 'undecided',
  version: CONSENT_POLICY_VERSION,
  updatedAt: null,
  scopes: {
    activeTabActivity: false,
    tabsIndex: false,
    historyAndOnboarding: false,
  },
};

function createDefaultConsent(): DataCollectionConsentState {
  return {
    status: DEFAULT_DATA_CONSENT.status,
    version: DEFAULT_DATA_CONSENT.version,
    updatedAt: DEFAULT_DATA_CONSENT.updatedAt,
    scopes: { ...DEFAULT_DATA_CONSENT.scopes },
  };
}

/**
 * Normalizes persisted consent state from storage, failing closed to `'undecided'`
 * with all collection scopes disabled if missing, malformed, or outdated.
 */
export function normalizeConsentState(raw: unknown): DataCollectionConsentState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultConsent();
  }

  const candidate = raw as Partial<DataCollectionConsentState>;
  if (candidate.version !== CONSENT_POLICY_VERSION) {
    return createDefaultConsent();
  }

  const updatedAt =
    typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
      ? candidate.updatedAt
      : null;

  if (candidate.status === 'declined') {
    return {
      status: 'declined',
      version: CONSENT_POLICY_VERSION,
      updatedAt,
      scopes: {
        activeTabActivity: false,
        tabsIndex: false,
        historyAndOnboarding: false,
      },
    };
  }

  if (candidate.status === 'granted') {
    const rawScopes =
      candidate.scopes && typeof candidate.scopes === 'object'
        ? (candidate.scopes as Partial<DataCollectionConsentScopes>)
        : {};
    return {
      status: 'granted',
      version: CONSENT_POLICY_VERSION,
      updatedAt,
      scopes: {
        activeTabActivity: rawScopes.activeTabActivity === true,
        tabsIndex: rawScopes.tabsIndex === true,
        historyAndOnboarding: rawScopes.historyAndOnboarding === true,
      },
    };
  }

  return createDefaultConsent();
}

export function hasAffirmativeConsent(state: DataCollectionConsentState): boolean {
  return state.status === 'granted' && state.version === CONSENT_POLICY_VERSION;
}

export function canCollectTabsIndex(state: DataCollectionConsentState): boolean {
  return hasAffirmativeConsent(state) && state.scopes.tabsIndex;
}

export function canCollectActiveTabActivity(state: DataCollectionConsentState): boolean {
  return hasAffirmativeConsent(state) && state.scopes.activeTabActivity;
}

export function canCollectHistoryAndOnboarding(state: DataCollectionConsentState): boolean {
  return hasAffirmativeConsent(state) && state.scopes.historyAndOnboarding;
}

export function createGrantedConsent(
  now: number = Date.now(),
  options?: { includeHistory?: boolean },
): DataCollectionConsentState {
  return {
    status: 'granted',
    version: CONSENT_POLICY_VERSION,
    updatedAt: now,
    scopes: {
      activeTabActivity: true,
      tabsIndex: true,
      historyAndOnboarding: options?.includeHistory ?? false,
    },
  };
}

export function createDeclinedConsent(now: number = Date.now()): DataCollectionConsentState {
  return {
    status: 'declined',
    version: CONSENT_POLICY_VERSION,
    updatedAt: now,
    scopes: {
      activeTabActivity: false,
      tabsIndex: false,
      historyAndOnboarding: false,
    },
  };
}
