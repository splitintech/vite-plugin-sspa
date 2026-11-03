# vite-plugin-sspa

HTML-first public routes for a Vite SPA. After `vite build`, hashed assets exist; the plugin clones `dist/index.html` into per-route shells plus an `app-shell.html` fallback. This is not an SSR framework. Keep `createRoot()` (not `hydrateRoot()`) until you reconcile shell HTML.

## Install

```bash
git clone https://github.com/splitintech/vite-plugin-sspa.git
cd vite-plugin-sspa
npm install
npm test
```

Peer dependency: Vite 5 or 6.

## How it works

1. Vite emits `dist/index.html` with hashed JS/CSS.
2. `closeBundle` writes one HTML file per `routes` entry and a `noindex` fallback with an empty `#root`.
3. Optional `vendorChunks` names Rollup groups from `node_modules` substrings you pass in.
4. Optional `budget.gzipBytes` walks filename literals in emitted JS and fails the build when an entry exceeds the cap. Off by default.

Point your host’s SPA catch-all at `/app-shell.html`, not `index.html`, so authenticated URLs do not flash the home heading.

## Vite config

```js
import { defineConfig } from "vite";
import { sspa } from "vite-plugin-sspa";

export default defineConfig({
  plugins: [
    sspa({
      origin: "https://www.example.com",
      fallback: "app-shell.html",
      routes: [
        {
          path: "/",
          title: "Home",
          description: "Public home",
          rootContent: "<main><h1>Home</h1></main>",
        },
        {
          path: "/about",
          title: "About",
          description: "Public about",
          jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: "About" },
          rootContent: "<main><h1>About</h1></main>",
        },
      ],
      wrapRoot: (markup) => markup,
      vendorChunks: {
        mapbox: ["mapbox-gl"],
        payments: ["@stripe/"],
        live: ["agora-"],
      },
      // budget: { gzipBytes: 177 * 1024 }, // leave unset on a full SPA
    }),
  ],
});
```

`examples/hello` is the MSP: two public pages plus an `/app` URL that uses the empty fallback.

## What this plugin does not do

- Listing SEO, poster caching, or product catalogs
- Host rewrites (configure those in Vercel/Netlify yourself)
- Calculator islands or a 177 KiB default
- Switching React to `hydrateRoot()`
