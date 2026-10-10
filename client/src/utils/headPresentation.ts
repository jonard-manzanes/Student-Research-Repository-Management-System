import type { HeadDashboardData } from "../types/headWorkspace";

type Activity = HeadDashboardData["activity"][number];

export function headPlainText(value: string) {
  return value.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+\.\s+)/gm, "")
    .replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim();
}

export function latestHeadActivity(activity: Activity[]) {
  const timestamp = (value: string | null) => value ? Date.parse(value) || 0 : 0;
  return [...activity].sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at)).slice(0, 5);
}

export function headActivityContent(item: Activity) {
  const description = headPlainText(item.description);
  // The activity API supplies descriptions, not action codes. Unknown feedback
  // stays neutral rather than inferring a review decision from free-form remarks.
  const heading = /\brevision (?:requested|required)|returned for revision\b/i.test(description) ? "Revision requested"
    : /^(?:approved\b|.*manuscript was approved\b)/i.test(description) ? "Manuscript approved"
    : /^(?:submitted\b|.*manuscript (?:was |has been )?submitted\b)/i.test(description) ? "Manuscript submitted"
    : /^(?:uploaded\b|.*version.*uploaded\b)/i.test(description) ? "Version uploaded"
    : "Manuscript activity";
  const summary = description.length > 160 ? description.slice(0, 157).trimEnd() + "…" : description;
  return { heading, manuscriptTitle: headPlainText(item.title), summary };
}
