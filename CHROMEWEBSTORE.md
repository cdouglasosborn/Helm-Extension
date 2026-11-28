# Helm Extension — Chrome Web Store Listing

**Last Updated:** 2026-11-28
**Current Version:** 1.0.0

## Store Listing Copy

- **Name:** Helm — Focus & Productivity Companion
- **Summary (<=132 chars):** Search browser tabs & history from Helm, save pages as tasks, auto-close OAuth tabs, and stay focused with Captain Pip.
- **Category:** Productivity

### Detailed Description
Helm Companion connects Google Chrome with your Helm desktop focus workspace so you can stay in flow without losing context:

- **Search Open Tabs & History from Helm:** Find any open browser tab or recently visited page right inside Helm's unified search panel and jump straight to it.
- **One-Click Task Capture:** Click the Helm icon on any webpage to save it to Today, Tomorrow, or Backlog with duration and priority tags.
- **Playful Procrastination Guard:** When you visit a distracting site, Captain Pip gently asks if you really want to procrastinate — letting you jump back to Helm, take a 2-minute pass, browse in a calm black-and-white dim mode, or continue unrestricted.
- **Automatic OAuth Cleanup:** Closes completed sign-in tabs automatically and returns focus to Helm.
- **Smarter Onboarding:** Optionally detects which productivity tools you already use, helps you choose which distracting sites to guard, and (only when you opt in) imports your LinkedIn role to personalize Captain Pip's coaching.

## Permissions Justification

| Permission | Plain-English Justification |
|---|---|
| `tabs` | Read open tab titles and URLs so Helm can search and switch to open tabs, detect active procrastination sites, and auto-close completed Helm OAuth tabs. |
| `history` | Index recent websites for Helm's local search, detect productivity tools during onboarding, and identify the user's 50 most visited domains for optional distraction guarding. |
| `storage` | Store the user's local distraction blocklist, temporary 2-minute/dim-mode passes, and Helm connection status. |
| `alarms` | Maintain periodic local sync with the Helm desktop app and automatically re-enable site blocking when a 2-minute pass expires. |
| `activeTab` | Capture the active webpage title and URL when the user clicks the Helm icon to create a task. |
| `scripting` | Support dynamic interaction with user-initiated pages when needed. |
| `idle` | Detect when the user is idle so Helm only reports active procrastination while they are actively browsing. |
| `http://127.0.0.1:13793/*` | Communicate exclusively with the user's local Helm desktop application over localhost. |
| `https://www.linkedin.com/*` | Only when the user explicitly opts in during onboarding, read their own LinkedIn job title to personalize Captain Pip's context. |
| `<all_urls>` | Display the Captain Pip distraction blocker overlay and optional black-and-white dim filter on any website the user chooses to add to their personal blocklist. |

## Privacy & Data Use
- All browser history, tab indexes, activity telemetry, and LinkedIn details stay strictly local between Chrome and the Helm desktop app on `127.0.0.1`.
- No browsing data is sold, shared with third parties, or uploaded to external servers unless the user explicitly invokes an AI feature inside Helm.

## Version History
- **1.0.0 (2026-11-28):** Initial release with tab/history search, OAuth tab auto-close, activity tracking, Sad Pip procrastination blocker (2-min, dim B&W, Load Helm, unrestricted), rapid task popup, onboarding tool detection, top 50 sites, and opt-in LinkedIn job title capture.
