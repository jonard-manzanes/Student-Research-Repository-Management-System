import AdminDashboard from "../administrator/Dashboard";

export default function LibraryStaffDashboard() {
  return <AdminDashboard
    basePath="/library"
    title="Library staff dashboard"
    description="Repository records, archive activity, and preservation overview."
  />;
}
