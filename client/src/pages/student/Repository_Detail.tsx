import { useCallback } from "react";
import { useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentPage } from "../../components/student/StudentUI";
import { RepositoryMetadata, RepositoryTitle } from "../../components/student/RepositoryMetadata";
import { RepositoryRecordContent } from "../../components/student/RepositoryRecordContent";
import { RepositoryPdfPreview } from "../../components/student/RepositoryPdfPreview";
import { getStudentRepositoryCitation } from "../../utils/researchCitation";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentRepositoryRecord, getStudentRepositoryPdf } from "../../services/studentRepositoryService";
import "./manuscript-detail.css";
import "./research-repository.css";

export default function Repository_Detail({ repositoryPath = "/student/repository" }: { repositoryPath?: string }) {
  const { id } = useParams();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentRepositoryRecord(token, id ?? "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const members = data?.members ?? [];
  const authors = members.length ? members.map(member => ({ id: member.id, name: [member.first_name, member.last_name].filter(Boolean).join(" ").trim() }))
    : (data?.authors ?? []).map((name, index) => ({ id: index, name: name.trim() }));
  return <div className="student-repository-details">
    <Breadcrumbs items={[{ label: "Research Repository", to: repositoryPath }, { label: "Research Details" }]} />
    <StudentPage title={data ? <RepositoryTitle title={data.title} institutional={data.status === 'Restricted'} /> : "Research details"} headerContent={data && <RepositoryMetadata authors={authors.map(author => author.name)} year={data.year} program={data.program} adviser={data.adviser} />}>
    {isLoading ? <Card><LoadingState label="Loading research details" /></Card> : error ? <Card><ErrorState title="Research unavailable" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <RepositoryRecordContent key={data.id} abstract={data.abstract ?? null} keywords={JSON.stringify(data.keywords ?? [])} citation={getStudentRepositoryCitation(data)}
        document={<RepositoryPdfPreview token={token} manuscriptId={Number(data.id)} fileName={data.file_name} version={data.current_version} loadFile={getStudentRepositoryPdf} />} />
    </>}
  </StudentPage></div>;
}
