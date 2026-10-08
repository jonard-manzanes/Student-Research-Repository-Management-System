import { Link } from "react-router";
import { Button, Card } from "../../components/ui";
import {
  StudentEmptyState,
  StudentPage,
  StudentSection,
  StudentStatus,
} from "../../components/student/StudentUI";

const records = [
  {
    title: "Adaptive learning feedback model",
    type: "Education",
    year: "2026",
    access: "Public",
  },
  {
    title: "Soil moisture monitoring system",
    type: "Agriculture",
    year: "2025",
    access: "Institutional",
  },
  {
    title: "Campus mobility route optimization",
    type: "Urban Planning",
    year: "2024",
    access: "Public",
  },
];

export default function Research_Repository() {
  return (
    <StudentPage
      title="Research Repository"
      description="Explore research across disciplines and review the available repository records."
    >
      <StudentSection
        title="Search research"
        description="Find research by title, keyword, author, or domain."
      >
        <div className="student-search-row" role="search">
          <div className="submit-field">
            <label htmlFor="student-repository-search">Search repository</label>
            <input
              id="student-repository-search"
              type="search"
              placeholder="Search by title, keyword, author, or domain"
            />
          </div>
          <Button variant="primary" type="button">
            Advanced search
          </Button>
        </div>
      </StudentSection>
      <p className="student-result-description">
        {records.length} research records available
      </p>
      <div className="student-record-list">
        {records.length === 0 ? (
          <Card>
            <StudentEmptyState title="No research available">
              Repository records will appear here when they are available.
            </StudentEmptyState>
          </Card>
        ) : (
          records.map((record) => (
            <Card key={record.title}>
              <div className="student-record-heading">
                <div>
                  <h2>{record.title}</h2>
                  <p>
                    {record.type} · {record.year}
                  </p>
                </div>
                <StudentStatus status={record.access} />
              </div>
              <div className="student-card-actions">
                <Link
                  className="button button-secondary"
                  to="/student/manuscripts"
                >
                  Related research
                </Link>
                <Link className="button button-primary" to="/student/submit">
                  View details
                </Link>
              </div>
            </Card>
          ))
        )}
      </div>
    </StudentPage>
  );
}
