import { BUDGETS } from './bundle-metrics.js';

export function formatReview({ generatedAt, revision, bundles, lighthouse, baseline }) {
  const baselineScores = new Map(
    baseline.results.map((result) => [`${result.page}:${result.device}`, result.score])
  );
  const regressions = [];
  const lighthouseRows = lighthouse.results.map((result) => {
    const key = `${result.page}:${result.device}`;
    if (!baselineScores.has(key)) throw new Error(`Missing Lighthouse baseline for ${key}`);
    const delta = result.score - baselineScores.get(key);
    if (result.score < 90 || delta <= -5 || result.dataErrors?.length) {
      regressions.push(`${result.page} (${result.device})`);
    }
    return `| ${result.page} | ${result.device} | ${result.score} | ${Math.round(result.lcpMs)} | ${delta >= 0 ? '+' : ''}${delta} |`;
  });
  const failures = bundles.results.filter((result) => !result.passed).map((result) => result.page);
  const kib = (bytes) => (bytes / 1024).toFixed(2);
  const lines = [
    '# Performance Review',
    '',
    `- Generated: ${generatedAt}`,
    `- Revision: ${revision}`,
    '- Owner: repository maintainers',
    `- Lighthouse comparison: ${baseline.description}`,
    '- Production RUM, API availability, and API latency: unavailable; production telemetry is deferred.',
    '',
    '## Initial bundle sizes',
    '',
    `Limits: JavaScript ${kib(BUDGETS.js)} KiB gzip; CSS ${kib(BUDGETS.css)} KiB gzip.`,
    '',
    '| Page | JavaScript KiB | CSS KiB | Status |',
    '| --- | ---: | ---: | --- |',
    ...bundles.results.map(
      (result) =>
        `| ${result.page} | ${kib(result.js)} | ${kib(result.css)} | ${result.passed ? 'Pass' : 'Fail'} |`
    ),
    '',
    '## Lighthouse performance',
    '',
    '| Page | Device | Score / 100 | Lab LCP ms | Change from baseline |',
    '| --- | --- | ---: | ---: | ---: |',
    ...lighthouseRows,
    '',
    '## Regressions and corrective actions',
    '',
    ...(failures.length || regressions.length
      ? [
          ...(failures.length
            ? [
                `- Bundle budget exceeded: ${failures.join(', ')}. Inspect initial assets and reduce or defer non-critical code.`,
              ]
            : []),
          ...(regressions.length
            ? [
                `- Lighthouse below 90, at least five points below baseline, or missing data: ${regressions.join(', ')}. Inspect the attached reports and repeat the measurement before assigning a fix.`,
              ]
            : []),
        ]
      : ['- No bundle budget failures or Lighthouse score regressions of five points or more.']),
    '- Production targets remain unverified until telemetry is enabled and at least 28 days of data are available.',
    '',
    'Lighthouse scores are lab measurements and can vary with hardware, network, and upstream data; they are not production RUM.',
    '',
  ];
  return lines.join('\n');
}
