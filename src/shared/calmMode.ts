import type { CalmModeConfig } from './protocol';

export type CalmPlatform = keyof CalmModeConfig;

export function detectCalmPlatform(domain: string | null | undefined): CalmPlatform | null {
  if (!domain) return null;
  const d = domain.toLowerCase().replace(/^www\./, '');
  if (d === 'youtube.com' || d.endsWith('.youtube.com') || d === 'youtu.be') return 'youtube';
  if (d === 'linkedin.com' || d.endsWith('.linkedin.com')) return 'linkedin';
  if (d === 'x.com' || d.endsWith('.x.com') || d === 'twitter.com' || d.endsWith('.twitter.com')) {
    return 'x';
  }
  if (d === 'reddit.com' || d.endsWith('.reddit.com')) return 'reddit';
  return null;
}

export function getCalmPlatformLabel(platform: CalmPlatform): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'linkedin':
      return 'LinkedIn';
    case 'x':
      return 'X / Twitter';
    case 'reddit':
      return 'Reddit';
  }
}

/**
 * Returns surgical CSS rules to hide algorithmic feeds while keeping direct links,
 * search, messages, and profiles usable.
 */
export function getCalmModeCssForUrl(
  rawUrl: string | null | undefined,
  domain: string | null | undefined,
  calmMode: CalmModeConfig | undefined,
): { platform: CalmPlatform; css: string; isBlockedShortRoute: boolean } | null {
  if (!calmMode || !rawUrl) return null;
  const platform = detectCalmPlatform(domain);
  if (!platform || !calmMode[platform]) return null;

  let pathname = '/';
  try {
    pathname = new URL(rawUrl).pathname.toLowerCase();
  } catch {
    pathname = '/';
  }

  switch (platform) {
    case 'youtube': {
      const isShortsRoute = pathname.startsWith('/shorts');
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
    case 'linkedin': {
      const isFeedRoute = pathname === '/' || pathname.startsWith('/feed');
      const css = isFeedRoute
        ? `
          /* Hide LinkedIn algorithmic feed & news rail, keep messaging & nav */
          main.scaffold-layout__main .feed-shared-update-v2,
          main.scaffold-layout__main [data-id^="urn:li:activity"],
          .scaffold-finite-scroll__content,
          aside.scaffold-layout__aside .news-module {
            display: none !important;
          }
        `
        : '';
      return { platform, css, isBlockedShortRoute: false };
    }
    case 'x': {
      const css = `
        /* Hide X / Twitter Trending & Explore sidebar */
        [data-testid="sidebarColumn"] [aria-label*="Trending"],
        [data-testid="sidebarColumn"] [aria-label*="Timeline: Trending"],
        [data-testid="sidebarColumn"] aside[aria-label*="Who to follow"] {
          display: none !important;
        }
        ${
          pathname === '/home' || pathname === '/'
            ? `[data-testid="primaryColumn"] [aria-label*="Timeline: Your Home Timeline"] { display: none !important; }`
            : ''
        }
      `;
      return { platform, css, isBlockedShortRoute: false };
    }
    case 'reddit': {
      const isFeed = pathname === '/' || pathname.startsWith('/r/popular') || pathname.startsWith('/r/all');
      const css = isFeed
        ? `
          shreddit-feed,
          [data-testid="frontpage-sidebar"],
          .ListingLayout-outerContainer .rpBJOHq2PR60pnwJlUyP0 {
            display: none !important;
          }
        `
        : '';
      return { platform, css, isBlockedShortRoute: false };
    }
  }
}
