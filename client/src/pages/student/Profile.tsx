import { Card } from "../../components/ui";
import {
  StudentPage,
  StudentSection,
} from "../../components/student/StudentUI";

export default function StudentProfile() {
  return (
    <StudentPage
      title="My Profile"
      description="Review your student information and academic details."
    >
      <div className="student-profile-grid">
        <Card>
          <div className="student-profile-summary">
            <span className="student-profile-initials" aria-hidden="true">
              JS
            </span>
            <div>
              <h2>Jane Student</h2>
              <p>Computer Science · 2026</p>
            </div>
          </div>
        </Card>
        <StudentSection
          title="Profile details"
          description="Your academic information and assigned adviser."
        >
          <dl className="student-profile-details">
            <div>
              <dt>Student ID</dt>
              <dd>2026-1182</dd>
            </div>
            <div>
              <dt>Program</dt>
              <dd>BS Computer Science</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>College of Computing</dd>
            </div>
            <div>
              <dt>Adviser</dt>
              <dd>Prof. Lina Santos</dd>
            </div>
          </dl>
        </StudentSection>
      </div>
    </StudentPage>
  );
}
