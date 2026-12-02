# Chrome Web Store Listing & Submission Guide — Helm Extension

> **Last Updated:** 2026-12-01  
> **Current Version:** 1.0.0  
> **Build Artifact for CWS & Edge:** `helm-extension-chromium.zip` (generated via `npm run zip`)

This document is your **field-by-field copy-paste guide** for every section of the Chrome Web Store Developer Dashboard. Every field is written to satisfy Chrome Web Store Program Policies (Single Purpose, Minimum Permissions, User Data Privacy, and Honest Functionality) and maximize first-submission approval odds.

---

## 1. Store Listing Tab

### Extension Name `[REQUIRED]`
> Must match `manifest.json` `"name"` exactly. Max 75 characters. Avoid third-party trademarks (do not include "Chrome", "YouTube", "LinkedIn", etc.).

```text
Helm — Focus & Productivity Companion
```

### Summary / Short Description `[REQUIRED]`
> Max 132 characters. Must match `manifest.json` `"description"`. Lead with concrete function, no marketing fluff.

```text
Block distracting websites, save pages as focus tasks, and switch open tabs with your Helm desktop workspace.
```
*(109 characters)*

### Detailed Description `[REQUIRED]`
> Max 16,000 characters. **Note:** Chrome Web Store strips Markdown formatting — paste the plain text below verbatim. No technical/implementation jargon (no mentions of service workers, Shadow DOM, APIs, localhost ports, or scraping).

```text
Helm Focus Companion helps you stay focused while browsing by guarding distracting websites, hiding algorithmic feeds, and connecting your browser to your Helm desktop workspace.

KEY FEATURES
• Distraction Guard — Block distracting websites on your personal blocklist during work hours, active focus sessions, or on demand. When you visit a blocked site, Captain Pip offers a gentle pause so you can return to your focus plan, take a timed 2-minute pass, or view the site in a calm black-and-white dim mode.
• Calm Mode for Social & Video Sites — Optionally hide distracting algorithmic feeds and Shorts shelves on supported sites while keeping search, direct links, and messages usable. Toggle Calm Mode per site with one click.
• Daily Allowance & Focus Lock — Set a shared daily time budget for distracting sites or activate a timed focus lock that removes bypass buttons until your session ends.
• One-Click Task Capture — Click the Helm toolbar icon (or press Alt+Shift+H) on any webpage to save it directly into your Helm desktop workspace under Today, Tomorrow, or Backlog with duration and priority tags.
• Open Tab Switching & Optional History Search — Search and jump back to open browser tabs from Helm. Optionally enable local history access inside the popup to search recently visited pages from Helm as well.
• Works Standalone or with Helm Desktop — Distraction blocking and Calm Mode work immediately in your browser even when the Helm desktop app is not running.

HOW TO USE
1. On install (or when first opening the Helm popup), review the local-only data disclosure and click "Allow & Connect" to enable tab switching and optional history search, or click "Decline (Quick Add & Blocker only)" to stay strictly local.
2. Click the Helm icon in your browser toolbar (or press Alt+Shift+H) anytime.
3. Click "Block this site" to immediately guard any distracting domain, or toggle "Calm Mode" on supported sites.
4. With the Helm desktop app running, type or edit the page title and click "Add to Helm" to save the webpage as a task.
5. (Optional) Click "Enable" next to History Search in the popup if you want Helm to search your recent browsing history locally, or click "Manage / Revoke" in the popup to stop sync anytime.

PRIVACY
Your browsing data stays on your device. Before any tab, active-domain, or history data is read, Helm presents a prominent disclosure and waits for your affirmative consent ("Allow & Connect"). This extension communicates only with your local Helm desktop application on your own computer — never with external third-party servers, advertisers, or analytics providers. Browser history access is strictly opt-in and off by default, and you can revoke consent anytime from the popup. Raw browsing history and open tabs are never uploaded to the cloud; saved tasks and daily per-domain focus stats only sync across your own devices if you explicitly enable encrypted Cloud Sync in Helm Desktop. Read the full policy at https://www.helmplanner.com/privacy.html.

PERMISSIONS EXPLAINED
• Tabs & Windows — Lets you switch to open tabs from Helm and detects when you visit a site on your personal blocklist.
• Site Access (Websites You Visit) — Required only to display the distraction blocker screen and optional Calm Mode feed filter on websites you choose to guard. The extension does not read form inputs, passwords, or private page content.
• History (Optional) — Disabled by default. Only requested if you click "Enable" in the popup to search recent pages from Helm.

SUPPORT
Questions, feedback, or bug reports? Contact support@helmplanner.com or visit https://www.helmplanner.com.

Version 1.0.0 — Initial release with distraction guard, Calm Mode, standalone blocking, quick task capture, and optional local history search.
```

### Category `[REQUIRED]`
```text
Productivity
```

### Primary Language `[REQUIRED]`
```text
English
```

### Official URLs `[RECOMMENDED]`
- **Homepage URL:** `https://www.helmplanner.com`
- **Support URL:** `https://www.helmplanner.com` *(and support email: `support@helmplanner.com`)*

---

## 2. Graphics & Assets

| Asset | Required? | Exact Dimensions | Format | Status | Filename |
|---|---|---|---|---|---|
| Store Icon | **REQUIRED** | `128×128` px | PNG (24-bit, no heavy alpha halo) | ✅ Ready | `public/icons/icon-128.png` |
| Screenshot 1 | **REQUIRED** | `1280×800` or `640×400` px | PNG or JPEG (no alpha) | ⬜ Create before upload | `store-assets/screenshot-1-blocker.png` |
| Screenshot 2 | Recommended | `1280×800` or `640×400` px | PNG or JPEG (no alpha) | ⬜ Create before upload | `store-assets/screenshot-2-popup.png` |
| Screenshot 3 | Recommended | `1280×800` or `640×400` px | PNG or JPEG (no alpha) | ⬜ Create before upload | `store-assets/screenshot-3-calm-mode.png` |
| Small Promo Tile | Recommended | `440×280` px | PNG or JPEG (no alpha) | ⬜ Create before upload | `store-assets/promo-small.png` |
| Marquee Promo Tile | Optional | `1400×560` px | PNG or JPEG (no alpha) | ⬜ Optional | `store-assets/promo-marquee.png` |

### What Each Screenshot Should Show (for higher approval & conversion)
1. **Screenshot 1 (Blocker in Action):** Captain Pip's full-screen distraction guard over a sample webpage showing the 4 choices (*Load up Helm instead*, *Access for 2 minutes*, *Dim black & white*, *Access fully*).
2. **Screenshot 2 (Toolbar Popup):** The Helm popup open over an article showing quick task capture (`Today / Tomorrow / Backlog`, duration, priority), the *Block this site* button, and *Calm Mode* toggle.
3. **Screenshot 3 (Dim Mode / Floating Pill):** A webpage in calm black-and-white dim mode with the subtle countdown pill in the bottom-right corner.

> **Tip:** Do not include copyrighted brand logos prominently in screenshots if avoidable, and ensure screenshots accurately reflect the current UI.

---

## 3. Privacy Practices Tab (HIGHEST REJECTION RISK — READ CAREFULLY)

### Single Purpose Description `[REQUIRED]`
> Must be **one narrow, specific sentence**. Do NOT list 4–5 unrelated features; tie everything to ONE clear purpose.

```text
Guards distracting websites and connects your browser tabs to your local Helm focus workspace so you can stay focused and capture pages as tasks.
```

### Permission Justifications `[REQUIRED]`
> The Chrome Web Store dashboard displays one text box for each permission in `manifest.json`. Paste the exact justification for each below. Never write "needed for the extension to work".

| Permission | Manifest Section | Exact Justification to Paste in CWS Dashboard |
|---|---|---|
| `tabs` | `permissions` | After the user grants affirmative consent on the pre-collection disclosure screen, reads open tab titles and URLs so the extension can detect when the user navigates to a domain on their personal blocklist, capture the active page title/URL when the user clicks the toolbar icon to save a task, allow switching to open tabs from the local Helm desktop app, and automatically close completed local Helm sign-in callback tabs. |
| `storage` | `permissions` | Stores the user's explicit data-collection consent decision, personal blocklist, Calm Mode preferences, temporary 2-minute/dim-mode passes, daily distraction budget usage, and local connection state on-device. |
| `alarms` | `permissions` | Schedules periodic local sync with the Helm desktop app (only when consent is granted), flushes local focus-time summaries, and automatically re-enables site blocking when a user's 2-minute pass expires. |
| `idle` | `permissions` | Checks whether the user is actively using the browser or idle/away so daily distraction budget timers only count active browsing time and pause when the user steps away. |
| `history` | `optional_permissions` | Strictly optional and disabled by default. Requested only after affirmative user consent when the user clicks "Allow & Connect" or "Enable" in the extension popup so they can search recently visited pages locally from their Helm desktop app and receive local onboarding suggestions for websites they frequently visit. |
| `http://127.0.0.1:13793/*` | `host_permissions` | Allows the extension to communicate exclusively with the user's locally running Helm desktop application over the loopback interface (127.0.0.1) to sync blocklist settings, open tabs, and user-created tasks. No external servers are contacted. |
| `http://*/*`, `https://*/*` | `content_scripts` (Host Permissions Justification) | Required because users can add any custom website to their personal blocklist or allowlist. The content script checks whether the current URL matches the user's blocklist or Calm Mode settings and, only when matched, displays the Captain Pip distraction guard overlay or applies CSS to hide distracting feeds. It never reads form inputs, credentials, or private page content. |

### Are you using remote code? `[REQUIRED]`
- Select: **No, I am not using Remote code**
- *Verification:* All JavaScript is bundled locally into `dist/` by esbuild. There are no external `<script>` tags, no `eval()`, no `new Function()`, and no dynamically fetched executable code.

### Data Usage Disclosures `[REQUIRED]`
> **CRITICAL:** CWS reviewers cross-check these checkboxes against your code and your privacy policy. Because the extension reads open tab URLs/titles, tracks active domain time locally, and (when opted in) reads browser history and transmits them to the local Helm desktop app on `127.0.0.1`, declare **Web history** and **User activity** honestly! Checking "No data collected" when using `tabs` + `history` + `fetch()` is a common **Data Disclosure Mismatch** rejection.

**What user data do you plan to collect from users now or in the future?**

| CWS Checkbox | Check? | Explanation (matches `PRIVACY.md`) |
|---|---|---|
| Personally identifiable information | ☐ **Unchecked** | Extension does not collect names, emails, addresses, or profile data. |
| Health information | ☐ **Unchecked** | Not collected. |
| Financial and payment information | ☐ **Unchecked** | Not collected. |
| Authentication information | ☐ **Unchecked** | Not collected (never reads cookies, passwords, or auth tokens). |
| Personal communications | ☐ **Unchecked** | Not collected. |
| Location | ☐ **Unchecked** | Not collected. |
| **Web history** | ☑ **CHECKED** | Reads open tab URLs/titles (and, only if the user opts into the optional `history` permission, up to 90 days of local visit history) strictly over localhost (`127.0.0.1:13793`) to power tab/history search and distraction blocking in the user's local Helm Desktop SQLite workspace. Raw history and open tab lists never reach `www.helmplanner.com` or external servers. |
| **User activity** | ☑ **CHECKED** | Tracks active time spent on domains (while the browser is focused and not idle) and Browser Guard detour telemetry (blocked attempts / returns to Helm) over localhost (`127.0.0.1:13793`) to the local Helm Desktop SQLite workspace. Aggregated daily per-domain telemetry reaches `www.helmplanner.com` only if the user explicitly signs in and enables AES-256-GCM Encrypted Cloud Sync V3. |
| Website content | ☐ **Unchecked** | Content script only injects the blocker UI / Calm Mode CSS and never scrapes or reads page DOM content. |

### Data Use Certifications `[REQUIRED]`
Check **all three** boxes:
- ☑ **I do not sell or transfer user data to third parties, outside of the approved use cases**
- ☑ **I do not use or transfer user data for purposes that are unrelated to my item's single purpose**
- ☑ **I do not use or transfer user data to determine creditworthiness or for lending purposes**

### Privacy Policy URL `[REQUIRED]`
> Must be a live, publicly accessible URL (no login wall, no 404). Published in `Helm Website/public/privacy.html` and linked from the `www.helmplanner.com` homepage footer (both `/privacy.html` and `/privacy/extension` serve the policy without login).

```text
https://www.helmplanner.com/privacy.html
```
*(Alternative route that also serves the same policy with HTTP 200: `https://www.helmplanner.com/privacy/extension`.)*

---

## 4. Distribution Tab & Reviewer Testing Instructions

### Visibility & Regions
- **Visibility:** `Public` (or `Unlisted` for beta testing first)
- **Regions:** `All regions`
- **Pricing:** `Free`

### Reviewer Testing Instructions (Test Instructions Box) `[HIGHLY RECOMMENDED]`
> **Why this matters:** Companion extensions for desktop apps are frequently rejected as "broken" when reviewers install the extension without the desktop app running. Paste the instructions below into the **Test Instructions** field in the CWS dashboard so reviewers can verify every feature in under 60 seconds without needing to install anything else!

```text
This extension works both standalone in Chrome and as a companion to the Helm desktop app (via local loopback http://127.0.0.1:13793).

Pre-Collection Disclosure & Consent Verification:
1. On fresh install, an onboarding consent disclosure opens automatically (`popup/popup.html?onboarding=1`) explaining what data can be read (90-day history search, active tab domain for Browser Guard, top 50 visited sites for productivity tool detection), that data goes only to local Helm Desktop on 127.0.0.1:13793 and is never sold, and how to revoke anytime.
2. Zero browsing history, tab index, onboarding, or activity collection occurs before the user clicks "Allow & Connect".
3. Click "Decline (Quick Add & Blocker only)" to verify local-only mode, or click "Allow & Connect" to verify the optional `history` permission prompt and connection flow. You can switch or revoke anytime via "Manage / Revoke" -> "Revoke Consent & Stop Sync" in the popup.

How to test WITHOUT the Helm desktop app (Standalone Mode):
1. Navigate to any standard webpage (for example, https://example.com or https://www.youtube.com).
2. Click the Helm toolbar icon (or press Alt+Shift+H). If you have not yet chosen on the disclosure screen, click "Decline (Quick Add & Blocker only)" (or "Allow & Connect") to reach the main popup, which displays "Standalone Mode".
3. Click "Block this site" in the popup footer. The Captain Pip distraction guard overlay immediately appears on the webpage with options to take a 2-minute pass, enable Dim black & white mode, or continue unrestricted.
4. Click "Dim black & white" to verify the grayscale dim filter and floating bottom-right pill, or click "Access for 2 minutes" to verify the live countdown pill.
5. On YouTube, X, LinkedIn, or Reddit, click "Calm Mode" in the popup footer to toggle feed-hiding CSS on and off.
6. (Optional) Click "Review & Enable" -> "Allow & Connect" (or "Enable" next to "Optional: search recent history from Helm") in the popup to verify the runtime optional permission prompt for `history`, and "Manage / Revoke" -> "Revoke Consent & Stop Sync" to verify revocation.

Note on Task Capture:
Clicking "Add to Helm" sends the task to the user's locally running Helm desktop app on 127.0.0.1:13793. When the desktop app is not running, the popup displays a clear message noting that Helm desktop is offline while standalone blocking and Calm Mode continue working normally.
```

---

## 5. Multi-Browser Distribution (95%+ Desktop Coverage)

Running `npm run build` generates ready-to-publish packages for every major desktop browser:

| Browser Family | Market Share | Build Folder / ZIP | Store / Distribution |
|---|---|---|---|
| **Google Chrome, Brave, Arc, Opera, Vivaldi** | ~70% | `dist/` → `helm-extension-chromium.zip` | Chrome Web Store (all Chromium browsers install directly from CWS) |
| **Microsoft Edge** | ~13% | `dist/` → `helm-extension-chromium.zip` | Microsoft Edge Add-ons Partner Center (accepts the exact same Chromium ZIP, usually approves in 1–3 days) |
| **Mozilla Firefox** | ~7% | `dist-firefox/` → `helm-extension-firefox.zip` | Firefox Add-ons (AMO) — includes `browser_specific_settings.gecko` and `background.scripts` |
| **Apple Safari (macOS)** | ~9% overall (~25–30% on Mac) | `dist-safari/` | Wrap with `xcrun safari-web-extension-converter dist-safari --project-location ./safari-wrapper --app-name "Helm Companion" --macos-only` and bundle inside the Helm macOS app or Mac App Store |

---

## 6. Pre-Publish Verification Checklist

Before uploading to the Chrome Web Store:
- [ ] Run `npm run typecheck && npm test && npm run zip:all` with zero errors.
- [ ] Confirm `helm-extension-chromium.zip` contains **no** `.map` files, `.DS_Store`, `CHROMEWEBSTORE.md`, `README.md`, or `node_modules/`.
- [ ] Load `dist/` unpacked in `chrome://extensions` and test:
  - [ ] Blocking a site from the popup while Helm desktop is closed (Standalone Mode)
  - [ ] 2-minute pass countdown & Dim B&W mode
  - [ ] Calm Mode toggle on YouTube/Reddit/X/LinkedIn
  - [ ] Optional "Enable History Search" permission prompt
  - [ ] Saving a task while Helm desktop is open
- [ ] Host `PRIVACY.md` at a live HTTPS URL and verify it loads with HTTP 200 in an incognito window.
- [ ] Create at least 1 screenshot (`1280×800` PNG) and upload `public/icons/icon-128.png`.
- [ ] Verify the publisher contact email in the CWS Account tab is verified and monitored.

---

## 7. Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 1.0.0 | 2026-12-01 | Added pre-collection local-only disclosure and affirmative consent gate (`Allow & Connect`, `Decline`, and `Manage / Revoke -> Revoke Consent & Stop Sync`) before reading history, open tabs, active-tab activity, or onboarding top-50 sites. | Ready for Submission |
| 1.0.0 | 2026-11-28 | Initial CWS-compliant cross-browser release: standalone + Helm-synced distraction guard, Calm Mode, quick task capture, opt-in local history search, removed LinkedIn scraping & unused permissions, added Chrome/Edge/Firefox/Safari build targets. | Ready for Submission |
