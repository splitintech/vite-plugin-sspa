import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { sspa } from "../../dist/index.js";

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root,
  plugins: [
    sspa({
      origin: "https://example.com",
      fallback: "app-shell.html",
      fallbackTitle: "Hello app",
      fallbackDescription: "Authenticated app fallback",
      routes: [
        {
          path: "/",
          title: "Hello",
          description: "Public home",
          rootContent: "<main><h1>Hello</h1><p>Public home for crawlers.</p></main>",
        },
        {
          path: "/about",
          title: "About",
          description: "Public about",
          rootContent: "<main><h1>About</h1><p>A real heading before JavaScript.</p></main>",
        },
      ],
      vendorChunks: {
        vendor: ["/node_modules/"],
      },
    }),
  ],
  build: {
    outDir: join(root, "dist"),
    emptyOutDir: true,
  },
});
