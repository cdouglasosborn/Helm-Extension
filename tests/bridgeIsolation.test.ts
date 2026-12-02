import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  BRIDGE_REQUEST_TIMEOUT_MS,
  bridgeFetch,
  isDesktopConnected,
  STORAGE_CONNECTED_KEY,
} from '../src/background/bridgeClient';
import {
  ensureRepeatingAlarmSafe,
  sendExtensionMessage,
} from '../src/shared/browserApi';
import {
  HELM_BRIDGE_BASE_URL,
  HELM_BRIDGE_TIMEOUT_MS,
} from '../src/shared/protocol';

const EXT_ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(EXT_ROOT, 'src');

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('MV3 Local Network Access (LNA) isolation & service worker audit (APO-24)', () => {
  it('contains zero fetch() or direct network calls in content scripts, popup, or shared modules', () => {
    const restrictedDirs = ['content', 'popup', 'shared'];
    const networkCallPattern = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/;

    for (const subdir of restrictedDirs) {
      const files = collectTsFiles(path.join(SRC_DIR, subdir));
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        const source = fs.readFileSync(file, 'utf8');
        expect(source, `Direct network call found in ${path.relative(EXT_ROOT, file)}`).not.toMatch(
          networkCallPattern,
        );
      }
    }
  });

  it('contains zero references to 127.0.0.1 or port 13793 in content scripts or popup', () => {
    for (const subdir of ['content', 'popup']) {
      const files = collectTsFiles(path.join(SRC_DIR, subdir));
      for (const file of files) {
        const source = fs.readFileSync(file, 'utf8');
        expect(source, `Direct bridge host reference in ${path.relative(EXT_ROOT, file)}`).not.toMatch(
          /127\.0\.0\.1|13793/,
        );
      }
    }
  });

  it('isolates all fetch() calls exclusively to src/background/bridgeClient.ts with AbortSignal.timeout', () => {
    const backgroundFiles = collectTsFiles(path.join(SRC_DIR, 'background'));
    expect(backgroundFiles.length).toBeGreaterThan(0);

    for (const file of backgroundFiles) {
      const rel = path.relative(SRC_DIR, file);
      const source = fs.readFileSync(file, 'utf8');
      if (rel === path.join('background', 'bridgeClient.ts')) {
        expect(source).toContain('AbortSignal.timeout(');
      } else {
        expect(source, `Unexpected direct fetch() in ${rel}`).not.toMatch(/\bfetch\s*\(/);
      }
    }
  });

  it('uses chrome.alarms instead of setInterval for all service worker polling loops', () => {
    const backgroundFiles = collectTsFiles(path.join(SRC_DIR, 'background'));
    for (const file of backgroundFiles) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source, `Forbidden setInterval() in ${path.relative(EXT_ROOT, file)}`).not.toMatch(
        /\bsetInterval\s*\(/,
      );
    }

    const swIndex = fs.readFileSync(path.join(SRC_DIR, 'background', 'index.ts'), 'utf8');
    expect(swIndex).toContain('ext.alarms.onAlarm.addListener');
    expect(swIndex).toContain('ALARM_HEARTBEAT');
  });
});

describe('Service worker bridgeFetch timeout & refusal hardening (APO-24)', () => {
  it('defaults to a 3000ms timeout budget', () => {
    expect(HELM_BRIDGE_TIMEOUT_MS).toBe(3000);
    expect(BRIDGE_REQUEST_TIMEOUT_MS).toBe(3000);
    expect(HELM_BRIDGE_BASE_URL).toBe('http://127.0.0.1:13793');
  });

  it('attaches an AbortSignal and returns parsed JSON on 200 OK while marking desktop connected', async () => {
    const connectedUpdates: boolean[] = [];
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ ok: true, commands: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const result = await bridgeFetch<{ ok: boolean; commands: unknown[] }>(
      '/api/extension/heartbeat',
      { method: 'POST', body: '{}' },
      {
        fetchImpl: mockFetch,
        extensionVersion: '1.0.0',
        setConnected: async (connected) => {
          connectedUpdates.push(connected);
        },
      },
    );

    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { ok: true, commands: [] },
    });
    expect(capturedUrl).toBe('http://127.0.0.1:13793/api/extension/heartbeat');
    expect(capturedInit?.signal).toBeInstanceOf(AbortSignal);
    expect((capturedInit?.headers as Record<string, string>)['X-Helm-Extension-Version']).toBe('1.0.0');
    expect(connectedUpdates).toEqual([true]);
  });

  it('handles connection refusal cleanly without unhandled promise rejections', async () => {
    const connectedUpdates: boolean[] = [];
    const mockFetch: typeof fetch = async () => {
      throw new TypeError('fetch failed: connect ECONNREFUSED 127.0.0.1:13793');
    };

    const result = await bridgeFetch(
      '/api/extension/status',
      { method: 'GET' },
      {
        fetchImpl: mockFetch,
        extensionVersion: '1.0.0',
        setConnected: async (connected) => {
          connectedUpdates.push(connected);
        },
      },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('unreachable');
      expect(result.error).toContain('ECONNREFUSED');
    }
    expect(connectedUpdates).toEqual([false]);
  });

  it('aborts hung requests via AbortSignal.timeout without throwing', async () => {
    const connectedUpdates: boolean[] = [];
    const mockFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error('Missing AbortSignal'));
          return;
        }
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        signal.addEventListener(
          'abort',
          () => {
            reject(signal.reason);
          },
          { once: true },
        );
      });

    const start = Date.now();
    const result = await bridgeFetch(
      '/api/extension/heartbeat',
      { method: 'POST', body: '{}' },
      {
        fetchImpl: mockFetch,
        timeoutMs: 60,
        extensionVersion: '1.0.0',
        setConnected: async (connected) => {
          connectedUpdates.push(connected);
        },
      },
    );
    const elapsedMs = Date.now() - start;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('timeout');
    }
    expect(elapsedMs).toBeLessThan(1000);
    expect(connectedUpdates).toEqual([false]);
  });

  it('handles HTTP error status, invalid JSON, and storage errors without rejecting', async () => {
    const failingSetter = async () => {
      throw new Error('Storage unavailable');
    };

    const httpErrResult = await bridgeFetch(
      '/api/extension/tasks',
      { method: 'POST', body: '{}' },
      {
        fetchImpl: async () => new Response('Server error', { status: 503 }),
        extensionVersion: '1.0.0',
        setConnected: failingSetter,
      },
    );
    expect(httpErrResult.ok).toBe(false);
    if (!httpErrResult.ok) {
      expect(httpErrResult.reason).toBe('http_error');
      expect(httpErrResult.status).toBe(503);
    }

    const badJsonResult = await bridgeFetch(
      '/api/extension/status',
      { method: 'GET' },
      {
        fetchImpl: async () => new Response('{not-json', { status: 200 }),
        extensionVersion: '1.0.0',
        setConnected: failingSetter,
      },
    );
    expect(badJsonResult.ok).toBe(false);
    if (!badJsonResult.ok) {
      expect(badJsonResult.reason).toBe('invalid_json');
      expect(badJsonResult.status).toBe(200);
    }
  });

  it('reads desktop connected status safely from storage', async () => {
    expect(
      await isDesktopConnected({
        get: async () => ({ [STORAGE_CONNECTED_KEY]: true }),
      } as unknown as Pick<chrome.storage.StorageArea, 'get'>),
    ).toBe(true);

    expect(
      await isDesktopConnected({
        get: async () => {
          throw new Error('Storage read failed');
        },
      } as unknown as Pick<chrome.storage.StorageArea, 'get'>),
    ).toBe(false);
  });
});

describe('Typed runtime messaging & alarm helpers (APO-24)', () => {
  it('returns { ok: false } safely when runtime.sendMessage rejects or returns undefined', async () => {
    const rejectingApi = {
      runtime: {
        sendMessage: vi.fn().mockRejectedValue(new Error('Extension context invalidated')),
      },
    } as unknown as typeof chrome;

    const failed = await sendExtensionMessage({ type: 'FOCUS_HELM', closeTab: false }, rejectingApi);
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.desktopReachable).toBe(false);
      expect(failed.error).toContain('Extension context invalidated');
    }

    const emptyApi = {
      runtime: {
        sendMessage: vi.fn().mockResolvedValue(undefined),
      },
    } as unknown as typeof chrome;

    const empty = await sendExtensionMessage({ type: 'GET_POPUP_STATE' }, emptyApi);
    expect(empty.ok).toBe(false);
  });

  it('registers missing repeating alarms without resetting existing ones', async () => {
    const createMock = vi.fn().mockResolvedValue(undefined);
    const getMock = vi
      .fn()
      .mockResolvedValueOnce({ name: 'helm_heartbeat', periodInMinutes: 0.5 })
      .mockResolvedValueOnce(undefined);

    const prevChrome = (globalThis as { chrome?: unknown }).chrome;
    (globalThis as { chrome?: unknown }).chrome = {
      alarms: {
        get: getMock,
        create: createMock,
      },
    };

    try {
      await ensureRepeatingAlarmSafe('helm_heartbeat', 0.5);
      expect(createMock).not.toHaveBeenCalled();

      await ensureRepeatingAlarmSafe('helm_index_sync', 5);
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith('helm_index_sync', { periodInMinutes: 5 });
    } finally {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    }
  });
});
