/**
 * MV3 Service Worker Bridge Client
 *
 * Isolates all HTTP requests to the local Helm Desktop bridge (`http://127.0.0.1:13793/api/extension/*`)
 * inside the background service worker context to comply with Chrome's Local Network Access (LNA)
 * rules, enforces a strict 3-second AbortSignal.timeout(3000) budget, and guarantees that connection
 * refusals or timeouts never escape as unhandled promise rejections.
 */

import { getExtensionApi } from '../shared/browserApi';
import {
  HELM_BRIDGE_BASE_URL,
  HELM_BRIDGE_TIMEOUT_MS,
  type BridgeFetchResult,
} from '../shared/protocol';

export const STORAGE_CONNECTED_KEY = 'helm_desktop_connected';
export const BRIDGE_REQUEST_TIMEOUT_MS = HELM_BRIDGE_TIMEOUT_MS;

export interface BridgeClientDeps {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
  extensionVersion?: string;
  setConnected?: (connected: boolean) => Promise<void>;
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'TimeoutError' || err.name === 'AbortError';
}

function createBridgeSignal(timeoutMs: number, callerSignal?: AbortSignal | null): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (callerSignal && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([callerSignal, timeoutSignal]);
  }
  return timeoutSignal;
}

async function persistConnectedState(
  connected: boolean,
  customSetter?: (connected: boolean) => Promise<void>,
): Promise<void> {
  try {
    if (customSetter) {
      await customSetter(connected);
      return;
    }
    const ext = getExtensionApi();
    await ext.storage.local.set({ [STORAGE_CONNECTED_KEY]: connected });
  } catch {
    // Non-fatal: storage write can fail if extension context is shutting down
  }
}

function resolveExtensionVersion(explicit?: string): string {
  if (explicit) return explicit;
  try {
    return getExtensionApi().runtime.getManifest().version;
  } catch {
    return '0.0.0';
  }
}

export async function isDesktopConnected(
  storage?: Pick<chrome.storage.StorageArea, 'get'>,
): Promise<boolean> {
  try {
    const area = storage ?? getExtensionApi().storage.local;
    const stored = await area.get(STORAGE_CONNECTED_KEY);
    return Boolean(stored[STORAGE_CONNECTED_KEY]);
  } catch {
    return false;
  }
}

/**
 * Executes an HTTP request against the local Helm Desktop bridge (`127.0.0.1:13793/api/extension/*`).
 * Must only be invoked from the MV3 background service worker.
 */
export async function bridgeFetch<T = unknown>(
  path: `/api/extension/${string}`,
  options?: RequestInit,
  deps?: BridgeClientDeps,
): Promise<BridgeFetchResult<T>> {
  if (!path.startsWith('/api/extension/')) {
    return {
      ok: false,
      reason: 'unreachable',
      error: `Invalid Helm bridge path: ${path}`,
    };
  }

  const baseUrl = deps?.baseUrl ?? HELM_BRIDGE_BASE_URL;
  const timeoutMs = deps?.timeoutMs ?? BRIDGE_REQUEST_TIMEOUT_MS;
  const fetchFn = deps?.fetchImpl ?? fetch;

  try {
    const signal = createBridgeSignal(timeoutMs, options?.signal);
    const res = await fetchFn(`${baseUrl}${path}`, {
      ...options,
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Helm-Extension-Version': resolveExtensionVersion(deps?.extensionVersion),
        ...(options?.headers ?? {}),
      },
    });

    if (!res.ok) {
      await persistConnectedState(false, deps?.setConnected);
      return {
        ok: false,
        status: res.status,
        reason: 'http_error',
        error: `Bridge responded with HTTP ${res.status}`,
      };
    }

    await persistConnectedState(true, deps?.setConnected);
    const text = await res.text();
    if (!text) {
      return { ok: true, status: res.status };
    }

    try {
      return {
        ok: true,
        status: res.status,
        data: JSON.parse(text) as T,
      };
    } catch (parseErr) {
      return {
        ok: false,
        status: res.status,
        reason: 'invalid_json',
        error: parseErr instanceof Error ? parseErr.message : String(parseErr),
      };
    }
  } catch (err) {
    await persistConnectedState(false, deps?.setConnected);
    return {
      ok: false,
      reason: isTimeoutError(err) ? 'timeout' : 'unreachable',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
