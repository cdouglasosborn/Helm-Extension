import { getBridgePort, getExtensionAppEnv } from '../shared/appEnv';
import { detectBrowserName, getExtensionApi } from '../shared/browserApi';
import type { CreateTaskFromExtensionPayload, TaskBucket, TaskPriority } from '../shared/protocol';
import { parseRapidTaskInput } from '../shared/taskParser';

const ext = getExtensionApi();

let selectedBucket: TaskBucket = 'today';
let selectedDuration = 30;
let selectedPriority: TaskPriority = 'medium';
let currentUrl: string | null = null;
let currentDomain: string | null = null;
let isDomainBlocked = false;
let currentCalmPlatform: string | null = null;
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
  envBadgeEl.title = `Helm Extension ${env === 'dev' ? 'Development' : 'Staging'} build (127.0.0.1:${getBridgePort(env)})`;
}

async function init(): Promise<void> {
  renderEnvBadge();
  const res = await ext.runtime.sendMessage({ type: 'GET_POPUP_STATE' });
  if (res?.ok) {
    const connected = Boolean(res.connected);
    if (typeof res.browserName === 'string' && res.browserName) {
      browserName = res.browserName;
    }
    connectionPill.className = `status-pill ${connected ? 'connected' : 'disconnected'}`;
    connectionLabel.textContent = connected ? 'Helm Active' : 'Standalone Mode';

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
    isDomainBlocked = Boolean(res.blockStatus?.isProcrastinationSite);
    isLockdownActive = Boolean(res.lockdownActive);
    currentCalmPlatform = typeof res.calmPlatform === 'string' ? res.calmPlatform : null;
    isCalmEnabled = Boolean(res.calmPlatformEnabled);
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

  const res = await ext.runtime.sendMessage({ type: 'CREATE_TASK', payload });
  submitBtn.disabled = false;

  if (res?.ok) {
    showFeedback(`Added to ${payload.bucket} in Helm!`, 'success');
    window.setTimeout(() => window.close(), 750);
  } else {
    showFeedback(
      'Helm desktop app is not running. Site blocking & Calm Mode still work standalone.',
      'error',
    );
  }
});

enableHistoryBtn.addEventListener('click', async () => {
  try {
    const granted = await ext.permissions.request({ permissions: ['history'] });
    if (granted) {
      historyOptInRow.classList.add('hidden');
      await ext.runtime.sendMessage({ type: 'HISTORY_PERMISSION_GRANTED' });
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
  const res = await ext.runtime.sendMessage({
    type: 'TOGGLE_CALM_PLATFORM',
    platform: currentCalmPlatform,
  });
  if (res?.ok) {
    isCalmEnabled = Boolean(res.enabled);
    updateBlockButtonLabel();
    showFeedback(
      isCalmEnabled ? 'Calm Mode enabled for this site.' : 'Calm Mode disabled for this site.',
      'success',
    );
  }
});

toggleBlockBtn.addEventListener('click', async () => {
  if (!currentDomain) return;
  const res = await ext.runtime.sendMessage({
    type: 'TOGGLE_BLOCK_DOMAIN',
    domain: currentDomain,
  });
  if (res?.ok) {
    isDomainBlocked = Boolean(res.blocked);
    updateBlockButtonLabel();
    showFeedback(
      isDomainBlocked
        ? `Pip will now guard ${currentDomain}.`
        : `Removed ${currentDomain} from blocklist.`,
      'success',
    );
  } else if (res?.error) {
    showFeedback(String(res.error), 'error');
  }
});

openHelmBtn.addEventListener('click', async () => {
  await ext.runtime.sendMessage({ type: 'FOCUS_HELM', closeTab: false });
  window.close();
});

void init();
