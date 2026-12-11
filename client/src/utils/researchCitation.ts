import type { ResearchCitation, ResearchCitationMetadata } from "../types/researchCitation";
import type { StudentRepositoryRecord } from "../types/studentRepository";

export function formatApaAuthor(firstName: string, lastName: string) {
  const surname = lastName.trim();
  const initials = firstName.trim().split(/\s+/).filter(Boolean).map(part =>
    part.split("-").map(name => name.match(/\p{L}/u)?.[0]?.toLocaleUpperCase()).filter(Boolean).map(letter => letter + ".").join("-")
  ).filter(Boolean).join(" ");
  return surname && initials ? surname + ", " + initials : null;
}

export function apaAuthorList(authors: string[]) {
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
  const beforeTitle = names.length ? apaAuthorList(names) + " (" + year + "). " : "";
  const afterTitle = (names.length ? " " : " (" + year + "). ") + ending;
  return { text: beforeTitle + title + afterTitle, beforeTitle, title, afterTitle, notes: [...new Set(notes)], permanentUrl };
}

/** Title-cases a person's name for display, e.g. "JUAN dela cruz iii" → "Juan Dela Cruz III". */
export function capitalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/(^|[\s\-'.])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii)\b/g, numeral => numeral.toUpperCase());
}

export function formatPersonName(name: string) {
  const parts = capitalizeName(name).replace(/[,_]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (parts.length < 2) return parts[0] || "";
  const suffixes = new Set(["Jr.", "Sr.", "II", "III", "IV", "V"]);
  let suffix = "";
  if (suffixes.has(parts.at(-1) || "")) suffix = parts.pop() || "";
  const particles = new Set(["Da", "De", "Del", "Dela", "Der", "Di", "Dos", "Das", "La", "Las", "Le", "Mc", "Mac", "San", "St", "Van", "Von"]);
  let surnameStart = parts.length - 1;
  if (surnameStart > 1 && particles.has(parts[surnameStart - 1])) surnameStart--;
  const middle = parts.slice(1, surnameStart);
  const initialIndexes = middle
    .map((part, index) => (/^[A-Za-z]\.?$/.test(part) ? index : -1))
    .filter(index => index >= 0);
  const firstNames = [parts[0], ...(initialIndexes.length ? middle.slice(0, initialIndexes[0]) : middle)];
  const middleInitials = initialIndexes.map(index =>
    `${middle[index].replace(".", "").toUpperCase()}.`
  );
  return [...firstNames, ...middleInitials, ...parts.slice(surnameStart), suffix].filter(Boolean).join(" ");
}

const SURNAME_PARTICLES = new Set(["da", "de", "del", "dela", "della", "delos", "der", "di", "du", "la", "las", "los", "san", "santa", "van", "von"]);

/** APA "Surname, F. M." from a full display name, e.g. "Juan Dela Cruz Jr." → "Dela Cruz, J., Jr.". */
export function apaAuthorFromFullName(name: string) {
  const suffix = name.match(/,?\s+(jr\.?|sr\.?|ii|iii|iv)$/i);
  const parts = (suffix ? name.slice(0, suffix.index) : name).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ? capitalizeName(parts[0]) : null;
  let start = parts.length - 1;
  while (start > 1 && SURNAME_PARTICLES.has(parts[start - 1].toLowerCase())) start--;
  const formatted = formatApaAuthor(parts.slice(0, start).join(" "), parts.slice(start).join(" "));
  const suffixText = suffix ? capitalizeName(suffix[1].replace(/^(jr|sr)$/i, "$1.")) : "";
  return formatted && suffixText ? `${formatted}, ${suffixText}` : formatted;
}

/** APA sentence case: lowercases plainly capitalized words, keeping acronyms, mixed-case names and the first word after a colon. */
export function sentenceCaseTitle(title: string) {
  let capitalizeNext = true;
  return title.trim().split(/\s+/).map(word => {
    const keep = capitalizeNext || word === "I" || !/^\p{Lu}[\p{Ll}'’]*(-\p{L}[\p{Ll}'’]*)*[^\p{L}]*$/u.test(word);
    capitalizeNext = /[:?!]$/.test(word);
    return keep ? word : word.toLowerCase();
  }).join(" ");
}

type RepositoryAuthor = string | { first_name: string; last_name: string; author_name?: string | null };

/** APA 7 reference for an undergraduate thesis in the EVSU repository, linking its public record page. */
export function generateRepositoryCitation(record: { id: string; title: string | null; year?: number | null; authors: RepositoryAuthor[] },
  origin = typeof window === "undefined" ? "" : window.location.origin): ResearchCitation {
  const notes: string[] = [];
  const names = [...new Set(record.authors.map(author => typeof author === "string"
    ? apaAuthorFromFullName(capitalizeName(author))
    : author.author_name
      ? apaAuthorFromFullName(capitalizeName(author.author_name))
      : formatApaAuthor(capitalizeName(author.first_name), capitalizeName(author.last_name))))]
    .filter((name): name is string => Boolean(name));
  if (!names.length) notes.push("Author names are unavailable; the title appears first.");
  const year = Number.isInteger(record.year) && Number(record.year) > 0 ? String(record.year) : "n.d.";
  if (year === "n.d.") notes.push("The work's year is unavailable.");
  const title = record.title?.trim() ? sentenceCaseTitle(record.title).replace(/\.$/, "") : "[Untitled manuscript]";
  if (!record.title?.trim()) notes.push("The research title is unavailable.");
  const permanentUrl = origin ? getPermanentRepositoryUrl(`${origin}/explore/${encodeURIComponent(record.id)}`) : null;
  const source = " [Undergraduate thesis, Eastern Visayas State University–Ormoc Campus]. EVSU Research Repository." + (permanentUrl ? " " + permanentUrl : "");
  const beforeTitle = names.length ? apaAuthorList(names).replace(/([^.])$/, "$1.") + " (" + year + "). " : "";
  const afterTitle = (names.length ? "" : " (" + year + ").") + source;
  return { text: beforeTitle + title + afterTitle, beforeTitle, title, afterTitle, notes, permanentUrl };
}

export function getStudentRepositoryCitation(record: StudentRepositoryRecord, origin?: string) {
  const authors: RepositoryAuthor[] = record.members?.length ? record.members : record.authors ?? [];
  return generateRepositoryCitation({ id: record.id, title: record.title, year: record.year, authors }, origin);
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
