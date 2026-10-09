import { useState } from "react";
import { HeadPage } from "../../components/workspace/HeadUI";
import { StudentSection } from "../../components/student/StudentUI";

export default function Reports() {
  const [type, setType] = useState("all");
  return <HeadPage title="Department reports" description="Accreditation and research output reporting.">
    <StudentSection title="Report selection">
      <div className="head-controls">
        <div className="head-field"><label htmlFor="head-report-type">Report type</label>
          <select id="head-report-type" value={type} onChange={event => setType(event.target.value)}>
            <option value="all">All report types</option><option value="accreditation">Accreditation</option><option value="output">Research output</option>
          </select></div>
        <div className="head-field"><label htmlFor="head-report-year">Academic year</label>
          <select id="head-report-year" disabled aria-describedby="head-report-availability"><option>No academic years available</option></select></div>
      </div>
      <p className="head-note" id="head-report-availability">Report records and exports are not available in this workspace.</p>
    </StudentSection>
    <div className="head-report-grid">
      {(type === "all" || type === "accreditation") && <StudentSection title="Accreditation Reports">
        <p className="head-report-description">Department research evidence for accreditation.</p>
        <p className="head-note">No accreditation report data is available.</p>
      </StudentSection>}
      {(type === "all" || type === "output") && <StudentSection title="Research Output Reports">
        <p className="head-report-description">Research output across department programs.</p>
        <p className="head-note">No research output report data is available.</p>
      </StudentSection>}
    </div>
  </HeadPage>;
}
