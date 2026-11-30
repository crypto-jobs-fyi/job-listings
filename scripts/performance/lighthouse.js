import { mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import { preview } from 'vite';
import { generatePagesConfig } from '../generate-entry-points.js';
import { dataRequestErrors, evaluateResults } from './lighthouse-validation.js';

const outputDir = path.resolve(process.env.PERFORMANCE_OUTPUT_DIR || 'performance-reports');
const enforce = process.argv.includes('--enforce');
const pages = generatePagesConfig().filter((page) => page.type === 'home' || page.type === 'jobs');

async function availablePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
  return port;
}

await mkdir(outputDir, { recursive: true });
const server = await preview({
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const address = server.httpServer.address();
const baseUrl = `http://127.0.0.1:${address.port}`;
const results = [];

try {
  for (const page of pages) {
    for (const device of ['mobile', 'desktop']) {
      const port = await availablePort();
      const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
      try {
        const result = await lighthouse(
          `${baseUrl}${page.path}`,
          { port, output: ['json', 'html'], onlyCategories: ['performance'], logLevel: 'error' },
          device === 'desktop' ? desktopConfig : undefined
        );
        if (
          !result ||
          result.lhr.runtimeError ||
          result.lhr.categories.performance.score === null
        ) {
          throw new Error(
            `Lighthouse failed for ${page.path} (${device}): ${result?.lhr.runtimeError?.message || 'missing score'}`
          );
        }
        const name = `${page.entryPoint}-${device}`;
        await writeFile(path.join(outputDir, `${name}.json`), result.report[0]);
        await writeFile(path.join(outputDir, `${name}.html`), result.report[1]);
        const score = result.lhr.categories.performance.score * 100;
        const lcpMs = result.lhr.audits['largest-contentful-paint'].numericValue;
        if (!Number.isFinite(lcpMs)) throw new Error(`Missing LCP for ${page.path} (${device})`);
        const requests = result.lhr.audits['network-requests'].details?.items;
        if (!requests) throw new Error(`Missing network requests for ${page.path} (${device})`);
        const dataErrors = dataRequestErrors(page, requests);
        results.push({
          page: page.path,
          device,
          score,
          lcpMs,
          dataErrors,
        });
        console.log(`${page.path} ${device}: ${score}/100`);
        for (const error of dataErrors) console.error(`  Data request failed: ${error}`);
      } finally {
        await browser.close();
      }
    }
  }
  await writeFile(
    path.join(outputDir, 'lighthouse-summary.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2) + '\n'
  );
  const { dataFailed, belowTarget, failed } = evaluateResults(results, enforce);
  if (dataFailed) {
    console.error('Lighthouse data requests failed; these measurements are not valid.');
  }
  if (belowTarget.length) {
    const message = `Lighthouse performance is below 90: ${belowTarget.map((result) => `${result.page} (${result.device}): ${result.score}`).join(', ')}`;
    console.warn(process.env.GITHUB_ACTIONS ? `::warning::${message}` : message);
  }
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((resolve, reject) =>
    server.httpServer.close((error) => (error ? reject(error) : resolve()))
  );
}
