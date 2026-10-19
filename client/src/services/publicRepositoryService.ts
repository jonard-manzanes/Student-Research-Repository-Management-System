import { API_ORIGIN } from "../config/api";
import type { PublicDepartmentCollection, PublicResearchQuery, PublicResearchRecord } from "../types/publicResearch";
import { capitalizeName } from "../utils/publicResearch";

export async function loadPublicRepository(signal?: AbortSignal): Promise<PublicResearchRecord[]> {
  const response = await fetch(API_ORIGIN + "/api/public/repository", { signal, cache: "no-store" });
  const result = await response.json();
  if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.message || "Could not load the public repository.");
  return result.data.map((record: PublicResearchRecord) => ({
    ...record, authors: (record.authors ?? []).map(capitalizeName), department: record.department || "Not recorded", program: record.program || "Not recorded",
    abstract: record.abstract || "No abstract available.", addedAt: record.addedAt ? record.addedAt.slice(0, 10) : "",
  }));
}

export function createPublicRepository(publicResearch: PublicResearchRecord[]) {
  const text = (value: string) => value.trim().toLowerCase();
  const containsAll = (haystack: string, query?: string) => {
    const terms = text(query ?? "").split(/\s+/).filter(Boolean);
    const source = haystack.toLowerCase();
    return terms.every(term => source.includes(term));
  };

  function searchPublicResearch(query: PublicResearchQuery): PublicResearchRecord[] {
    const from = Number(query.yearFrom) || -Infinity;
    const to = Number(query.yearTo) || Infinity;
    const matches = publicResearch.filter(record =>
      containsAll([record.title, ...record.authors, ...record.keywords, record.abstract, record.department, record.program, record.adviser, record.headName].join(" "), query.q)
      && containsAll(record.title, query.title)
      && containsAll(record.authors.join(" "), query.author)
      && containsAll(record.keywords.join(" "), query.keywords)
      && containsAll(`${record.abstract} ${record.keywords.join(" ")}`, query.topic)
      && (!query.department || record.department === query.department)
      && (!query.program || record.program === query.program)
      && (!query.year || record.year === Number(query.year))
      && (record.year !== null ? record.year >= from && record.year <= to : !query.yearFrom && !query.yearTo));
    const sort = query.sort ?? "newest";
    return matches.sort((a, b) =>
      sort === "title" ? a.title.localeCompare(b.title)
        : sort === "oldest" ? (a.year || 0) - (b.year || 0) || a.title.localeCompare(b.title)
          : sort === "recent" ? (b.addedAt || "").localeCompare(a.addedAt || "")
            : (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
  }

  const getPublicResearch = (id: string | undefined) => publicResearch.find(record => record.id === id) ?? null;

  const getRecentlyAddedResearch = (limit = 5) => searchPublicResearch({ sort: "recent" }).slice(0, limit);

  /** Same-department records ranked by shared keywords, then by year. */
  function getRelatedResearch(record: PublicResearchRecord, limit = 3) {
    const keywords = new Set(record.keywords.map(text));
    return publicResearch
      .filter(item => item.id !== record.id && item.department === record.department)
      .map(item => ({ item, shared: item.keywords.filter(keyword => keywords.has(text(keyword))).length }))
      .sort((a, b) => b.shared - a.shared || (b.item.year || 0) - (a.item.year || 0))
      .slice(0, limit)
      .map(({ item }) => item);
  }

  function getDepartmentCollections(): PublicDepartmentCollection[] {
    return [...new Set(publicResearch.map(record => record.department))].sort().map(name => ({ name, count: publicResearch.filter(record => record.department === name).length }));
  }

  function getRepositoryStatistics() {
    return {
      papers: publicResearch.length,
      departments: new Set(publicResearch.map(record => record.department)).size,
      collections: new Set(publicResearch.map(record => record.program)).size,
    };
  }

  function getPublicFilterOptions(department?: string) {
    return {
      departments: [...new Set(publicResearch.map(record => record.department))].sort(),
      programs: [...new Set(publicResearch.filter(record => !department || record.department === department).map(record => record.program))].sort(),
      years: [...new Set(publicResearch.map(record => record.year).filter((year): year is number => year !== null))].sort((a, b) => b - a),
    };
  }

  const findByRepositoryIdentifier = (code: string) =>
    publicResearch.find(record => record.verificationCode === code.trim().toUpperCase()) ?? null;

  return { searchPublicResearch, getPublicResearch, getRecentlyAddedResearch, getRelatedResearch, getDepartmentCollections, getRepositoryStatistics, getPublicFilterOptions, findByRepositoryIdentifier };
}
