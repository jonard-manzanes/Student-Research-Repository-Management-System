const STOP_WORDS = new Set([
  "about", "after", "also", "among", "been", "being", "between", "could", "from",
  "have", "into", "more", "most", "other", "over", "same", "such", "than", "that",
  "their", "there", "these", "they", "this", "through", "under", "using", "were",
  "which", "while", "with", "would", "your", "will", "into", "across", "study",
]);

/** Preliminary themes: the most frequent meaningful words in the keywords and abstract. */
export function getPreliminaryThemes({ keywords, abstract }: { keywords: string | null; abstract: string | null }) {
  const words = `${keywords || ""} ${abstract || ""}`
    .toLowerCase()
    .match(/[a-z][a-z-]{3,}/g) || [];
  const counts = new Map<string, number>();
  for (const word of words) {
    if (!STOP_WORDS.has(word)) counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 5)
    .map(([word]) => word);
}
