# Helm Extension

Cross-browser Manifest V3 companion extension for the **Helm** desktop focus workspace (`Apollo/apollo-app/`).

Supports **95%+ of desktop browser users** out of the box:
- **Chromium (`dist/`):** Google Chrome, Microsoft Edge, Brave, Arc, Opera, Vivaldi
- **Firefox (`dist-firefox/`):** Firefox 115+ (MV3 with `browser_specific_settings.gecko`)
- **Safari (`dist-safari/`):** macOS Safari 16+ (via `xcrun safari-web-extension-converter`)

## Features
- **Playful Sad Pip Procrastination Guard (Works Standalone or with Helm):** Full-screen Shadow DOM guard asking *"Are you sure you want to procrastinate?"* with 4 options (Load Helm for `+2m` Focus ROI, 2-minute pass, Dim B&W mode, or Unrestricted) plus:
  - **Focus-Synced & Scheduled Blocking:** Automatically guard during Work Hours, active Helm Focus Blocks, or both.
  - **Daily Distraction Allowance:** Shared daily time budget across blocked sites with a live floating countdown pill.
  - **Granular Path & `!exception` Rules + Allowlist Mode:** Match specific paths (`youtube.com/shorts`), carve out exceptions (`!reddit.com/r/typescript`), or lock browsing to `productiveDomains` + your active Helm task's URL.
  - **Captain's Lockdown & Anti-Impulse Challenge:** Uncancelable timed lockdown or optional focus-phrase typing challenge.
  - **Calm Mode Feed Blocker:** Surgical in-page CSS hiding for YouTube Shorts/Home/Sidebar, LinkedIn Feed, X Trending/Home, and Reddit Home/Popular — with a 1-click toggle in the popup.
- **Quick Add to Helm Popup (`Alt+Shift+H`):** Save the current webpage to Today, Tomorrow, or Backlog using Helm's rapid-add syntax (`~30m`, `@tomorrow`, `!high`, `#Edge`).
- **Open Tab Search & OAuth Tab Cleanup:** Indexes open tabs locally for Helm's Search Panel and auto-closes completed local Helm sign-in callback tabs.
- **Opt-In Local History Search:** History access is an **optional permission** (off by default) that users can enable with one click in the popup on Chromium and Firefox.

## Development & Building

```bash
npm install
npm run icons        # Regenerate 16/48/128 PNG icons
npm run typecheck    # Strict TypeScript check
npm test             # Vitest unit tests
npm run build        # Build dist/ (Chromium), dist-firefox/, and dist-safari/
npm run zip:all      # Package clean store ZIPs (excludes .map and dev files)
```

### Load Unpacked for Testing
- **Chrome / Edge / Brave / Arc:** Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select `dist/`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `dist-firefox/manifest.json`.
- **Safari (macOS):** Run:
  ```bash
  xcrun safari-web-extension-converter dist-safari --project-location ./safari-wrapper --app-name "Helm Companion" --macos-only
  ```

## Publishing
See [`CHROMEWEBSTORE.md`](./CHROMEWEBSTORE.md) for the complete field-by-field Chrome Web Store submission guide and [`PRIVACY.md`](./PRIVACY.md) for the ready-to-host privacy policy.
