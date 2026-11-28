import { describe, expect, it } from 'vitest';
import {
  isBlockingWindowActive,
  isLockdownActive,
  isUrlInRuleList,
  isUrlTargetForBlocking,
  normalizeBlocklistConfig,
  urlMatchesRule,
} from '../src/shared/domains';
import { detectCalmPlatform, getCalmModeCssForUrl } from '../src/shared/calmMode';

describe('Granular URL path & exception rules', () => {
  it('matches whole domains, subdomains, and specific paths', () => {
    expect(urlMatchesRule('https://www.youtube.com/shorts/abc123', 'youtube.com/shorts')).toBe(true);
    expect(urlMatchesRule('https://www.youtube.com/watch?v=123', 'youtube.com/shorts')).toBe(false);
    expect(urlMatchesRule('https://old.reddit.com/r/all', 'reddit.com/r/all')).toBe(true);
    expect(urlMatchesRule('https://mail.google.com/mail/u/0/', 'mail.google.com')).toBe(true);
    expect(urlMatchesRule('https://docs.google.com/document/d/1', 'mail.google.com')).toBe(false);
  });

  it('respects !exception rules over broader domain blocks', () => {
    const rules = ['reddit.com', '!reddit.com/r/typescript'];
    expect(isUrlInRuleList('https://www.reddit.com/r/funny', rules)).toBe(true);
    expect(isUrlInRuleList('https://www.reddit.com/r/typescript/comments/123', rules)).toBe(false);
  });

  it('supports allowlist-only mode with automatic focus task domain allowance', () => {
    const cfg = normalizeBlocklistConfig({
      enabled: true,
      listMode: 'allowlist',
      productiveDomains: ['github.com', 'docs.google.com'],
    });
    expect(isUrlTargetForBlocking('https://github.com/org/repo', cfg)).toBe(false);
    expect(isUrlTargetForBlocking('https://news.ycombinator.com/', cfg)).toBe(true);
    expect(
      isUrlTargetForBlocking('https://linear.app/team/issue/1', cfg, {
        isActive: true,
        title: 'Fix bug',
        targetUrl: 'https://linear.app/team/issue/1',
        targetDomain: 'linear.app',
      }),
    ).toBe(false);
  });
});

describe('Focus-synced & scheduled blocking windows + Captain Lockdown', () => {
  it('activates only during Focus Blocks in focus_only mode', () => {
    const cfg = normalizeBlocklistConfig({ enabled: true, scheduleMode: 'focus_only' });
    expect(isBlockingWindowActive(cfg, { isActive: false, title: null, targetUrl: null, targetDomain: null }).active).toBe(false);
    const active = isBlockingWindowActive(cfg, {
      isActive: true,
      title: 'Deep Work',
      targetUrl: null,
      targetDomain: null,
    });
    expect(active.active).toBe(true);
    expect(active.reason).toContain('Deep Work');
  });

  it('evaluates active days and hours accurately in scheduled mode', () => {
    const cfg = normalizeBlocklistConfig({
      enabled: true,
      scheduleMode: 'scheduled',
      activeDays: [1, 2, 3, 4, 5],
      activeStartTime: '09:00',
      activeEndTime: '17:00',
    });
    // Wednesday 10:30 local
    const wedMorning = new Date(2026, 10, 25, 10, 30).getTime();
    // Wednesday 20:00 local
    const wedNight = new Date(2026, 10, 25, 20, 0).getTime();
    // Saturday 11:00 local
    const satMorning = new Date(2026, 10, 28, 11, 0).getTime();

    expect(isBlockingWindowActive(cfg, null, wedMorning).active).toBe(true);
    expect(isBlockingWindowActive(cfg, null, wedNight).active).toBe(false);
    expect(isBlockingWindowActive(cfg, null, satMorning).active).toBe(false);
  });

  it('forces blocking active during Captain Lockdown even if disabled or off-hours', () => {
    const now = Date.now();
    const cfg = normalizeBlocklistConfig({
      enabled: false,
      scheduleMode: 'focus_only',
      lockdownUntilMs: now + 30 * 60_000,
    });
    expect(isLockdownActive(cfg, now)).toBe(true);
    const state = isBlockingWindowActive(cfg, null, now);
    expect(state.active).toBe(true);
    expect(state.lockdownActive).toBe(true);
  });
});

describe('Calm Mode surgical CSS', () => {
  it('detects supported platforms and returns feed-hiding CSS + Shorts route flag', () => {
    expect(detectCalmPlatform('youtube.com')).toBe('youtube');
    expect(detectCalmPlatform('x.com')).toBe('x');
    expect(detectCalmPlatform('linkedin.com')).toBe('linkedin');
    expect(detectCalmPlatform('reddit.com')).toBe('reddit');
    expect(detectCalmPlatform('github.com')).toBeNull();

    const shorts = getCalmModeCssForUrl('https://www.youtube.com/shorts/xyz', 'youtube.com', {
      youtube: true,
      linkedin: false,
      x: false,
      reddit: false,
    });
    expect(shorts?.isBlockedShortRoute).toBe(true);
    expect(shorts?.css).toContain('ytd-reel-shelf-renderer');

    const watch = getCalmModeCssForUrl('https://www.youtube.com/watch?v=123', 'youtube.com', {
      youtube: true,
      linkedin: false,
      x: false,
      reddit: false,
    });
    expect(watch?.isBlockedShortRoute).toBe(false);
  });
});
