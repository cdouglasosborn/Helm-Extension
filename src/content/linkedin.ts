import type { LinkedInProfileData } from '../shared/protocol';

/**
 * Extracts the user's name, job title/headline, company, and location from a LinkedIn profile page.
 * Only runs when explicitly requested by Helm during onboarding or settings.
 */
function scrapeProfileFromDom(): LinkedInProfileData {
  const nameEl =
    document.querySelector('h1.text-heading-xlarge') ??
    document.querySelector('main h1');
  const headlineEl =
    document.querySelector('.text-body-medium.break-words') ??
    document.querySelector('[data-generated-suggestion-target*="headline"]') ??
    document.querySelector('main section h1 + div');
  const locationEl =
    document.querySelector('.text-body-small.inline.t-black--light.break-words') ??
    document.querySelector('span.text-body-small.inline');

  const name = nameEl?.textContent?.replace(/\s+/g, ' ').trim() || null;
  const headline = headlineEl?.textContent?.replace(/\s+/g, ' ').trim() || null;
  const location = locationEl?.textContent?.replace(/\s+/g, ' ').trim() || null;

  let jobTitle = headline;
  let company: string | null = null;

  if (headline) {
    // Common LinkedIn headline patterns: "Senior PM at Stripe", "Founder @ Acme", "Staff Engineer | Google"
    const atMatch = headline.match(/^(.+?)\s+(?:at|@)\s+([^|•–—-]+)$/i);
    if (atMatch) {
      jobTitle = atMatch[1]?.trim() || headline;
      company = atMatch[2]?.trim() || null;
    } else {
      const pipeParts = headline.split(/[|•–—]/).map((p) => p.trim()).filter(Boolean);
      if (pipeParts.length > 0) {
        jobTitle = pipeParts[0]!;
      }
    }
  }

  return {
    name,
    jobTitle,
    company,
    location,
    headline,
    profileUrl: window.location.href,
    scrapedAt: new Date().toISOString(),
  };
}

async function runIfRequested(): Promise<void> {
  try {
    const check = await chrome.runtime.sendMessage({ type: 'CHECK_LINKEDIN_SCRAPE_NEEDED' });
    if (!check?.ok || !check.shouldScrape) return;

    // Wait briefly for LinkedIn's SPA header to render
    let profile = scrapeProfileFromDom();
    if (!profile.name && !profile.headline) {
      await new Promise((resolve) => setTimeout(resolve, 1800));
      profile = scrapeProfileFromDom();
    }

    await chrome.runtime.sendMessage({
      type: 'LINKEDIN_PROFILE_SCRAPED',
      profile,
    });
  } catch {
    // Ignore if extension reloaded
  }
}

void runIfRequested();
