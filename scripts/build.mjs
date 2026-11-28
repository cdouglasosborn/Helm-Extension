import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const PUBLIC = path.join(ROOT, 'public');
const isWatch = process.argv.includes('--watch');

function copyStaticAssets() {
  fs.mkdirSync(DIST, { recursive: true });
  fs.mkdirSync(path.join(DIST, 'icons'), { recursive: true });
  fs.mkdirSync(path.join(DIST, 'popup'), { recursive: true });

  fs.copyFileSync(path.join(PUBLIC, 'manifest.json'), path.join(DIST, 'manifest.json'));
  for (const size of [16, 48, 128]) {
    const srcIcon = path.join(PUBLIC, 'icons', `icon-${size}.png`);
    if (fs.existsSync(srcIcon)) {
      fs.copyFileSync(srcIcon, path.join(DIST, 'icons', `icon-${size}.png`));
    }
  }
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.html'), path.join(DIST, 'popup/popup.html'));
  fs.copyFileSync(path.join(ROOT, 'src/popup/popup.css'), path.join(DIST, 'popup/popup.css'));
}

const commonOptions = {
  bundle: true,
  sourcemap: true,
  target: 'chrome120',
  logLevel: 'info',
};

const targets = [
  {
    ...commonOptions,
    entryPoints: ['src/background/index.ts'],
    outfile: 'dist/background.js',
    format: 'esm',
  },
  {
    ...commonOptions,
    entryPoints: ['src/content/blocker.ts'],
    outfile: 'dist/content/blocker.js',
    format: 'iife',
  },
  {
    ...commonOptions,
    entryPoints: ['src/content/linkedin.ts'],
    outfile: 'dist/content/linkedin.js',
    format: 'iife',
  },
  {
    ...commonOptions,
    entryPoints: ['src/popup/popup.ts'],
    outfile: 'dist/popup/popup.js',
    format: 'esm',
  },
];

async function run() {
  copyStaticAssets();
  if (isWatch) {
    const contexts = await Promise.all(targets.map((t) => esbuild.context(t)));
    await Promise.all(contexts.map((ctx) => ctx.watch()));
    console.log('Watching Helm Extension for changes…');
  } else {
    await Promise.all(targets.map((t) => esbuild.build(t)));
    console.log('Built Helm Extension -> dist/');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
