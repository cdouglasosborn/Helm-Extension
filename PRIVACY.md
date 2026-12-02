# Privacy Policy — Helm Focus & Productivity Companion

**Last Updated:** 2026-12-01

This Privacy Policy describes how the **Helm — Focus & Productivity Companion** browser extension ("the Extension") handles your data. The canonical hosted policy is published at **https://www.helmplanner.com/privacy.html** (also accessible at **https://www.helmplanner.com/privacy/extension**).

## Core Privacy Principle: Local-Only by Design & Affirmative Consent

The Extension is built to keep your browsing data on your own computer. It communicates **exclusively** over localhost (`http://127.0.0.1:13793`) with your locally running Helm Desktop SQLite workspace and **never** transmits your browsing history, open tabs, or activity telemetry to external analytics services or advertisers.

- **What never reaches `www.helmplanner.com`:** Raw 90-day browsing history and open browser tab lists stay strictly on your device and are never uploaded to `www.helmplanner.com`.
- **Optional Encrypted Cloud Sync V3:** Only if you explicitly sign in to Helm Desktop and enable **Encrypted Cloud Sync V3** are tasks you saved from the Extension and aggregated daily per-domain Browser Guard detour telemetry (active seconds, blocked attempts, and returns to Helm) compressed (`gzip`) and encrypted with **AES-256-GCM** before syncing via `www.helmplanner.com` across your own authorized devices.

Before the Extension reads any open tab lists, active-tab domain activity, browsing history, or onboarding top-site data, it displays a prominent pre-collection privacy disclosure and waits for your explicit affirmative consent (**Allow & Connect**).

- **If you decline:** Zero tab indexing, active-tab activity reporting, history reads, or top-50 onboarding site exports occur. Quick Add (manual task saving), Browser Guard, and Calm Mode still work locally.
- **Revoke anytime:** Open the Extension popup and click **Manage / Revoke → Revoke Consent & Stop Sync** (or remove the optional `history` permission in your browser's extension settings) to immediately stop all collection and clear buffered telemetry.

## What Data the Extension Accesses

1. **Open Browser Tabs (Titles & URLs):**
   - Used locally to detect when you visit a website on your personal distraction blocklist, pre-fill the page title/URL when you save a page as a task, switch to open tabs from Helm, and automatically close completed Helm local sign-in tabs.
2. **Active Browsing Activity (Domain & Active Time):**
   - While your browser window is focused and you are active (not idle), the Extension tracks active time spent on domains and distraction-guard interactions (blocked attempts and returns to Helm) locally to enforce daily distraction budgets and display local focus summaries in Helm.
3. **90-Day Browser History & Onboarding Sites (Optional, Opt-In Only):**
   - Browser history access is **disabled by default**.
   - Only after you grant affirmative consent (**Allow & Connect**) and grant the optional `history` permission (either during onboarding or by clicking **Enable** in the Extension popup) will the Extension read up to 90 days of recent website visits locally (over `http://127.0.0.1:13793`) to let you search your history from Helm Desktop and detect your top 50 visited sites / productivity tools during Helm onboarding.
   - You can revoke consent at any time via **Manage / Revoke → Revoke Consent & Stop Sync** in the popup or by removing the optional `history` permission in your browser's extension settings.
4. **Local Settings & Preferences:**
   - Your personal blocklist, allowlist, Calm Mode settings, daily budget usage, and temporary 2-minute or dim-mode passes are stored locally in your browser's extension storage (`storage.local` / `storage.session`).

## What Data the Extension Does NOT Collect

- We do **not** collect personally identifiable information (name, email, phone number, or account profile data).
- We do **not** read webpage content, form inputs, passwords, cookies, or authentication tokens.
- We do **not** use third-party analytics, tracking pixels, or advertising SDKs.
- We do **not** sell, rent, or share user data with any third party.

## Data Storage, Transmission, and Retention

- **Storage:** Extension preferences and temporary counters are stored locally in your browser. Synced tab indexes, optional 90-day history indexes, tasks, and Browser Guard detour telemetry are stored locally in your Helm Desktop SQLite workspace on your own device.
- **External Transmission:** The Extension itself makes **zero** network requests to external internet servers. Derived workspace items (tasks you explicitly save and aggregated daily per-domain detour counters) reach `www.helmplanner.com` **only** if you explicitly sign in and enable Encrypted Cloud Sync V3 in Helm Desktop.
- **Deletion:** You can clear all Extension data at any time by uninstalling the Extension or clearing extension storage in your browser settings, and you can disable Cloud Sync V3 and delete any cloud backup from Helm at any time.

## Chrome Web Store Limited Use Disclosure

Helm's use and transfer of information received from Chrome APIs adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements:
- Data is never sold or transferred to third parties.
- Data is used solely to provide the Extension's focus-guarding, task-capture, and local tab/history search features.
- Data is never used for advertising, profiling, ML training, or creditworthiness/lending decisions.

## Changes to This Policy

If our data practices change in a future release, we will update this Privacy Policy and the "Last Updated" date above before publishing the updated version.

## Contact

If you have questions or privacy requests, please contact us at **privacy@helmplanner.com** or **support@helmplanner.com**.
