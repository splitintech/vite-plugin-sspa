import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { OgImage, ShellWriteOptions, SspaRoute } from "./types.js";

export const DEFAULT_FALLBACK = "app-shell.html";
export const DEFAULT_HEAD_STYLE_ID = "sspa-shell-styles";

export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function setTitle(html: string, title: string) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
}

/** Replaces an existing meta tag or inserts one before </head>. */
export function setMeta(html: string, key: string, content: string, attr = "name") {
  if (!content) return html;

  const pattern = new RegExp(`<meta\\s+${attr}=["']${key}["'][^>]*>`, "i");
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;

  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace("</head>", `    ${tag}\n  </head>`);
}

export function setCanonical(html: string, url: string) {
  const pattern = /<link\s+rel=["']canonical["'][^>]*>/i;
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace("</head>", `    ${tag}\n  </head>`);
}

export function removeCanonicalAndOgUrl(html: string) {
  return html
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*>/i, "")
    .replace(/\s*<meta\s+property=["']og:url["'][^>]*>/i, "");
}

export function addJsonLd(html: string, data: unknown) {
  if (!data) return html;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return html.replace(
    "</head>",
    `    <script type="application/ld+json">${json}</script>\n  </head>`,
  );
}

export function removeMeta(html: string, key: string, attr = "name") {
  return html.replace(new RegExp(`\\s*<meta\\s+${attr}=["']${key}["'][^>]*>`, "i"), "");
}

export function setOrRemoveMeta(html: string, key: string, content: string | undefined, attr = "name") {
  return content ? setMeta(html, key, content, attr) : removeMeta(html, key, attr);
}

export function absoluteUrl(origin: string, path: string) {
  const base = origin.replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function resolveImage(
  origin: string,
  image: string | OgImage | undefined,
  fallback?: string | OgImage,
) {
  const resolved = image || fallback;
  if (!resolved) return undefined;
  if (typeof resolved === "string") {
    return { url: /^https?:\/\//i.test(resolved) ? resolved : absoluteUrl(origin, resolved) };
  }
  return {
    url: /^https?:\/\//i.test(resolved.path) ? resolved.path : absoluteUrl(origin, resolved.path),
    width: resolved.width,
    height: resolved.height,
    alt: resolved.alt,
  };
}

export function styleIdsToStrip(headStyleId?: string) {
  return [...new Set([DEFAULT_HEAD_STYLE_ID, "splitin-static-shell-styles", headStyleId].filter(Boolean))] as string[];
}

export function removeHeadStyles(html: string, headStyleId?: string) {
  let next = html;
  for (const id of styleIdsToStrip(headStyleId)) {
    next = next.replace(new RegExp(`\\s*<style id="${id}">[\\s\\S]*?<\\/style>`, "gi"), "");
  }
  return next;
}

export function injectRootContent(
  html: string,
  markup: string | undefined,
  options: { wrapRoot?: (markup: string) => string; headStyle?: string; headStyleId?: string } = {},
) {
  if (!markup) return html;
  if (!/<div id="root">[\s\S]*?<\/div>/i.test(html) || !html.includes("</head>")) {
    throw new Error("Public static shell requires a root and head");
  }
  const inner = options.wrapRoot ? options.wrapRoot(markup) : markup;
  const styleId = options.headStyleId || DEFAULT_HEAD_STYLE_ID;
  let next = removeHeadStyles(html, styleId);
  if (options.headStyle) {
    next = next.replace("</head>", `<style id="${styleId}">${options.headStyle}</style></head>`);
  }
  return next.replace(/<div id="root">[\s\S]*?<\/div>/i, () => `<div id="root">${inner}</div>`);
}

export type ApplyMetadataOptions = {
  origin: string;
  defaultImage?: string | OgImage;
  wrapRoot?: (markup: string) => string;
  headStyle?: string;
  headStyleId?: string;
};

export function applyMetadata(template: string, meta: SspaRoute & { url: string }, options: ApplyMetadataOptions) {
  let html = template;
  const image = resolveImage(options.origin, meta.image, options.defaultImage);

  html = setTitle(html, meta.title);
  html = setMeta(html, "description", meta.description);
  html = setMeta(html, "keywords", meta.keywords ?? "");
  html = setMeta(html, "robots", meta.noIndex ? "noindex,nofollow" : "index,follow");

  html = setMeta(html, "og:title", meta.title, "property");
  html = setMeta(html, "og:description", meta.description, "property");
  html = setMeta(html, "og:type", meta.ogType || "website", "property");
  html = setMeta(html, "og:url", meta.url, "property");
  if (image) {
    html = setMeta(html, "og:image", image.url, "property");
    html = setOrRemoveMeta(html, "og:image:width", image.width ? String(image.width) : undefined, "property");
    html = setOrRemoveMeta(html, "og:image:height", image.height ? String(image.height) : undefined, "property");
    html = setOrRemoveMeta(html, "og:image:alt", image.alt, "property");
    html = setMeta(html, "twitter:card", "summary_large_image");
    html = setMeta(html, "twitter:title", meta.title);
    html = setMeta(html, "twitter:description", meta.description);
    html = setMeta(html, "twitter:image", image.url);
    html = setOrRemoveMeta(html, "twitter:image:alt", image.alt);
  }

  html = setCanonical(html, meta.url);
  if (meta.refreshUrl) {
    html = setMeta(html, "refresh", `0;url=${meta.refreshUrl}`, "http-equiv");
  }
  html = addJsonLd(html, meta.jsonLd);
  html = injectRootContent(html, meta.rootContent, options);

  return html;
}

/**
 * Strips injected root markup, JSON-LD, and shell styles so a previous run
 * cannot stack on dist/index.html.
 */
export function normalizeTemplate(html: string, headStyleId?: string) {
  return removeHeadStyles(html, headStyleId)
    .replace(/<div id="root">[\s\S]*?<\/div>/i, '<div id="root"></div>')
    .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, "");
}

export function writeShell(distDir: string, relativePath: string, html: string) {
  const target = join(distDir, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html, "utf8");
}

export function routeShellPath(path: string) {
  const directory = path.replace(/^\/+|\/+$/g, "");
  return directory ? `${directory}/index.html` : "index.html";
}

export function renderSspaShells(options: Omit<ShellWriteOptions, "distDir">) {
  const fallbackName = options.fallback ?? DEFAULT_FALLBACK;
  const presentation = {
    origin: options.origin,
    defaultImage: options.defaultImage,
    wrapRoot: options.wrapRoot,
    headStyle: options.headStyle,
    headStyleId: options.headStyleId,
  };
  const template = normalizeTemplate(options.template, options.headStyleId);

  const shells = new Map<string, string>();
  shells.set(
    fallbackName,
    removeCanonicalAndOgUrl(
      applyMetadata(template, {
        path: "/",
        title: options.fallbackTitle ?? "App",
        description: options.fallbackDescription ?? "",
        url: absoluteUrl(options.origin, "/"),
        noIndex: true,
      }, presentation),
    ),
  );

  const routes = typeof options.routes === "function" ? options.routes() : (options.routes ?? []);
  for (const route of routes) {
    const url = route.url ?? absoluteUrl(options.origin, route.path);
    const html = applyMetadata(template, { ...route, url }, presentation);
    shells.set(routeShellPath(route.path), html);
  }
  return shells;
}

export function writeSspaShells(options: ShellWriteOptions) {
  for (const [fileName, html] of renderSspaShells(options)) {
    writeShell(options.distDir, fileName, html);
  }
}
