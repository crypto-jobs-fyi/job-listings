import { CATEGORIES } from '../../categories.config.js';

export function dataRequestErrors(page, requests) {
  const categories =
    page.type === 'home'
      ? CATEGORIES
      : CATEGORIES.filter((category) => category.id === page.category);
  if (!categories.length) throw new Error(`Unknown category for ${page.path}`);

  const errors = [];
  for (const category of categories) {
    for (const endpoint of ['jobs', 'current', 'companies']) {
      const url = category.endpoints[endpoint];
      const response = requests.find((request) => request.url === url);
      if (
        !response ||
        !Number.isInteger(response.statusCode) ||
        response.statusCode < 200 ||
        response.statusCode >= 300
      ) {
        errors.push(`${url}: ${response ? `HTTP ${response.statusCode}` : 'not observed'}`);
      }
    }
  }
  return errors;
}

export function evaluateResults(results, enforce) {
  const dataFailed = results.some((result) => result.dataErrors.length);
  const belowTarget = results.filter((result) => result.score < 90);
  return {
    dataFailed,
    belowTarget,
    failed: dataFailed || (enforce && belowTarget.length > 0),
  };
}
