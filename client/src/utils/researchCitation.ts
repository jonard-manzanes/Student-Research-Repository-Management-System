import type { ResearchCitation, ResearchCitationMetadata } from "../types/researchCitation";
import type { StudentRepositoryRecord } from "../types/studentRepository";

export function formatApaAuthor(firstName: string, lastName: string) {
  const surname = lastName.trim();
  const initials = firstName.trim().split(/\s+/).filter(Boolean).map(part =>
    part.split("-").map(name => name.match(/\p{L}/u)?.[0]?.toLocaleUpperCase()).filter(Boolean).map(letter => letter + ".").join("-")
  ).filter(Boolean).join(" ");
  return surname && initials ? surname + ", " + initials : null;
}

function authorList(authors: string[]) {
  if (authors.length > 20) return authors.slice(0, 19).join(", ") + ", . . . " + authors.at(-1);
  if (authors.length > 1) return authors.slice(0, -1).join(", ") + ", & " + authors.at(-1);
  return authors[0] || "";
}

export function getPermanentRepositoryUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/.test(url.hostname) ||
      /\.(localhost|local|invalid)$/.test(url.hostname) || !url.hostname.includes(".")) return null;
    // A signed/download resource is not a permanent public landing page.
    if (/\/(file|download)(\/|$)|\.pdf$/i.test(url.pathname) ||
      [...url.searchParams.keys()].some(key => /^(x-amz-|x-goog-|signature$|sig$|token$|access_token$|expires$|download$)/i.test(key))) return null;
    return url.href;
  } catch { return null; }
}

export function generateApaCitation(metadata: ResearchCitationMetadata): ResearchCitation {
  const notes: string[] = [];
  const permanentUrl = metadata.availability === "public_repository" ? getPermanentRepositoryUrl(metadata.repositoryUrl) : null;
  const seen = new Set<number>();
  const names: string[] = [];
  for (const author of metadata.authors) {
    if (seen.has(author.id)) continue;
    seen.add(author.id);
    const name = formatApaAuthor(author.first_name, author.last_name);
    if (name) names.push(name);
    else notes.push("Some author names are incomplete; check the manuscript's author list.");
  }
  if (!names.length) notes.push("Author names are unavailable; the title appears first.");
  const year = Number.isInteger(metadata.year) && Number(metadata.year) > 0 ? String(metadata.year) : "n.d.";
  if (year === "n.d.") notes.push("The work's year is unavailable.");
  const title = metadata.title?.trim() || "[Untitled manuscript]";
  if (!metadata.title?.trim()) notes.push("The research title is unavailable.");
  const type = metadata.manuscriptType?.trim();
  const institution = metadata.institution?.trim();
  const repository = metadata.repositoryName?.trim();
  if (!type) notes.push("Manuscript type is unavailable; a generic manuscript description is used.");
  if (!institution) notes.push("Institution is unavailable and has been omitted.");
  let description = type || "Manuscript";
  let source = institution ? institution.replace(/\.$/, "") + "." : "";
  if (metadata.availability === "unpublished") {
    description = "Unpublished " + description[0].toLocaleLowerCase() + description.slice(1);
  } else if (metadata.availability === "public_repository" || metadata.availability === "institutional") {
    description += institution ? ", " + institution : "";
    source = repository ? repository.replace(/\.$/, "") + "." : "";
    if (!repository) notes.push("Repository name is unavailable and has been omitted.");
  } else notes.push("Publication status is unavailable; no publication claim is made.");
  if (metadata.availability === "public_repository") {
    const url = permanentUrl;
    if (url) source += (source ? " " : "") + url;
    else notes.push("A verified public repository URL is unavailable.");
  }
  const ending = `[${description}].` + (source ? " " + source : "");
  const beforeTitle = names.length ? authorList(names) + " (" + year + "). " : "";
  const afterTitle = (names.length ? " " : " (" + year + "). ") + ending;
  return { text: beforeTitle + title + afterTitle, beforeTitle, title, afterTitle, notes: [...new Set(notes)], permanentUrl };
}

export function getStudentRepositoryCitation(record: StudentRepositoryRecord) {
  const citation = generateApaCitation({ title: record.title, authors: record.members ?? [], year: record.year, availability: "institutional" });
  citation.notes.push("Year comes from approval/archive metadata. Verify the manuscript's year, author order, and sentence-case title before academic use.");
  return citation;
}

export async function copyApaCitation(citation: ResearchCitation, clipboard = navigator.clipboard) {
  if (!clipboard?.writeText) throw new Error("Clipboard unavailable. Select and copy the citation below.");
  try { await clipboard.writeText(citation.text); }
  catch { throw new Error("Copy unavailable. Select and copy the citation below."); }
}

export async function copyRepositoryLink(citation: ResearchCitation, clipboard = navigator.clipboard) {
  const url = getPermanentRepositoryUrl(citation.permanentUrl);
  if (!url) throw new Error("No permanent public repository link is available.");
  if (!clipboard?.writeText) throw new Error("Clipboard unavailable. Please try again in a supported browser.");
  try { await clipboard.writeText(url); }
  catch { throw new Error("Link copy unavailable. Please try again."); }
}
