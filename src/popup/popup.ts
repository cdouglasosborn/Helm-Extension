import { getBridgeBaseUrl, getBridgePort, getExtensionAppEnv } from '../shared/appEnv';
import {
  detectBrowserName,
  getExtensionApi,
  sendExtensionMessage,
} from '../shared/browserApi';
import {
  DEFAULT_DATA_CONSENT,
  normalizeConsentState,
  type DataCollectionConsentState,
} from '../shared/consent';
import {
  HELM_DESKTOP_OFFLINE_MESSAGE,
  type CreateTaskFromExtensionPayload,
  type ExtensionCalmPlatform,
  type TaskBucket,
  type TaskPriority,
} from '../shared/protocol';
import { parseRapidTaskInput } from '../shared/taskParser';

const bridgeHostLabel = getBridgeBaseUrl().replace(/^https?:\/\//, '');

const ext = getExtensionApi();
const isOnboardingPage =
  new URLSearchParams(window.location.search).get('onboarding') === '1';
document.body.classList.toggle('onboarding-page', isOnboardingPage);

let selectedBucket: TaskBucket = 'today';
let selectedDuration = 30;
let selectedPriority: TaskPriority = 'medium';
let currentUrl: string | null = null;
let currentDomain: string | null = null;
let isDomainBlocked = false;
let currentCalmPlatform: ExtensionCalmPlatform | null = null;
let isCalmEnabled = false;
let isLockdownActive = false;
let browserName: string = detectBrowserName();
let consentState: DataCollectionConsentState = DEFAULT_DATA_CONSENT;
let historySupported = false;
let historyGranted = false;

const consentScreenEl = document.getElementById('consent-screen') as HTMLElement;
const consentTitleEl = document.getElementById('consent-title') as HTMLHeadingElement;
const consentStatusPill = document.getElementById('consent-status-pill') as HTMLDivElement;
const consentActionsPrompt = document.getElementById('consent-actions-prompt') as HTMLDivElement;
const consentActionsManage = document.getElementById('consent-actions-manage') as HTMLDivElement;
const consentAllowBtn = document.getElementById('consent-allow-btn') as HTMLButtonElement;
const consentDeclineBtn = document.getElementById('consent-decline-btn') as HTMLButtonElement;
const consentPromptBackBtn = document.getElementById('consent-prompt-back-btn') as HTMLButtonElement;
const consentRevokeBtn = document.getElementById('consent-revoke-btn') as HTMLButtonElement;
const consentBackBtn = document.getElementById('consent-back-btn') as HTMLButtonElement;
const consentFeedbackEl = document.getElementById('consent-feedback') as HTMLDivElement;

const onboardingDoneEl = document.getElementById('onboarding-done') as HTMLElement;
const onboardingDoneTitleEl = document.getElementById('onboarding-done-title') as HTMLHeadingElement;
const onboardingDoneBodyEl = document.getElementById('onboarding-done-body') as HTMLParagraphElement;
const onboardingCloseBtn = document.getElementById('onboarding-close-btn') as HTMLButtonElement;
const onboardingReviewBtn = document.getElementById('onboarding-review-btn') as HTMLButtonElement;

const mainAppEl = document.getElementById('main-app') as HTMLDivElement;
const privacyBarTextEl = document.getElementById('privacy-bar-text') as HTMLSpanElement;
const managePrivacyBtn = document.getElementById('manage-privacy-btn') as HTMLButtonElement;

const taskInput = document.getElementById('task-input') as HTMLInputElement;
const parsedTokensEl = document.getElementById('parsed-tokens') as HTMLDivElement;
const pageChipEl = document.getElementById('page-chip') as HTMLDivElement;
const pageDomainEl = document.getElementById('page-domain') as HTMLSpanElement;
const pageUrlEl = document.getElementById('page-url') as HTMLSpanElement;
const connectionPill = document.getElementById('connection-pill') as HTMLDivElement;
const connectionLabel = document.getElementById('connection-label') as HTMLSpanElement;
const desktopOfflineBanner = document.getElementById('desktop-offline-banner') as HTMLDivElement | null;
const envBadgeEl = document.getElementById('env-badge') as HTMLSpanElement | null;
const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement;
const feedbackEl = document.getElementById('feedback') as HTMLDivElement;
const historyOptInRow = document.getElementById('history-optin-row') as HTMLDivElement;
const enableHistoryBtn = document.getElementById('enable-history-btn') as HTMLButtonElement;
const toggleCalmBtn = document.getElementById('toggle-calm-btn') as HTMLButtonElement;
const toggleBlockBtn = document.getElementById('toggle-block-btn') as HTMLButtonElement;
const openHelmBtn = document.getElementById('open-helm-btn') as HTMLButtonElement;
const form = document.getElementById('task-form') as HTMLFormElement;

function showFeedback(text: string, kind: 'success' | 'error'): void {
  feedbackEl.textContent = text;
  feedbackEl.className = `feedback ${kind}`;
}

function setDesktopConnectedUi(connected: boolean): void {
  connectionPill.className = `status-pill ${connected ? 'connected' : 'disconnected'}`;
  connectionLabel.textContent = connected ? 'Helm Active' : HELM_DESKTOP_OFFLINE_MESSAGE;
  if (desktopOfflineBanner) {
    desktopOfflineBanner.classList.toggle('hidden', connected);
  }
}

function showConsentFeedback(text: string, kind: 'success' | 'error'): void {
  consentFeedbackEl.textContent = text;
  consentFeedbackEl.className = `feedback ${kind}`;
}

function clearConsentFeedback(): void {
  consentFeedbackEl.textContent = '';
  consentFeedbackEl.className = 'feedback hidden';
}

function setConsentButtonsDisabled(disabled: boolean): void {
  consentAllowBtn.disabled = disabled;
  consentDeclineBtn.disabled = disabled;
  consentRevokeBtn.disabled = disabled;
  consentBackBtn.disabled = disabled;
  consentPromptBackBtn.disabled = disabled;
}

function updatePrivacyBar(): void {
  if (consentState.status === 'granted') {
    privacyBarTextEl.textContent = `Local sync: On (${bridgeHostLabel})`;
    managePrivacyBtn.textContent = 'Manage / Revoke';
  } else {
    privacyBarTextEl.textContent = 'Tab & history sync: Off';
    managePrivacyBtn.textContent = 'Review & Enable';
  }

  if (
    consentState.status === 'granted' &&
    historySupported &&
    (!historyGranted || !consentState.scopes.historyAndOnboarding)
  ) {
    historyOptInRow.classList.remove('hidden');
  } else {
    historyOptInRow.classList.add('hidden');
  }
}

function showConsentView(manageMode = false): void {
  clearConsentFeedback();
  consentScreenEl.classList.remove('hidden');
  onboardingDoneEl.classList.add('hidden');
  mainAppEl.classList.add('hidden');

  if (consentState.status === 'granted') {
    consentStatusPill.textContent = consentState.scopes.historyAndOnboarding
      ? 'Currently connected (tabs, active tab & 90-day history)'
      : 'Currently connected (tabs & active tab; history optional)';
    consentStatusPill.className = 'consent-status-pill granted';
    consentStatusPill.classList.remove('hidden');
  } else if (consentState.status === 'declined') {
    consentStatusPill.textContent = 'Currently declined — Quick Add & Browser Guard only';
    consentStatusPill.className = 'consent-status-pill declined';
    consentStatusPill.classList.remove('hidden');
  } else {
    consentStatusPill.className = 'consent-status-pill hidden';
  }

  if (manageMode && consentState.status === 'granted') {
    consentActionsPrompt.classList.add('hidden');
    consentActionsManage.classList.remove('hidden');
    consentBackBtn.classList.toggle('hidden', isOnboardingPage);
  } else {
    consentActionsPrompt.classList.remove('hidden');
    consentActionsManage.classList.add('hidden');
    consentPromptBackBtn.classList.toggle(
      'hidden',
      isOnboardingPage || consentState.status === 'undecided',
    );
  }
  consentTitleEl?.focus();
}

function showOnboardingDoneView(granted: boolean): void {
  consentScreenEl.classList.add('hidden');
  mainAppEl.classList.add('hidden');
  onboardingDoneEl.classList.remove('hidden');

  if (granted) {
    onboardingDoneTitleEl.textContent = 'Connected to Helm Desktop';
    onboardingDoneBodyEl.textContent = historyGranted
      ? `Tab indexing, active tab Browser Guard, and 90-day history search are enabled over ${bridgeHostLabel}. You can revoke consent anytime from the Helm toolbar popup.`
      : `Tab indexing and active tab Browser Guard are enabled over ${bridgeHostLabel}. History remains off unless you enable it later. You can revoke consent anytime from the Helm toolbar popup.`;
  } else {
    onboardingDoneTitleEl.textContent = 'Local-only mode active';
    onboardingDoneBodyEl.textContent =
      'No browsing history, tab lists, or onboarding site data were read or sent. Quick Add, Browser Guard, and Calm Mode still work normally, and you can connect later from the Helm popup.';
  }
  onboardingDoneTitleEl?.focus();
}

function showMainView(): void {
  consentScreenEl.classList.add('hidden');
  onboardingDoneEl.classList.add('hidden');
  mainAppEl.classList.remove('hidden');
  updatePrivacyBar();
  updateBlockButtonLabel();
  updateParsedPreview();
}
function updateParsedPreview(): void {
  const parsed = parseRapidTaskInput(taskInput.value, new Date(), selectedBucket);
  parsedTokensEl.innerHTML = '';
  for (const token of parsed.matchedTokens) {
    const chip = document.createElement('span');
    chip.className = 'token-chip';
    chip.textContent = token;
    parsedTokensEl.appendChild(chip);
  }
}

function setActiveButton(selector: string, dataAttr: string, value: string): void {
  document.querySelectorAll<HTMLButtonElement>(selector).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset[dataAttr] === value);
  });
}

function updateBlockButtonLabel(): void {
  if (!currentDomain) {
    toggleBlockBtn.classList.add('hidden');
  } else {
    toggleBlockBtn.classList.remove('hidden');
    if (isDomainBlocked && isLockdownActive) {
      toggleBlockBtn.textContent = `Locked (${currentDomain})`;
      toggleBlockBtn.disabled = true;
    } else {
      toggleBlockBtn.disabled = false;
      toggleBlockBtn.textContent = isDomainBlocked
        ? `Unblock ${currentDomain}`
        : `Block ${currentDomain}`;
    }
  }

  if (!currentCalmPlatform) {
    toggleCalmBtn.classList.add('hidden');
  } else {
    toggleCalmBtn.classList.remove('hidden');
    toggleCalmBtn.textContent = isCalmEnabled ? 'Calm Mode: ON' : 'Calm Mode: OFF';
  }
}

function renderEnvBadge(): void {
  if (!envBadgeEl) return;
  const env = getExtensionAppEnv();
  if (env === 'production') {
    envBadgeEl.classList.add('hidden');
    return;
  }
  envBadgeEl.textContent = env === 'dev' ? 'DEV' : 'STAGING';
  envBadgeEl.className = `env-badge ${env}`;
  envBadgeEl.title = `Helm Extension ${env === 'dev' ? 'Development' : 'Staging'} build (bridge port ${getBridgePort(env)})`;
}

async function init(): Promise<void> {
  renderEnvBadge();
  const res = await sendExtensionMessage({ type: 'GET_POPUP_STATE' }, ext);
  if (res.ok) {
    setDesktopConnectedUi(Boolean(res.connected));
    if (res.browserName) {
      browserName = res.browserName;
    }

    consentState = normalizeConsentState(res.consent);
    historySupported = Boolean(res.historySupported);
    historyGranted = Boolean(res.historyGranted);

    if (res.tab) {
      currentUrl = res.tab.url || null;
      currentDomain = res.tab.domain || null;
      if (res.tab.title) {
        taskInput.value = res.tab.title;
        taskInput.select();
      }
      if (currentDomain && currentUrl) {
        pageDomainEl.textContent = currentDomain;
        pageUrlEl.textContent = currentUrl;
        pageChipEl.classList.remove('hidden');
      }
    }
    isDomainBlocked = Boolean(res.blockStatus.isProcrastinationSite);
    isLockdownActive = Boolean(res.lockdownActive);
    currentCalmPlatform = res.calmPlatform;
    isCalmEnabled = Boolean(res.calmPlatformEnabled);
    if (isOnboardingPage || consentState.status === 'undecided') {
      showConsentView(consentState.status === 'granted');
    } else {
      showMainView();
    }
  } else {
    setDesktopConnectedUi(false);
    consentState = DEFAULT_DATA_CONSENT;
    updateBlockButtonLabel();
    updateParsedPreview();
    showConsentView(false);
  }
}

consentAllowBtn.addEventListener('click', async () => {
  setConsentButtonsDisabled(true);
  const shouldRequestHistory =
    historySupported && !historyGranted && Boolean(ext.permissions?.request);

  // Request optional history permission synchronously first to preserve the user gesture,
  // and immediately dispatch SET_DATA_CONSENT so consent persists even if the popup closes
  // while the native browser permission dialog is open.
  const historyPermissionPromise: Promise<boolean> = shouldRequestHistory
    ? Promise.resolve(ext.permissions.request({ permissions: ['history'] })).catch(() => false)
    : Promise.resolve(historyGranted);

  const initialConsentPromise = sendExtensionMessage(
    {
      type: 'SET_DATA_CONSENT',
      decision: 'granted',
      includeHistory: historyGranted,
    },
    ext,
  );

  try {
    const [initialRes, includeHistory] = await Promise.all([
      initialConsentPromise,
      historyPermissionPromise,
    ]);
    if (!initialRes.ok) {
      showConsentFeedback('Could not save consent preference. Please try again.', 'error');
      return;
    }

    let finalConsent = normalizeConsentState(initialRes.consent);
    let finalHistoryGranted = Boolean(initialRes.historyGranted);

    if (includeHistory && !finalConsent.scopes.historyAndOnboarding) {
      const historyRes = await sendExtensionMessage({ type: 'HISTORY_PERMISSION_GRANTED' }, ext);
      if (historyRes.ok) {
        finalConsent = normalizeConsentState(historyRes.consent);
        finalHistoryGranted = Boolean(historyRes.historyGranted ?? true);
      }
    }

    consentState = finalConsent;
    historyGranted = finalHistoryGranted;
    if (isOnboardingPage) {
      showOnboardingDoneView(true);
    } else {
      showMainView();
      showFeedback(`Connected to Helm Desktop over ${bridgeHostLabel}.`, 'success');
    }
  } catch {
    showConsentFeedback('Could not reach Helm extension background service.', 'error');
  } finally {
    setConsentButtonsDisabled(false);
  }
});

async function handleDeclineOrRevoke(revoked: boolean): Promise<void> {
  setConsentButtonsDisabled(true);
  try {
    const res = await sendExtensionMessage(
      {
        type: 'SET_DATA_CONSENT',
        decision: 'declined',
      },
      ext,
    );
    if (res.ok) {
      consentState = normalizeConsentState(res.consent);
      historyGranted = Boolean(res.historyGranted);
      if (isOnboardingPage) {
        showOnboardingDoneView(false);
      } else {
        showMainView();
        showFeedback(
          revoked
            ? 'Consent revoked. History, tab, and activity sync stopped.'
            : 'Local-only mode active. Quick Add & Browser Guard work normally.',
          'success',
        );
      }
    } else {
      showConsentFeedback('Could not save privacy preference. Please try again.', 'error');
    }
  } catch {
    showConsentFeedback('Could not reach Helm extension background service.', 'error');
  } finally {
    setConsentButtonsDisabled(false);
  }
}

consentDeclineBtn.addEventListener('click', () => {
  void handleDeclineOrRevoke(false);
});

consentRevokeBtn.addEventListener('click', () => {
  void handleDeclineOrRevoke(true);
});

consentBackBtn.addEventListener('click', () => {
  showMainView();
});

consentPromptBackBtn.addEventListener('click', () => {
  showMainView();
});

managePrivacyBtn.addEventListener('click', () => {
  showConsentView(consentState.status === 'granted');
});

onboardingCloseBtn.addEventListener('click', () => {
  window.close();
});

onboardingReviewBtn.addEventListener('click', () => {
  showConsentView(consentState.status === 'granted');
});

document.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const bucket = btn.dataset.bucket as TaskBucket | undefined;
    if (!bucket) return;
    selectedBucket = bucket;
    setActiveButton('.seg-btn', 'bucket', bucket);
    updateParsedPreview();
  });
});

document.querySelectorAll<HTMLButtonElement>('.dur-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mins = Number(btn.dataset.duration);
    if (!Number.isFinite(mins)) return;
    selectedDuration = mins;
    setActiveButton('.dur-btn', 'duration', String(mins));
  });
});

document.querySelectorAll<HTMLButtonElement>('.pri-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const pri = btn.dataset.priority as TaskPriority | undefined;
    if (!pri) return;
    selectedPriority = pri;
    setActiveButton('.pri-btn', 'priority', pri);
  });
});

taskInput.addEventListener('input', updateParsedPreview);

taskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.isComposing) {
    e.preventDefault();
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = taskInput.value.trim();
  if (!raw) return;

  submitBtn.disabled = true;
  const parsed = parseRapidTaskInput(raw, new Date(), selectedBucket);
  const hasDurationToken = parsed.matchedTokens.some((t) => t.startsWith('~'));
  const hasPriorityToken = parsed.matchedTokens.some((t) => t.startsWith('!'));
  const hasAppToken = parsed.matchedTokens.some((t) => t.startsWith('#'));

  const payload: CreateTaskFromExtensionPayload = {
    rawInput: raw,
    title: parsed.cleanTitle || raw,
    url: currentUrl,
    notes: currentUrl ? `Saved from ${browserName}: ${currentUrl}` : '',
    bucket: parsed.bucket,
    plannedDate: parsed.plannedDate,
    durationMinutes: hasDurationToken ? parsed.durationMinutes : selectedDuration,
    priority: hasPriorityToken ? parsed.priority : selectedPriority,
    targetApp: hasAppToken ? parsed.targetApp : browserName,
  };

  const res = await sendExtensionMessage({ type: 'CREATE_TASK', payload }, ext);
  submitBtn.disabled = false;

  if (res.ok) {
    setDesktopConnectedUi(true);
    showFeedback(`Added to ${payload.bucket} in Helm!`, 'success');
    window.setTimeout(() => window.close(), 750);
  } else {
    setDesktopConnectedUi(false);
    showFeedback(
      `${HELM_DESKTOP_OFFLINE_MESSAGE}. Site blocking & Calm Mode still work standalone.`,
      'error',
    );
  }
});

enableHistoryBtn.addEventListener('click', async () => {
  try {
    const granted = historyGranted
      ? true
      : await ext.permissions.request({ permissions: ['history'] });
    if (granted) {
      const res = await sendExtensionMessage({ type: 'HISTORY_PERMISSION_GRANTED' }, ext);
      if (res.ok) {
        historyGranted = Boolean(res.historyGranted ?? true);
        consentState = normalizeConsentState(res.consent);
        updatePrivacyBar();
        showFeedback('History search enabled for Helm.', 'success');
      } else {
        showFeedback(
          String(res.error ?? 'Please allow browser data sync before enabling history.'),
          'error',
        );
      }
    } else {
      showFeedback('History access stays off. All other features work normally.', 'error');
    }
  } catch {
    showFeedback('History search is not supported in this browser.', 'error');
  }
});

toggleCalmBtn.addEventListener('click', async () => {
  if (!currentCalmPlatform) return;
  const res = await sendExtensionMessage(
    {
      type: 'TOGGLE_CALM_PLATFORM',
      platform: currentCalmPlatform,
    },
    ext,
  );
  if (res.ok) {
    isCalmEnabled = Boolean(res.enabled);
    setDesktopConnectedUi(res.syncedToDesktop);
    updateBlockButtonLabel();
    showFeedback(
      isCalmEnabled ? 'Calm Mode enabled for this site.' : 'Calm Mode disabled for this site.',
      'success',
    );
  }
});

toggleBlockBtn.addEventListener('click', async () => {
  if (!currentDomain) return;
  const res = await sendExtensionMessage(
    {
      type: 'TOGGLE_BLOCK_DOMAIN',
      domain: currentDomain,
    },
    ext,
  );
  if (res.ok) {
    isDomainBlocked = Boolean(res.blocked);
    setDesktopConnectedUi(res.syncedToDesktop);
    updateBlockButtonLabel();
    showFeedback(
      isDomainBlocked
        ? `Pip will now guard ${currentDomain}.`
        : `Removed ${currentDomain} from blocklist.`,
      'success',
    );
  } else if (res.error) {
    showFeedback(String(res.error), 'error');
  }
});

openHelmBtn.addEventListener('click', async () => {
  const res = await sendExtensionMessage({ type: 'FOCUS_HELM', closeTab: false }, ext);
  if (res.ok) {
    window.close();
  } else {
    setDesktopConnectedUi(false);
    showFeedback(
      `${HELM_DESKTOP_OFFLINE_MESSAGE}. Launch Helm Desktop to open it.`,
      'error',
    );
  }
});

void init();
