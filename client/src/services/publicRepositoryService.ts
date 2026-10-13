import { publicDepartments, publicResearch } from "../data/mock/public/publicResearch";
import type { PublicDepartmentCollection, PublicResearchQuery, PublicResearchRecord } from "../types/publicResearch";

// Public catalog access. The backend has no unauthenticated repository endpoint yet, so these
// functions read the local sample collection; pages only depend on this module's interface.
// Every record here is an approved repository record; nothing pending or private is included.

const text = (value: string) => value.trim().toLowerCase();
const containsAll = (haystack: string, query?: string) => {
  const terms = text(query ?? "").split(/\s+/).filter(Boolean);
  const source = haystack.toLowerCase();
  return terms.every(term => source.includes(term));
};

export function searchPublicResearch(query: PublicResearchQuery): PublicResearchRecord[] {
  const from = Number(query.yearFrom) || -Infinity;
  const to = Number(query.yearTo) || Infinity;
  const matches = publicResearch.filter(record =>
    containsAll([record.title, ...record.authors, ...record.keywords, record.abstract, record.department, record.program, record.adviser].join(" "), query.q)
    && containsAll(record.title, query.title)
    && containsAll(record.authors.join(" "), query.author)
    && containsAll(record.keywords.join(" "), query.keywords)
    && containsAll(`${record.abstract} ${record.keywords.join(" ")}`, query.topic)
    && (!query.department || record.department === query.department)
    && (!query.program || record.program === query.program)
    && (!query.year || record.year === Number(query.year))
    && record.year >= from && record.year <= to);
  const sort = query.sort ?? "newest";
  return matches.sort((a, b) =>
    sort === "title" ? a.title.localeCompare(b.title)
      : sort === "oldest" ? a.year - b.year || a.title.localeCompare(b.title)
        : sort === "recent" ? b.addedAt.localeCompare(a.addedAt)
          : b.year - a.year || a.title.localeCompare(b.title));
}

export const getPublicResearch = (id: string | undefined) => publicResearch.find(record => record.id === id) ?? null;

export const getRecentlyAddedResearch = (limit = 5) => searchPublicResearch({ sort: "recent" }).slice(0, limit);

/** Same-department records ranked by shared keywords, then by year. */
export function getRelatedResearch(record: PublicResearchRecord, limit = 3) {
  const keywords = new Set(record.keywords.map(text));
  return publicResearch
    .filter(item => item.id !== record.id && item.department === record.department)
    .map(item => ({ item, shared: item.keywords.filter(keyword => keywords.has(text(keyword))).length }))
    .sort((a, b) => b.shared - a.shared || b.item.year - a.item.year)
    .slice(0, limit)
    .map(({ item }) => item);
}

export function getDepartmentCollections(): PublicDepartmentCollection[] {
  return publicDepartments.map(name => ({ name, count: publicResearch.filter(record => record.department === name).length }));
}

export function getRepositoryStatistics() {
  return {
    papers: publicResearch.length,
    departments: new Set(publicResearch.map(record => record.department)).size,
    collections: new Set(publicResearch.map(record => record.program)).size,
  };
}

export function getPublicFilterOptions(department?: string) {
  return {
    departments: publicDepartments,
    programs: [...new Set(publicResearch.filter(record => !department || record.department === department).map(record => record.program))].sort(),
    years: [...new Set(publicResearch.map(record => record.year))].sort((a, b) => b - a),
  };
}

export const findByRepositoryIdentifier = (code: string) =>
  publicResearch.find(record => record.verificationCode === code.trim().toUpperCase()) ?? null;
