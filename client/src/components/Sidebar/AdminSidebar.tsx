import { NavLink } from "react-router";
import SidebarShell from "./SidebarShell";

export default function AdminSidebar() {
  return (
    <SidebarShell title="Administrator">
      <NavLink end to="/admin" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Dashboard
      </NavLink>
      <NavLink to="/admin/users" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        User management
      </NavLink>
      <NavLink to="/admin/activity-logs" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Activity logs
      </NavLink>
      <NavLink to="/admin/settings" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        System settings
      </NavLink>
    </SidebarShell>
  );
}
