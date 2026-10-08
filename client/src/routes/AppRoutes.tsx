import { Navigate, Route, Routes } from "react-router";
import { getRoleHomePath } from "../auth/roles";
import { useAuth } from "../hooks/useAuth";
import ProtectedRoute from "../auth/ProtectedRoute";
import AdminLayout from "../layouts/AdminLayout";
import AdviserLayout from "../layouts/AdviserLayout";
import HeadLayout from "../layouts/HeadLayout";
import StudentLayout from "../layouts/StudentLayout";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import AdminActivityLogs from "../pages/administrator/Activity_Logs";
import AdminDashboard from "../pages/administrator/Dashboard";
import AdminSystemSettings from "../pages/administrator/System_Settings";
import AdminUserManagement from "../pages/administrator/User_Management";
import AdviserDashboard from "../pages/adviser/Dashboard";
import ManuscriptReviews from "../pages/adviser/Manuscript_Reviews";
import MyAdvices from "../pages/adviser/My_Advices";
import ReviewHistory from "../pages/adviser/Review_History";
import ReviewManuscript from "../pages/adviser/Review_Manuscript";
import HeadAnalytics from "../pages/department_head/Analytics";
import HeadDashboard from "../pages/department_head/Dashboard";
import FinalReview from "../pages/department_head/Final_Review";
import HeadManuscripts from "../pages/department_head/Manuscripts";
import HeadReports from "../pages/department_head/Reports";
import StudentDashboard from "../pages/student/Dashboard";
import MyManuscripts from "../pages/student/My_Manuscript";
import StudentNotifications from "../pages/student/Notification";
import RevisionRequest from "../pages/student/Revision_Request";
import SubmitManuscript from "../pages/student/Submit_Manuscript";
import StudentVersions from "../pages/student/Versions";

export default function AppRoutes() {
  const { isAuthenticated, role } = useAuth();
  const homePath = isAuthenticated ? getRoleHomePath(role) : "/login";

  return (
    <Routes>
      <Route path="/" element={<Navigate to={homePath} replace />} />
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={homePath} replace /> : <LoginPage />}
      />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute allowedRoles={["administrator"]} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUserManagement />} />
          <Route path="activity-logs" element={<AdminActivityLogs />} />
          <Route path="settings" element={<AdminSystemSettings />} />
        </Route>
        <Route path="/administrator" element={<Navigate to="/admin" replace />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentDashboard />} />
          <Route path="manuscripts" element={<MyManuscripts />} />
          <Route path="submit" element={<SubmitManuscript />} />
          <Route path="notifications" element={<StudentNotifications />} />
          <Route path="revisions" element={<RevisionRequest />} />
          <Route path="versions" element={<StudentVersions />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["adviser"]} />}>
        <Route path="/adviser" element={<AdviserLayout />}>
          <Route index element={<AdviserDashboard />} />
          <Route path="reviews" element={<ManuscriptReviews />} />
          <Route path="reviews/:id" element={<ReviewManuscript />} />
          <Route path="advisees" element={<MyAdvices />} />
          <Route path="history" element={<ReviewHistory />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["department_head"]} />}>
        <Route path="/head" element={<HeadLayout />}>
          <Route index element={<HeadDashboard />} />
          <Route path="approvals" element={<FinalReview />} />
          <Route path="manuscripts" element={<HeadManuscripts />} />
          <Route path="reports" element={<HeadReports />} />
          <Route path="analytics" element={<HeadAnalytics />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to={homePath} replace />} />
    </Routes>
  );
}
