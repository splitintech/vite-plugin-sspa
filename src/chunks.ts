/**
 * Named vendor groups from module-id substrings. First match wins.
 * Callers pass their own map; this package does not hardcode product paths.
 */
export function vendorChunkFn(map: Record<string, readonly string[]>) {
  const groups = Object.entries(map);
  return (id: string) => {
    for (const [name, needles] of groups) {
      if (needles.some((needle) => id.includes(needle))) return name;
    }
    return undefined;
  };
}
