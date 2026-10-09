import type { AdviserAdvisee, AdviseeStatusFilter } from "../types/adviserReview";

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
