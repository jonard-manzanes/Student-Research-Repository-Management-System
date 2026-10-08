import { Link } from "react-router";
import { Card } from "../../components/ui";
import {
  StudentPage,
  StudentSection,
} from "../../components/student/StudentUI";

const overview = [
  { label: "Submission status", value: "Awaiting adviser review" },
  { label: "Workflow stage", value: "Initial review" },
  { label: "Required actions", value: "2 items" },
  { label: "Recent notifications", value: "3 unread" },
];

const actions = [
  "Complete the revised abstract summary for the AI modeling manuscript.",
  "Upload the final PDF version before the review deadline.",
];

const notifications = [
  {
    title: "Adviser feedback received",
    detail: "Revision notes were posted for the campus services manuscript.",
  },
  {
    title: "Document review update",
    detail: "Your manuscript was moved to the adviser review queue.",
  },
];

export default function StudentDashboard() {
  return (
    <StudentPage
      title="My Dashboard"
      description="Track your manuscript progress, review required actions, and follow recent updates."
      action={
        <Link className="button button-primary" to="/student/submit">
          Submit a manuscript
        </Link>
      }
    >
      <div className="student-page-actions">
        <Link className="button button-secondary" to="/student/manuscripts">
          View my manuscripts
        </Link>
        <Link className="button button-secondary" to="/student/repository">
          Browse repository
        </Link>
      </div>
      <div className="student-summary-grid">
        {overview.map((item, index) => (
          <Card key={item.label}>
            <p className="student-summary-label">{item.label}</p>
            <strong className="student-summary-value">{item.value}</strong>
            <p className="student-summary-helper">
              {
                [
                  "Current state of your submission.",
                  "Latest step in the review process.",
                  "Items that need your attention.",
                  "Updates from your research workflow.",
                ][index]
              }
            </p>
          </Card>
        ))}
      </div>
      <div className="student-dashboard-grid">
        <StudentSection
          title="Required actions"
          description="Review the next steps for your manuscript."
          action={
            <Link className="student-text-link" to="/student/manuscripts">
              View manuscripts
            </Link>
          }
        >
          <ul className="student-list">
            {actions.map((action) => (
              <li key={action}>
                <Link className="student-action-row" to="/student/manuscripts">
                  {action}
                </Link>
              </li>
            ))}
          </ul>
        </StudentSection>
        <StudentSection
          title="Recent updates"
          description="The latest updates from your manuscript workflow."
          action={
            <Link className="student-text-link" to="/student/notifications">
              All notifications
            </Link>
          }
        >
          <ul className="student-list">
            {notifications.map((item) => (
              <li key={item.title}>
                <div className="student-list-row">
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </StudentSection>
      </div>
    </StudentPage>
  );
}
