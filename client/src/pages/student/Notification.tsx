import {
  StudentEmptyState,
  StudentPage,
  StudentSection,
} from "../../components/student/StudentUI";

const notifications = [
  {
    title: "Adviser feedback posted",
    detail:
      "The revision request for your campus services manuscript is now visible.",
  },
  {
    title: "Submission acknowledgement",
    detail:
      "Your latest manuscript version has been received by the repository workflow.",
  },
  {
    title: "System reminder",
    detail: "One required action remains before final review completion.",
  },
];

export default function Notification() {
  return (
    <StudentPage
      title="Notifications"
      description="Follow manuscript feedback, submission acknowledgements, and reminders in one place."
    >
      <StudentSection
        title="Recent notifications"
        description="Updates from your research workflow."
      >
        {notifications.length === 0 ? (
          <StudentEmptyState title="No notifications">
            Your manuscript updates and reminders will appear here.
          </StudentEmptyState>
        ) : (
          <ul className="student-notification-list">
            {notifications.map((item) => (
              <li key={item.title}>
                <article className="student-notification-item">
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </StudentSection>
    </StudentPage>
  );
}
