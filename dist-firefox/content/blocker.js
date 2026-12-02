"use strict";
(() => {
  // src/shared/browserApi.ts
  function getExtensionApi() {
    const g = globalThis;
    return g.browser ?? g.chrome ?? chrome;
  }
  async function sendExtensionMessage(message, api = getExtensionApi()) {
    try {
      const response = await api.runtime.sendMessage(message);
      if (response && typeof response === "object" && "ok" in response) {
        return response;
      }
      return {
        ok: false,
        desktopReachable: false,
        error: "No response from Helm background service worker"
      };
    } catch (err) {
      return {
        ok: false,
        desktopReachable: false,
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  // src/shared/appEnv.ts
  var PROD_BRIDGE_PORT = 13793;
  var DEV_BRIDGE_PORT = 23793;
  function getExtensionAppEnv() {
    const raw = (true ? "production" : "production").trim().toLowerCase();
    if (raw === "dev" || raw === "development") return "dev";
    if (raw === "staging" || raw === "stage") return "staging";
    return "production";
  }
  function getBridgePort(env = getExtensionAppEnv()) {
    return env === "dev" ? DEV_BRIDGE_PORT : PROD_BRIDGE_PORT;
  }
  function getBridgeBaseUrl(env) {
    if (env === void 0 && true && "http://127.0.0.1:13793".trim().length > 0) {
      return "http://127.0.0.1:13793".trim().replace(/\/+$/, "");
    }
    return `http://127.0.0.1:${getBridgePort(env ?? getExtensionAppEnv())}`;
  }

  // src/shared/protocol.ts
  var HELM_BRIDGE_BASE_URL = getBridgeBaseUrl();
  var HELM_DESKTOP_OFFLINE_MESSAGE = "Helm Desktop not running";

  // src/content/blocker.ts
  var ext = getExtensionApi();
  var OVERLAY_HOST_ID = "helm-procrastination-blocker-host";
  var BANNER_HOST_ID = "helm-procrastination-banner-host";
  var DIM_STYLE_ID = "helm-dim-bw-style";
  var CALM_STYLE_ID = "helm-calm-mode-style";
  var countdownTimer = null;
  var pillFeedbackTimer = null;
  var lockdownTimer = null;
  function setCalmModeCss(css) {
    const existing = document.getElementById(CALM_STYLE_ID);
    if (css && css.trim().length > 0) {
      if (existing) {
        if (existing.textContent !== css) existing.textContent = css;
      } else {
        const style = document.createElement("style");
        style.id = CALM_STYLE_ID;
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
      }
    } else if (existing) {
      existing.remove();
    }
  }
  function createSadPipSvg() {
    return `
    <svg width="164" height="164" viewBox="0 0 64 64" fill="none" aria-hidden="true" class="pip-sad-svg">
      <circle cx="32" cy="34" r="28" fill="#FFE4E6" />
      <!-- Golden chest & collar -->
      <path d="M18 55 C21 48, 43 48, 46 55 C42 59, 22 59, 18 55 Z" fill="#E5A847" />
      <path d="M23 52 Q32 56 41 52" stroke="#1E3A8A" stroke-width="3.2" stroke-linecap="round" />
      <circle cx="32" cy="55.2" r="2.2" fill="#FBBF24" stroke="#B45309" stroke-width="0.8" />

      <g class="pip-head-droop">
        <!-- Droopy sad Labrador ears -->
        <path d="M17 30 C9 34, 7 47, 13 51 C16 53, 20 48, 20 41 Z" fill="#D99436" stroke="#B4721E" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M47 30 C55 34, 57 47, 51 51 C48 53, 44 48, 44 41 Z" fill="#D99436" stroke="#B4721E" stroke-width="1.2" stroke-linejoin="round" />

        <!-- Labrador Head -->
        <path d="M16 34 C16 22, 23 18, 32 18 C41 18, 48 22, 48 34 C48 45, 42 51, 32 51 C22 51, 16 45, 16 34 Z" fill="#F6C36B" stroke="#D99436" stroke-width="1.2" />

        <!-- Sad upturned puppy eyebrows -->
        <path d="M21 30.2 Q24.5 27.5 27.8 28.8" stroke="#6B3E16" stroke-width="2" stroke-linecap="round" />
        <path d="M43 30.2 Q39.5 27.5 36.2 28.8" stroke="#6B3E16" stroke-width="2" stroke-linecap="round" />

        <!-- Cream Muzzle -->
        <ellipse cx="32" cy="41.4" rx="9.8" ry="7.4" fill="#FFF3DC" />
        <ellipse cx="32" cy="40.8" rx="8.6" ry="6.2" fill="#FFF8EB" />

        <!-- Big glossy sad puppy-dog eyes with glistening tear highlight -->
        <circle cx="24.5" cy="34.2" r="3.8" fill="#FFFFFF" />
        <circle cx="39.5" cy="34.2" r="3.8" fill="#FFFFFF" />
        <circle cx="24.8" cy="34.7" r="2.9" fill="#2D1A0E" />
        <circle cx="39.2" cy="34.7" r="2.9" fill="#2D1A0E" />
        <circle cx="25.9" cy="33.3" r="1.2" fill="#FFFFFF" />
        <circle cx="40.3" cy="33.3" r="1.2" fill="#FFFFFF" />
        <circle cx="23.5" cy="36.2" r="0.65" fill="#93C5FD" />
        <circle cx="38.2" cy="36.2" r="0.65" fill="#93C5FD" />

        <!-- Little animated tear drop -->
        <path d="M21.2 38.2 C20.2 39.8, 20.6 41.2, 21.6 41.2 C22.6 41.2, 23 39.8, 22 38.2 Z" fill="#60A5FA" class="pip-tear" />

        <!-- Nose -->
        <path d="M28.2 38.6 C28.2 37, 35.8 37, 35.8 38.6 C35.8 40.6, 33.6 42, 32 42 C30.4 42, 28.2 40.6, 28.2 38.6 Z" fill="#2D1A0E" />
        <ellipse cx="30.6" cy="38.4" rx="1.2" ry="0.65" fill="#FFFFFF" opacity="0.45" />

        <!-- Sad little frown -->
        <path d="M27.6 46.2 Q32 42.8 36.4 46.2" stroke="#2D1A0E" stroke-width="1.9" stroke-linecap="round" />

        <!-- Slightly tilted Captain's Hat -->
        <g transform="rotate(-4 32 18)">
          <path d="M15 20.5 C15 11.5, 22.5 8, 32 8 C41.5 8, 49 11.5, 49 20.5 L45 23.5 L19 23.5 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.3" stroke-linejoin="round" />
          <rect x="18.5" y="19.5" width="27" height="4.8" rx="1.6" fill="#1E293B" />
          <line x1="19.5" y1="22.8" x2="44.5" y2="22.8" stroke="#F59E0B" stroke-width="1.5" stroke-linecap="round" />
          <path d="M18 23.8 C22 27.6, 42 27.6, 46 23.8 C42 25.2, 22 25.2, 18 23.8 Z" fill="#0F172A" />
          <circle cx="32" cy="15.2" r="3.4" fill="#1E293B" />
          <path d="M32 13 V17.2 M30.2 14.5 H33.8 M30.1 16.2 Q32 18 33.9 16.2" stroke="#FBBF24" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
        </g>
      </g>
    </svg>
  `;
  }
  function removeOverlay() {
    if (lockdownTimer !== null) {
      window.clearInterval(lockdownTimer);
      lockdownTimer = null;
    }
    const existing = document.getElementById(OVERLAY_HOST_ID);
    if (existing) existing.remove();
  }
  function removeBanner() {
    if (countdownTimer !== null) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (pillFeedbackTimer !== null) {
      window.clearTimeout(pillFeedbackTimer);
      pillFeedbackTimer = null;
    }
    const existing = document.getElementById(BANNER_HOST_ID);
    if (existing) existing.remove();
  }
  function setDimMode(enabled) {
    const existing = document.getElementById(DIM_STYLE_ID);
    if (enabled) {
      if (!existing) {
        const style = document.createElement("style");
        style.id = DIM_STYLE_ID;
        style.textContent = `
        html {
          filter: grayscale(100%) contrast(0.92) brightness(0.76) !important;
          transition: filter 0.35s ease !important;
        }
      `;
        (document.head || document.documentElement).appendChild(style);
      }
    } else if (existing) {
      existing.remove();
    }
  }
  function showFloatingPill(mode, domain, expiresAt, remainingBudgetSec = null) {
    removeBanner();
    const host = document.createElement("div");
    host.id = BANNER_HOST_ID;
    host.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:2147483646;pointer-events:auto;";
    const shadow = host.attachShadow({ mode: "open" });
    const budgetStartedAt = Date.now();
    const renderPill = () => {
      let remainingSec = 0;
      if (mode === "two_min" && expiresAt) {
        remainingSec = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1e3));
      } else if (mode === "budget" && remainingBudgetSec !== null) {
        const elapsed = Math.floor((Date.now() - budgetStartedAt) / 1e3);
        remainingSec = Math.max(0, remainingBudgetSec - elapsed);
      }
      const mins = Math.floor(remainingSec / 60);
      const secs = remainingSec % 60;
      const timeText = `${mins}:${String(secs).padStart(2, "0")}`;
      const label = mode === "two_min" ? `Pip's 2m pass on ${domain} \xB7 ${timeText}` : mode === "budget" ? `Daily allowance \xB7 ${timeText} left` : `Dim B&W mode on ${domain}`;
      const labelEl = shadow.getElementById("helm-pill-label");
      if (labelEl) {
        labelEl.textContent = label;
      }
      if (mode === "two_min" && expiresAt && remainingSec <= 0 || mode === "budget" && remainingSec <= 0) {
        removeBanner();
        void evaluateBlockStatus();
      }
    };
    shadow.innerHTML = `
    <style>
      .pill {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(15, 23, 42, 0.92);
        color: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.3);
        border-radius: 999px;
        padding: 8px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        font-weight: 500;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
        backdrop-filter: blur(8px);
      }
      .pill button {
        border: none;
        background: #7c3aed;
        color: #ffffff;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
      .pill button:hover {
        background: #6d28d9;
      }
    </style>
    <div class="pill">
      <span id="helm-pill-label"></span>
      <button id="helm-pill-open-btn" type="button">Open Helm</button>
    </div>
  `;
    const openBtn = shadow.getElementById("helm-pill-open-btn");
    openBtn?.addEventListener("click", async () => {
      const res = await sendExtensionMessage({ type: "FOCUS_HELM", closeTab: false }, ext);
      if (!res.ok && openBtn) {
        openBtn.textContent = HELM_DESKTOP_OFFLINE_MESSAGE;
        if (pillFeedbackTimer !== null) {
          window.clearTimeout(pillFeedbackTimer);
        }
        pillFeedbackTimer = window.setTimeout(() => {
          openBtn.textContent = "Open Helm";
          pillFeedbackTimer = null;
        }, 3e3);
      }
    });
    document.documentElement.appendChild(host);
    renderPill();
    if (mode === "two_min" && expiresAt || mode === "budget" && remainingBudgetSec !== null) {
      countdownTimer = window.setInterval(renderPill, 1e3);
    }
  }
  function formatDurationMs(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1e3));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor(totalSec % 3600 / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}h ${String(mins).padStart(2, "0")}m`;
    }
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }
  function showBlockerOverlay(domain, status) {
    const existingHost = document.getElementById(OVERLAY_HOST_ID);
    if (existingHost) {
      const existingStatus = existingHost.shadowRoot?.getElementById("helm-desktop-status");
      if (existingStatus) {
        existingStatus.textContent = `${HELM_DESKTOP_OFFLINE_MESSAGE} \xB7 Browser Guard stays active.`;
        existingStatus.classList.toggle("hidden", status.desktopConnected);
      }
      return;
    }
    removeBanner();
    setDimMode(false);
    const lockdownActive = Boolean(status.lockdownActive && status.lockdownUntilMs && status.lockdownUntilMs > Date.now());
    const requireChallenge = Boolean(status.requireChallenge && !lockdownActive);
    const challengePhrase = status.challengePhrase || "I am choosing this detour over my planned focus block.";
    const budgetExhausted = Boolean(status.budgetExhausted && status.dailyBudgetMinutes);
    const isShortsGuard = Boolean(status.isBlockedShortRoute && !status.shouldBlock);
    const safeDomain = domain.replace(/</g, "&lt;");
    const eyebrowText = lockdownActive ? "Captain's Lockdown Active" : isShortsGuard ? "Helm Calm Mode" : status.windowReason ? `Captain Pip \xB7 ${status.windowReason.replace(/</g, "&lt;")}` : "Captain Pip spotted a detour";
    const headingText = lockdownActive ? "Locked in for deep focus" : isShortsGuard ? "YouTube Shorts are hidden" : budgetExhausted ? `Daily ${status.dailyBudgetMinutes}m allowance used up` : "Are you sure you want to procrastinate?";
    const subtitleHtml = lockdownActive ? `Captain's Lockdown is guarding <span class="domain">${safeDomain}</span> and cannot be bypassed until the timer finishes.` : isShortsGuard ? `Calm Mode hides <span class="domain">Shorts</span> so you can use YouTube intentionally without getting pulled into the feed.` : budgetExhausted ? `You've spent your ${status.dailyBudgetMinutes}-minute daily budget. <span class="domain">${safeDomain}</span> will unlock automatically tomorrow.` : `Pip gets a little sad when you drift onto <span class="domain">${safeDomain}</span>. Want to steer back to your plan in Helm instead?`;
    const host = document.createElement("div");
    host.id = OVERLAY_HOST_ID;
    host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:auto;";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .backdrop {
        position: fixed;
        inset: 0;
        background: radial-gradient(circle at top, rgba(30, 27, 75, 0.96), rgba(9, 9, 11, 0.98));
        backdrop-filter: blur(18px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
        color: #f4f4f5;
      }
      .card {
        width: 100%;
        max-width: 480px;
        background: rgba(24, 24, 27, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 28px;
        padding: 36px 32px 30px;
        text-align: center;
        box-shadow: 0 28px 80px rgba(0, 0, 0, 0.55);
      }
      .pip-wrap { display: flex; justify-content: center; margin-bottom: 16px; }
      @media (prefers-reduced-motion: no-preference) {
        .pip-sad-svg { animation: pipSigh 3.2s ease-in-out infinite; }
        .pip-tear { animation: tearDrop 2.4s ease-in-out infinite; }
        @keyframes pipSigh {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(4px) rotate(-1.5deg); }
        }
        @keyframes tearDrop {
          0%, 100% { opacity: 0.35; transform: translateY(0px); }
          60% { opacity: 1; transform: translateY(2.5px); }
        }
      }
      .eyebrow {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 999px;
        background: ${lockdownActive ? "rgba(124, 58, 237, 0.24)" : "rgba(244, 63, 94, 0.16)"};
        color: ${lockdownActive ? "#c4b5fd" : "#fda4af"};
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.02em;
        margin-bottom: 12px;
      }
      h1 { margin: 0 0 10px; font-size: 25px; line-height: 1.2; font-weight: 800; color: #ffffff; }
      p { margin: 0 0 22px; font-size: 14px; line-height: 1.55; color: #a1a1aa; }
      .domain { color: #e4e4e7; font-weight: 600; }
      .lockdown-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 18px;
        padding: 6px 14px;
        border-radius: 999px;
        background: rgba(124, 58, 237, 0.16);
        border: 1px solid rgba(167, 139, 250, 0.32);
        color: #ddd6fe;
        font-size: 13px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .actions { display: flex; flex-direction: column; gap: 10px; }
      button {
        width: 100%;
        border-radius: 14px;
        padding: 13px 16px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid transparent;
        transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      }
      button:active { transform: scale(0.985); }
      button:disabled { opacity: 0.45; cursor: not-allowed; }
      .btn-helm {
        background: linear-gradient(135deg, #7c3aed, #4f46e5);
        color: #ffffff;
        box-shadow: 0 8px 24px rgba(124, 58, 237, 0.38);
      }
      .btn-helm:hover { background: linear-gradient(135deg, #8b5cf6, #6366f1); }
      .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .btn-secondary {
        background: rgba(255, 255, 255, 0.06);
        color: #f4f4f5;
        border-color: rgba(255, 255, 255, 0.12);
      }
      .btn-secondary:hover { background: rgba(255, 255, 255, 0.11); }
      .btn-ghost {
        background: transparent;
        color: #71717a;
        font-size: 12px;
        font-weight: 500;
        padding: 9px 12px;
      }
      .btn-ghost:hover { color: #d4d4d8; }
      .challenge-box {
        display: none;
        margin-top: 12px;
        padding: 14px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.12);
        text-align: left;
      }
      .challenge-box.open { display: block; }
      .challenge-prompt {
        font-size: 12px;
        color: #d4d4d8;
        margin-bottom: 8px;
        user-select: none;
        line-height: 1.45;
      }
      .challenge-phrase {
        display: block;
        margin-top: 6px;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.35);
        color: #fbbf24;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 12px;
      }
      .challenge-input {
        width: 100%;
        box-sizing: border-box;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(9, 9, 11, 0.8);
        color: #ffffff;
        padding: 9px 11px;
        font-size: 12px;
        margin-bottom: 10px;
        outline: none;
      }
      .challenge-input:focus { border-color: #8b5cf6; }
      .desktop-status {
        margin-top: 12px;
        padding: 8px 12px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #d4d4d8;
        font-size: 12px;
        line-height: 1.4;
      }
      .desktop-status.hidden { display: none; }
    </style>
    <div class="backdrop" role="dialog" aria-modal="true" aria-labelledby="helm-blocker-title">
      <div class="card">
        <div class="pip-wrap">${createSadPipSvg()}</div>
        <div class="eyebrow">${eyebrowText}</div>
        <h1 id="helm-blocker-title">${headingText}</h1>
        <p>${subtitleHtml}</p>
        ${lockdownActive && status.lockdownUntilMs ? `<div class="lockdown-pill" id="helm-lockdown-countdown">Unlocks in ${formatDurationMs(status.lockdownUntilMs - Date.now())}</div>` : ""}
        <div class="actions">
          <button type="button" class="btn-helm" id="btn-load-helm">
            Load up Helm instead (+2m ROI)
          </button>
          ${!lockdownActive && !isShortsGuard ? `
            <div class="btn-row">
              ${!budgetExhausted ? `<button type="button" class="btn-secondary" id="btn-two-min">Access for 2 minutes</button>` : `<button type="button" class="btn-secondary" id="btn-two-min" disabled>Allowance spent</button>`}
              <button type="button" class="btn-secondary" id="btn-dim-bw">
                Dim black &amp; white
              </button>
            </div>
            <button type="button" class="btn-ghost" id="btn-unrestricted">
              ${requireChallenge ? "Unlock with focus challenge\u2026" : "Access fully with no restrictions"}
            </button>
          ` : ""}
          ${isShortsGuard ? `<button type="button" class="btn-secondary" id="btn-yt-home">Go to YouTube search</button>` : ""}
        </div>
        <div
          id="helm-desktop-status"
          class="desktop-status${status.desktopConnected ? " hidden" : ""}"
          role="status"
          aria-live="polite"
        >${HELM_DESKTOP_OFFLINE_MESSAGE} \xB7 Browser Guard stays active.</div>
        ${requireChallenge ? `
          <div class="challenge-box" id="helm-challenge-box">
            <div class="challenge-prompt">
              Type this sentence exactly to unlock <span class="domain">${safeDomain}</span>:
              <span class="challenge-phrase">${challengePhrase.replace(/</g, "&lt;")}</span>
            </div>
            <input type="text" id="helm-challenge-input" class="challenge-input" autocomplete="off" spellcheck="false" placeholder="Type the phrase above\u2026" />
            <button type="button" class="btn-secondary" id="helm-challenge-submit" disabled>Confirm unlock</button>
          </div>
        ` : ""}
      </div>
    </div>
  `;
    if (lockdownActive && status.lockdownUntilMs) {
      const until = status.lockdownUntilMs;
      lockdownTimer = window.setInterval(() => {
        const rem = until - Date.now();
        const el = shadow.getElementById("helm-lockdown-countdown");
        if (el) el.textContent = `Unlocks in ${formatDurationMs(rem)}`;
        if (rem <= 0) {
          removeOverlay();
          void evaluateBlockStatus();
        }
      }, 1e3);
    }
    const desktopStatusEl = shadow.getElementById("helm-desktop-status");
    shadow.getElementById("btn-load-helm")?.addEventListener("click", async () => {
      const res = await sendExtensionMessage(
        {
          type: "FOCUS_HELM",
          closeTab: true,
          fromBlocker: true,
          url: window.location.href
        },
        ext
      );
      if (!res.ok && desktopStatusEl) {
        desktopStatusEl.textContent = `${HELM_DESKTOP_OFFLINE_MESSAGE} \u2014 launch Helm Desktop to switch back.`;
        desktopStatusEl.classList.remove("hidden");
      }
    });
    shadow.getElementById("btn-yt-home")?.addEventListener("click", () => {
      window.location.href = "https://www.youtube.com/results?search_query=";
    });
    shadow.getElementById("btn-two-min")?.addEventListener("click", async () => {
      if (budgetExhausted) return;
      const res = await sendExtensionMessage(
        {
          type: "SET_SITE_OVERRIDE",
          url: window.location.href,
          mode: "two_min"
        },
        ext
      );
      if (!res.ok) return;
      removeOverlay();
      setDimMode(false);
      showFloatingPill("two_min", domain, res.override.expiresAt ?? Date.now() + 12e4);
    });
    shadow.getElementById("btn-dim-bw")?.addEventListener("click", async () => {
      const res = await sendExtensionMessage(
        {
          type: "SET_SITE_OVERRIDE",
          url: window.location.href,
          mode: "dim"
        },
        ext
      );
      if (!res.ok) return;
      removeOverlay();
      setDimMode(true);
      showFloatingPill("dim", domain, null);
    });
    const grantUnrestricted = async () => {
      const res = await sendExtensionMessage(
        {
          type: "SET_SITE_OVERRIDE",
          url: window.location.href,
          mode: "unrestricted"
        },
        ext
      );
      if (!res.ok) return;
      removeOverlay();
      setDimMode(false);
      removeBanner();
    };
    shadow.getElementById("btn-unrestricted")?.addEventListener("click", async () => {
      if (requireChallenge) {
        const box = shadow.getElementById("helm-challenge-box");
        const input = shadow.getElementById("helm-challenge-input");
        box?.classList.add("open");
        input?.focus();
        return;
      }
      await grantUnrestricted();
    });
    if (requireChallenge) {
      const input = shadow.getElementById("helm-challenge-input");
      const submit = shadow.getElementById("helm-challenge-submit");
      input?.addEventListener("paste", (e) => e.preventDefault());
      input?.addEventListener("input", () => {
        if (!submit || !input) return;
        submit.disabled = input.value.trim() !== challengePhrase;
      });
      submit?.addEventListener("click", async () => {
        if (input?.value.trim() === challengePhrase) {
          await grantUnrestricted();
        }
      });
    }
    document.documentElement.appendChild(host);
  }
  async function evaluateBlockStatus() {
    const res = await sendExtensionMessage(
      {
        type: "GET_BLOCK_STATUS",
        url: window.location.href
      },
      ext
    );
    if (!res.ok) return;
    setCalmModeCss(res.calmModeCss);
    if ((res.shouldBlock || res.isBlockedShortRoute) && res.domain) {
      showBlockerOverlay(res.domain, res);
    } else if (res.blockMode === "budget" && res.domain) {
      removeOverlay();
      setDimMode(false);
      showFloatingPill("budget", res.domain, null, res.dailyBudgetRemainingSeconds ?? null);
    } else if (res.blockMode === "dim" && res.domain) {
      removeOverlay();
      setDimMode(true);
      showFloatingPill("dim", res.domain, null);
    } else if (res.blockMode === "two_min" && res.domain) {
      removeOverlay();
      setDimMode(false);
      showFloatingPill("two_min", res.domain, res.overrideExpiresAt ?? null);
    } else {
      removeOverlay();
      setDimMode(false);
      removeBanner();
    }
  }
  ext.runtime.onMessage.addListener((rawMessage) => {
    const message = rawMessage;
    if (message?.type === "BLOCKLIST_UPDATED" || message?.type === "RECHECK_BLOCK_STATUS") {
      void evaluateBlockStatus();
    }
  });
  if (document.documentElement) {
    void evaluateBlockStatus();
  } else {
    document.addEventListener("DOMContentLoaded", () => void evaluateBlockStatus(), { once: true });
  }
})();
