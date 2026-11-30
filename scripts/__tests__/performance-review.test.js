import { describe, expect, it } from 'vitest';
import { formatReview } from '../performance/review-format.js';

describe('performance review', () => {
  it('reports measurements, baseline regressions, and deferred production metrics', () => {
    const review = formatReview({
      generatedAt: '2026-11-30T00:00:00Z',
      revision: 'abc123',
      bundles: { results: [{ page: '/', js: 1024, css: 2048, passed: true }] },
      lighthouse: { results: [{ page: '/', device: 'mobile', score: 88, lcpMs: 3000 }] },
      baseline: {
        description: 'test baseline',
        results: [{ page: '/', device: 'mobile', score: 95 }],
      },
    });
    expect(review).toContain('| / | 1.00 | 2.00 | Pass |');
    expect(review).toContain('| / | mobile | 88 | 3000 | -7 |');
    expect(review).toContain(
      'Lighthouse below 90, at least five points below baseline, or missing data'
    );
    expect(review).toContain('production telemetry is deferred');
    expect(review).toContain('Owner: repository maintainers');
  });

  it('rejects a missing baseline instead of inventing a comparison', () => {
    expect(() =>
      formatReview({
        generatedAt: 'today',
        revision: 'abc123',
        bundles: { results: [] },
        lighthouse: { results: [{ page: '/', device: 'mobile', score: 100 }] },
        baseline: { description: 'empty', results: [] },
      })
    ).toThrow('Missing Lighthouse baseline');
  });
});
