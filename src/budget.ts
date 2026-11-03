import { gzipSync } from "node:zlib";

import type { GzipBudget } from "./types.js";

type BundleLike = Record<
  string,
  {
    type: string;
    fileName: string;
    code?: string;
    isEntry?: boolean;
  }
>;

type FileRecord = {
  name: string;
  fileName: string;
  source: string;
  bytes: number;
  isEntry: boolean;
};

export function bundleJsFiles(bundle: BundleLike): FileRecord[] {
  return Object.values(bundle)
    .filter((item) => item.type === "chunk" && typeof item.code === "string")
    .map((chunk) => {
      const name = chunk.fileName.split("/").pop() ?? chunk.fileName;
      return {
        name,
        fileName: chunk.fileName,
        source: chunk.code as string,
        bytes: gzipSync(chunk.code as string).length,
        isEntry: Boolean(chunk.isEntry),
      };
    });
}

/** Walk filename literals in emitted JS, matching calculator-island budget checks. */
export function loadedFiles(entry: FileRecord, files: FileRecord[]) {
  const seen = new Set<FileRecord>();
  const visit = (file: FileRecord) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const candidate of files) {
      if (file.source.includes(candidate.name)) visit(candidate);
    }
  };
  visit(entry);
  return [...seen];
}

export function assertGzipBudget(bundle: BundleLike, budget: GzipBudget) {
  const gzipBytes = budget.gzipBytes;
  if (!gzipBytes) return;

  const files = bundleJsFiles(bundle);
  const entries = files.filter((file) => {
    if (!file.isEntry) return false;
    if (!budget.entries?.length) return true;
    return budget.entries.some(
      (entry) => file.name.includes(entry) || file.fileName.includes(entry),
    );
  });

  for (const entry of entries) {
    const gzipJavaScriptBytes = loadedFiles(entry, files).reduce((sum, file) => sum + file.bytes, 0);
    if (gzipJavaScriptBytes > gzipBytes) {
      throw new Error(
        `${entry.fileName}: gzip JavaScript budget ${gzipBytes} exceeded (${gzipJavaScriptBytes} bytes)`,
      );
    }
  }
}
