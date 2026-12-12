import { Navigate, Route, Routes } from "react-router";
import { getRoleHomePath } from "../auth/roles";
import { useAuth } from "../hooks/useAuth";
import ProtectedRoute from "../auth/ProtectedRoute";
import AdminLayout from "../layouts/AdminLayout";
import AdviserLayout from "../layouts/AdviserLayout";
import HeadEnrollment from "../pages/department_head/Enrollment";
import HeadLayout from "../layouts/HeadLayout";
import PublicLayout from "../layouts/PublicLayout";
import StudentLayout from "../layouts/StudentLayout";
import LoginPage from "../pages/LoginPage";
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import VerifyEmailPage from '../pages/VerifyEmailPage';
import RegisterPage from "../pages/RegisterPage";
import AdviserRegisterPage from "../pages/AdviserRegisterPage";
import AdminActivityLogs from "../pages/administrator/Activity_Logs";
import AdminDashboard from "../pages/administrator/Dashboard";
import AdminAnalyticsReports from "../pages/administrator/Analytics_Reports";
import AdminProfile from "../pages/administrator/Profile";
import AdminUserManagement from "../pages/administrator/User_Management";
import AdminQrVerification from "../pages/administrator/QR_Verification";
import AdviserDashboard from "../pages/adviser/Dashboard";
import AdviserNotifications from "../pages/adviser/Notifications";
import ManuscriptReviews from "../pages/adviser/Manuscript_Reviews";
import MyAdvices from "../pages/adviser/My_Advices";
import AdviserProfile from "../pages/adviser/Profile";
import AdviserRepository from "../pages/adviser/Repository";
import ReviewHistory from "../pages/adviser/Review_History";
import ReviewManuscript from "../pages/adviser/Review_Manuscript";
import HeadAdvisers from "../pages/department_head/Advisers";
import HeadAnalytics from "../pages/department_head/Analytics";
import HeadDashboard from "../pages/department_head/Dashboard";
import FinalReview from "../pages/department_head/Final_Review";
import HeadManuscriptDetail from "../pages/department_head/Manuscript_Detail";
import HeadManuscripts from "../pages/department_head/Manuscripts";
import HeadNotifications from "../pages/department_head/Notifications";
import HeadProfile from "../pages/department_head/Profile";
import HeadReports from "../pages/department_head/Reports";
import HeadRepository from "../pages/department_head/Repository";
import PublicAboutPage from "../pages/public/AboutPage";
import PublicAdvancedSearchPage from "../pages/public/AdvancedSearchPage";
import PublicExplorePage from "../pages/public/ExploreResearchPage";
import PublicHomePage from "../pages/public/HomePage";
import PublicQrVerificationPage from "../pages/public/QrVerificationPage";
import PublicResearchDetailsPage from "../pages/public/ResearchDetailsPage";
import StudentDashboard from "../pages/student/Dashboard";
import StudentManuscriptDetail from "../pages/student/Manuscript_Detail";
import MyManuscripts from "../pages/student/My_Manuscript";
import StudentNotifications from "../pages/student/Notification";
import StudentProfile from "../pages/student/Profile";
import StudentRepository from "../pages/student/Research_Repository";
import StudentRepositoryDetail from "../pages/student/Repository_Detail";
import RevisionRequest from "../pages/student/Revision_Request";
import SubmitManuscript from "../pages/student/Submit_Manuscript";
import StudentVersions from "../pages/student/Versions";
import LibraryStaffLayout from "../layouts/LibraryStaffLayout";
import LibraryStaffDashboard from "../pages/library_staff/Dashboard";
import AdminRepositoryManagement from "../pages/administrator/Repository_Management";

export default function AppRoutes() {
  const { isAuthenticated, role } = useAuth();
  const homePath = isAuthenticated ? getRoleHomePath(role) : "/login";

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<PublicHomePage />} />
        <Route path="explore" element={<PublicExplorePage />} />
        <Route path="explore/:id" element={<PublicResearchDetailsPage />} />
        <Route path="search" element={<PublicAdvancedSearchPage />} />
        <Route path="verify" element={<PublicQrVerificationPage />} />
        <Route path="about" element={<PublicAboutPage />} />
      </Route>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={homePath} replace /> : <LoginPage />}
      />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/register/faculty" element={<AdviserRegisterPage />} />
      <Route path="/register/head" element={<AdviserRegisterPage />} />
      <Route path="/register/adviser" element={<AdviserRegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      <Route element={<ProtectedRoute allowedRoles={["administrator"]} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUserManagement />} />
          <Route path="repository" element={<AdminRepositoryManagement />} />
          <Route path="qr-verification" element={<AdminQrVerification />} />
          <Route path="activity-logs" element={<AdminActivityLogs />} />
          <Route path="analytics-reports" element={<AdminAnalyticsReports />} />
          <Route path="settings" element={<Navigate to="/admin" replace />} />
          <Route path="profile" element={<AdminProfile />} />
        </Route>
        <Route path="/administrator" element={<Navigate to="/admin" replace />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["library_staff"]} />}>
        <Route path="/library" element={<LibraryStaffLayout />}>
          <Route index element={<LibraryStaffDashboard />} />
          <Route path="repository" element={<AdminRepositoryManagement mode="digital" />} />
          <Route path="import" element={<AdminRepositoryManagement mode="import" />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentDashboard />} />
          <Route path="manuscripts" element={<MyManuscripts />} />
          <Route path="manuscripts/:id" element={<StudentManuscriptDetail />} />
          <Route path="submit" element={<SubmitManuscript />} />
          <Route path="repository" element={<StudentRepository />} />
          <Route path="repository/:id" element={<StudentRepositoryDetail />} />
          <Route path="notifications" element={<StudentNotifications />} />
          <Route path="profile" element={<StudentProfile />} />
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
          <Route path="advisees/:studentId" element={<MyAdvices />} />
          <Route path="repository" element={<AdviserRepository />} />
          <Route path="repository/:id" element={<StudentRepositoryDetail repositoryPath="/adviser/repository" />} />
          <Route path="history" element={<ReviewHistory />} />
          <Route path="notifications" element={<AdviserNotifications />} />
          <Route path="profile" element={<AdviserProfile />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["department_head"]} />}>
        <Route path="/head" element={<HeadLayout />}>
          <Route index element={<HeadDashboard />} />
          <Route path="approvals" element={<FinalReview />} />
          <Route path="manuscripts" element={<HeadManuscripts />} />
          <Route path="manuscripts/:id" element={<HeadManuscriptDetail />} />
          <Route path="advisers" element={<HeadAdvisers />} />
          <Route path="enrollment" element={<HeadEnrollment />} />
          <Route path="repository" element={<HeadRepository />} />
          <Route path="repository/:id" element={<HeadManuscriptDetail repository />} />
          <Route path="reports" element={<HeadReports />} />
          <Route path="analytics" element={<HeadAnalytics />} />
          <Route path="notifications" element={<HeadNotifications />} />
          <Route path="profile" element={<HeadProfile />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
