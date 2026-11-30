import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

export const BUDGETS = { js: 170 * 1024, css: 35 * 1024 };

export function staticAssets(manifest, entry) {
  const assets = new Set();
  const visited = new Set();

  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing manifest entry: ${key}`);
    if (chunk.file.endsWith('.js') || chunk.file.endsWith('.css')) assets.add(chunk.file);
    for (const css of chunk.css || []) assets.add(css);
    for (const imported of chunk.imports || []) visit(imported);
  }

  visit(entry);
  return assets;
}

export function measureAssets(distDir, assets) {
  const totals = { js: 0, css: 0 };
  for (const asset of new Set(assets)) {
    const extension = path.extname(asset).slice(1);
    if (extension !== 'js' && extension !== 'css') continue;
    const file = path.resolve(distDir, asset);
    if (!file.startsWith(`${path.resolve(distDir)}${path.sep}`)) {
      throw new Error(`Asset is outside the build directory: ${asset}`);
    }
    totals[extension] += gzipSync(readFileSync(file)).length;
  }
  return totals;
}

export function withinBudgets(totals) {
  return totals.js <= BUDGETS.js && totals.css <= BUDGETS.css;
}
