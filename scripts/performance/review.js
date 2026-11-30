import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { formatReview } from './review-format.js';

const outputDir = path.resolve(process.env.PERFORMANCE_OUTPUT_DIR || 'performance-reports');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const [bundles, lighthouse, baseline] = await Promise.all([
  readJson(path.join(outputDir, 'bundle-budgets.json')),
  readJson(path.join(outputDir, 'lighthouse-summary.json')),
  readJson('scripts/performance/lighthouse-baseline.json'),
]);
const commit =
  process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
const revision = dirty ? `${commit} (uncommitted changes present)` : commit;
const review = formatReview({
  generatedAt: new Date().toISOString(),
  revision,
  bundles,
  lighthouse,
  baseline,
});
await writeFile(path.join(outputDir, 'PERFORMANCE_REVIEW.md'), review);
console.log(`Performance review written to ${path.join(outputDir, 'PERFORMANCE_REVIEW.md')}`);
