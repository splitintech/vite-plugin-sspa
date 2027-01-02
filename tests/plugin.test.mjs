import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import test from "node:test";
import { build } from "vite";
import { fileURLToPath } from "node:url";

import {
  addJsonLd,
  applyMetadata,
  assertGzipBudget,
  escapeHtml,
  loadedFiles,
  normalizeTemplate,
  sspa,
  vendorChunkFn,
  writeSspaShells,
} from "../dist/index.js";

const helloRoot = fileURLToPath(new URL("../examples/hello", import.meta.url));

test("escapeHtml and JSON-LD neutralize markup", () => {
  assert.equal(escapeHtml(`<img src="x">`), "&lt;img src=&quot;x&quot;&gt;");
  const html = addJsonLd("<html><head></head></html>", {
    name: "Tools </script> leak",
  });
  assert.equal(html.includes("Tools </script>"), false);
  assert.match(html, /application\/ld\+json/);
});

test("applyMetadata bakes title, canonical, and root HTML", () => {
  const template =
    '<html><head><title>x</title></head><body><div id="root"></div></body></html>';
  const html = applyMetadata(
    template,
    {
      path: "/about",
      title: "About",
      description: "Public about",
      url: "https://example.com/about",
      rootContent: "<main><h1>About</h1></main>",
    },
    { origin: "https://example.com" },
  );
  assert.match(html, /<title>About<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/example.com\/about"/);
  assert.match(html, /<div id="root"><main><h1>About<\/h1><\/main><\/div>/);
});

test("normalizeTemplate strips prior shells so a second pass is idempotent", () => {
  const dirty =
    '<html><head><style id="sspa-shell-styles">x</style><script type="application/ld+json">{}</script></head><body><div id="root"><h1>Home</h1></div></body></html>';
  const clean = normalizeTemplate(dirty);
  assert.match(clean, /<div id="root"><\/div>/);
  assert.doesNotMatch(clean, /sspa-shell-styles|ld\+json|<h1>/);
});

test("writeSspaShells emits route HTML and a noindex empty fallback", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sspa-shells-"));
  try {
    const template =
      '<html><head><title>x</title><script type="module" src="/assets/index.abc.js"></script></head><body><div id="root"></div></body></html>';
    writeSspaShells({
      origin: "https://example.com",
      distDir: dir,
      template,
      fallbackTitle: "App",
      fallbackDescription: "Fallback",
      routes: [
        {
          path: "/",
          title: "Home",
          description: "Home",
          rootContent: "<main><h1>Home</h1></main>",
        },
        {
          path: "/about",
          title: "About",
          description: "About",
          rootContent: "<main><h1>About</h1></main>",
        },
      ],
    });
    const home = await readFile(join(dir, "index.html"), "utf8");
    const about = await readFile(join(dir, "about/index.html"), "utf8");
    const fallback = await readFile(join(dir, "app-shell.html"), "utf8");
    assert.match(home, /<h1>Home<\/h1>/);
    assert.match(about, /<h1>About<\/h1>/);
    assert.match(home, /\/assets\/index\.abc\.js/);
    assert.match(about, /\/assets\/index\.abc\.js/);
    assert.match(fallback, /\/assets\/index\.abc\.js/);
    assert.match(fallback, /noindex,nofollow/);
    assert.match(fallback, /<div id="root"><\/div>/);
    assert.doesNotMatch(fallback, /<h1>/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("vendorChunkFn returns the first matching group name", () => {
  const chunk = vendorChunkFn({
    mapbox: ["mapbox-gl"],
    payments: ["@stripe/"],
    live: ["agora-"],
  });
  assert.equal(chunk("/node_modules/mapbox-gl/dist/mapbox-gl.js"), "mapbox");
  assert.equal(chunk("/node_modules/@stripe/stripe-js/index.js"), "payments");
  assert.equal(chunk("/node_modules/agora-rtc-sdk-ng/index.js"), "live");
  assert.equal(chunk("/src/App.tsx"), undefined);
});

test("gzip budget walks filename literals and fails when an entry is over cap", () => {
  const entry = {
    type: "chunk",
    fileName: "assets/index.aaa.js",
    code: 'import "./vendor.bbb.js";',
    isEntry: true,
  };
  const vendor = {
    type: "chunk",
    fileName: "assets/vendor.bbb.js",
    code: "export default 1;",
    isEntry: false,
  };
  const bundle = { "assets/index.aaa.js": entry, "assets/vendor.bbb.js": vendor };
  const files = [
    { name: "index.aaa.js", fileName: entry.fileName, source: entry.code, bytes: gzipSync(entry.code).length, isEntry: true },
    { name: "vendor.bbb.js", fileName: vendor.fileName, source: vendor.code, bytes: gzipSync(vendor.code).length, isEntry: false },
  ];
  const loaded = loadedFiles(files[0], files);
  assert.equal(loaded.length, 2);
  assert.doesNotThrow(() => assertGzipBudget(bundle, { gzipBytes: 10_000 }));
  assert.throws(() => assertGzipBudget(bundle, { gzipBytes: 1 }), /gzip JavaScript budget 1 exceeded/);
});

test("vite build of examples/hello writes public h1 shells and an empty fallback", async () => {
  await build({
    configFile: join(helloRoot, "vite.config.js"),
    logLevel: "error",
  });
  const dist = join(helloRoot, "dist");
  const home = await readFile(join(dist, "index.html"), "utf8");
  const about = await readFile(join(dist, "about/index.html"), "utf8");
  const guide = await readFile(join(dist, "guides/install/index.html"), "utf8");
  const fallback = await readFile(join(dist, "app-shell.html"), "utf8");
  assert.match(home, /<h1>Hello<\/h1>/);
  assert.match(about, /<h1>About<\/h1>/);
  assert.match(guide, /<h1>Install<\/h1>/);
  const assets = [...home.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  assert.equal(assets.length, 2);
  for (const asset of assets) {
    assert.ok(existsSync(join(dist, asset)), asset);
    for (const html of [about, guide, fallback]) assert.ok(html.includes(`"${asset}"`), asset);
  }
  assert.match(fallback, /noindex,nofollow/);
  assert.match(fallback, /<div id="root"><\/div>/);
  assert.doesNotMatch(fallback, /<h1>/);
  assert.equal(existsSync(join(dist, "app/index.html")), false);
});

test("sspa plugin is a post-build plugin with a config hook", () => {
  const plugin = sspa({ origin: "https://example.com", vendorChunks: { vendor: ["node_modules"] } });
  assert.equal(plugin.name, "vite-plugin-sspa");
  assert.equal(plugin.apply, "build");
  assert.equal(plugin.enforce, "post");
});

test("a relative Vite base keeps built JS and CSS reachable from a nested shell and a deep fallback", async () => {
  const dist = await mkdtemp(join(tmpdir(), "sspa-relative-"));
  try {
    await build({
      configFile: false,
      root: helloRoot,
      base: "./",
      logLevel: "error",
      plugins: [sspa({
        origin: "https://example.com/tools",
        routes: [{ path: "/guides/install", title: "Install", description: "Nested guide", rootContent: "<h1>Install</h1>" }],
      })],
      build: { outDir: dist, emptyOutDir: true },
    });
    for (const filename of ["guides/install/index.html", "app-shell.html"]) {
      const html = await readFile(join(dist, filename), "utf8");
      const urls = [...html.matchAll(/(?:src|href)="(\/tools\/assets\/[^"]+)"/g)].map(match => match[1]);
      assert.equal(urls.length, 2);
      for (const url of urls) assert.ok(existsSync(join(dist, url.slice("/tools".length))), url);
    }
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test("watch rebuilds generate each output from its current HTML and chunks", { timeout: 15000 }, async ({ signal }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "sspa-watch-")));
  const entry = join(root, "app.js");
  let watcher;
  try {
    await writeFile(join(root, "index.html"), '<html><head><title>Source</title></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
    await writeFile(entry, 'document.title = "First";');
    watcher = await build({
      configFile: false,
      root,
      logLevel: "error",
      plugins: [sspa({
        origin: "https://example.com",
        routes: [{ path: "/guides/install/", title: "Guide", description: "Nested guide", rootContent: "<h1>Guide</h1>" }],
      })],
      build: {
        watch: { chokidar: { usePolling: true } },
        rollupOptions: {
          output: ["first", "second"].map(name => ({ dir: join(root, name), entryFileNames: `assets/${name}-[hash].js` })),
        },
      },
    });
    function nextBuild() {
      return new Promise((resolve, reject) => {
        const onAbort = () => reject(signal.reason);
        const onEvent = (event) => {
          if (event.code !== "END" && event.code !== "ERROR") return;
          watcher.off("event", onEvent);
          signal.removeEventListener("abort", onAbort);
          if (event.code === "ERROR") reject(event.error);
          else resolve();
        };
        watcher.on("event", onEvent);
        signal.addEventListener("abort", onAbort, { once: true });
      });
    }
    async function outputAssets() {
      return Promise.all(["first", "second"].map(async name => {
        const output = join(root, name);
        const guide = await readFile(join(output, "guides/install/index.html"), "utf8");
        const fallback = await readFile(join(output, "app-shell.html"), "utf8");
        assert.match(guide, /<h1>Guide<\/h1>/);
        const script = guide.match(new RegExp(`src="(/assets/${name}-[^"]+\\.js)"`))?.[1];
        assert.ok(script);
        assert.ok(fallback.includes(`"${script}"`));
        assert.ok(existsSync(join(output, script)));
        return script;
      }));
    }
    await nextBuild();
    const previous = await outputAssets();
    const rebuilt = nextBuild();
    await writeFile(entry, 'document.title = "Second";');
    await rebuilt;
    const current = await outputAssets();
    current.forEach((script, index) => assert.notEqual(script, previous[index]));
  } finally {
    await watcher?.close();
    await rm(root, { recursive: true, force: true });
  }
});
