import { useCallback } from "react";
import { useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentPage, StudentSection } from "../../components/student/StudentUI";
import { RepositoryMetadata } from "../../components/student/RepositoryMetadata";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import { ManuscriptPdf } from "../../components/student/ManuscriptPdf";
import { ResearchCitation } from "../../components/student/ResearchCitation";
import { getStudentRepositoryCitation } from "../../utils/researchCitation";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";
import { getStudentRepositoryRecord, getStudentRepositoryPdf } from "../../services/studentRepositoryService";
import "./manuscript-detail.css";
import "./research-repository.css";

export default function Repository_Detail({ repositoryPath = "/student/repository" }: { repositoryPath?: string }) {
  const { id } = useParams();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentRepositoryRecord(token, id ?? "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const pdf = useManuscriptPdf(token, Number(data?.id) || 0, data?.file_name ?? "", data?.current_version, getStudentRepositoryPdf);
  const members = data?.members ?? [];
  const authors = members.length ? members.map(member => ({ id: member.id, name: [member.first_name, member.last_name].filter(Boolean).join(" ").trim() }))
    : (data?.authors ?? []).map((name, index) => ({ id: index, name: name.trim() }));
  return <div className="student-repository-details">
    <Breadcrumbs items={[{ label: "Research Repository", to: repositoryPath }, { label: "Research Details" }]} />
    <StudentPage title={data?.title || "Research details"} headerContent={data && <RepositoryMetadata authors={authors.map(author => author.name)} year={data.year} program={data.program} adviser={data.adviser} institutional={data.status === "Restricted"} />}>
    {isLoading ? <Card><LoadingState label="Loading research details" /></Card> : error ? <Card><ErrorState title="Research unavailable" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <StudentSection title="Abstract and keywords">
        <ManuscriptResearch repository abstract={data.abstract ?? null} keywords={JSON.stringify(data.keywords ?? [])} />
      </StudentSection>
      <ResearchCitation key={data.id} citation={getStudentRepositoryCitation(data)} />
      <StudentSection title="Research Document" className="student-repository-document"
        description={[data.current_version ? "Version " + data.current_version : null, data.file_name || "No PDF recorded", "Read-only"].filter(Boolean).join(" · ")}>
        {data.file_name && <div className="manuscript-detail"><ManuscriptPdf compact showPreview={false} fileName={data.file_name} pdf={pdf} previewLabel={"Research version " + data.current_version + " PDF preview"} /></div>}
      </StudentSection>
    </>}
  </StudentPage></div>;
}
