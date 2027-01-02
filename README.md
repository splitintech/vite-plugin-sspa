# vite-plugin-sspa

**Give public pages useful HTML before JavaScript starts and keep one app shell for private routes.**

![The built example home and About pages displayed side by side with JavaScript disabled](docs/screenshots/overview.png)

*Browser capture of both generated pages. The comparison frame labels the route for each page.*

[Install](#install) · [How it works](#how-it-works) · [Vite configuration](#vite-config) · [Vercel preview](examples/hello/PREVIEW.md)

## See what a visitor receives

Use route-specific HTML for a public homepage, product page or About page that needs its own title and first paragraph. Keep personalized dashboard content out of the static files. Your host application must still enforce access control.

After installing the checkout, run the included example.

```sh
npm run build:example
python3 -m http.server 8080 --bind 127.0.0.1 --directory examples/hello/dist
```

1. With JavaScript disabled, open `http://127.0.0.1:8080/`, `http://127.0.0.1:8080/about/` and `http://127.0.0.1:8080/guides/install/`. Each page has its own heading and description.
2. Inspect `app-shell.html`. The app fallback has an empty application root and a noindex directive. Use the [preview configuration](examples/hello/PREVIEW.md) to exercise the app rewrite and missing URLs.
3. Enable JavaScript and reload. The example mounts into the root, adds links for client navigation, and handles browser history.

Review the [example configuration](examples/hello/vite.config.js) before adding routes. Use optional vendor grouping and gzip limits when you also want to check bundle size.

### Build behavior

Use `createRoot()` to mount a React application into the example's shell. Use `hydrateRoot()` only when the generated markup matches the first client render for that route, including any data and state that affect the markup.

## Install

Install from a tarball built from the desired Git revision. The public npm registry does not currently carry version `0.1.1`.

```sh
git clone https://github.com/splitintech/vite-plugin-sspa.git
cd vite-plugin-sspa
npm ci
npm test
npm pack
cd /path/to/your-vite-app
npm install /path/to/vite-plugin-sspa/vite-plugin-sspa-0.1.1.tgz
```

Use Node.js 20 or later. The package declares Vite 5 and later as peers. The preview example was qualified with Vite 6.

## How it works

1. Vite generates the entry HTML with links to its hashed JavaScript and CSS. The plugin uses that HTML to generate one document per public route and a `noindex` app shell with an empty `#root`.
2. Each output and watch rebuild uses its current asset references. Use a clean output directory for releases so deleted routes and stale HTML are cleared.
3. Optional `vendorChunks` names Rollup groups from `node_modules` substrings you pass in. Optional `budget.gzipBytes` walks filename literals in emitted JavaScript and fails the build when an entry exceeds the cap.

Serve public documents and real files before rewriting known app routes to `/app-shell.html`. Keep unknown paths and missing assets as 404 responses. Configure `base` as `/` for root hosting, or set a public mount such as `/tools/`. For relative Vite bases, the plugin anchors emitted script and stylesheet URLs at the path in `origin` so they resolve on nested routes and deep app links. Use deployment-aware URLs in `rootContent` for links and media you add to the shell.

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

The [hello example](examples/hello/PREVIEW.md) has three public pages and uses the empty fallback for paths under `/app`.

## What this plugin does not do

- Listing SEO, poster caching, or product catalogs
- Host rewrites (configure those in Vercel/Netlify yourself)
- Calculator islands or a 177 KiB default
- Switching React to `hydrateRoot()`
