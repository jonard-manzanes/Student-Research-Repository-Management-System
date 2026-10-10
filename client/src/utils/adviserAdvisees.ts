import type { AdviserAdvisee, AdviserResearchGroup, AdviseeStatusFilter } from "../types/adviserReview";

// Missing values may be filled by another association; conflicting values stay unavailable.
function consistentValue<T>(values: (T | null | undefined)[]): T | null {
  const recorded = new Set(values.filter((value): value is T => value !== null && value !== undefined));
  return recorded.size === 1 ? [...recorded][0] : null;
}

export function groupAdviserAdvisees(students: AdviserAdvisee[]): AdviserResearchGroup[] {
  const associations = new Map<number, { student: AdviserAdvisee; manuscript: AdviserAdvisee["manuscripts"][number] }[]>();
  for (const student of students) for (const manuscript of student.manuscripts) {
    const rows = associations.get(manuscript.id) ?? [];
    rows.push({ student, manuscript });
    associations.set(manuscript.id, rows);
  }
  return [...associations].map(([id, rows]) => {
    const members = new Map<number, AdviserResearchGroup["members"][number]>();
    for (const { student, manuscript } of rows) {
      const existing = members.get(student.id);
      members.set(student.id, {
        id: student.id, name: student.name.trim() || existing?.name || "Student name unavailable",
        author_role: existing ? consistentValue([existing.author_role, manuscript.author_role]) : manuscript.author_role,
      });
    }
    return {
      id,
      title: consistentValue(rows.map(({ manuscript }) => manuscript.title?.trim() || null)),
      status: consistentValue(rows.map(({ manuscript }) => manuscript.status)),
      latest_version: consistentValue(rows.map(({ manuscript }) => manuscript.latest_version)),
      // The API records the student's program, not a manuscript-level program.
      program_name: consistentValue(rows.filter(({ manuscript }) => manuscript.author_role === "lead")
        .map(({ student }) => student.program_name?.trim() || null)),
      members: [...members.values()].sort((a, b) => Number(b.author_role === "lead") - Number(a.author_role === "lead")),
    };
  });
}

export function filterAdviserResearchGroups(groups: AdviserResearchGroup[], search: string, status: AdviseeStatusFilter) {
  const query = search.trim().toLocaleLowerCase();
  return groups.filter(group => (status === "all" || group.status === status) &&
    (group.title?.toLocaleLowerCase().includes(query) || group.members.some(member => member.name.toLocaleLowerCase().includes(query))));
}

export function filterAdviserAdvisees(students: AdviserAdvisee[], search: string, status: AdviseeStatusFilter) {
  const query = search.trim().toLocaleLowerCase();
  return students.flatMap(student => {
    const nameMatches = student.name.toLocaleLowerCase().includes(query);
    if (status === "none") return !student.manuscripts.length && nameMatches ? [student] : [];
    if (!student.manuscripts.length) return status === "all" && nameMatches ? [student] : [];
    const manuscripts = student.manuscripts.filter(manuscript =>
      (status === "all" || manuscript.status === status) &&
      (nameMatches || manuscript.title.toLocaleLowerCase().includes(query)));
    return manuscripts.length ? [{ ...student, manuscripts }] : [];
  });
}
