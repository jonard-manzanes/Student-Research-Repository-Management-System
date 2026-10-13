export function mergeResearchKeywords(current: string[], additions: string[]): string[] {
  const seen = new Set<string>();
  return [...current, ...additions].map(value => value.normalize('NFKC').replace(/\s+/g, ' ').trim()).filter(value => {
    const key = value.toLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
