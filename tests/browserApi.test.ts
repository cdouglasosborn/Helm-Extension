import { describe, expect, it } from 'vitest';
import { detectBrowserName } from '../src/shared/browserApi';

describe('Cross-browser detection helper', () => {
  it('identifies Chrome, Edge, Brave, Opera, Vivaldi, Firefox, and Safari accurately', () => {
    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        false,
      ),
    ).toBe('Chrome');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        false,
      ),
    ).toBe('Edge');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        true,
      ),
    ).toBe('Brave');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0',
        false,
      ),
    ).toBe('Opera');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Vivaldi/7.0.0.0',
        false,
      ),
    ).toBe('Vivaldi');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
        false,
      ),
    ).toBe('Firefox');

    expect(
      detectBrowserName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
        false,
      ),
    ).toBe('Safari');

    expect(detectBrowserName('', false)).toBe('Browser');
  });
});
