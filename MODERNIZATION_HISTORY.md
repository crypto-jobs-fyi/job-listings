# Job Finder Modernization History

This changelog preserves historical milestones and superseded plans. Current commitments and verified status live in `MODERNIZATION_PLAN.md`.

## 2025-12-15: Modernization Plan v2.0

- Established Svelte 5, TypeScript, ESLint, Prettier, Vitest, and Playwright tooling.
- Consolidated job list views into shared page and board components.
- Introduced job, company, favorites, filter, preference, and theme stores.
- Added a configurable entry-point generator, API timeout handling, authentication, favorites synchronization, and initial CI.
- Recorded fixes for Svelte mounting, subscription lifecycle, cached loading UI, grouping, duplicate keys, and duplicate job records.

## 2026-09-10: Rebaseline

- Replaced the historical plan's eight-page inventory with the current 17-page scope: home, twelve category pages across Crypto, AI, FinTech, and Tech, plus favorites, login, account, and admin pages.
- Superseded the "5 passing tests" baseline. Verification belongs in the current plan because test counts change over time.
- Superseded the claim that Vite uses dynamic globbing. Entry points are generated into Vite's explicit input list.
- Removed the unreferenced `src/utils/pageConfig.ts` file, which retained the obsolete Crypto/AI-only page catalog.
- Moved job and company loading behind validated services with five-minute caching, in-flight request deduplication, cache invalidation, and resource-specific request status.
- Added CI quality, unit-test, and E2E-test stages. The quality stage regenerates entry points and rejects generated-file drift.

## 2026-11-15: Remote Quality Gates Verified

- The [PR #16 CI run](https://github.com/crypto-jobs-fyi/job-listings/actions/runs/43727506563) passed the quality, unit-tests, and e2e-tests jobs, completing the remote verification requirement for Phase 2. Results were checked against the GitHub Actions API on 2026-11-30.