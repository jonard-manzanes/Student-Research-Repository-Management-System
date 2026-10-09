import type { StudentRevision } from "../types/studentManuscript";

export function getCurrentRevision(revisions: StudentRevision[], role: StudentRevision["reviewer_role"]) {
  return revisions
    .filter(revision => revision.reviewer_role === role && (revision.status === "pending" || revision.status === "overdue"))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b.id - a.id)[0];
}

// A calendar deadline stays current until the end of that local day.
export function isRevisionOverdue(dueDate: string | null, today = new Date()) {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return false;
  const date = new Date(dueDate + "T00:00:00");
  if (Number.isNaN(date.getTime())) return false;
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return date < dayStart;
}

// Due soon means within the next three calendar days, including today.
export function isRevisionDueSoon(dueDate: string | null, today = new Date()) {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return false;
  const date = new Date(dueDate + "T00:00:00");
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== Number(dueDate.slice(0, 4)) || date.getMonth() + 1 !== Number(dueDate.slice(5, 7)) || date.getDate() !== Number(dueDate.slice(8, 10))) return false;
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const threshold = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
  return date >= dayStart && date <= threshold;
}

export async function validateRevisionPdf(file: File | null) {
  if (!file) throw new Error("Please select a revised PDF manuscript.");
  if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
    throw new Error("Please select a PDF file.");
  }
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error("The PDF must be 20 MB or smaller.");
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (header !== "%PDF-") throw new Error("The selected file is not a valid PDF.");
}
