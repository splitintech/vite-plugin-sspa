import { statSync } from "node:fs";
import { join } from "node:path";
import type { Plugin, ResolvedConfig } from "vite";

import { assertGzipBudget } from "./budget.js";
import { vendorChunkFn } from "./chunks.js";
import { renderSspaShells } from "./html.js";
import type { SspaOptions } from "./types.js";

export type { GzipBudget, OgImage, ShellWriteOptions, SspaOptions, SspaRoute } from "./types.js";
export {
  addJsonLd,
  applyMetadata,
  absoluteUrl,
  escapeHtml,
  injectRootContent,
  normalizeTemplate,
  removeCanonicalAndOgUrl,
  setCanonical,
  setMeta,
  setTitle,
  writeShell,
  writeSspaShells,
} from "./html.js";
export { vendorChunkFn } from "./chunks.js";
export { assertGzipBudget, loadedFiles } from "./budget.js";

export function sspa(options: SspaOptions): Plugin {
  let config: ResolvedConfig;

  return {
    name: "vite-plugin-sspa",
    apply: "build",
    enforce: "post",
    config() {
      if (!options.vendorChunks) return;
      return {
        build: {
          rollupOptions: {
            output: {
              manualChunks: vendorChunkFn(options.vendorChunks),
            },
          },
        },
      };
    },
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle: {
      // Vite emits its HTML from the regular generateBundle hooks. Render each
      // output from that fresh template, including rebuilds and write:false.
      order: "post",
      handler(_outputOptions, bundle) {
        if (options.budget?.gzipBytes) assertGzipBudget(bundle, options.budget);
        const entry = bundle["index.html"];
        if (entry?.type !== "asset") {
          this.error("vite-plugin-sspa requires Vite to emit a root index.html entry.");
        }

        let template = typeof entry.source === "string" ? entry.source : new TextDecoder().decode(entry.source);
        if (config.base === "./" || config.base === "") {
          // A fallback can be served at any depth. Anchor known assets at the
          // deployment mount and leave the consumer's navigation links alone.
          const mount = new URL(options.origin).pathname.replace(/\/$/, "");
          template = template.replace(/<(?:script|link|img|source)\b[^>]*>/gi, (tag) =>
            tag.replace(/(\s(?:src|href)\s*=\s*)(["'])(\.\/[^"']+)\2/gi, (attribute, key, quote, value: string) => {
              const target = new URL(value, "https://sspa.invalid/");
              let filename: string;
              try {
                filename = decodeURI(target.pathname.slice(1));
              } catch {
                return attribute;
              }
              const isPublicFile = config.publicDir && config.build.copyPublicDir &&
                !filename.includes("\0") &&
                statSync(join(config.publicDir, filename), { throwIfNoEntry: false })?.isFile();
              if (!Object.hasOwn(bundle, filename) && !isPublicFile) return attribute;
              return `${key}${quote}${mount}${target.pathname}${target.search}${target.hash}${quote}`;
            }),
          );
        }

        entry.source = template;
        for (const [fileName, source] of renderSspaShells({ ...options, template })) {
          if (fileName === "index.html") {
            entry.source = source;
          } else {
            this.emitFile({ type: "asset", fileName, source });
          }
        }
      },
    },
  };
}
