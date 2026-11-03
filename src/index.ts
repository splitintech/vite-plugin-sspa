import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import type { Plugin, ResolvedConfig } from "vite";

import { assertGzipBudget } from "./budget.js";
import { vendorChunkFn } from "./chunks.js";
import { DEFAULT_FALLBACK, normalizeTemplate, writeSspaShells } from "./html.js";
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

function distDirOf(config: ResolvedConfig, outputDir?: string) {
  if (outputDir) return outputDir;
  const outDir = config.build.outDir;
  return isAbsolute(outDir) ? outDir : resolve(config.root, outDir);
}

export function sspa(options: SspaOptions): Plugin {
  let config: ResolvedConfig;
  const fallback = options.fallback ?? DEFAULT_FALLBACK;
  let wrote = false;

  function writeFromDist(distDir: string) {
    const templatePath = join(distDir, "index.html");
    if (!existsSync(templatePath)) return false;
    const template = normalizeTemplate(readFileSync(templatePath, "utf8"), options.headStyleId);
    writeSspaShells({
      ...options,
      fallback,
      distDir,
      template,
    });
    wrote = true;
    return true;
  }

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
    generateBundle(_outputOptions, bundle) {
      if (options.budget?.gzipBytes) {
        assertGzipBudget(bundle, options.budget);
      }
    },
    writeBundle(outputOptions) {
      if (wrote) return;
      writeFromDist(distDirOf(config, outputOptions.dir));
    },
    closeBundle() {
      if (wrote) return;
      const distDir = distDirOf(config);
      if (writeFromDist(distDir)) return;
      throw new Error(
        `index.html not found in ${distDir}. vite-plugin-sspa must run after Vite writes hashed assets.`,
      );
    },
  };
}
