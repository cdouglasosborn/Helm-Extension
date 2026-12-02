/**
 * Chrome Web Store / MV3 manifest policy & target builder for Helm Extension.
 *
 * Enforces:
 * - Production `host_permissions` is strictly locked to `http://127.0.0.1:13793/*`
 *   (zero `localhost/*`, zero port wildcards, zero dev port `23793`).
 * - Dev port `23793` (`http://127.0.0.1:23793/*`) is permitted ONLY in `dev` builds
 *   (coordination with APO-22).
 * - Only audited, actively-used v1.0 permissions remain in `permissions` and
 *   `optional_permissions` (and `history` is stripped for Safari).
 */

export const PROD_BRIDGE_HOST_PERMISSION = 'http://127.0.0.1:13793/*';
export const DEV_BRIDGE_HOST_PERMISSION = 'http://127.0.0.1:23793/*';

export const ALLOWED_PERMISSIONS = Object.freeze(['tabs', 'storage', 'alarms', 'idle']);
export const ALLOWED_OPTIONAL_PERMISSIONS = Object.freeze(['history']);

const ALLOWED_PERMISSION_SET = new Set(ALLOWED_PERMISSIONS);
const ALLOWED_OPTIONAL_PERMISSION_SET = new Set(ALLOWED_OPTIONAL_PERMISSIONS);
const ALLOWED_DEV_HOST_PERMISSIONS = new Set([
  PROD_BRIDGE_HOST_PERMISSION,
  DEV_BRIDGE_HOST_PERMISSION,
]);

const FORBIDDEN_HOST_PATTERNS = [
  /^<all_urls>$/i,
  /^\*:\/\//i,
  /^https?:\/\/localhost(?:[:/]|$)/i,
  /^https?:\/\/127\.0\.0\.1(?:\/|\*|:?\*)/i,
];

function collectStringArrayDuplicates(values) {
  const seen = new Set();
  const duplicates = [];
  for (const val of values) {
    if (seen.has(val)) duplicates.push(val);
    seen.add(val);
  }
  return duplicates;
}

/**
 * Validates the tracked base `public/manifest.json` before target transforms run.
 * Throws an Error listing every violation.
 */
export function validateBaseManifest(baseManifest) {
  const errors = [];

  if (!baseManifest || typeof baseManifest !== 'object') {
    throw new Error('Manifest policy violation: base manifest must be a JSON object.');
  }

  if (baseManifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3 (got ${String(baseManifest.manifest_version)})`);
  }

  if (baseManifest.browser_specific_settings) {
    errors.push(
      'Tracked public/manifest.json must not contain browser_specific_settings (generated for Firefox only)',
    );
  }

  if (/\((Dev|Staging)\)/i.test(String(baseManifest.name ?? ''))) {
    errors.push(`Tracked public/manifest.json name must not include Dev/Staging suffix: "${baseManifest.name}"`);
  }

  errors.push(...validatePermissionsList(baseManifest, { target: 'chromium' }));
  errors.push(...validateHostPermissions(baseManifest.host_permissions, { buildEnv: 'production' }));
  errors.push(...validateContentScripts(baseManifest.content_scripts));

  if (errors.length > 0) {
    throw new Error(`Base manifest policy violations:\n- ${errors.join('\n- ')}`);
  }
}

/**
 * Generates a browser- and environment-specific manifest from the tracked base manifest
 * and validates the output against CWS MV3 policy.
 */
export function buildManifestForTarget(baseManifest, target, buildEnv = 'production', options = {}) {
  const manifest = structuredClone(baseManifest);

  if (buildEnv === 'dev') {
    manifest.name = `${manifest.name} (Dev)`;
    if (Array.isArray(options.devHostPermissions) && options.devHostPermissions.length > 0) {
      manifest.host_permissions = [...options.devHostPermissions];
    }
  } else if (buildEnv === 'staging') {
    manifest.name = `${manifest.name} (Staging)`;
    manifest.host_permissions = [PROD_BRIDGE_HOST_PERMISSION];
  } else {
    // Hard-lock production host_permissions even if options were passed accidentally.
    manifest.host_permissions = [PROD_BRIDGE_HOST_PERMISSION];
  }

  if (target === 'firefox') {
    manifest.background = {
      scripts: ['background.js'],
    };
    manifest.browser_specific_settings = {
      gecko: {
        id:
          options.firefoxGeckoId ??
          (buildEnv === 'dev' ? 'helm-companion-dev@helmapp.com' : 'helm-companion@helmapp.com'),
        strict_min_version: '115.0',
      },
    };
  } else if (target === 'safari') {
    // Safari Web Extensions do not support the chrome.history API
    if (Array.isArray(manifest.optional_permissions)) {
      manifest.optional_permissions = manifest.optional_permissions.filter((p) => p !== 'history');
      if (manifest.optional_permissions.length === 0) {
        delete manifest.optional_permissions;
      }
    }
  }

  validateTargetManifest(manifest, { target, buildEnv });
  return manifest;
}

/**
 * Validates a generated target manifest (`chromium` | `firefox` | `safari`) for a given
 * build environment (`production` | `staging` | `dev`).
 */
export function validateTargetManifest(manifest, { target, buildEnv = 'production' }) {
  const errors = [];

  if (!manifest || typeof manifest !== 'object') {
    throw new Error(`Manifest policy violation (${target}): manifest must be a JSON object.`);
  }

  if (manifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3 (got ${String(manifest.manifest_version)})`);
  }

  if (buildEnv === 'production' && /\((Dev|Staging)\)/i.test(String(manifest.name ?? ''))) {
    errors.push(`production manifest name must not contain Dev/Staging suffix: "${manifest.name}"`);
  }

  errors.push(...validatePermissionsList(manifest, { target }));
  errors.push(...validateHostPermissions(manifest.host_permissions, { buildEnv }));
  errors.push(...validateContentScripts(manifest.content_scripts));

  if (target === 'chromium') {
    if (!manifest.background?.service_worker) {
      errors.push('chromium target requires background.service_worker');
    }
    if (manifest.browser_specific_settings) {
      errors.push('chromium target must not contain browser_specific_settings');
    }
  } else if (target === 'firefox') {
    if (!Array.isArray(manifest.background?.scripts) || manifest.background.scripts.length === 0) {
      errors.push('firefox target requires background.scripts');
    }
    if (!manifest.browser_specific_settings?.gecko?.id) {
      errors.push('firefox target requires browser_specific_settings.gecko.id');
    }
  } else if (target === 'safari') {
    if (!manifest.background?.service_worker) {
      errors.push('safari target requires background.service_worker');
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Manifest policy violations (${target}, env=${buildEnv}):\n- ${errors.join('\n- ')}`,
    );
  }
}

function validatePermissionsList(manifest, { target }) {
  const errors = [];

  if (!Array.isArray(manifest.permissions)) {
    errors.push('permissions must be an array');
  } else {
    for (const dup of collectStringArrayDuplicates(manifest.permissions)) {
      errors.push(`duplicate permission "${dup}"`);
    }
    for (const perm of manifest.permissions) {
      if (!ALLOWED_PERMISSION_SET.has(perm)) {
        errors.push(`disallowed or unaudited permission "${perm}" in permissions`);
      }
    }
  }

  const optionalPerms = manifest.optional_permissions ?? [];
  if (!Array.isArray(optionalPerms)) {
    errors.push('optional_permissions must be an array when present');
  } else {
    for (const dup of collectStringArrayDuplicates(optionalPerms)) {
      errors.push(`duplicate optional_permission "${dup}"`);
    }
    for (const perm of optionalPerms) {
      if (!ALLOWED_OPTIONAL_PERMISSION_SET.has(perm)) {
        errors.push(`disallowed or unaudited permission "${perm}" in optional_permissions`);
      }
    }
    if (target === 'safari' && optionalPerms.includes('history')) {
      errors.push('safari target must strip optional "history" permission');
    }
  }

  return errors;
}

function validateHostPermissions(hostPermissions, { buildEnv }) {
  const errors = [];

  if (!Array.isArray(hostPermissions) || hostPermissions.length === 0) {
    return ['host_permissions must be a non-empty array'];
  }

  for (const dup of collectStringArrayDuplicates(hostPermissions)) {
    errors.push(`duplicate host_permission "${dup}"`);
  }

  for (const pattern of hostPermissions) {
    if (typeof pattern !== 'string') {
      errors.push(`host_permission must be a string (got ${typeof pattern})`);
      continue;
    }
    if (FORBIDDEN_HOST_PATTERNS.some((re) => re.test(pattern))) {
      errors.push(`forbidden wildcard or localhost host_permission "${pattern}"`);
      continue;
    }
    if (buildEnv === 'dev') {
      if (!ALLOWED_DEV_HOST_PERMISSIONS.has(pattern)) {
        errors.push(
          `dev host_permission "${pattern}" is not allowed (only ${PROD_BRIDGE_HOST_PERMISSION} or ${DEV_BRIDGE_HOST_PERMISSION})`,
        );
      }
    } else if (pattern !== PROD_BRIDGE_HOST_PERMISSION) {
      errors.push(
        `${buildEnv} host_permission "${pattern}" is not allowed (must be strictly "${PROD_BRIDGE_HOST_PERMISSION}")`,
      );
    }
  }

  if (buildEnv !== 'dev') {
    if (hostPermissions.length !== 1 || hostPermissions[0] !== PROD_BRIDGE_HOST_PERMISSION) {
      errors.push(
        `${buildEnv} host_permissions must contain ONLY ["${PROD_BRIDGE_HOST_PERMISSION}"]`,
      );
    }
  }

  return errors;
}

function validateContentScripts(contentScripts) {
  const errors = [];
  if (!Array.isArray(contentScripts)) {
    return ['content_scripts must be an array'];
  }
  for (const entry of contentScripts) {
    if (!Array.isArray(entry?.matches) || entry.matches.length === 0) {
      errors.push('each content_scripts entry must specify matches');
      continue;
    }
    for (const match of entry.matches) {
      if (match === '<all_urls>') {
        errors.push('content_scripts.matches must not use <all_urls>; use explicit http://*/* and https://*/*');
      }
      if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(String(match))) {
        errors.push(`content_scripts.matches must not target localhost/127.0.0.1 ("${match}")`);
      }
    }
  }
  return errors;
}
