import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');
const isWatch = process.argv.includes('--watch');
const isDev = isWatch || process.argv.includes('--dev');

const BROWSER_OUT_DIRS = {
  chromium: path.join(ROOT, 'dist'),
  firefox: path.join(ROOT, 'dist-firefox'),
  safari: path.join(ROOT, 'dist-safari'),
};

function buildManifestForTarget(baseManifest, target) {
  const manifest = structuredClone(baseManifest);

  if (target === 'firefox') {
    manifest.background = {
      scripts: ['background.js'],
    };
    manifest.browser_specific_settings = {
      gecko: {
        id: 'helm-companion@helmapp.com',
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

  return manifest;
}

function copyStaticAssets(outDir, target) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.join(outDir, 'icons'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'popup'), { recursive: true });

  const baseManifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'manifest.json'), 'utf8'));
  const targetManifest = buildManifestForTarget(baseManifest, target);
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(targetManifest, null, 2) + '\n');

  for (const size of [16, 48, 128]) {
    const srcIcon = path.join(PUBLIC, 'icons', `icon-${size}.png`);
    if (fs.existsSync(srcIcon)) {
      fs.copyFileSync(srcIcon, path.join(outDir, 'icons', `icon-${size}.png`));
    }
  }
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.html'), path.join(outDir, 'popup/popup.html'));
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.css'), path.join(outDir, 'popup/popup.css'));
}

function createEsbuildTargets(outDir) {
  const commonOptions = {
    bundle: true,
    sourcemap: isDev,
    target: ['chrome120', 'firefox115', 'safari16'],
    logLevel: 'info',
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

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
