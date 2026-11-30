import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../categories.config.js';
import { dataRequestErrors, evaluateResults } from '../performance/lighthouse-validation.js';

describe('Lighthouse data validation', () => {
  const page = { path: '/crypto-jobs.html', type: 'jobs', category: 'crypto' };
  const endpoints = CATEGORIES.find((category) => category.id === 'crypto').endpoints;
  const requests = ['jobs', 'current', 'companies'].map((name) => ({
    url: endpoints[name],
    statusCode: 200,
  }));

  it('accepts a complete successful set of requests', () => {
    expect(dataRequestErrors(page, requests)).toEqual([]);
  });

  it('rejects missing and failed responses', () => {
    expect(dataRequestErrors(page, requests.slice(1))).toContain(`${endpoints.jobs}: not observed`);
    expect(
      dataRequestErrors(page, [{ ...requests[0], statusCode: 503 }, ...requests.slice(1)])
    ).toContain(`${endpoints.jobs}: HTTP 503`);
  });

  it('only enforces below-target scores when requested', () => {
    const results = [{ score: 89, dataErrors: [] }];
    expect(evaluateResults(results, false)).toEqual({
      dataFailed: false,
      belowTarget: results,
      failed: false,
    });
    expect(evaluateResults(results, true).failed).toBe(true);
    expect(evaluateResults([{ score: 90, dataErrors: [] }], true).failed).toBe(false);
  });

  it('fails invalid measurements in both reporting modes', () => {
    for (const dataErrors of [
      dataRequestErrors(page, requests.slice(1)),
      dataRequestErrors(page, [{ ...requests[0], statusCode: 503 }, ...requests.slice(1)]),
    ]) {
      const results = [{ score: 95, dataErrors }];
      expect(evaluateResults(results, false).failed).toBe(true);
      expect(evaluateResults(results, true).failed).toBe(true);
    }
  });
});
