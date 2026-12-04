import { describe, expect, it } from 'vitest';
import {
  computeTopWebsites,
  detectOnboardingTools,
  domainMatchesRule,
  extractDomain,
  isHelmOAuthCallbackUrl,
} from '../src/shared/domains';

describe('Helm Extension domain & onboarding helpers', () => {
  it('extracts normalized domains and ignores localhost/chrome URLs', () => {
    expect(extractDomain('https://www.YouTube.com/watch?v=123')).toBe('youtube.com');
    expect(extractDomain('https://app.linear.app/helm/issues')).toBe('app.linear.app');
    expect(extractDomain('http://127.0.0.1:13791/callback')).toBeNull();
    expect(extractDomain('chrome://extensions')).toBeNull();
  });

  it('matches subdomains cleanly', () => {
    expect(domainMatchesRule('m.youtube.com', 'youtube.com')).toBe(true);
    expect(domainMatchesRule('youtube.com', 'youtube.com')).toBe(true);
    expect(domainMatchesRule('notyoutube.com', 'youtube.com')).toBe(false);
  });

  it('detects Helm OAuth callback URLs', () => {
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:13791/callback?code=abc&state=123')).toBe(true);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:13791/auth/callback?claim=abc&state=123')).toBe(true);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:13793/api/extension/heartbeat')).toBe(false);
    expect(isHelmOAuthCallbackUrl('https://google.com')).toBe(false);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:23791/callback?code=abc', 'dev')).toBe(true);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:23791/auth/callback?claim=abc', 'dev')).toBe(true);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:13791/callback?code=abc', 'dev')).toBe(false);
    expect(isHelmOAuthCallbackUrl('http://127.0.0.1:23791/callback?code=abc', 'production')).toBe(false);
  });

  it('detects tools for Helm onboarding sorted by visit count', () => {
    const tools = detectOnboardingTools([
      { url: 'https://mail.google.com/mail/u/0/', visitCount: 40, lastVisitTime: 1000 },
      { url: 'https://linear.app/helm/issue/1', visitCount: 85, lastVisitTime: 2000 },
      { url: 'https://www.notion.so/roadmap', visitCount: 15, lastVisitTime: 1500 },
      { url: 'https://www.youtube.com/watch?v=abc', visitCount: 100, lastVisitTime: 3000 },
    ]);
    expect(tools.map((t) => t.providerId)).toEqual(['linear', 'gmail', 'notion']);
    expect(tools[0]?.visitCount).toBe(85);
  });

  it('computes top N most common websites aggregated by domain', () => {
    const top = computeTopWebsites(
      [
        { url: 'https://www.youtube.com/watch?v=1', title: 'Video 1', visitCount: 30, lastVisitTime: 100 },
        { url: 'https://www.youtube.com/watch?v=2', title: 'YouTube', visitCount: 20, lastVisitTime: 200 },
        { url: 'https://github.com/org/repo', title: 'GitHub', visitCount: 35, lastVisitTime: 150 },
        { url: 'http://localhost:3000', title: 'Dev', visitCount: 999, lastVisitTime: 500 },
      ],
      50,
    );
    expect(top).toHaveLength(2);
    expect(top[0]?.domain).toBe('youtube.com');
    expect(top[0]?.visitCount).toBe(50);
    expect(top[1]?.domain).toBe('github.com');
    expect(top[1]?.visitCount).toBe(35);
  });
});
