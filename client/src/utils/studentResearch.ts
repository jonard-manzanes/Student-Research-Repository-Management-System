import type { StudentResearchFilters, StudentResearchRecord } from "../types/studentResearch";

export const studentResearchFilterFields: { key: keyof StudentResearchFilters; label: string; allLabel: string }[] = [
  { key: "program", label: "Program", allLabel: "All programs" },
  { key: "department", label: "Department", allLabel: "All departments" },
  { key: "year", label: "Publication year", allLabel: "All years" },
  { key: "domain", label: "Research domain", allLabel: "All domains" },
  { key: "access", label: "Access level", allLabel: "All access levels" },
];

// Presentation label only: restricted records retain their existing access rules.
export function studentResearchAccess(record: StudentResearchRecord) {
  return record.status === "Public" ? "Public" : "Institutional";
}

function filterValue(record: StudentResearchRecord, key: keyof StudentResearchFilters) {
  return key === "access" ? studentResearchAccess(record) : String(record[key] ?? "").trim();
}

export function studentResearchFilterOptions(records: StudentResearchRecord[], key: keyof StudentResearchFilters) {
  return [...new Set(records.map(record => filterValue(record, key)).filter(Boolean))]
    .sort((a, b) => key === "year" ? Number(b) - Number(a) : a.localeCompare(b));
}

export function filterStudentResearch(records: StudentResearchRecord[], query: string, filters: StudentResearchFilters) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter(record => {
    const text = [record.title, ...(record.authors ?? []), ...(record.keywords ?? []),
      record.abstract, record.department, record.program, record.domain].filter(Boolean).join(" ").toLowerCase();
    return terms.every(term => text.includes(term)) && studentResearchFilterFields.every(({ key }) =>
      !filters[key] || filterValue(record, key) === filters[key]);
  });
}
