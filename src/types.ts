export type OgImage = {
  path: string;
  width?: number;
  height?: number;
  alt?: string;
};

export type SspaRoute = {
  path: string;
  title: string;
  description: string;
  keywords?: string;
  image?: string | OgImage;
  ogType?: string;
  url?: string;
  jsonLd?: unknown;
  rootContent?: string;
  noIndex?: boolean;
  refreshUrl?: string;
};

export type GzipBudget = {
  gzipBytes?: number;
  entries?: string[];
};

export type SspaOptions = {
  origin: string;
  fallback?: string;
  fallbackTitle?: string;
  fallbackDescription?: string;
  routes?: SspaRoute[] | (() => SspaRoute[]);
  wrapRoot?: (markup: string) => string;
  headStyle?: string;
  headStyleId?: string;
  vendorChunks?: Record<string, readonly string[]>;
  budget?: GzipBudget;
  defaultImage?: string | OgImage;
};

export type ShellWriteOptions = SspaOptions & {
  distDir: string;
  template: string;
};
