# vite-plugin-sspa functional readiness audit

30 December 2026 · Reviewed `main` at [e5491b26e0](https://github.com/splitintech/vite-plugin-sspa/commit/e5491b26e0934ac0c2e89f376cc68a9f780095e7).

**The build-time HTML generator and example build passed locally.**

This Vite plugin emits static HTML for selected public routes plus a separate SPA fallback. The deployed host serves those files and owns rewrites. The plugin has no request-time application backend.

## User workflows and backend coverage

| Workflow | Evidence at this revision | Remaining boundary |
| --- | --- | --- |
| Build public pages | The package tests passed and the example build ran. The source handles per-route HTML, output files, chunk handling and size budgets. | Inspect generated pages and fallback behavior in each host's production configuration. |
| Serve a direct visit | Known routes can return content before JavaScript runs. App routes use the configured fallback and the client app handles navigation. | Exercise a direct deep link, unknown route, hydration or mount behavior and cache invalidation in the consuming app. |

## Verification record

| Check | Entry point | Observed result |
| --- | --- | --- |
| example | `npm run build:example` | Passed |
| tests | `npm test` | Passed · 8 pass, 0 fail, 0 skipped |

GitHub reported **success** on the reviewed commit.

- [test](https://github.com/splitintech/vite-plugin-sspa/actions/runs/51585771798/job/159438660847) — success.

## Distribution and hosted evidence

GitHub’s latest release was [v0.1.1](https://github.com/splitintech/vite-plugin-sspa/releases/tag/v0.1.1). GitHub listed no separately attached assets.

| Exact package checked | Registry response |
| --- | --- |
| [vite-plugin-sspa@0.1.1](https://registry.npmjs.org/vite-plugin-sspa/0.1.1) | HTTP 404 · version unavailable from the public registry |

The [public engineering page](https://www.splitin.net/engineering/open-internal-tools/vite-plugin-sspa) returned HTTP 200 with Vercel’s `react-request-ssr` response header and a heading in the original HTML. This checks the product page. The workflow results above describe the executable itself.

## Acceptance still open

For a deployed consumer, verify the actual HTML and fallback for a public route and an app route. Build-time prerendering requires no SSR server.

## Reviewed source

- [src/index.ts](https://github.com/splitintech/vite-plugin-sspa/blob/e5491b26e0934ac0c2e89f376cc68a9f780095e7/src/index.ts)
- [src/html.ts](https://github.com/splitintech/vite-plugin-sspa/blob/e5491b26e0934ac0c2e89f376cc68a9f780095e7/src/html.ts)
- [src/budget.ts](https://github.com/splitintech/vite-plugin-sspa/blob/e5491b26e0934ac0c2e89f376cc68a9f780095e7/src/budget.ts)
- [src/chunks.ts](https://github.com/splitintech/vite-plugin-sspa/blob/e5491b26e0934ac0c2e89f376cc68a9f780095e7/src/chunks.ts)
- [README.md](https://github.com/splitintech/vite-plugin-sspa/blob/e5491b26e0934ac0c2e89f376cc68a9f780095e7/README.md)
