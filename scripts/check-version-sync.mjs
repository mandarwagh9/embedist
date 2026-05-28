#!/usr/bin/env node
// Verifies that the app version is identical across the three sources of
// truth: package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json.
// CLAUDE.md flags this as a known drift hazard; this script is wired into
// `npm run check:versions` and the CI workflow.

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readJson(rel) {
  return JSON.parse(readFileSync(resolve(repoRoot, rel), 'utf8'));
}

function readCargoVersion(rel) {
  const text = readFileSync(resolve(repoRoot, rel), 'utf8');
  // First `version = "x.y.z"` line under [package]
  const inPackage = text.split(/\r?\n/).reduce(
    (acc, line) => {
      if (acc.found) return acc;
      const stripped = line.trim();
      if (stripped.startsWith('[')) {
        return { ...acc, section: stripped, found: false };
      }
      if (acc.section === '[package]') {
        const m = stripped.match(/^version\s*=\s*"([^"]+)"/);
        if (m) return { ...acc, version: m[1], found: true };
      }
      return acc;
    },
    { section: '', version: null, found: false }
  );
  if (!inPackage.version) {
    throw new Error(`No [package] version in ${rel}`);
  }
  return inPackage.version;
}

const sources = [
  { name: 'package.json', version: readJson('package.json').version },
  { name: 'src-tauri/Cargo.toml', version: readCargoVersion('src-tauri/Cargo.toml') },
  { name: 'src-tauri/tauri.conf.json', version: readJson('src-tauri/tauri.conf.json').version },
];

const unique = new Set(sources.map((s) => s.version));
if (unique.size === 1) {
  process.stdout.write(`OK — all three sources at v${[...unique][0]}\n`);
  process.exit(0);
}

process.stderr.write('Version drift detected:\n');
for (const { name, version } of sources) {
  process.stderr.write(`  ${name}: ${version}\n`);
}
process.stderr.write(
  '\nBump all three to the same value before continuing.\n' +
    'See CLAUDE.md "Release version sync" for the canonical list.\n'
);
process.exit(1);
