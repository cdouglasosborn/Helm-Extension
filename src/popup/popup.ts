import { getBridgePort, getExtensionAppEnv } from '../shared/appEnv';
import {
  detectBrowserName,
  getExtensionApi,
  sendExtensionMessage,
} from '../shared/browserApi';
import {
  HELM_DESKTOP_OFFLINE_MESSAGE,
  type CreateTaskFromExtensionPayload,
  type ExtensionCalmPlatform,
  type TaskBucket,
  type TaskPriority,
} from '../shared/protocol';
import { parseRapidTaskInput } from '../shared/taskParser';

const ext = getExtensionApi();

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

    if (res.historySupported && !res.historyGranted) {
      historyOptInRow.classList.remove('hidden');
    } else {
      historyOptInRow.classList.add('hidden');
    }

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
    updateBlockButtonLabel();
    updateParsedPreview();
  } else {
    setDesktopConnectedUi(false);
    updateBlockButtonLabel();
    updateParsedPreview();
  }
}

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
    const granted = await ext.permissions.request({ permissions: ['history'] });
    if (granted) {
      historyOptInRow.classList.add('hidden');
      await sendExtensionMessage({ type: 'HISTORY_PERMISSION_GRANTED' }, ext);
      showFeedback('History search enabled for Helm.', 'success');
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
