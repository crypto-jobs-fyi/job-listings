import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  BUDGETS,
  measureAssets,
  staticAssets,
  withinBudgets,
} from '../performance/bundle-metrics.js';

describe('initial bundle budgets', () => {
  it('includes transitive static imports and CSS once but excludes unused dynamic imports', () => {
    const manifest = {
      'index.html': { file: 'index.js', imports: ['shared', 'other'], dynamicImports: ['lazy'] },
      shared: { file: 'shared.js', css: ['shared.css'], imports: ['other'] },
      other: { file: 'other.js', css: ['shared.css'] },
      lazy: { file: 'lazy.js' },
    };
    expect([...staticAssets(manifest, 'index.html')].sort()).toEqual([
      'index.js',
      'other.js',
      'shared.css',
      'shared.js',
    ]);
    expect(() => staticAssets(manifest, 'missing')).toThrow('Missing manifest entry');
  });

  it('sums the gzip size of each requested asset exactly once', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'job-budgets-'));
    try {
      writeFileSync(path.join(dir, 'a.js'), 'const a = 1;');
      writeFileSync(path.join(dir, 'a.css'), 'body { color: red; }');
      expect(measureAssets(dir, ['a.js', 'a.js', 'a.css'])).toEqual({
        js: gzipSync('const a = 1;').length,
        css: gzipSync('body { color: red; }').length,
      });
      expect(() => measureAssets(dir, ['../outside.js'])).toThrow('outside the build directory');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('enforces both exact byte limits', () => {
    expect(withinBudgets({ js: BUDGETS.js, css: BUDGETS.css })).toBe(true);
    expect(withinBudgets({ js: BUDGETS.js + 1, css: 0 })).toBe(false);
    expect(withinBudgets({ js: 0, css: BUDGETS.css + 1 })).toBe(false);
  });
});
