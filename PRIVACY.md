# Privacy Policy — Helm Focus & Productivity Companion

**Last Updated:** 2026-12-01

This Privacy Policy describes how the **Helm — Focus & Productivity Companion** browser extension ("the Extension") handles your data.

## Core Privacy Principle: Local-Only by Design & Affirmative Consent

The Extension is built to keep your browsing data on your own computer. It communicates **exclusively** with the Helm desktop application running locally on your machine (`http://127.0.0.1:13793`) and **never** transmits your browsing history, open tabs, or activity telemetry to external servers, third-party analytics services, or advertisers.

Before the Extension reads any open tab lists, active-tab domain activity, browsing history, or onboarding top-site data, it displays a prominent pre-collection privacy disclosure and waits for your explicit affirmative consent (**Allow & Connect**).

- **If you decline:** Zero tab indexing, active-tab activity reporting, history reads, or top-50 onboarding site exports occur. Quick Add (manual task saving), Browser Guard, and Calm Mode still work locally.
- **Revoke anytime:** Open the Extension popup and click **Manage / Revoke → Revoke Consent & Stop Sync** (or remove the optional `history` permission in your browser's extension settings) to immediately stop all collection and clear buffered telemetry.

## What Data the Extension Accesses

1. **Open Browser Tabs (Titles & URLs):**
   - Used locally to detect when you visit a website on your personal distraction blocklist, pre-fill the page title/URL when you save a page as a task, switch to open tabs from Helm, and automatically close completed Helm local sign-in tabs.
2. **Active Browsing Activity (Domain & Active Time):**
   - While your browser window is focused and you are active (not idle), the Extension tracks active time spent on domains and distraction-guard interactions (blocked attempts and returns to Helm) locally to enforce daily distraction budgets and display local focus summaries in Helm.
3. **Browser History & Onboarding Sites (Optional, Opt-In Only):**
   - Browser history access is **disabled by default**.
   - Only after you grant affirmative consent (**Allow & Connect**) and grant the optional `history` permission (either during onboarding or by clicking **Enable** in the Extension popup) will the Extension read recent 90-day website visits locally to let you search your history from Helm and detect your top 50 visited sites / productivity tools during Helm onboarding.
   - You can revoke consent at any time via **Manage / Revoke → Revoke Consent & Stop Sync** in the popup or in your browser's extension settings.
4. **Local Settings & Preferences:**
   - Your personal blocklist, allowlist, Calm Mode settings, daily budget usage, and temporary 2-minute or dim-mode passes are stored locally in your browser's extension storage (`storage.local` / `storage.session`).

## What Data the Extension Does NOT Collect

- We do **not** collect personally identifiable information (name, email, phone number, or account profile data).
- We do **not** read webpage content, form inputs, passwords, cookies, or authentication tokens.
- We do **not** use third-party analytics, tracking pixels, or advertising SDKs.
- We do **not** sell, rent, or share user data with any third party.

## Data Storage, Transmission, and Retention

- **Storage:** Extension preferences and temporary counters are stored locally in your browser. Synced tab indexes, optional history indexes, and local focus summaries are stored locally by your Helm desktop application on your own device.
- **External Transmission:** The Extension itself makes **zero** network requests to external internet servers.
- **Deletion:** You can clear all Extension data at any time by uninstalling the Extension or clearing extension storage in your browser settings.

## Chrome Web Store Limited Use Disclosure

The use of information received from browser APIs adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements:
- Data is never sold or transferred to third parties.
- Data is used solely to provide the Extension's focus-guarding, task-capture, and local tab/history search features.
- Data is never used for advertising, profiling, or creditworthiness/lending decisions.

## Changes to This Policy

If our data practices change in a future release, we will update this Privacy Policy and the "Last Updated" date above before publishing the updated version.

## Contact

If you have questions or privacy requests, please contact us at **support@helmapp.com**.
