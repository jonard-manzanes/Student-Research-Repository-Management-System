import { NotificationMessage } from "../../components/Notifications";
import { useCallback, useState } from "react";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { HeadReportFilters } from "../../components/workspace/HeadReportFilters";
import { StudentSection } from "../../components/student/StudentUI";
import { Button } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadQuery } from "../../hooks/useHeadQuery";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadReports, getHeadReportExport } from "../../services/headWorkspaceService";
import type { HeadResource, HeadReportData } from "../../types/headWorkspace";
import { manuscriptStatusLabels } from "../../utils/studentManuscript";
import type { ManuscriptStatus } from "../../types/studentManuscript";

export default function Reports({ resource: supplied }: { resource?: HeadResource<HeadReportData> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");
  const selectedType = ["accreditation", "output", "status", "approved", "program"].includes(query.type ?? "") ? query.type! : "accreditation";
  const load = useCallback((signal: AbortSignal) => getHeadReports(token, { ...requestQuery, type: selectedType }, signal), [token, requestQuery, selectedType]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  async function download(type: string, format: "pdf" | "xlsx") {
    if (exporting) return;
    setExporting(type + format); setExportError("");
    try {
      const blob = await getHeadReportExport(token, { ...requestQuery, type }, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = "department-" + type + "-report." + format;
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setExportError(failure instanceof Error ? failure.message : "Could not export the report."); }
    finally { setExporting(""); }
  }
  const sections = data ? [
    { key: "accreditation", title: "Accreditation Reports", rows: data.byYear, note: "Research evidence by submission year; this summary does not certify accreditation compliance." },
    { key: "output", title: "Research Output Reports", rows: Object.entries(data.summary).map(([label, count]) => ({ label: label.replace(/([A-Z])/g, " $1"), count })) },
    { key: "status", title: "Manuscript Status Summary", rows: data.byStatus.map(row => ({ ...row, label: manuscriptStatusLabels[row.label as ManuscriptStatus] ?? row.label })) },
    { key: "approved", title: "Approved Research Summary", rows: data.approvedByProgram, note: "Includes approved and archived research, grouped by program." },
    { key: "program", title: "Program-level Research Output", rows: data.byProgram },
  ] : [];
  return <HeadPage title="Department reports" description="Accreditation and research output reporting.">
    <StudentSection title="Report selection">
      <HeadReportFilters filters={resource.data?.filters} query={query} update={update} clear={clear} className="head-report-filter-row" leading={<div className="submit-field head-field"><label htmlFor="head-report-type">Report type</label>
        <select id="head-report-type" value={selectedType} onChange={event => update("type", event.target.value)}>
          <option value="accreditation">Accreditation</option><option value="output">Research output</option>
          <option value="status">Manuscript status</option><option value="approved">Approved research</option><option value="program">Program output</option>
        </select></div>} />
    </StudentSection>
    {exportError && <NotificationMessage kind="error" message={exportError} onDismiss={() => setExportError("")} />}
    <HeadContentState resource={resource} unavailable="Department reports are unavailable.">
      {data && <>
        <p className="head-note">Generated {new Date(data.generatedAt).toLocaleString()} · {data.department.name}</p>
        <div className="head-report-preview">{sections.filter(section => section.key === selectedType).map(section => <StudentSection key={section.key} title={section.title}
          action={<div className="student-page-actions"><Button disabled={Boolean(exporting)} onClick={() => void download(section.key, "pdf")}>{exporting === section.key + "pdf" ? "Exporting PDF?" : "Export PDF"}</Button><Button disabled={Boolean(exporting)} onClick={() => void download(section.key, "xlsx")}>{exporting === section.key + "xlsx" ? "Exporting XLSX?" : "Export XLSX"}</Button></div>}>
          {section.note && <p className="head-note">{section.note}</p>}
          {!section.rows.length ? <p className="head-note">No matching records.</p> : <dl className="head-report-values">{section.rows.map(row => <div key={"id" in row ? row.id ?? row.label : row.label}><dt>{row.label}</dt><dd>{row.count}</dd></div>)}</dl>}
        </StudentSection>)}</div>
      </>}
    </HeadContentState>
  </HeadPage>;
}
