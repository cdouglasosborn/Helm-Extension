import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEV_BRIDGE_HOST_PERMISSION,
  DEV_BRIDGE_PORT,
  PROD_BRIDGE_HOST_PERMISSION,
  PROD_BRIDGE_PORT,
  buildManifestForTarget,
  resolveBuildConfig,
  validateGeneratedManifestHostPermissions,
} from '../scripts/build.mjs';
import {
  DEV_OAUTH_LOOPBACK_PORT,
  PROD_OAUTH_LOOPBACK_PORT,
  getBridgeBaseUrl,
  getBridgePort,
  getOAuthLoopbackPort,
} from '../src/shared/appEnv';

const baseManifest = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'public/manifest.json'), 'utf8'),
) as Record<string, unknown>;

describe('Extension Dev vs Prod isolation & manifest policy (APO-22)', () => {
  it('resolves bridge URLs, bridge ports, and OAuth loopback ports per environment', () => {
    expect(getBridgePort('production')).toBe(PROD_BRIDGE_PORT);
    expect(getBridgePort('staging')).toBe(PROD_BRIDGE_PORT);
    expect(getBridgePort('dev')).toBe(DEV_BRIDGE_PORT);

    expect(getBridgeBaseUrl('production')).toBe('http://127.0.0.1:13793');
    expect(getBridgeBaseUrl('staging')).toBe('http://127.0.0.1:13793');
    expect(getBridgeBaseUrl('dev')).toBe('http://127.0.0.1:23793');

    expect(getOAuthLoopbackPort('production')).toBe(PROD_OAUTH_LOOPBACK_PORT);
    expect(getOAuthLoopbackPort('staging')).toBe(PROD_OAUTH_LOOPBACK_PORT);
    expect(getOAuthLoopbackPort('dev')).toBe(DEV_OAUTH_LOOPBACK_PORT);
  });

  it('hard-locks production and staging host_permissions to 127.0.0.1:13793/*', () => {
    const pollutedBase = {
      ...structuredClone(baseManifest),
      host_permissions: ['http://127.0.0.1:23793/*', 'http://localhost/*'],
    };

    for (const env of ['production', 'staging'] as const) {
      for (const target of ['chromium', 'firefox', 'safari'] as const) {
        const out = buildManifestForTarget(pollutedBase, target, env);
        expect(out['host_permissions']).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
        if (env === 'production') {
          expect(String(out['name'])).not.toContain('(Dev)');
          expect(String(out['name'])).not.toContain('(Staging)');
        } else {
          expect(String(out['name'])).toContain('(Staging)');
        }
      }
    }
  });

  it('targets 127.0.0.1:23793/* with Dev naming and isolated Firefox Gecko ID in dev builds', () => {
    const cfg = resolveBuildConfig('dev');
    expect(cfg.bridgePort).toBe(23793);
    expect(cfg.bridgeBaseUrl).toBe('http://127.0.0.1:23793');
    expect(cfg.hostPermissions).toEqual([DEV_BRIDGE_HOST_PERMISSION]);

    const chromium = buildManifestForTarget(baseManifest, 'chromium', 'dev');
    expect(chromium['host_permissions']).toEqual([DEV_BRIDGE_HOST_PERMISSION]);
    expect(String(chromium['name'])).toMatch(/\(Dev\)$/);

    const firefox = buildManifestForTarget(baseManifest, 'firefox', 'dev') as Record<string, unknown>;
    expect(firefox['host_permissions']).toEqual([DEV_BRIDGE_HOST_PERMISSION]);
    expect(
      (firefox['browser_specific_settings'] as { gecko?: { id?: string } })?.gecko?.id,
    ).toBe('helm-companion-dev@helmapp.com');

    const safari = buildManifestForTarget(baseManifest, 'safari', 'dev');
    expect(safari['host_permissions']).toEqual([DEV_BRIDGE_HOST_PERMISSION]);
    expect(safari['optional_permissions']).toBeUndefined();
  });

  it('rejects dev port, localhost, or wildcard host_permissions in production manifests', () => {
    for (const badPattern of [
      DEV_BRIDGE_HOST_PERMISSION,
      'http://localhost/*',
      'http://127.0.0.1/*',
      '<all_urls>',
    ]) {
      expect(() =>
        validateGeneratedManifestHostPermissions({ host_permissions: [badPattern] }, 'production'),
      ).toThrow();
    }
    expect(() =>
      validateGeneratedManifestHostPermissions(
        { host_permissions: [PROD_BRIDGE_HOST_PERMISSION, DEV_BRIDGE_HOST_PERMISSION] },
        'production',
      ),
    ).toThrow();
    expect(() =>
      validateGeneratedManifestHostPermissions(
        { host_permissions: [PROD_BRIDGE_HOST_PERMISSION] },
        'production',
      ),
    ).not.toThrow();
  });
});
