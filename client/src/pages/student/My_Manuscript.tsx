import { Link } from "react-router";
import { Card } from "../../components/ui";
import {
  StudentEmptyState,
  StudentPage,
  StudentStatus,
} from "../../components/student/StudentUI";

const manuscripts = [
  {
    id: 1,
    title: "AI-assisted modeling for campus services",
    status: "In review",
    version: "v3",
  },
  {
    id: 2,
    title: "Sustainable microgrid innovations",
    status: "For revision",
    version: "v2",
  },
  {
    id: 3,
    title: "Community-based digital archive",
    status: "Approved",
    version: "v1",
  },
];

const tabs = [
  "All manuscripts",
  "Drafts",
  "In review",
  "For revision",
  "Approved",
  "Archived",
];

export default function My_Manuscript() {
  return (
    <StudentPage
      title="My Manuscripts"
      description="Review your submissions, follow their status, and open the latest manuscript details."
      action={
        <Link className="button button-primary" to="/student/submit">
          Submit a manuscript
        </Link>
      }
    >
      <div
        className="student-filter-bar"
        role="group"
        aria-label="Manuscript status filters"
      >
        {tabs.map((tab) => (
          <button
            key={tab}
            className={`student-filter-button ${tab === "All manuscripts" ? "student-filter-selected" : ""}`}
            aria-pressed={tab === "All manuscripts"}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>
      <p className="student-result-description">
        {manuscripts.length} manuscripts in your submission list
      </p>
      <div className="student-record-list">
        {manuscripts.length === 0 ? (
          <Card>
            <StudentEmptyState title="No manuscripts yet">
              Your submitted manuscripts will appear here.
            </StudentEmptyState>
          </Card>
        ) : (
          manuscripts.map((manuscript) => (
            <Card key={manuscript.id}>
              <div className="student-record-heading">
                <div>
                  <h2>{manuscript.title}</h2>
                  <p>Latest version: {manuscript.version}</p>
                </div>
                <StudentStatus status={manuscript.status} />
              </div>
              <div className="student-card-actions">
                <Link
                  className="button button-primary"
                  to={`/student/manuscripts/${manuscript.id}`}
                >
                  Open details
                </Link>
                <Link className="button button-secondary" to="/student/submit">
                  Submit revision
                </Link>
              </div>
            </Card>
          ))
        )}
      </div>
    </StudentPage>
  );
}
