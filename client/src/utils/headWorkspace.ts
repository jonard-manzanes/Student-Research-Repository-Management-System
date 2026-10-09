import type { StudentManuscriptDetail } from "../types/studentManuscript";
import { manuscriptStatusLabels } from "./studentManuscript";

export function headManuscriptAuthors(manuscript: StudentManuscriptDetail) {
  return manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" ").trim()).filter(Boolean).join(", ");
}
export function filterHeadManuscripts(manuscripts: StudentManuscriptDetail[], search: string, status: string) {
  const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return manuscripts.filter(manuscript => (status === "all" || manuscript.status === status) &&
    terms.every(term => [manuscript.title, headManuscriptAuthors(manuscript), manuscript.program_name].filter(Boolean).join(" ").toLowerCase().includes(term)));
}
export function headManuscriptGroups(manuscripts: StudentManuscriptDetail[], field: "program" | "year" | "status") {
  const groups = new Map<string, number>();
  for (const manuscript of manuscripts) {
    let label: string;
    if (field === "program") label = manuscript.program_name?.trim() || "Program not recorded";
    else if (field === "status") label = manuscriptStatusLabels[manuscript.status];
    else {
      const date = manuscript.submitted_at ? new Date(manuscript.submitted_at) : null;
      label = date && !Number.isNaN(date.getTime()) ? String(date.getFullYear()) : "Submission year not recorded";
    }
    groups.set(label, (groups.get(label) ?? 0) + 1);
  }
  return [...groups].map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
