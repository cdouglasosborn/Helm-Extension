import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

export const PROD_BRIDGE_PORT = 13793;
export const DEV_BRIDGE_PORT = 23793;
export const PROD_BRIDGE_HOST_PERMISSION = 'http://127.0.0.1:13793/*';
export const DEV_BRIDGE_HOST_PERMISSION = 'http://127.0.0.1:23793/*';

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');
const isWatch = process.argv.includes('--watch');
const isStaging = process.argv.includes('--staging');
const isDev = !isStaging && (isWatch || process.argv.includes('--dev'));
const buildEnv = isStaging ? 'staging' : isDev ? 'dev' : 'production';

const BROWSER_OUT_DIRS = {
  chromium: path.join(ROOT, 'dist'),
  firefox: path.join(ROOT, 'dist-firefox'),
  safari: path.join(ROOT, 'dist-safari'),
};

export function resolveBuildConfig(env = buildEnv) {
  if (env === 'dev') {
    return {
      buildEnv: 'dev',
      bridgePort: DEV_BRIDGE_PORT,
      bridgeBaseUrl: `http://127.0.0.1:${DEV_BRIDGE_PORT}`,
      hostPermissions: [DEV_BRIDGE_HOST_PERMISSION],
      iconPrefix: 'icon-dev',
      firefoxGeckoId: 'helm-companion-dev@helmapp.com',
    };
  }
  if (env === 'staging') {
    return {
      buildEnv: 'staging',
      bridgePort: PROD_BRIDGE_PORT,
      bridgeBaseUrl: `http://127.0.0.1:${PROD_BRIDGE_PORT}`,
      hostPermissions: [PROD_BRIDGE_HOST_PERMISSION],
      iconPrefix: 'icon-staging',
      firefoxGeckoId: 'helm-companion@helmapp.com',
    };
  }
  return {
    buildEnv: 'production',
    bridgePort: PROD_BRIDGE_PORT,
    bridgeBaseUrl: `http://127.0.0.1:${PROD_BRIDGE_PORT}`,
    hostPermissions: [PROD_BRIDGE_HOST_PERMISSION],
    iconPrefix: 'icon',
    firefoxGeckoId: 'helm-companion@helmapp.com',
  };
}

export function validateGeneratedManifestHostPermissions(manifest, env = 'production') {
  const hostPermissions = manifest?.host_permissions;
  const expected = env === 'dev' ? DEV_BRIDGE_HOST_PERMISSION : PROD_BRIDGE_HOST_PERMISSION;
  if (
    !Array.isArray(hostPermissions) ||
    hostPermissions.length !== 1 ||
    hostPermissions[0] !== expected
  ) {
    throw new Error(
      `Manifest host_permissions policy violation for env="${env}": expected ["${expected}"], got ${JSON.stringify(hostPermissions)}`,
    );
  }
}

export function buildManifestForTarget(baseManifest, target, env = buildEnv) {
  const cfg = resolveBuildConfig(env);
  const manifest = structuredClone(baseManifest);

  if (cfg.buildEnv === 'dev') {
    manifest.name = `${manifest.name} (Dev)`;
  } else if (cfg.buildEnv === 'staging') {
    manifest.name = `${manifest.name} (Staging)`;
  }

  // Strictly lock production & staging to 13793/* and dev to 23793/*
  manifest.host_permissions = [...cfg.hostPermissions];

  if (target === 'firefox') {
    manifest.background = {
      scripts: ['background.js'],
    };
    manifest.browser_specific_settings = {
      gecko: {
        id: cfg.firefoxGeckoId,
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

  validateGeneratedManifestHostPermissions(manifest, cfg.buildEnv);
  return manifest;
}

function copyStaticAssets(outDir, target, env = buildEnv) {
  const cfg = resolveBuildConfig(env);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.join(outDir, 'icons'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'popup'), { recursive: true });

  const baseManifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'manifest.json'), 'utf8'));
  const targetManifest = buildManifestForTarget(baseManifest, target, cfg.buildEnv);
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(targetManifest, null, 2) + '\n');

  for (const size of [16, 48, 128]) {
    const preferredIcon = path.join(PUBLIC, 'icons', `${cfg.iconPrefix}-${size}.png`);
    const fallbackIcon = path.join(PUBLIC, 'icons', `icon-${size}.png`);
    const srcIcon = fs.existsSync(preferredIcon) ? preferredIcon : fallbackIcon;
    if (fs.existsSync(srcIcon)) {
      fs.copyFileSync(srcIcon, path.join(outDir, 'icons', `icon-${size}.png`));
    }
  }
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.html'), path.join(outDir, 'popup/popup.html'));
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.css'), path.join(outDir, 'popup/popup.css'));
}

function createEsbuildTargets(outDir, env = buildEnv) {
  const cfg = resolveBuildConfig(env);
  const nonProd = cfg.buildEnv === 'dev' || cfg.buildEnv === 'staging';
  const commonOptions = {
    bundle: true,
    sourcemap: nonProd,
    target: ['chrome120', 'firefox115', 'safari16'],
    logLevel: 'info',
    define: {
      __HELM_ENV__: JSON.stringify(cfg.buildEnv),
      __HELM_BRIDGE_URL__: JSON.stringify(cfg.bridgeBaseUrl),
    },
  };

  return [
    {
      ...commonOptions,
      entryPoints: ['src/background/index.ts'],
      outfile: path.join(outDir, 'background.js'),
      format: 'iife',
    },
    {
      ...commonOptions,
      entryPoints: ['src/content/blocker.ts'],
      outfile: path.join(outDir, 'content/blocker.js'),
      format: 'iife',
    },
    {
      ...commonOptions,
      entryPoints: ['src/popup/popup.ts'],
      outfile: path.join(outDir, 'popup/popup.js'),
      format: 'esm',
    },
  ];
}

async function run() {
  if (isWatch) {
    copyStaticAssets(BROWSER_OUT_DIRS.chromium, 'chromium');
    const targets = createEsbuildTargets(BROWSER_OUT_DIRS.chromium);
    const contexts = await Promise.all(targets.map((t) => esbuild.context(t)));
    await Promise.all(contexts.map((ctx) => ctx.watch()));
    console.log('Watching Helm Extension (Chromium) for changes…');
    return;
  }

  for (const [target, outDir] of Object.entries(BROWSER_OUT_DIRS)) {
    copyStaticAssets(outDir, target);
    const targets = createEsbuildTargets(outDir);
    await Promise.all(targets.map((t) => esbuild.build(t)));
    console.log(`Built Helm Extension (${target}) -> ${path.relative(ROOT, outDir)}/`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
