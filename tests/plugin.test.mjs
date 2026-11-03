import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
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
  const fallback = await readFile(join(dist, "app-shell.html"), "utf8");
  assert.match(home, /<h1>Hello<\/h1>/);
  assert.match(about, /<h1>About<\/h1>/);
  const script = home.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(script);
  assert.ok(about.includes(script));
  assert.ok(fallback.includes(script));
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
