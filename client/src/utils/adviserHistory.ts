import type { AdviserHistoryGroup, AdviserHistoryQuery, AdviserHistoryRecord } from "../types/adviserReview";

function reviewTime(review: AdviserHistoryRecord) {
  const time = review.review_date ? Date.parse(review.review_date) : NaN;
  return Number.isFinite(time) ? time : -Infinity;
}

export function groupAdviserHistory(records: AdviserHistoryRecord[]): AdviserHistoryGroup[] {
  const groups = new Map<string, AdviserHistoryGroup>();
  const seen = new Set<number>();
  for (const review of records) {
    if (seen.has(review.id)) continue;
    seen.add(review.id);
    // Orphaned reviews cannot safely be associated with each other.
    const key = review.manuscript_id != null ? "manuscript-" + review.manuscript_id : "review-" + review.id;
    const group = groups.get(key) ?? { key, manuscript_id: review.manuscript_id, title: null, reviews: [] };
    group.reviews.push(review);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.reviews.sort((a, b) => {
      const left = reviewTime(a), right = reviewTime(b);
      return left === right ? b.id - a.id : left > right ? -1 : 1;
    });
    group.title = group.reviews.find(review => review.title?.trim())?.title?.trim() || null;
  }
  return [...groups.values()];
}

export function selectAdviserHistoryGroups(groups: AdviserHistoryGroup[], query: AdviserHistoryQuery) {
  const matching = groups.filter(group => query.decision === "all" || group.reviews.some(review => review.decision === query.decision));
  matching.sort((a, b) => {
    const left = reviewTime(a.reviews[0]), right = reviewTime(b.reviews[0]);
    const order = left === right ? b.reviews[0].id - a.reviews[0].id : left > right ? -1 : 1;
    return query.sort === "oldest" ? -order : order;
  });
  const totalPages = Math.ceil(matching.length / query.pageSize);
  const page = Math.min(Math.max(1, Math.floor(query.page)), Math.max(1, totalPages));
  return {
    groups: matching.slice((page - 1) * query.pageSize, page * query.pageSize),
    total: matching.length,
    reviewCount: matching.reduce((count, group) => count + group.reviews.length, 0),
    page, totalPages,
  };
}
