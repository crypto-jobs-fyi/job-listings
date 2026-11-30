import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const pending: (() => void)[] = [];
    Object.defineProperty(globalThis, 'scheduler', {
      configurable: true,
      value: { yield: () => new Promise<void>((resolve) => pending.push(resolve)) },
    });
    Object.defineProperty(globalThis, '__releaseJobBatch', { value: () => pending.shift()?.() });
  });
  const jobs = Array.from({ length: 120 }, (_, index) => ({
    company: index < 80 ? 'First Company' : 'Second Company',
    title: index === 119 ? 'Rare Specialist' : `Engineer ${index}`,
    location: 'Remote',
    link: `https://example.test/jobs/${index}`,
  }));
  await page.route('**/crypto_jobs.json', (route) => route.fulfill({ json: { data: jobs } }));
  await page.route('**/crypto_current.json', (route) =>
    route.fulfill({ json: { total_jobs: jobs.length } })
  );
  await page.route('**/crypto_companies.json', (route) => route.fulfill({ json: [] }));
  await page.goto('/crypto-jobs.html');
});

test('automatically renders every result and retains full group counts', async ({ page }) => {
  await expect(page.locator('.job-row')).toHaveCount(50);
  await expect(page.getByText('Preparing 50 of 120 jobs...')).toBeVisible();
  await expect(page.locator('.company-header').first()).toContainText('(80)');
  const favorite = page.locator('.job-row').first().locator('.favorite-btn');
  await favorite.click();
  await expect(favorite).toHaveClass(/favorited/);
  await page.evaluate(() =>
    (window as Window & { __releaseJobBatch: () => void }).__releaseJobBatch()
  );
  await expect(page.locator('.job-row')).toHaveCount(100);
  await expect(favorite).toHaveClass(/favorited/);
  await page.locator('.company-header').first().click();
  await expect(page.locator('.job-row')).toHaveCount(20);
  await page.evaluate(() =>
    (window as Window & { __releaseJobBatch: () => void }).__releaseJobBatch()
  );
  await expect(page.locator('.job-row')).toHaveCount(40);
  await page.locator('.company-header').first().click();
  await expect(page.locator('.job-row')).toHaveCount(120);
  await expect(favorite).toHaveClass(/favorited/);
  await expect(page.getByRole('link', { name: 'Rare Specialist' })).toBeVisible();
  await expect(page.locator('.company-header')).toHaveCount(2);
  await expect(page.getByText(/Preparing .* jobs/)).toHaveCount(0);
});

test('searches results that have not yet rendered and cancels the previous batches', async ({
  page,
}) => {
  await expect(page.locator('.job-row')).toHaveCount(50);
  await page.getByPlaceholder('Search title(s)').fill('Rare Specialist');
  await expect(page.locator('.job-row')).toHaveCount(50);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('.job-row')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Rare Specialist' })).toBeVisible();
  await page.evaluate(() =>
    (window as Window & { __releaseJobBatch: () => void }).__releaseJobBatch()
  );
  await page.waitForTimeout(50);
  await expect(page.locator('.job-row')).toHaveCount(1);
});
