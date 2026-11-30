import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { generatePagesConfig } from '../generate-entry-points.js';
import { BUDGETS, measureAssets, staticAssets, withinBudgets } from './bundle-metrics.js';

const distDir = path.resolve('dist');
const outputDir = path.resolve(process.env.PERFORMANCE_OUTPUT_DIR || 'performance-reports');
const manifest = JSON.parse(readFileSync(path.join(distDir, '.vite/manifest.json'), 'utf8'));
const pages = generatePagesConfig().filter((page) =>
  ['home', 'jobs', 'new-jobs', 'companies'].includes(page.type)
);
const server = await preview({
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}`;
let browser;
const results = [];

try {
  browser = await chromium.launch();
  for (const pageConfig of pages) {
    const context = await browser.newContext();
    try {
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === baseUrl && !url.pathname.startsWith('/_vercel/')) {
          await route.continue();
        } else if (url.hostname === 'raw.githubusercontent.com') {
          const value = url.pathname.endsWith('_companies.json')
            ? [{ company_name: 'Example Company' }]
            : url.pathname.endsWith('_current.json')
              ? { total_jobs: 1 }
              : url.pathname.endsWith('_history.json')
                ? {}
                : {
                    data: [
                      {
                        company: 'Example Company',
                        title: 'Engineer',
                        location: 'Remote',
                        link: 'https://example.com/job',
                      },
                    ],
                  };
          await route.fulfill({ json: value });
        } else {
          await route.abort();
        }
      });

      const page = await context.newPage();
      const assets = staticAssets(manifest, pageConfig.path.slice(1));
      const failures = [];
      page.on('response', (response) => {
        const url = new URL(response.url());
        if (
          url.origin !== baseUrl ||
          !['script', 'stylesheet'].includes(response.request().resourceType())
        )
          return;
        const asset = decodeURIComponent(url.pathname.slice(1));
        if (!response.ok() || !existsSync(path.join(distDir, asset))) {
          failures.push(`${url.pathname}: HTTP ${response.status()} or missing build asset`);
        } else {
          assets.add(asset);
        }
      });
      const response = await page.goto(`${baseUrl}${pageConfig.path}`, {
        waitUntil: 'networkidle',
      });
      if (!response?.ok())
        throw new Error(`Could not load ${pageConfig.path}: ${response?.status()}`);
      if (failures.length)
        throw new Error(`Failed to load assets for ${pageConfig.path}: ${failures.join(', ')}`);
      const sizes = measureAssets(distDir, assets);
      results.push({
        page: pageConfig.path,
        ...sizes,
        assets: [...assets].sort(),
        passed: withinBudgets(sizes),
      });
      console.log(
        `${pageConfig.path}: JS ${(sizes.js / 1024).toFixed(2)} KiB, CSS ${(sizes.css / 1024).toFixed(2)} KiB`
      );
    } finally {
      await context.close();
    }
  }
  await mkdir(outputDir, { recursive: true });
  await writeFile(
    path.join(outputDir, 'bundle-budgets.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), budgets: BUDGETS, results }, null, 2) +
      '\n'
  );
  if (results.some((result) => !result.passed)) {
    console.error('One or more pages exceed the initial JavaScript or CSS gzip budget.');
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.httpServer.close((error) => (error ? reject(error) : resolve()))
  );
}
