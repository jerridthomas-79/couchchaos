#!/usr/bin/env node
// npm run assets:mark <id> [<id> ...]      → status "final", version + 1, docs regenerated
// npm run assets:mark -- --new             → do that for every asset whose file is real art but still says "placeholder"
// npm run assets:mark <id> -- --placeholder → set back to "placeholder" (version + 1 so phones refetch)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifest, saveManifest, findAsset, assetPath, isPlaceholderFile, c } from './lib.mjs';

const args = process.argv.slice(2);
const toPlaceholder = args.includes('--placeholder');
const manifest = loadManifest();

let targets;
if (args.includes('--new')) {
  targets = manifest.assets.filter(
    (a) => a.status === 'placeholder' && fs.existsSync(assetPath(a)) && !isPlaceholderFile(fs.readFileSync(assetPath(a))),
  );
  if (!targets.length) { console.log('No new real art found.'); process.exit(0); }
} else {
  const ids = args.filter((a) => !a.startsWith('--'));
  if (!ids.length) {
    console.error('Usage: npm run assets:mark <id> [<id> ...]   or   npm run assets:mark -- --new');
    process.exit(1);
  }
  targets = ids.map((id) => findAsset(manifest, id) || (console.error(c.red(`Unknown asset "${id}"`)), process.exit(1)));
}

for (const a of targets) {
  a.status = toPlaceholder ? 'placeholder' : 'final';
  a.version += 1;
  console.log(c.green(`✓ ${a.id}`) + `  status=${a.status}  version=${a.version}`);
}
saveManifest(manifest);

const here = path.dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [path.join(here, 'docs.mjs')], { stdio: 'inherit' });
console.log('\nNext: npm run assets:check, then commit public/assets and docs/.');
