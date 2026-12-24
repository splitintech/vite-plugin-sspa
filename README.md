# vite-plugin-sspa

**Give public pages useful HTML before JavaScript starts and keep one app shell for private routes.**

![The built example home and About pages displayed side by side with JavaScript disabled](docs/screenshots/overview.png)

*Browser capture of both generated pages. The comparison frame labels the route for each page.*

[Install](#install) · [How it works](#how-it-works) · [Vite configuration](#vite-config) · [Limits](#what-this-plugin-does-not-do)

## See what a visitor receives

Use route-specific HTML for a public homepage, product page or About page that needs its own title and first paragraph. Keep personalized dashboard content out of the static files. Your host application must still enforce access control.

After installing the checkout, run the included example.

```sh
npm run build:example
python3 -m http.server 8080 --bind 127.0.0.1 --directory examples/hello/dist
```

1. With JavaScript disabled, open `http://127.0.0.1:8080/` and `http://127.0.0.1:8080/about/`. The pages should have different headings and descriptions.
2. Inspect `app-shell.html`. The private fallback has an empty application root and a noindex directive. Configure your own host to route app URLs to this file.
3. Enable JavaScript and reload. The application takes over the root. If a direct visit returns 404 while client navigation works, check your host’s file and rewrite order.

Review the [example configuration](examples/hello/vite.config.js) before adding routes. Use optional vendor grouping and gzip limits when you also want to check bundle size.

### Build behavior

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
