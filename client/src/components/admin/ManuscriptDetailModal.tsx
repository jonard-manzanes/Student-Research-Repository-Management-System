import { Modal, Button } from "../ui";
import { AdminBadge, AdminDetailList } from "./AdminUI";
import type { AdminManuscript } from "../../types/admin";
import { adminManuscriptStatusLabels, adminManuscriptTone, formatAdminDate, formatAdminDateTime } from "../../utils/adminStats";

export function ManuscriptDetailModal({ manuscript, department, program, onClose }: {
  manuscript: AdminManuscript; department: string; program: string; onClose: () => void;
}) {
  return <Modal open title="Manuscript details" onClose={onClose} className="admin-modal admin-modal-wide" footer={<Button onClick={onClose}>Close</Button>}>
    <h3 className="admin-detail-title">{manuscript.title}</h3>
    <AdminDetailList items={[
      { label: "Authors", value: manuscript.authors.join(", "), wide: true },
      { label: "Adviser", value: manuscript.adviserName },
      { label: "Academic year", value: manuscript.academicYear },
      { label: "Department", value: department },
      { label: "Program", value: program },
      { label: "Approval status", value: <span className={"status-badge status-" + adminManuscriptTone(manuscript.status)}>{adminManuscriptStatusLabels[manuscript.status]}</span> },
      { label: "Repository record", value: <AdminBadge status={manuscript.repositoryStatus} /> },
      { label: "QR verification", value: <><AdminBadge status={manuscript.qrStatus} />{manuscript.qrId && <span className="admin-subtext admin-mono">{manuscript.qrId} (demo identifier)</span>}</> },
      { label: "Submitted", value: formatAdminDate(manuscript.submittedAt) },
    ]} />
    <section className="admin-detail-section"><h3>Abstract</h3><p>{manuscript.abstract}</p></section>
    <section className="admin-detail-section"><h3>Keywords</h3>
      <ul className="admin-keywords">{manuscript.keywords.map(keyword => <li key={keyword}>{keyword}</li>)}</ul>
    </section>
    <section className="admin-detail-section"><h3>Version history</h3>
      <ul className="admin-timeline">{[...manuscript.versions].reverse().map(version => <li key={version.version}>
        <strong>Version {version.version} — {version.note}</strong><span>{formatAdminDateTime(version.submittedAt)}</span>
      </li>)}</ul>
    </section>
    <section className="admin-detail-section"><h3>Approval information</h3>
      {manuscript.approvals.length ? <ul className="admin-timeline">{manuscript.approvals.map(approval => <li key={approval.stage + approval.date}>
        <strong>{approval.stage}: {approval.decision} — {approval.reviewer}</strong><span>{formatAdminDateTime(approval.date)}</span>
      </li>)}</ul> : <p>{manuscript.imported ? "Imported record; approval was completed before the repository system." : "No review decisions recorded yet."}</p>}
    </section>
  </Modal>;
}
