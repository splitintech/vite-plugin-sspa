# vite-plugin-sspa implementation and acceptance plan

30 December 2026 · Proposed work · [Functional readiness audit](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/docs/audits/2026-12-30-functional-readiness.md) · [Planning baseline](https://github.com/splitintech/vite-plugin-sspa/commit/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a).

**Starting point.** The build-time HTML generator and example build passed locally.

**Accountable roles.** The plugin maintainer owns generated output. The consuming app and hosting operator own rewrite, cache and client navigation behavior.

**Prepare before starting.** Use the tracked hello example, a clean build directory, and a disposable deployment configured like the target host.

## Remaining audit items

| Audited workflow | Open work recorded in the audit | Steps |
| --- | --- | --- |
| Build public pages | Inspect generated pages and fallback behavior in each host's production configuration. | 1, 2, 4 |
| Serve a direct visit | Exercise a direct deep link, unknown route, hydration or mount behavior and cache invalidation in the consuming app. | 1, 3, 4 |

The public version queries returned [vite-plugin-sspa@0.1.1](https://registry.npmjs.org/vite-plugin-sspa/0.1.1) (HTTP 404). The release steps below use those results as the starting point.

## Implementation sequence

### 1. Define expected output per route

Map the example’s public routes and SPA fallback to their generated files, page-specific content and script references. Record behavior for an unknown path and a deep client route.

**Acceptance.** The check can distinguish a prerendered public document, the app fallback and the host’s chosen missing-route response using the original HTTP body.

### 2. Verify the build artifact

Run the plugin tests and example build. Inspect each HTML document, base paths, hashed assets, CSS and chunk budgets. Add a regression when a direct path produces the wrong content or stale asset URLs.

**Acceptance.** The generated documents contain their expected content before JavaScript executes and all referenced build assets exist.

### 3. Qualify a real host configuration

Deploy the output to the consuming app’s preview environment. Visit the public route, nested direct URL, fallback app route and missing URL on fresh requests. Test a reload, client navigation and the host's cache headers.

**Acceptance.** Status codes and HTML match the route table, no rewrite masks missing static assets, and the client mounts or hydrates using the consumer’s documented strategy.

### 4. Prove an upgrade and document distribution

Publish a second preview with one changed public route and changed asset hash. Verify cache revalidation and a rollback to the first build. Validate the chosen source or npm install path from a dummy Vite app.

**Acceptance.** Two independent builds serve the correct current assets, one saved prior deployment restores cleanly, and the documented plugin version can be installed by a new consumer.

## Implementation and acceptance · 1 January 2027

| Step | Verified result |
| --- | --- |
| 1. Route behavior | Fresh HTTP requests returned the route-specific HTML for the three public pages, an empty app shell for the deep app link, and 404 for the unknown page and both missing-asset paths. Public HTML is generated at build time. |
| 2. Build output | Ten tests passed on Node 20 and Node 24. A fresh Vite 6.4.5 consumer installed the 0.1.1 source tarball. Its two builds each reproduced the six deployment files byte for byte. |
| 3. Hosted navigation | Chromium 159 checked the public HTML with scripts disabled, client mounting, app navigation, reload, Back and the direct deep link on the disposable Vercel preview. Public HTML required revalidation and content-hashed assets had immutable caching. |
| 4. Upgrade and rollback | The preview alias moved from release A to B. B served its updated paragraph and new script while still serving the old script. Returning the alias to A restored its original HTML and script. |

The verified distribution is the source-built tarball. An npm release and acceptance on a production consumer require their respective owners. The historic audit above retains its baseline. [Implementation PR](https://github.com/splitintech/vite-plugin-sspa/pull/4) · [Route matrix and repeatable preview procedure](https://github.com/splitintech/vite-plugin-sspa/blob/def1001e8b3a7b13f6a57b3bf03d77235b6d7ff3/examples/hello/PREVIEW.md)

## Verification

- Exercise rendering, budgets and file emission. `npm test`.
- Generate the reference static output. `npm run build:example`.

## Recovery and handoff

Rollback consists of restoring a complete known-good HTML/assets build and its hosting rewrites. Keep long-lived assets available until cached HTML has expired.

## Source and test references

- [src/index.ts](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/src/index.ts)
- [src/html.ts](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/src/html.ts)
- [src/budget.ts](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/src/budget.ts)
- [src/chunks.ts](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/src/chunks.ts)
- [README.md](https://github.com/splitintech/vite-plugin-sspa/blob/00ea0c1f89963ceb4ed5b7f52acc51abe812fa9a/README.md)
