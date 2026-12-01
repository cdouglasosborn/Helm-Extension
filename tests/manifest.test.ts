import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_OPTIONAL_PERMISSIONS,
  ALLOWED_PERMISSIONS,
  DEV_BRIDGE_HOST_PERMISSION,
  PROD_BRIDGE_HOST_PERMISSION,
  buildManifestForTarget,
  validateBaseManifest,
  validateTargetManifest,
  type ExtensionManifest,
} from '../scripts/manifestPolicy.mjs';

const EXT_ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(EXT_ROOT, 'public');
const BASE_MANIFEST_PATH = path.join(PUBLIC_DIR, 'manifest.json');

function readBaseManifest(): ExtensionManifest {
  return JSON.parse(fs.readFileSync(BASE_MANIFEST_PATH, 'utf8')) as ExtensionManifest;
}

describe('MV3 manifest.json CWS compliance & permission audit (APO-23)', () => {
  it('locks tracked public/manifest.json host_permissions strictly to http://127.0.0.1:13793/*', () => {
    const manifest = readBaseManifest();
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.host_permissions).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
    expect(manifest.browser_specific_settings).toBeUndefined();
    expect(() => validateBaseManifest(manifest)).not.toThrow();
  });

  it('requests only actively-used v1.0 permissions and keeps history strictly optional', () => {
    const manifest = readBaseManifest();
    expect(manifest.permissions).toEqual([...ALLOWED_PERMISSIONS]);
    expect(manifest.optional_permissions).toEqual([...ALLOWED_OPTIONAL_PERMISSIONS]);
    expect(manifest.permissions).not.toContain('history');
    expect(manifest.permissions).not.toContain('activeTab');
    expect(manifest.permissions).not.toContain('declarativeNetRequest');
    expect(manifest.permissions).not.toContain('scripting');
  });

  it('references only real icon files in public/', () => {
    const manifest = readBaseManifest();
    const iconRefs = new Set([
      ...Object.values(manifest.icons ?? {}),
      ...Object.values(manifest.action?.default_icon ?? {}),
    ]);
    expect(iconRefs.size).toBeGreaterThan(0);
    for (const relPath of iconRefs) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, relPath))).toBe(true);
    }
  });

  it('produces compliant production manifests for Chromium, Firefox, and Safari', () => {
    const base = readBaseManifest();

    const chromium = buildManifestForTarget(base, 'chromium', 'production');
    expect(chromium.host_permissions).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
    expect(chromium.background?.service_worker).toBe('background.js');
    expect(chromium.browser_specific_settings).toBeUndefined();

    const firefox = buildManifestForTarget(base, 'firefox', 'production');
    expect(firefox.host_permissions).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
    expect(firefox.background?.scripts).toEqual(['background.js']);
    expect(firefox.browser_specific_settings?.gecko?.id).toBe('helm-companion@helmapp.com');

    const safari = buildManifestForTarget(base, 'safari', 'production');
    expect(safari.host_permissions).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
    expect(safari.optional_permissions).toBeUndefined();
  });

  it('hard-locks production host_permissions even if devHostPermissions is passed accidentally', () => {
    const base = readBaseManifest();
    const prod = buildManifestForTarget(base, 'chromium', 'production', {
      devHostPermissions: [DEV_BRIDGE_HOST_PERMISSION],
    });
    expect(prod.host_permissions).toEqual([PROD_BRIDGE_HOST_PERMISSION]);
  });

  it('allows dev port 23793 only in dev builds (APO-22 coordination) and still forbids wildcards', () => {
    const base = readBaseManifest();
    const devManifest = buildManifestForTarget(base, 'chromium', 'dev', {
      devHostPermissions: [DEV_BRIDGE_HOST_PERMISSION],
    });
    expect(devManifest.name).toContain('(Dev)');
    expect(devManifest.host_permissions).toEqual([DEV_BRIDGE_HOST_PERMISSION]);

    expect(() =>
      buildManifestForTarget(base, 'chromium', 'dev', {
        devHostPermissions: ['http://localhost/*'],
      }),
    ).toThrow(/forbidden wildcard or localhost/i);

    expect(() =>
      buildManifestForTarget(base, 'chromium', 'dev', {
        devHostPermissions: ['http://127.0.0.1/*'],
      }),
    ).toThrow(/forbidden wildcard or localhost/i);
  });

  it('rejects localhost, port wildcards, dev port 23793, and <all_urls> in production manifests', () => {
    const base = readBaseManifest();
    const forbiddenHostLists = [
      ['http://localhost/*'],
      ['http://localhost:13793/*'],
      ['http://127.0.0.1/*'],
      ['http://127.0.0.1:*/*'],
      [DEV_BRIDGE_HOST_PERMISSION],
      [PROD_BRIDGE_HOST_PERMISSION, DEV_BRIDGE_HOST_PERMISSION],
      ['<all_urls>'],
      ['*://*/*'],
    ];

    for (const host_permissions of forbiddenHostLists) {
      const candidate: ExtensionManifest = { ...structuredClone(base), host_permissions };
      expect(() => validateTargetManifest(candidate, { target: 'chromium', buildEnv: 'production' })).toThrow();
      expect(() => validateBaseManifest(candidate)).toThrow();
    }
  });

  it('rejects unused, speculative, or high-risk permissions in manifest.json', () => {
    const base = readBaseManifest();
    const disallowed = [
      'history',
      'activeTab',
      'declarativeNetRequest',
      'scripting',
      'cookies',
      'webNavigation',
      'debugger',
      'nativeMessaging',
    ];

    for (const perm of disallowed) {
      const candidate: ExtensionManifest = {
        ...structuredClone(base),
        permissions: [...(base.permissions ?? []), perm],
      };
      expect(() => validateTargetManifest(candidate, { target: 'chromium', buildEnv: 'production' })).toThrow(
        /disallowed or unaudited permission/i,
      );
    }
  });
});
