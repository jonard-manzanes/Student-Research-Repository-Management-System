import type { StudentManuscriptDetail } from "../types/studentManuscript";

export function headManuscriptAuthors(manuscript: StudentManuscriptDetail) {
  return manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" ").trim()).filter(Boolean).join(", ");
}
