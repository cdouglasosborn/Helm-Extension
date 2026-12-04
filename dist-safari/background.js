"use strict";
(() => {
  // src/shared/browserApi.ts
  function getExtensionApi() {
    const g = globalThis;
    return g.browser ?? g.chrome ?? chrome;
  }
  function detectBrowserName(userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "", hasBraveGlobal = typeof navigator !== "undefined" && Boolean(navigator.brave)) {
    if (hasBraveGlobal) return "Brave";
    const ua = userAgent || "";
    if (/Edg\//i.test(ua)) return "Edge";
    if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return "Opera";
    if (/Vivaldi\//i.test(ua)) return "Vivaldi";
    if (/Firefox\//i.test(ua) || /Gecko\/\d+.*Firefox/i.test(ua)) return "Firefox";
    if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua) && !/Chromium\//i.test(ua) && !/CriOS\//i.test(ua)) {
      return "Safari";
    }
    if (/Chrome\//i.test(ua) || /Chromium\//i.test(ua)) return "Chrome";
    return "Browser";
  }
  function getSessionStorage() {
    const api = getExtensionApi();
    return api.storage.session ?? api.storage.local;
  }
  function isHistoryApiSupported() {
    const api = getExtensionApi();
    return Boolean(api.history && typeof api.history.search === "function");
  }
  async function hasHistoryPermission() {
    const api = getExtensionApi();
    if (!api.permissions?.contains) {
      return isHistoryApiSupported();
    }
    try {
      const granted = await api.permissions.contains({ permissions: ["history"] });
      return Boolean(granted) && isHistoryApiSupported();
    } catch {
      return false;
    }
  }
  async function queryIdleStateSafe(detectionIntervalInSeconds = 60) {
    const api = getExtensionApi();
    if (!api.idle?.queryState) {
      return "active";
    }
    try {
      return await api.idle.queryState(detectionIntervalInSeconds);
    } catch {
      return "active";
    }
  }
  async function createRepeatingAlarmSafe(name, periodInMinutes) {
    const api = getExtensionApi();
    const browser = detectBrowserName();
    const safePeriod = browser === "Firefox" || browser === "Safari" ? Math.max(1, periodInMinutes) : periodInMinutes;
    await api.alarms.create(name, { periodInMinutes: safePeriod });
  }
  async function ensureRepeatingAlarmSafe(name, periodInMinutes) {
    const api = getExtensionApi();
    if (api.alarms?.get) {
      try {
        const existing = await api.alarms.get(name);
        if (existing) return;
      } catch {
      }
    }
    await createRepeatingAlarmSafe(name, periodInMinutes);
  }

  // src/shared/appEnv.ts
  var PROD_BRIDGE_PORT = 13793;
  var DEV_BRIDGE_PORT = 23793;
  var PROD_OAUTH_LOOPBACK_PORT = 13791;
  var DEV_OAUTH_LOOPBACK_PORT = 23791;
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
  function getOAuthLoopbackPort(env = getExtensionAppEnv()) {
    return env === "dev" ? DEV_OAUTH_LOOPBACK_PORT : PROD_OAUTH_LOOPBACK_PORT;
  }

  // src/shared/domains.ts
  var CHALLENGE_PHRASES = [
    "I am choosing this detour over my planned focus block.",
    "Checking this site right now is worth breaking my flow.",
    "I will return to my Helm plan as soon as I finish here."
  ];
  function normalizeBlocklistConfig(raw) {
    const activeDays = Array.isArray(raw?.activeDays) && raw.activeDays.length > 0 ? Array.from(
      new Set(
        raw.activeDays.map((d) => Math.floor(Number(d))).filter((d) => Number.isFinite(d) && d >= 0 && d <= 6)
      )
    ).sort((a, b) => a - b) : [1, 2, 3, 4, 5];
    const scheduleMode = raw?.scheduleMode === "always" || raw?.scheduleMode === "scheduled" || raw?.scheduleMode === "focus_only" || raw?.scheduleMode === "scheduled_or_focus" ? raw.scheduleMode : "always";
    const listMode = raw?.listMode === "allowlist" ? "allowlist" : "blocklist";
    const dailyBudgetMinutes = typeof raw?.dailyBudgetMinutes === "number" && Number.isFinite(raw.dailyBudgetMinutes) && raw.dailyBudgetMinutes > 0 ? Math.min(240, Math.round(raw.dailyBudgetMinutes)) : null;
    const lockdownUntilMs = typeof raw?.lockdownUntilMs === "number" && Number.isFinite(raw.lockdownUntilMs) ? raw.lockdownUntilMs : null;
    return {
      enabled: Boolean(raw?.enabled),
      procrastinationDomains: Array.isArray(raw?.procrastinationDomains) ? raw.procrastinationDomains : [...DEFAULT_PROCRASTINATION_DOMAINS],
      productiveDomains: Array.isArray(raw?.productiveDomains) ? raw.productiveDomains : [],
      updatedAt: typeof raw?.updatedAt === "number" ? raw.updatedAt : 0,
      scheduleMode,
      activeDays,
      activeStartTime: typeof raw?.activeStartTime === "string" && /^\d{2}:\d{2}$/.test(raw.activeStartTime) ? raw.activeStartTime : "09:00",
      activeEndTime: typeof raw?.activeEndTime === "string" && /^\d{2}:\d{2}$/.test(raw.activeEndTime) ? raw.activeEndTime : "17:30",
      listMode,
      dailyBudgetMinutes,
      lockdownUntilMs,
      requireChallenge: Boolean(raw?.requireChallenge),
      calmMode: {
        youtube: Boolean(raw?.calmMode?.youtube),
        linkedin: Boolean(raw?.calmMode?.linkedin),
        x: Boolean(raw?.calmMode?.x),
        reddit: Boolean(raw?.calmMode?.reddit)
      }
    };
  }
  var ONBOARDING_TOOL_RULES = [
    { providerId: "google_calendar", name: "Google Calendar", domains: ["calendar.google.com"] },
    { providerId: "gmail", name: "Gmail", domains: ["mail.google.com"] },
    { providerId: "google_drive", name: "Google Drive", domains: ["drive.google.com", "docs.google.com"] },
    { providerId: "google_tasks", name: "Google Tasks", domains: ["tasks.google.com"] },
    { providerId: "slack", name: "Slack", domains: ["app.slack.com", "slack.com"] },
    { providerId: "notion", name: "Notion", domains: ["notion.so", "notion.site"] },
    { providerId: "linear", name: "Linear", domains: ["linear.app"] },
    { providerId: "asana", name: "Asana", domains: ["app.asana.com", "asana.com"] },
    { providerId: "trello", name: "Trello", domains: ["trello.com"] },
    { providerId: "todoist", name: "Todoist", domains: ["todoist.com", "app.todoist.com"] },
    { providerId: "github", name: "GitHub", domains: ["github.com"] },
    { providerId: "jira", name: "Jira", domains: ["atlassian.net"] },
    { providerId: "clickup", name: "ClickUp", domains: ["app.clickup.com", "clickup.com"] },
    { providerId: "monday", name: "Monday.com", domains: ["monday.com"] },
    { providerId: "airtable", name: "Airtable", domains: ["airtable.com"] },
    { providerId: "basecamp", name: "Basecamp", domains: ["basecamp.com"] },
    { providerId: "coda", name: "Coda", domains: ["coda.io"] },
    { providerId: "dropbox", name: "Dropbox", domains: ["dropbox.com"] },
    { providerId: "box", name: "Box", domains: ["app.box.com", "box.com"] },
    { providerId: "hubspot", name: "HubSpot", domains: ["app.hubspot.com", "hubspot.com"] },
    { providerId: "salesforce", name: "Salesforce", domains: ["salesforce.com", "force.com"] },
    { providerId: "pipedrive", name: "Pipedrive", domains: ["pipedrive.com"] },
    { providerId: "zoom", name: "Zoom", domains: ["zoom.us"] },
    { providerId: "microsoft_teams", name: "Microsoft Teams", domains: ["teams.microsoft.com"] },
    { providerId: "outlook_calendar", name: "Outlook Calendar", domains: ["outlook.live.com", "outlook.office.com"] },
    { providerId: "microsoft_to_do", name: "Microsoft To Do", domains: ["to-do.live.com", "to-do.office.com"] },
    { providerId: "microsoft_planner", name: "Microsoft Planner", domains: ["tasks.office.com", "planner.cloud.microsoft"] },
    { providerId: "onedrive", name: "OneDrive", domains: ["onedrive.live.com"] },
    { providerId: "sharepoint", name: "SharePoint", domains: ["sharepoint.com"] },
    { providerId: "shortcut", name: "Shortcut", domains: ["app.shortcut.com", "shortcut.com"] },
    { providerId: "toggl", name: "Toggl", domains: ["track.toggl.com", "toggl.com"] },
    { providerId: "zapier", name: "Zapier", domains: ["zapier.com"] }
  ];
  var DEFAULT_PROCRASTINATION_DOMAINS = [
    "youtube.com",
    "twitter.com",
    "x.com",
    "reddit.com",
    "instagram.com",
    "tiktok.com",
    "facebook.com",
    "netflix.com",
    "twitch.tv",
    "news.ycombinator.com",
    "buzzfeed.com",
    "dailymail.co.uk",
    "espn.com",
    "bbc.co.uk"
  ];
  var IGNORED_HOSTS = /* @__PURE__ */ new Set([
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    "newtab",
    "extensions"
  ]);
  function extractDomain(rawUrl) {
    if (!rawUrl) return null;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (!host || IGNORED_HOSTS.has(host)) return null;
      return host;
    } catch {
      return null;
    }
  }
  function domainMatchesRule(domain, ruleDomain) {
    if (!domain) return false;
    const d = domain.toLowerCase().replace(/^www\./, "");
    const r = ruleDomain.toLowerCase().replace(/^www\./, "").trim();
    if (!r) return false;
    return d === r || d.endsWith(`.${r}`);
  }
  function isDomainInList(domain, list) {
    if (!domain) return false;
    return list.some((rule) => domainMatchesRule(domain, rule));
  }
  function urlMatchesRule(rawUrl, rawRule) {
    if (!rawUrl) return false;
    const cleanedRule = rawRule.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\*+$/, "");
    if (!cleanedRule) return false;
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return false;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || IGNORED_HOSTS.has(host)) return false;
    const slashIdx = cleanedRule.indexOf("/");
    if (slashIdx === -1) {
      return domainMatchesRule(host, cleanedRule);
    }
    const ruleHost = cleanedRule.slice(0, slashIdx);
    const rulePath = cleanedRule.slice(slashIdx);
    if (!domainMatchesRule(host, ruleHost)) return false;
    const actualPath = `${parsed.pathname}${parsed.search}`.toLowerCase();
    if (actualPath === rulePath) return true;
    if (rulePath.endsWith("/")) {
      return actualPath.startsWith(rulePath);
    }
    return actualPath.startsWith(`${rulePath}/`) || actualPath.startsWith(`${rulePath}?`) || actualPath.startsWith(rulePath);
  }
  function isUrlInRuleList(rawUrl, rules) {
    if (!rawUrl || rules.length === 0) return false;
    const exceptions = [];
    const positives = [];
    for (const r of rules) {
      const trimmed = r.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith("!")) {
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
  function isLockdownActive(config, nowMs = Date.now()) {
    return typeof config.lockdownUntilMs === "number" && config.lockdownUntilMs > nowMs;
  }
  function parseHhMmToMinutes(value, fallback) {
    if (!value || !/^\d{2}:\d{2}$/.test(value)) return fallback;
    const [h, m] = value.split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
    return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
  }
  function isBlockingWindowActive(rawConfig, focusContext, nowMs = Date.now()) {
    const config = normalizeBlocklistConfig(rawConfig);
    const lockdownActive = isLockdownActive(config, nowMs);
    if (lockdownActive) {
      return { active: true, reason: "Captain's Lockdown", lockdownActive: true };
    }
    if (!config.enabled) {
      return { active: false, reason: null, lockdownActive: false };
    }
    if (config.scheduleMode === "always") {
      return { active: true, reason: "Always on", lockdownActive: false };
    }
    const focusActive = Boolean(focusContext?.isActive);
    const focusReason = focusContext?.title ? `Focus Block: ${focusContext.title}` : "Focus Block active";
    if (config.scheduleMode === "focus_only") {
      return focusActive ? { active: true, reason: focusReason, lockdownActive: false } : { active: false, reason: null, lockdownActive: false };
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
        inScheduledWindow = minutesNow >= startMin || minutesNow < endMin;
      }
    }
    if (config.scheduleMode === "scheduled") {
      return inScheduledWindow ? {
        active: true,
        reason: `Work hours (${config.activeStartTime}\u2013${config.activeEndTime})`,
        lockdownActive: false
      } : { active: false, reason: null, lockdownActive: false };
    }
    if (focusActive) {
      return { active: true, reason: focusReason, lockdownActive: false };
    }
    if (inScheduledWindow) {
      return {
        active: true,
        reason: `Work hours (${config.activeStartTime}\u2013${config.activeEndTime})`,
        lockdownActive: false
      };
    }
    return { active: false, reason: null, lockdownActive: false };
  }
  function isUrlTargetForBlocking(rawUrl, rawConfig, focusContext) {
    const domain = extractDomain(rawUrl);
    if (!domain || !rawUrl || isHelmOAuthCallbackUrl(rawUrl)) return false;
    const config = normalizeBlocklistConfig(rawConfig);
    if (config.listMode === "allowlist") {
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
  function getLocalDateKey(nowMs = Date.now()) {
    const d = new Date(nowMs);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  function deriveAppLabel(domain, title) {
    if (!domain) return title?.trim() || null;
    const matchedTool = ONBOARDING_TOOL_RULES.find(
      (rule) => rule.domains.some((d) => domainMatchesRule(domain, d))
    );
    if (matchedTool) return matchedTool.name;
    const parts = domain.split(".");
    const primary = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    return primary.charAt(0).toUpperCase() + primary.slice(1);
  }
  function isHelmOAuthCallbackUrl(rawUrl, env = getExtensionAppEnv()) {
    if (!rawUrl) return false;
    try {
      const parsed = new URL(rawUrl);
      if ((parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") && parsed.port === String(getOAuthLoopbackPort(env)) && (parsed.pathname === "/callback" || parsed.pathname === "/auth/callback")) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
  function detectOnboardingTools(items) {
    const acc = /* @__PURE__ */ new Map();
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
              lastVisitTime: lastVisit
            });
          }
          break;
        }
      }
    }
    return Array.from(acc.values()).sort((a, b) => b.visitCount - a.visitCount);
  }
  function computeTopWebsites(items, limit = 50) {
    const byDomain = /* @__PURE__ */ new Map();
    for (const item of items) {
      const domain = extractDomain(item.url);
      if (!domain || !item.url) continue;
      const visits = Math.max(1, item.visitCount ?? 1);
      const lastVisit = item.lastVisitTime ?? 0;
      const cleanTitle = (item.title ?? "").trim() || domain;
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
          lastVisitTime: lastVisit
        });
      }
    }
    return Array.from(byDomain.values()).sort((a, b) => b.visitCount - a.visitCount || b.lastVisitTime - a.lastVisitTime).slice(0, limit);
  }

  // src/shared/calmMode.ts
  function detectCalmPlatform(domain) {
    if (!domain) return null;
    const d = domain.toLowerCase().replace(/^www\./, "");
    if (d === "youtube.com" || d.endsWith(".youtube.com") || d === "youtu.be") return "youtube";
    if (d === "linkedin.com" || d.endsWith(".linkedin.com")) return "linkedin";
    if (d === "x.com" || d.endsWith(".x.com") || d === "twitter.com" || d.endsWith(".twitter.com")) {
      return "x";
    }
    if (d === "reddit.com" || d.endsWith(".reddit.com")) return "reddit";
    return null;
  }
  function getCalmModeCssForUrl(rawUrl, domain, calmMode) {
    if (!calmMode || !rawUrl) return null;
    const platform = detectCalmPlatform(domain);
    if (!platform || !calmMode[platform]) return null;
    let pathname = "/";
    try {
      pathname = new URL(rawUrl).pathname.toLowerCase();
    } catch {
      pathname = "/";
    }
    switch (platform) {
      case "youtube": {
        const isShortsRoute = pathname.startsWith("/shorts");
        const css = `
        /* Hide YouTube Shorts shelves & nav items */
        ytd-reel-shelf-renderer,
        ytd-rich-shelf-renderer[is-shorts],
        ytd-guide-entry-renderer a[title="Shorts"],
        ytd-mini-guide-entry-renderer[aria-label="Shorts"],
        /* Hide Home page algorithmic grid */
        ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
        /* Hide watch-page sidebar recommendations & endscreen */
        #secondary #related,
        .ytp-endscreen-content,
        .ytp-ce-element {
          display: none !important;
        }
      `;
        return { platform, css, isBlockedShortRoute: isShortsRoute };
      }
      case "linkedin": {
        const isFeedRoute = pathname === "/" || pathname.startsWith("/feed");
        const css = isFeedRoute ? `
          /* Hide LinkedIn algorithmic feed & news rail, keep messaging & nav */
          main.scaffold-layout__main .feed-shared-update-v2,
          main.scaffold-layout__main [data-id^="urn:li:activity"],
          .scaffold-finite-scroll__content,
          aside.scaffold-layout__aside .news-module {
            display: none !important;
          }
        ` : "";
        return { platform, css, isBlockedShortRoute: false };
      }
      case "x": {
        const css = `
        /* Hide X / Twitter Trending & Explore sidebar */
        [data-testid="sidebarColumn"] [aria-label*="Trending"],
        [data-testid="sidebarColumn"] [aria-label*="Timeline: Trending"],
        [data-testid="sidebarColumn"] aside[aria-label*="Who to follow"] {
          display: none !important;
        }
        ${pathname === "/home" || pathname === "/" ? `[data-testid="primaryColumn"] [aria-label*="Timeline: Your Home Timeline"] { display: none !important; }` : ""}
      `;
        return { platform, css, isBlockedShortRoute: false };
      }
      case "reddit": {
        const isFeed = pathname === "/" || pathname.startsWith("/r/popular") || pathname.startsWith("/r/all");
        const css = isFeed ? `
          shreddit-feed,
          [data-testid="frontpage-sidebar"],
          .ListingLayout-outerContainer .rpBJOHq2PR60pnwJlUyP0 {
            display: none !important;
          }
        ` : "";
        return { platform, css, isBlockedShortRoute: false };
      }
    }
  }

  // src/shared/consent.ts
  var STORAGE_DATA_CONSENT_KEY = "helm_data_collection_consent";
  var CONSENT_POLICY_VERSION = 1;
  var DEFAULT_DATA_CONSENT = {
    status: "undecided",
    version: CONSENT_POLICY_VERSION,
    updatedAt: null,
    scopes: {
      activeTabActivity: false,
      tabsIndex: false,
      historyAndOnboarding: false
    }
  };
  function createDefaultConsent() {
    return {
      status: DEFAULT_DATA_CONSENT.status,
      version: DEFAULT_DATA_CONSENT.version,
      updatedAt: DEFAULT_DATA_CONSENT.updatedAt,
      scopes: { ...DEFAULT_DATA_CONSENT.scopes }
    };
  }
  function normalizeConsentState(raw) {
    if (!raw || typeof raw !== "object") {
      return createDefaultConsent();
    }
    const candidate = raw;
    if (candidate.version !== CONSENT_POLICY_VERSION) {
      return createDefaultConsent();
    }
    const updatedAt = typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt) ? candidate.updatedAt : null;
    if (candidate.status === "declined") {
      return {
        status: "declined",
        version: CONSENT_POLICY_VERSION,
        updatedAt,
        scopes: {
          activeTabActivity: false,
          tabsIndex: false,
          historyAndOnboarding: false
        }
      };
    }
    if (candidate.status === "granted") {
      const rawScopes = candidate.scopes && typeof candidate.scopes === "object" ? candidate.scopes : {};
      return {
        status: "granted",
        version: CONSENT_POLICY_VERSION,
        updatedAt,
        scopes: {
          activeTabActivity: rawScopes.activeTabActivity === true,
          tabsIndex: rawScopes.tabsIndex === true,
          historyAndOnboarding: rawScopes.historyAndOnboarding === true
        }
      };
    }
    return createDefaultConsent();
  }
  function hasAffirmativeConsent(state) {
    return state.status === "granted" && state.version === CONSENT_POLICY_VERSION;
  }
  function canCollectTabsIndex(state) {
    return hasAffirmativeConsent(state) && state.scopes.tabsIndex;
  }
  function canCollectActiveTabActivity(state) {
    return hasAffirmativeConsent(state) && state.scopes.activeTabActivity;
  }
  function canCollectHistoryAndOnboarding(state) {
    return hasAffirmativeConsent(state) && state.scopes.historyAndOnboarding;
  }
  function createGrantedConsent(now = Date.now(), options) {
    return {
      status: "granted",
      version: CONSENT_POLICY_VERSION,
      updatedAt: now,
      scopes: {
        activeTabActivity: true,
        tabsIndex: true,
        historyAndOnboarding: options?.includeHistory ?? false
      }
    };
  }
  function createDeclinedConsent(now = Date.now()) {
    return {
      status: "declined",
      version: CONSENT_POLICY_VERSION,
      updatedAt: now,
      scopes: {
        activeTabActivity: false,
        tabsIndex: false,
        historyAndOnboarding: false
      }
    };
  }

  // src/shared/protocol.ts
  var HELM_BRIDGE_BASE_URL = getBridgeBaseUrl();
  var HELM_BRIDGE_TIMEOUT_MS = 3e3;
  var HELM_DESKTOP_OFFLINE_MESSAGE = "Helm Desktop not running";

  // src/background/bridgeClient.ts
  var STORAGE_CONNECTED_KEY = "helm_desktop_connected";
  var BRIDGE_REQUEST_TIMEOUT_MS = HELM_BRIDGE_TIMEOUT_MS;
  function isTimeoutError(err) {
    if (!(err instanceof Error)) return false;
    return err.name === "TimeoutError" || err.name === "AbortError";
  }
  function createBridgeSignal(timeoutMs, callerSignal) {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    if (callerSignal && typeof AbortSignal.any === "function") {
      return AbortSignal.any([callerSignal, timeoutSignal]);
    }
    return timeoutSignal;
  }
  async function persistConnectedState(connected, customSetter) {
    try {
      if (customSetter) {
        await customSetter(connected);
        return;
      }
      const ext2 = getExtensionApi();
      await ext2.storage.local.set({ [STORAGE_CONNECTED_KEY]: connected });
    } catch {
    }
  }
  function resolveExtensionVersion(explicit) {
    if (explicit) return explicit;
    try {
      return getExtensionApi().runtime.getManifest().version;
    } catch {
      return "0.0.0";
    }
  }
  async function isDesktopConnected(storage) {
    try {
      const area = storage ?? getExtensionApi().storage.local;
      const stored = await area.get(STORAGE_CONNECTED_KEY);
      return Boolean(stored[STORAGE_CONNECTED_KEY]);
    } catch {
      return false;
    }
  }
  async function bridgeFetch(path, options, deps) {
    if (!path.startsWith("/api/extension/")) {
      return {
        ok: false,
        reason: "unreachable",
        error: `Invalid Helm bridge path: ${path}`
      };
    }
    const baseUrl = deps?.baseUrl ?? HELM_BRIDGE_BASE_URL;
    const timeoutMs = deps?.timeoutMs ?? BRIDGE_REQUEST_TIMEOUT_MS;
    const fetchFn = deps?.fetchImpl ?? fetch;
    try {
      const signal = createBridgeSignal(timeoutMs, options?.signal);
      const res = await fetchFn(`${baseUrl}${path}`, {
        ...options,
        signal,
        headers: {
          "Content-Type": "application/json",
          "X-Helm-Extension-Version": resolveExtensionVersion(deps?.extensionVersion),
          ...options?.headers ?? {}
        }
      });
      if (!res.ok) {
        await persistConnectedState(false, deps?.setConnected);
        return {
          ok: false,
          status: res.status,
          reason: "http_error",
          error: `Bridge responded with HTTP ${res.status}`
        };
      }
      await persistConnectedState(true, deps?.setConnected);
      const text = await res.text();
      if (!text) {
        return { ok: true, status: res.status };
      }
      try {
        return {
          ok: true,
          status: res.status,
          data: JSON.parse(text)
        };
      } catch (parseErr) {
        return {
          ok: false,
          status: res.status,
          reason: "invalid_json",
          error: parseErr instanceof Error ? parseErr.message : String(parseErr)
        };
      }
    } catch (err) {
      await persistConnectedState(false, deps?.setConnected);
      return {
        ok: false,
        reason: isTimeoutError(err) ? "timeout" : "unreachable",
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  // src/background/focusTab.ts
  async function focusBrowserWindow(windowsApi, windowId) {
    try {
      const win = await windowsApi.get(windowId);
      const updateProps = win?.state === "minimized" ? { focused: true, state: "normal" } : { focused: true };
      await windowsApi.update(windowId, updateProps);
    } catch {
      await windowsApi.update(windowId, { focused: true });
    }
  }
  async function focusOrOpenTab(cmd, apis) {
    const ext2 = apis ?? getExtensionApi();
    try {
      const liveTab = await ext2.tabs.get(cmd.tabId);
      const targetWindowId = typeof liveTab?.windowId === "number" ? liveTab.windowId : cmd.windowId;
      if (typeof targetWindowId === "number") {
        await focusBrowserWindow(ext2.windows, targetWindowId);
      }
      await ext2.tabs.update(cmd.tabId, { active: true });
      return { focused: true, method: "tab_id" };
    } catch {
    }
    if (typeof cmd.url === "string" && /^https?:\/\//i.test(cmd.url)) {
      try {
        const allTabs = await ext2.tabs.query({});
        const matchingTab = allTabs.find(
          (t) => typeof t.id === "number" && t.url === cmd.url
        );
        if (matchingTab) {
          if (typeof matchingTab.windowId === "number") {
            await focusBrowserWindow(ext2.windows, matchingTab.windowId);
          }
          await ext2.tabs.update(matchingTab.id, { active: true });
          return { focused: true, method: "url_match" };
        }
        await ext2.tabs.create({ url: cmd.url, active: true });
        return { focused: true, method: "url_created" };
      } catch {
      }
    }
    return { focused: false, method: "none" };
  }

  // src/background/index.ts
  var ext = getExtensionApi();
  var STORAGE_BLOCKLIST_KEY = "helm_blocklist_config";
  var STORAGE_OVERRIDES_KEY = "helm_site_overrides";
  var STORAGE_DAILY_BUDGET_KEY = "helm_daily_budget_usage";
  var STORAGE_FOCUS_CONTEXT_KEY = "helm_focus_context";
  var STORAGE_USAGE_BUFFER_KEY = "helm_usage_buffer";
  var STORAGE_ACTIVE_TRACKING_KEY = "helm_active_tracking_tick";
  var ALARM_HEARTBEAT = "helm_heartbeat";
  var ALARM_INDEX_SYNC = "helm_index_sync";
  var ALARM_OVERRIDE_CHECK = "helm_override_check";
  var ALARM_USAGE_FLUSH = "helm_usage_flush";
  function runSafely(task) {
    return task().catch(() => {
    });
  }
  var DEFAULT_BLOCKLIST = normalizeBlocklistConfig({
    enabled: false,
    procrastinationDomains: [...DEFAULT_PROCRASTINATION_DOMAINS],
    productiveDomains: [],
    updatedAt: 0
  });
  var historyListenerAttached = false;
  async function getDataConsent() {
    try {
      const stored = await ext.storage.local.get(STORAGE_DATA_CONSENT_KEY);
      return normalizeConsentState(stored[STORAGE_DATA_CONSENT_KEY]);
    } catch {
      return normalizeConsentState(null);
    }
  }
  async function saveDataConsent(consent) {
    const normalized = normalizeConsentState(consent);
    await ext.storage.local.set({ [STORAGE_DATA_CONSENT_KEY]: normalized });
    return normalized;
  }
  async function getActiveTracking() {
    const session = getSessionStorage();
    const stored = await session.get(STORAGE_ACTIVE_TRACKING_KEY);
    const raw = stored[STORAGE_ACTIVE_TRACKING_KEY];
    if (raw && typeof raw.lastTickMs === "number") {
      return raw;
    }
    return {
      domain: null,
      isBlockedTarget: false,
      lastTickMs: Date.now()
    };
  }
  async function saveActiveTracking(tick) {
    const session = getSessionStorage();
    await session.set({ [STORAGE_ACTIVE_TRACKING_KEY]: tick });
  }
  async function getBlocklistConfig() {
    const stored = await ext.storage.local.get(STORAGE_BLOCKLIST_KEY);
    const raw = stored[STORAGE_BLOCKLIST_KEY];
    if (raw && Array.isArray(raw.procrastinationDomains)) {
      return normalizeBlocklistConfig(raw);
    }
    return normalizeBlocklistConfig(DEFAULT_BLOCKLIST);
  }
  async function getFocusContext() {
    const stored = await ext.storage.local.get(STORAGE_FOCUS_CONTEXT_KEY);
    const raw = stored[STORAGE_FOCUS_CONTEXT_KEY];
    return raw ?? {
      isActive: false,
      title: null,
      targetUrl: null,
      targetDomain: null
    };
  }
  async function saveFocusContext(ctx) {
    const prev = await getFocusContext();
    await ext.storage.local.set({ [STORAGE_FOCUS_CONTEXT_KEY]: ctx });
    if (prev.isActive !== ctx.isActive || prev.targetDomain !== ctx.targetDomain) {
      await notifyAllTabsRecheck();
    }
  }
  async function getDailyBudgetUsage() {
    const todayKey = getLocalDateKey();
    const stored = await ext.storage.local.get(STORAGE_DAILY_BUDGET_KEY);
    const raw = stored[STORAGE_DAILY_BUDGET_KEY];
    if (raw && raw.dateKey === todayKey && typeof raw.usedSeconds === "number") {
      return raw;
    }
    const fresh = { dateKey: todayKey, usedSeconds: 0 };
    await ext.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: fresh });
    return fresh;
  }
  async function addDailyBudgetSeconds(deltaSeconds) {
    const current = await getDailyBudgetUsage();
    const next = {
      dateKey: current.dateKey,
      usedSeconds: current.usedSeconds + Math.max(0, Math.round(deltaSeconds))
    };
    await ext.storage.local.set({ [STORAGE_DAILY_BUDGET_KEY]: next });
    return next;
  }
  async function setDesktopConnected(connected) {
    const prev = await isDesktopConnected();
    if (prev === connected) return;
    await ext.storage.local.set({ [STORAGE_CONNECTED_KEY]: connected });
    await notifyAllTabsRecheck();
  }
  async function bridgeFetch2(path, options) {
    return bridgeFetch(path, options, {
      setConnected: setDesktopConnected
    });
  }
  async function recordUsageDelta(delta) {
    const consent = await getDataConsent();
    if (!canCollectActiveTabActivity(consent)) return;
    const stored = await ext.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
    const buffer = stored[STORAGE_USAGE_BUFFER_KEY] ?? {};
    const existing = buffer[delta.domain] ?? {
      domain: delta.domain,
      activeSeconds: 0,
      blockedAttempts: 0,
      returnedToHelmCount: 0
    };
    buffer[delta.domain] = {
      domain: delta.domain,
      activeSeconds: existing.activeSeconds + (delta.activeSeconds || 0),
      blockedAttempts: (existing.blockedAttempts ?? 0) + (delta.blockedAttempts ?? 0),
      returnedToHelmCount: (existing.returnedToHelmCount ?? 0) + (delta.returnedToHelmCount ?? 0)
    };
    await ext.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: buffer });
  }
  async function flushUsageBuffer() {
    const consent = await getDataConsent();
    if (!canCollectActiveTabActivity(consent)) return;
    const stored = await ext.storage.local.get(STORAGE_USAGE_BUFFER_KEY);
    const buffer = stored[STORAGE_USAGE_BUFFER_KEY] ?? {};
    const entries = Object.values(buffer).filter(
      (e) => e.activeSeconds > 0 || (e.blockedAttempts ?? 0) > 0 || (e.returnedToHelmCount ?? 0) > 0
    );
    if (entries.length === 0) return;
    const res = await bridgeFetch2("/api/extension/usage", {
      method: "POST",
      body: JSON.stringify({
        dateKey: getLocalDateKey(),
        entries
      })
    });
    if (res.ok) {
      await ext.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: {} });
    }
  }
  async function notifyAllTabsRecheck() {
    const tabs = await ext.tabs.query({});
    const message = { type: "RECHECK_BLOCK_STATUS" };
    for (const tab of tabs) {
      if (typeof tab.id === "number" && tab.url && /^https?:\/\//i.test(tab.url)) {
        try {
          await ext.tabs.sendMessage(tab.id, message);
        } catch {
        }
      }
    }
  }
  async function saveBlocklistConfig(config) {
    const normalized = normalizeBlocklistConfig(config);
    await ext.storage.local.set({ [STORAGE_BLOCKLIST_KEY]: normalized });
    const tabs = await ext.tabs.query({});
    const message = { type: "BLOCKLIST_UPDATED", config: normalized };
    for (const tab of tabs) {
      if (typeof tab.id === "number" && tab.url && /^https?:\/\//i.test(tab.url)) {
        try {
          await ext.tabs.sendMessage(tab.id, message);
        } catch {
        }
      }
    }
  }
  async function getOverrides() {
    const stored = await ext.storage.local.get(STORAGE_OVERRIDES_KEY);
    const raw = stored[STORAGE_OVERRIDES_KEY] ?? {};
    const now = Date.now();
    const pruned = {};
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
  async function setOverride(domain, mode) {
    const overrides = await getOverrides();
    const durationMs = mode === "two_min" ? 2 * 60 * 1e3 : mode === "dim" ? 60 * 60 * 1e3 : 30 * 60 * 1e3;
    const entry = {
      mode,
      expiresAt: Date.now() + durationMs
    };
    overrides[domain] = entry;
    await ext.storage.local.set({ [STORAGE_OVERRIDES_KEY]: overrides });
    if (mode === "two_min") {
      await ext.alarms.create(`${ALARM_OVERRIDE_CHECK}:${domain}`, {
        when: entry.expiresAt + 300
      });
    }
    return entry;
  }
  async function getBlockStatusForUrl(url) {
    const domain = extractDomain(url);
    const config = await getBlocklistConfig();
    const focusContext = await getFocusContext();
    const desktopConnected = await isDesktopConnected();
    const focusActive = Boolean(desktopConnected && focusContext.isActive);
    const focusTitle = focusActive ? focusContext.title : null;
    const budgetUsage = await getDailyBudgetUsage();
    const now = Date.now();
    const lockdownActive = isLockdownActive(config, now);
    const challengePhrase = CHALLENGE_PHRASES[Math.floor(now / 6e4) % CHALLENGE_PHRASES.length] ?? CHALLENGE_PHRASES[0];
    const dailyBudgetTotalSeconds = config.dailyBudgetMinutes ? config.dailyBudgetMinutes * 60 : null;
    const dailyBudgetRemainingSeconds = dailyBudgetTotalSeconds !== null ? Math.max(0, dailyBudgetTotalSeconds - budgetUsage.usedSeconds) : null;
    const budgetExhausted = dailyBudgetTotalSeconds !== null && dailyBudgetRemainingSeconds !== null && dailyBudgetRemainingSeconds <= 0;
    const calmMatch = getCalmModeCssForUrl(url, domain, config.calmMode);
    if (!domain) {
      return {
        domain: null,
        isProcrastinationSite: false,
        shouldBlock: false,
        blockMode: "none",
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
        focusTitle
      };
    }
    const isProcrastinationSite = isUrlTargetForBlocking(url, config, focusContext);
    const windowState = isBlockingWindowActive(config, focusContext, now);
    if (!isProcrastinationSite) {
      return {
        domain,
        isProcrastinationSite: false,
        shouldBlock: false,
        blockMode: "none",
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
        focusTitle
      };
    }
    if (lockdownActive) {
      return {
        domain,
        isProcrastinationSite: true,
        shouldBlock: true,
        blockMode: "blocked",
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
        focusTitle
      };
    }
    if (!windowState.active) {
      return {
        domain,
        isProcrastinationSite: true,
        shouldBlock: false,
        blockMode: "none",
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
        focusTitle
      };
    }
    if (dailyBudgetTotalSeconds !== null && !budgetExhausted) {
      return {
        domain,
        isProcrastinationSite: true,
        shouldBlock: false,
        blockMode: "budget",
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
        focusTitle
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
        focusTitle
      };
    }
    return {
      domain,
      isProcrastinationSite: true,
      shouldBlock: true,
      blockMode: "blocked",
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
      focusTitle
    };
  }
  async function reportCurrentActivity() {
    try {
      const consent = await getDataConsent();
      if (!canCollectActiveTabActivity(consent)) return;
      const now = Date.now();
      const idleState = await queryIdleStateSafe(60);
      const lastFocused = await ext.windows.getLastFocused({ populate: true });
      const isBrowserActive = Boolean(lastFocused?.focused) && idleState === "active";
      const activeTab = lastFocused?.tabs?.find((t) => t.active) ?? null;
      const url = activeTab?.url ?? null;
      const title = activeTab?.title ?? null;
      const activeTracking = await getActiveTracking();
      const elapsedSec = Math.min(60, Math.max(0, Math.round((now - activeTracking.lastTickMs) / 1e3)));
      if (elapsedSec > 0 && activeTracking.domain && isBrowserActive) {
        await recordUsageDelta({
          domain: activeTracking.domain,
          activeSeconds: elapsedSec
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
        isBlockedTarget: isBrowserActive && status.isProcrastinationSite && status.blockMode !== "blocked",
        lastTickMs: now
      });
      const payload = {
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
        updatedAt: now
      };
      if (status.lockdownActive) {
        await ext.action.setBadgeText({ text: "\u{1F512}" });
        await ext.action.setBadgeBackgroundColor({ color: "#7c3aed" });
      } else if (payload.isProcrastinating) {
        await ext.action.setBadgeText({ text: "!" });
        await ext.action.setBadgeBackgroundColor({ color: "#e11d48" });
      } else {
        await ext.action.setBadgeText({ text: "" });
      }
      await bridgeFetch2("/api/extension/activity", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    } catch {
    }
  }
  async function syncTabsAndHistory(includeHistory = false) {
    const consent = await getDataConsent();
    if (!canCollectTabsIndex(consent)) return;
    const rawTabs = await ext.tabs.query({});
    const tabs = rawTabs.filter((t) => typeof t.id === "number" && typeof t.url === "string" && /^https?:\/\//i.test(t.url)).map((t) => ({
      tabId: t.id,
      windowId: t.windowId,
      title: (t.title ?? t.url).trim(),
      url: t.url,
      domain: extractDomain(t.url) ?? "",
      favIconUrl: t.favIconUrl ?? null,
      active: Boolean(t.active),
      pinned: Boolean(t.pinned),
      lastAccessed: t.lastAccessed ?? Date.now()
    }));
    let history;
    if (includeHistory && canCollectHistoryAndOnboarding(consent) && await hasHistoryPermission()) {
      try {
        const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1e3;
        const rawHistory = await ext.history.search({
          text: "",
          startTime: ninetyDaysAgo,
          maxResults: 2e3
        });
        history = rawHistory.filter((h) => typeof h.url === "string" && /^https?:\/\//i.test(h.url)).map((h) => ({
          id: h.id,
          title: (h.title ?? h.url).trim(),
          url: h.url,
          domain: extractDomain(h.url) ?? "",
          visitCount: h.visitCount ?? 1,
          lastVisitTime: h.lastVisitTime ?? 0
        })).filter((h) => h.domain.length > 0);
      } catch {
      }
    }
    await bridgeFetch2("/api/extension/index", {
      method: "POST",
      body: JSON.stringify({
        tabs,
        ...history ? { history } : {},
        syncedAt: Date.now()
      })
    });
  }
  async function collectAndSendOnboardingData() {
    const consent = await getDataConsent();
    if (!canCollectHistoryAndOnboarding(consent) || !await hasHistoryPermission()) {
      return;
    }
    try {
      const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1e3;
      const rawHistory = await ext.history.search({
        text: "",
        startTime: ninetyDaysAgo,
        maxResults: 5e3
      });
      const detectedTools = detectOnboardingTools(rawHistory);
      const topWebsites = computeTopWebsites(rawHistory, 50);
      await bridgeFetch2("/api/extension/onboarding-data", {
        method: "POST",
        body: JSON.stringify({
          detectedTools,
          topWebsites,
          collectedAt: Date.now()
        })
      });
    } catch {
    }
  }
  async function closeOAuthTabsAndFocusHelm() {
    const tabs = await ext.tabs.query({});
    const oauthTabIds = tabs.filter((t) => typeof t.id === "number" && isHelmOAuthCallbackUrl(t.url)).map((t) => t.id);
    if (oauthTabIds.length > 0) {
      try {
        await ext.tabs.remove(oauthTabIds);
      } catch {
      }
    }
    await bridgeFetch2("/api/extension/focus-helm", { method: "POST", body: "{}" });
  }
  async function executeCommand(cmd) {
    switch (cmd.type) {
      case "focus_tab": {
        const result = await focusOrOpenTab(cmd);
        if (result.method === "url_match" || result.method === "url_created") {
          await syncTabsAndHistory(false);
        }
        break;
      }
      case "open_url": {
        if (/^https?:\/\//i.test(cmd.url)) {
          await ext.tabs.create({ url: cmd.url, active: true });
        }
        break;
      }
      case "close_oauth_tabs": {
        await closeOAuthTabsAndFocusHelm();
        break;
      }
      case "sync_full_index": {
        await syncTabsAndHistory(true);
        break;
      }
      case "collect_onboarding_data": {
        await collectAndSendOnboardingData();
        break;
      }
      case "scrape_linkedin": {
        break;
      }
      case "update_blocklist": {
        await saveBlocklistConfig(cmd.config);
        await reportCurrentActivity();
        break;
      }
    }
  }
  async function sendHeartbeatAndPollCommands() {
    const manifest = ext.runtime.getManifest();
    const res = await bridgeFetch2("/api/extension/heartbeat", {
      method: "POST",
      body: JSON.stringify({
        version: manifest.version,
        browserName: detectBrowserName(),
        timestamp: Date.now()
      })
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
  async function ensureAlarms() {
    await createRepeatingAlarmSafe(ALARM_HEARTBEAT, 0.5);
    await createRepeatingAlarmSafe(ALARM_INDEX_SYNC, 5);
    await createRepeatingAlarmSafe(ALARM_USAGE_FLUSH, 1);
  }
  async function ensureAlarmsIfMissing() {
    await ensureRepeatingAlarmSafe(ALARM_HEARTBEAT, 0.5);
    await ensureRepeatingAlarmSafe(ALARM_INDEX_SYNC, 5);
    await ensureRepeatingAlarmSafe(ALARM_USAGE_FLUSH, 1);
  }
  var handleHistoryVisited = (item) => runSafely(async () => {
    const consent = await getDataConsent();
    if (!canCollectHistoryAndOnboarding(consent)) return;
    const domain = extractDomain(item.url);
    if (!domain || !item.url) return;
    await bridgeFetch2("/api/extension/history-visit", {
      method: "POST",
      body: JSON.stringify({
        id: item.id,
        title: (item.title ?? item.url).trim(),
        url: item.url,
        domain,
        visitCount: item.visitCount ?? 1,
        lastVisitTime: item.lastVisitTime ?? Date.now()
      })
    });
  });
  async function attachHistoryListenerIfGranted() {
    if (historyListenerAttached) return;
    const consent = await getDataConsent();
    if (!canCollectHistoryAndOnboarding(consent)) return;
    if (!await hasHistoryPermission()) return;
    if (!ext.history?.onVisited) return;
    historyListenerAttached = true;
    ext.history.onVisited.addListener(handleHistoryVisited);
  }
  function detachHistoryListener() {
    if (!historyListenerAttached) return;
    try {
      ext.history?.onVisited?.removeListener?.(handleHistoryVisited);
    } catch {
    }
    historyListenerAttached = false;
  }
  async function enableHistoryScopeIfConsented() {
    const consent = await getDataConsent();
    if (!hasAffirmativeConsent(consent)) {
      return {
        ok: false,
        consent,
        historyGranted: await hasHistoryPermission(),
        error: "Affirmative consent is required before enabling history sync."
      };
    }
    const historyPerm = await hasHistoryPermission();
    if (!historyPerm) {
      return { ok: true, consent, historyGranted: false };
    }
    const alreadyEnabled = consent.scopes.historyAndOnboarding && historyListenerAttached;
    const updatedConsent = consent.scopes.historyAndOnboarding ? consent : await saveDataConsent({
      ...consent,
      updatedAt: Date.now(),
      scopes: {
        ...consent.scopes,
        historyAndOnboarding: true
      }
    });
    await attachHistoryListenerIfGranted();
    if (!alreadyEnabled) {
      await syncTabsAndHistory(true);
      await collectAndSendOnboardingData();
    }
    return { ok: true, consent: updatedConsent, historyGranted: true };
  }
  ext.runtime.onInstalled.addListener(
    (details) => runSafely(async () => {
      await ensureAlarms();
      const consent = await getDataConsent();
      await sendHeartbeatAndPollCommands();
      if (hasAffirmativeConsent(consent)) {
        await attachHistoryListenerIfGranted();
        await syncTabsAndHistory(true);
        await collectAndSendOnboardingData();
        await reportCurrentActivity();
      } else if (details?.reason === "install" && consent.status === "undecided") {
        if (ext.runtime?.getURL && ext.tabs?.create) {
          try {
            await ext.tabs.create({ url: ext.runtime.getURL("popup/popup.html?onboarding=1") });
          } catch {
          }
        }
      }
    })
  );
  ext.runtime.onStartup.addListener(
    () => runSafely(async () => {
      await ensureAlarms();
      await attachHistoryListenerIfGranted();
      await sendHeartbeatAndPollCommands();
      await syncTabsAndHistory(true);
      await reportCurrentActivity();
    })
  );
  runSafely(ensureAlarmsIfMissing);
  runSafely(attachHistoryListenerIfGranted);
  if (ext.permissions?.onAdded) {
    ext.permissions.onAdded.addListener(
      (added) => runSafely(async () => {
        if (added.permissions?.includes("history")) {
          await enableHistoryScopeIfConsented();
        }
      })
    );
  }
  if (ext.permissions?.onRemoved) {
    ext.permissions.onRemoved.addListener(
      (removed) => runSafely(async () => {
        if (removed.permissions?.includes("history")) {
          detachHistoryListener();
          const consent = await getDataConsent();
          if (consent.status === "granted" && consent.scopes.historyAndOnboarding) {
            await saveDataConsent({
              ...consent,
              updatedAt: Date.now(),
              scopes: {
                ...consent.scopes,
                historyAndOnboarding: false
              }
            });
          }
        }
      })
    );
  }
  ext.alarms.onAlarm.addListener(
    (alarm) => runSafely(async () => {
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
        await getOverrides();
        const tabs = await ext.tabs.query({});
        const recheckMessage = { type: "RECHECK_BLOCK_STATUS" };
        for (const tab of tabs) {
          if (typeof tab.id === "number" && extractDomain(tab.url) === domain) {
            try {
              await ext.tabs.sendMessage(tab.id, recheckMessage);
            } catch {
            }
          }
        }
        await reportCurrentActivity();
      }
    })
  );
  ext.tabs.onActivated.addListener(
    () => runSafely(async () => {
      await reportCurrentActivity();
      await sendHeartbeatAndPollCommands();
    })
  );
  ext.tabs.onUpdated.addListener(
    (tabId, changeInfo, tab) => runSafely(async () => {
      if (changeInfo.status === "complete" && tab.url) {
        if (isHelmOAuthCallbackUrl(tab.url)) {
          await bridgeFetch2("/api/extension/focus-helm", { method: "POST", body: "{}" });
          try {
            await ext.tabs.remove(tabId);
          } catch {
          }
          return;
        }
        await syncTabsAndHistory(false);
        await reportCurrentActivity();
      }
    })
  );
  ext.tabs.onRemoved.addListener(
    () => runSafely(async () => {
      await syncTabsAndHistory(false);
    })
  );
  ext.windows.onFocusChanged.addListener(
    (windowId) => runSafely(async () => {
      const noneId = ext.windows?.WINDOW_ID_NONE ?? -1;
      if (windowId !== noneId) {
        await sendHeartbeatAndPollCommands();
      }
      await reportCurrentActivity();
    })
  );
  if (ext.idle?.onStateChanged) {
    ext.idle.onStateChanged.addListener(
      () => runSafely(async () => {
        await reportCurrentActivity();
      })
    );
  }
  var POPUP_ONLY_MESSAGE_TYPES = /* @__PURE__ */ new Set([
    "SET_DATA_CONSENT",
    "HISTORY_PERMISSION_GRANTED",
    "TOGGLE_BLOCK_DOMAIN",
    "TOGGLE_CALM_PLATFORM",
    "GET_POPUP_STATE",
    "GET_DATA_CONSENT",
    "CREATE_TASK"
  ]);
  ext.runtime.onMessage.addListener((rawMessage, sender, sendResponse) => {
    if (ext.runtime?.id && sender?.id && sender.id !== ext.runtime.id) {
      sendResponse({ ok: false, error: "Untrusted message sender" });
      return false;
    }
    const message = rawMessage;
    if (message?.type && POPUP_ONLY_MESSAGE_TYPES.has(message.type) && sender?.tab != null) {
      sendResponse({ ok: false, error: "Privileged message not permitted from content script" });
      return false;
    }
    runSafely(async () => {
      try {
        switch (message?.type) {
          case "GET_BLOCK_STATUS": {
            const url = typeof message.url === "string" ? message.url : sender.tab?.url ?? null;
            const status = await getBlockStatusForUrl(url);
            if (status.shouldBlock && status.domain) {
              await recordUsageDelta({ domain: status.domain, activeSeconds: 0, blockedAttempts: 1 });
            }
            sendResponse({ ok: true, ...status });
            return;
          }
          case "SET_SITE_OVERRIDE": {
            const domain = extractDomain(message.url ?? sender.tab?.url);
            const mode = message.mode;
            const config = await getBlocklistConfig();
            if (isLockdownActive(config)) {
              sendResponse({ ok: false, error: "Captain's Lockdown is active" });
              return;
            }
            if (!domain || !["two_min", "dim", "unrestricted"].includes(mode)) {
              sendResponse({ ok: false, error: "Invalid domain or override mode" });
              return;
            }
            if (mode === "unrestricted") {
              const [desktopConnected, focusContext] = await Promise.all([
                isDesktopConnected(),
                getFocusContext()
              ]);
              if (desktopConnected && focusContext.isActive) {
                sendResponse({
                  ok: false,
                  error: "Unrestricted access is unavailable during an active Focus Block"
                });
                return;
              }
            }
            const override = await setOverride(domain, mode);
            await reportCurrentActivity();
            sendResponse({ ok: true, override });
            return;
          }
          case "FOCUS_HELM": {
            const fromBlocker = Boolean(message.fromBlocker);
            const consent = await getDataConsent();
            const allowActivityTelemetry = canCollectActiveTabActivity(consent);
            const domain = allowActivityTelemetry ? extractDomain(message.url ?? sender.tab?.url) : null;
            const reason = message.reason === "stuck" ? "stuck" : message.reason === "steer_back" ? "steer_back" : void 0;
            if (fromBlocker && domain && allowActivityTelemetry) {
              await recordUsageDelta({
                domain,
                activeSeconds: 0,
                returnedToHelmCount: 1
              });
              await flushUsageBuffer();
            }
            const focusPayload = {
              fromBlocker,
              ...allowActivityTelemetry ? { domain } : {},
              ...reason ? { reason } : {}
            };
            const res = await bridgeFetch2("/api/extension/focus-helm", {
              method: "POST",
              body: JSON.stringify(focusPayload)
            });
            if (!res.ok) {
              sendResponse({
                ok: false,
                desktopReachable: false,
                reason: res.reason,
                error: HELM_DESKTOP_OFFLINE_MESSAGE
              });
              return;
            }
            if (message.closeTab && typeof sender.tab?.id === "number") {
              try {
                await ext.tabs.remove(sender.tab.id);
              } catch {
              }
            }
            sendResponse({ ok: true, desktopReachable: true });
            return;
          }
          case "CREATE_TASK": {
            const payload = message.payload;
            const res = await bridgeFetch2("/api/extension/tasks", {
              method: "POST",
              body: JSON.stringify(payload)
            });
            if (!res.ok) {
              sendResponse({
                ok: false,
                desktopReachable: false,
                reason: res.reason,
                error: HELM_DESKTOP_OFFLINE_MESSAGE
              });
              return;
            }
            sendResponse({ ok: true, desktopReachable: true, data: res.data });
            return;
          }
          case "GET_DATA_CONSENT": {
            const consent = await getDataConsent();
            const browserName = detectBrowserName();
            const historyGranted = await hasHistoryPermission();
            const historySupported = browserName !== "Safari" && (isHistoryApiSupported() || Boolean(ext.permissions?.request));
            sendResponse({
              ok: true,
              consent,
              historySupported,
              historyGranted
            });
            return;
          }
          case "SET_DATA_CONSENT": {
            const decision = message.decision;
            if (decision === "granted") {
              const historyPerm = await hasHistoryPermission();
              const includeHistory = Boolean(message.includeHistory) && historyPerm;
              const consent = await saveDataConsent(
                createGrantedConsent(Date.now(), { includeHistory })
              );
              await attachHistoryListenerIfGranted();
              await syncTabsAndHistory(true);
              if (includeHistory) {
                await collectAndSendOnboardingData();
              }
              await reportCurrentActivity();
              sendResponse({ ok: true, consent, historyGranted: historyPerm });
              return;
            }
            if (decision === "declined") {
              const consent = await saveDataConsent(createDeclinedConsent(Date.now()));
              detachHistoryListener();
              await ext.storage.local.set({ [STORAGE_USAGE_BUFFER_KEY]: {} });
              await saveActiveTracking({
                domain: null,
                isBlockedTarget: false,
                lastTickMs: Date.now()
              });
              try {
                await ext.action.setBadgeText({ text: "" });
              } catch {
              }
              if (ext.permissions?.remove && await hasHistoryPermission()) {
                try {
                  await ext.permissions.remove({ permissions: ["history"] });
                } catch {
                }
              }
              sendResponse({
                ok: true,
                consent,
                historyGranted: await hasHistoryPermission()
              });
              return;
            }
            sendResponse({ ok: false, error: "Invalid consent decision" });
            return;
          }
          case "GET_POPUP_STATE": {
            await sendHeartbeatAndPollCommands();
            const connected = await isDesktopConnected();
            const consent = await getDataConsent();
            const [activeTab] = await ext.tabs.query({ active: true, currentWindow: true });
            const blockStatus = await getBlockStatusForUrl(activeTab?.url);
            const blocklist = await getBlocklistConfig();
            const calmPlatform = detectCalmPlatform(blockStatus.domain);
            const browserName = detectBrowserName();
            const historyGranted = await hasHistoryPermission();
            const historySupported = browserName !== "Safari" && (isHistoryApiSupported() || Boolean(ext.permissions?.request));
            const snapshot = {
              ok: true,
              connected,
              consent,
              browserName,
              historySupported,
              historyGranted,
              tab: activeTab ? {
                title: activeTab.title ?? "",
                url: activeTab.url ?? "",
                domain: blockStatus.domain
              } : null,
              blockStatus,
              blocklistEnabled: blocklist.enabled,
              lockdownActive: isLockdownActive(blocklist),
              calmPlatform,
              calmPlatformEnabled: calmPlatform ? Boolean(blocklist.calmMode[calmPlatform]) : false
            };
            sendResponse(snapshot);
            return;
          }
          case "HISTORY_PERMISSION_GRANTED": {
            const result = await enableHistoryScopeIfConsented();
            if (!result.ok) {
              sendResponse({ ok: false, error: result.error });
              return;
            }
            sendResponse({
              ok: true,
              consent: result.consent,
              historyGranted: result.historyGranted
            });
            return;
          }
          case "TOGGLE_BLOCK_DOMAIN": {
            const domain = typeof message.domain === "string" ? message.domain.toLowerCase().trim() : "";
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
            const nextDomains = exists ? config.procrastinationDomains.filter((d) => d.toLowerCase() !== domain) : [...config.procrastinationDomains, domain];
            const nextConfig = {
              ...config,
              enabled: exists ? config.enabled : true,
              procrastinationDomains: nextDomains,
              updatedAt: Date.now()
            };
            await saveBlocklistConfig(nextConfig);
            const syncRes = await bridgeFetch2("/api/extension/blocklist", {
              method: "POST",
              body: JSON.stringify(nextConfig)
            });
            sendResponse({ ok: true, blocked: !exists, syncedToDesktop: syncRes.ok });
            return;
          }
          case "TOGGLE_CALM_PLATFORM": {
            const platform = message.platform;
            if (!platform || !["youtube", "linkedin", "x", "reddit"].includes(platform)) {
              sendResponse({ ok: false });
              return;
            }
            const config = await getBlocklistConfig();
            const nextEnabled = !config.calmMode[platform];
            const nextConfig = {
              ...config,
              calmMode: {
                ...config.calmMode,
                [platform]: nextEnabled
              },
              updatedAt: Date.now()
            };
            await saveBlocklistConfig(nextConfig);
            const syncRes = await bridgeFetch2("/api/extension/blocklist", {
              method: "POST",
              body: JSON.stringify(nextConfig)
            });
            sendResponse({ ok: true, enabled: nextEnabled, syncedToDesktop: syncRes.ok });
            return;
          }
          default:
            sendResponse({ ok: false, error: "Unknown message type" });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    });
    return true;
  });
})();
