# Helm Extension

Chrome Manifest V3 companion extension for the **Helm** desktop app (`Apollo/apollo-app/`).

## Features
- **Browser Tab & History Search:** Indexes open tabs and 90-day browsing history so Helm's Search Panel can find and switch to tabs or open past pages.
- **OAuth Tab Auto-Close:** Automatically closes Helm OAuth callback tabs upon completion and focuses the Helm desktop window.
- **Active Tab & Procrastination Tracking:** Reports active Chrome website to Helm's Mini HUD and large Captain Pip widget.
- **Playful Sad Pip Procrastination Blocker & Browser Guard:** Full-screen Shadow DOM guard asking *"Are you sure you want to procrastinate?"* with 4 options (Load Helm for `+2m` Focus ROI, 2-minute pass, Dim B&W mode, or Unrestricted) plus:
  - **Focus-Synced & Scheduled Blocking:** Automatically guard during Work Hours, active Helm Focus Blocks, or both.
  - **Daily Distraction Allowance:** Shared daily time budget across blocked sites with a live floating countdown pill; auto-locks until midnight once spent.
  - **Granular Path & `!exception` Rules + Allowlist Only Mode (Pro):** Match specific paths (`youtube.com/shorts`), carve out exceptions (`!reddit.com/r/typescript`), or lock browsing to `productiveDomains` + your active Helm task's URL.
  - **Captain's Lockdown & Anti-Impulse Challenge (Pro):** Uncancelable timed lockdown that removes all bypass buttons, or an optional focus-phrase typing challenge before unlocking.
  - **Calm Mode Feed Blocker (Pro):** Surgical in-page CSS hiding for YouTube Shorts/Home/Sidebar, LinkedIn Feed, X "For You"/Trending, and Reddit Home/Popular — with a 1-click toggle in the popup.
  - **Local Detour Telemetry:** Syncs active domain time and "Steered back to Helm" wins locally to Helm's SQLite DB for Weekly Patterns.
- **Quick Add to Helm Popup:** Click the extension icon (`Alt+Shift+H`) to add the current webpage to Today, Tomorrow, or Backlog using Helm's rapid-add syntax (`~30m`, `@tomorrow`, `!high`, `#Chrome`).
- **Onboarding Intelligence:** Detects productivity tools from browser history, surfaces the top 50 most visited websites for AI classification, and offers opt-in LinkedIn job title capture for Captain Pip's context.

## Development

```bash
npm install
npm run icons     # Regenerate 16/48/128 PNG icons
npm run typecheck # Strict TypeScript check
npm test          # Vitest unit tests
npm run build     # Build MV3 bundle into dist/
```

### Load in Chrome
1. Run `npm run build`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder.
