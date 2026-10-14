export const PUBLIC_PAGE_SIZE = 8;

/** Range text such as "1–8 of 16 results". */
export function resultSummary(page: number, total: number) {
  if (!total) return "0 results";
  return `${(page - 1) * PUBLIC_PAGE_SIZE + 1}–${Math.min(page * PUBLIC_PAGE_SIZE, total)} of ${total} ${total === 1 ? "result" : "results"}`;
}

export function clampPage(value: string | null, pages: number) {
  const requested = Number(value ?? 1);
  return Number.isInteger(requested) ? Math.max(1, Math.min(pages, requested)) : 1;
}

export const pageSlice = <T,>(items: T[], page: number) => items.slice((page - 1) * PUBLIC_PAGE_SIZE, page * PUBLIC_PAGE_SIZE);

export const pageCount = (total: number) => Math.max(1, Math.ceil(total / PUBLIC_PAGE_SIZE));

/** Plain APA-style reference for a repository record. */
export function researchCitation(record: { authors: string[]; year: number | null; title: string; program: string }) {
  return `${record.authors.join(", ")} (${record.year ?? "n.d."}). ${record.title} [Undergraduate research, ${record.program}]. Eastern Visayas State University – Ormoc Campus.`;
}
