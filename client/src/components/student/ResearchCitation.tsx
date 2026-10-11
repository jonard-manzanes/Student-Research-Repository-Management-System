import { NotificationMessage } from "../../components/Notifications";
import { useState } from "react";
import { Button } from "../ui";
import { StudentSection } from "./StudentUI";
import type { ResearchCitation as Citation } from "../../types/researchCitation";
import { copyApaCitation, copyRepositoryLink, getPermanentRepositoryUrl } from "../../utils/researchCitation";

export function ResearchCitation({ citation }: { citation: Citation }) {
  const [feedback, setFeedback] = useState("");
  const [feedbackKind, setFeedbackKind] = useState<"success" | "error">("success");
  const permanentUrl = getPermanentRepositoryUrl(citation.permanentUrl);
  async function copy(kind: "apa" | "link") {
    setFeedback("");
    try {
      if (kind === "apa") await copyApaCitation(citation);
      else await copyRepositoryLink(citation);
      setFeedbackKind("success");
      setFeedback(kind === "apa" ? "APA citation copied." : "Research link copied.");
    }
    catch (error) { setFeedbackKind("error"); setFeedback(error instanceof Error ? error.message : "Copy unavailable. Select and copy the citation below."); }
  }
  return <StudentSection title="Cite this Research" className="student-repository-citation" action={<div className="student-page-actions student-citation-actions">
    <Button onClick={() => void copy("apa")}>Copy APA</Button>
    <Button disabled={!permanentUrl} title={!permanentUrl ? "No permanent public repository link is available." : "Copy permanent public repository link"} onClick={() => void copy("link")}>Copy Link</Button>
  </div>}>
    <p className="student-citation-text">{citation.beforeTitle}<em>{citation.title}</em>{citation.afterTitle}</p>
    {(citation.notes.length > 0 || !permanentUrl) && <p className="student-citation-note">{citation.notes.length > 0 ? "APA 7 draft · Verify incomplete citation details." : ""}{!permanentUrl ? " Permanent public link unavailable." : ""}</p>}
    {citation.notes.length > 0 && <details className="student-citation-details"><summary>Citation details</summary><ul>{citation.notes.map(note => <li key={note}>{note}</li>)}</ul></details>}
    {feedback && <NotificationMessage kind={feedbackKind} message={feedback} onDismiss={() => setFeedback("")} />}
  </StudentSection>;
}
